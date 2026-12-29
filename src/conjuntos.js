// Conjuntos de vivienda por tipología (data/conjuntos/*.json): cada tipo de edificio se arma UNA vez, por piezas
// (módulo de fachada, testero, escalera; en las torres, un piso), y se repite con instancias en todas sus huellas.
// El número de módulos sale del largo de cada huella. Colores planos y pocas caras, sin fotos pegadas.
// De lejos, cada edificio es una caja con los mismos colores pintados por piso.
// Para sumar otra villa: su JSON en data/conjuntos y su nombre en data/conjuntos/indice.json; no se toca el código.
import { compactaPasos } from './dist.js';
import { Lista } from './lista.js';
import { anotaCierro } from './cierros_vistos.js';
import { anotaTono } from './cierros_color.js';
import * as THREE from 'three';
import { Instancias, Bolsa, firma } from './juntas.js';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { Solidos } from './centros_ski.js';
import { turno } from './turno.js';

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color;
attribute float aLuz;
uniform vec3 uAnchorRel;
#ifdef ORI
attribute vec2 aOri; // juntas.js: el conjunto respecto del centro de su cuadro
#endif
varying vec3 vRel, vN, vCol, vW;
varying float vLuz;
#ifndef CASA
varying float vDepth;
#endif
#ifdef CASA
attribute vec3 iCol, iTec; // color de cada casa y de su techo (casa_pareada): reemplazan a los vértices marcados con rojo -1 y -2
attribute float aPat; // dibujo: 1 barrotes, 2 tablas, 3 ladrillo, 4 plancha, 5 techo ondulado
varying float vPat, vU;
#endif
void main() {
  vec4 w = instanceMatrix * vec4(position, 1.0);
  vec3 p = w.xyz;
  #ifdef ORI
  p.xz += aOri;
  #endif
  vRel = p + uAnchorRel; vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vCol = color; vLuz = aLuz;
  #ifdef CASA
  if (color.r < -1.5) vCol = iTec * color.g; else if (color.r < -0.5) vCol = iCol * color.g;
  vPat = aPat; vU = dot(w.xyz, normalize(abs(normal.x) < 0.5 ? instanceMatrix[0].xyz : instanceMatrix[2].xyz)); // a lo largo de la cara (en los techos, a lo largo de la calle)
  #endif
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(p, w.w));
  #ifndef CASA
  vDepth = 1.0 + gl_Position.w; gl_Position.z = 0.0;
  #endif
}`;
// Lejos: una caja por edificio; el color sale del piso y de la cara (losa blanca, antepecho, ventana; testero de piedra).
const VERT_LEJOS = /* glsl */ `
${COMMON_VERT}
attribute vec4 aPar; // alto de piso, pisos, familia (0 block, 1 torre), sin uso
uniform vec3 uAnchorRel;
#ifdef ORI
attribute vec2 aOri;
#endif
varying vec3 vRel, vN, vW, vLoc, vNl;
varying vec4 vPar;
void main() {
  vec4 w = instanceMatrix * vec4(position, 1.0);
  vec3 esc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vLoc = position * esc; vNl = normal; vPar = aPar;
  vec3 p = w.xyz;
  #ifdef ORI
  p.xz += aOri;
  #endif
  vRel = p + uAnchorRel; vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal);
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(p, w.w));
}`;
const LUZ = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 alumbra(vec3 col, vec3 N, float dist, float lit) {
  float ndl = max(dot(N, uSunDir), 0.0) * sombraDe(vRel + N * 0.7);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.45) * (0.6 + 0.4 * N.y);
  vec3 c = col * (uSunColor * ndl + amb + uSunColor * vec3(1.0, 0.92, 0.8) * 0.11 * max(uSunDir.y, 0.0) * (1.0 - 0.5 * N.y));
  c += vec3(1.0, 0.72, 0.38) * lit * uNight * 0.9;
  return applyFog(c, uCamY, vRel, dist);
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform float uCamY, uNight, uVar, uLogF;
varying vec3 vRel, vN, vCol, vW;
varying float vLuz;
#ifndef CASA
varying float vDepth;
#endif
#ifdef CASA
varying float vPat, vU;
#endif
${LUZ}
#ifdef CASA
// Junta de ancho a (fracción del período) sin parpadeo: cuando el píxel cubre más de un cuarto de período, queda su promedio.
float junta(float x, float a) { float w = max(fwidth(x), 1e-4), d = min(fract(x), 1.0 - fract(x)); return mix(1.0 - smoothstep(a - w, a + w, d), 2.0 * a, clamp(w * 2.0 - 0.5, 0.0, 1.0)); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
#endif
void main() {
  #ifndef CASA
  gl_FragDepth = log2(max(1e-6, vDepth)) * uLogF * 0.5; // por píxel: un paño largo de edificio pelea con su vidrio
  #endif
  float dist = length(vRel);
  vec3 col = vCol;
  #ifdef CASA
  if ((vPat > 2.5 && vPat < 3.5) || vPat > 5.5) { // muros: 3 ladrillo a la vista, 6 pintado, 7 de lejos
    vec2 q = vec2(vU, vW.y);
    float n = ruido(q * 0.35) * 0.6 + ruido(q * 1.6 + 7.0) * 0.4, lum = dot(col, vec3(0.3, 0.59, 0.11));
    col = mix(col, vec3(lum), 0.05 + 0.12 * n) * (0.9 + 0.17 * n); // gastado por el sol, parejo pero no plano
    if (vPat < 6.5) {
      float y = vW.y / 0.095, fila = floor(y), u = vU / 0.29 + 0.5 * mod(fila, 2.0);
      float j = max(junta(y, 0.07), junta(u, 0.035)), lejos = clamp(fwidth(y) * 2.0 - 0.5, 0.0, 1.0);
      if (vPat < 3.5) col = mix(col * mix(0.86 + 0.28 * hash(vec2(floor(u), fila)), 1.0, lejos), vec3(0.3, 0.29, 0.26), j * 0.75); // hilada de ladrillo
      else col *= 1.0 - 0.08 * j; // la hilada se adivina bajo la pintura
    } else col = mix(col, vec3(lum), 0.25) * 0.85; // de lejos el muro queda apagado y manda el techo
  }
  if (vPat > 0.5 && vPat < 5.5) {
    float fu = fract(vU / (vPat < 1.5 ? 0.13 : vPat < 2.5 ? 0.15 : vPat < 3.5 ? 0.29 : vPat < 4.5 ? 0.2 : 0.19)), aa = clamp(dist / 60.0, 0.0, 1.0);
    if (vPat < 1.5) { if (fu > 0.3 && dist < 70.0) discard; } // barrotes: se ve a través
    else if (vPat < 2.5) col *= mix(0.82 + 0.18 * step(0.1, fu), 0.9, aa); // tablas con su junta
    else if (vPat < 3.5) {} // ladrillo: arriba
    else col *= mix(0.9 + 0.1 * step(0.5, fu), 0.95, aa); // plancha ondulada
  }
  #endif
  if (vLuz > 0.99) col *= 1.0 + uVar * (hash(floor(vW.xz / 1.7) + floor(vW.y / 2.7) * 3.7 + 11.0) - 0.5) * 2.0; // vidrios desparejos
  #ifndef CASA
  else if (vLuz > 0.01) col *= 1.0 + 2.6 * vLuz * (1.0 - vLuz) * (hash(floor(vW.xz / 3.1) + floor(vW.y / 2.7) * 5.3 + 3.0) - 0.5); // ficha lisa de lejos: sus ventanas se adivinan
  #endif
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N; // caras dobles (piezas espejadas)
  float lit = step(1.0 - vLuz, hash(floor(vW.xz / 3.1) + floor(vW.y / 2.7) * 3.9 + 17.0)) * step(0.001, vLuz) * step(0.58, hash(floor(vW.xz / 3.1) + floor(vW.y / 2.7) * 7.13)); // vLuz: parte de vidrio (1 en una ventana)
  gl_FragColor = vec4(alumbra(col, N, dist, lit), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const FRAG_LEJOS = /* glsl */ `
${ATMOS_GLSL}
uniform float uCamY, uNight;
uniform vec3 cBlanco, cPiedra, cLadrillo, cVentana, cTecho;
varying vec3 vRel, vN, vW, vLoc, vNl;
varying vec4 vPar;
${LUZ}
void main() {
  float dist = length(vRel), hp = vPar.x, n = vPar.y, y = vLoc.y, f = fract(y / hp), win = 0.0;
  vec3 N = normalize(vN), col;
  if (abs(vNl.y) > 0.5) col = cTecho;
  else if (y > n * hp) col = cBlanco;
  else if (vPar.z > 0.5) { col = f < 0.08 ? cBlanco : cPiedra; float u = abs(vNl.x) > 0.5 ? vLoc.z : vLoc.x; win = step(0.3, f) * step(abs(fract(u / 5.0) - 0.5), 0.13); col = mix(col, cVentana, win); }
  else if (abs(vNl.x) > 0.5) col = f < 0.1 ? cBlanco : cPiedra; // testero
  else { col = f < 0.12 ? cBlanco : f < 0.42 ? (y < hp ? cVentana : mix(cBlanco, cLadrillo, step(0.5, fract(vLoc.x / 9.6)))) : f < 0.9 ? cVentana : cBlanco; win = step(0.42, f) * step(f, 0.9); }
  float lit = win * step(0.58, hash(floor(vW.xz / 3.1) + floor(vW.y / 2.7) * 7.13));
  gl_FragColor = vec4(alumbra(col, N, dist, lit), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// --- armado de piezas: cajas sin cara de abajo y losas inclinadas (escaleras), con color y luz por vértice.
class Pieza {
  constructor() { this.pos = new Lista(); this.nrm = new Lista(); this.col = new Lista(); this.luz = new Lista(64); this.pat = new Lista(64); this.dibujo = 0; }
  quad(a, b, c, d, n, col, luz = 0) { // los seis vértices de una vez: sin arreglos de paso, que al armar una villa eran millones
    const P = this.pos.cabe(18), N = this.nrm.cabe(18), C = this.col.cabe(18), L = this.luz.cabe(6), T = this.pat.cabe(6), x = n[0], y = n[1], z = n[2], r = col[0], g = col[1], v = col[2];
    let i = this.pos.n, j = this.luz.n;
    P[i] = a[0]; P[i + 1] = a[1]; P[i + 2] = a[2]; P[i + 3] = b[0]; P[i + 4] = b[1]; P[i + 5] = b[2]; P[i + 6] = c[0]; P[i + 7] = c[1]; P[i + 8] = c[2];
    P[i + 9] = a[0]; P[i + 10] = a[1]; P[i + 11] = a[2]; P[i + 12] = c[0]; P[i + 13] = c[1]; P[i + 14] = c[2]; P[i + 15] = d[0]; P[i + 16] = d[1]; P[i + 17] = d[2];
    for (const fin = i + 18; i < fin; i += 3) { N[i] = x; N[i + 1] = y; N[i + 2] = z; C[i] = r; C[i + 1] = g; C[i + 2] = v; }
    for (const fin = j + 6; j < fin; j++) { L[j] = luz; T[j] = this.dibujo; }
    this.pos.n = this.nrm.n = this.col.n = i; this.luz.n = this.pat.n = j;
  }
  // t (largo), y (alto), s (ancho). arriba: color de la cara de arriba (si no, el mismo).
  caja(t0, t1, y0, y1, s0, s1, col, { arriba = col, luz = 0, abajo = false } = {}) {
    if (t1 <= t0 || y1 <= y0 || s1 <= s0) return;
    this.quad([t0, y0, s1], [t1, y0, s1], [t1, y1, s1], [t0, y1, s1], [0, 0, 1], col, luz);
    this.quad([t1, y0, s0], [t0, y0, s0], [t0, y1, s0], [t1, y1, s0], [0, 0, -1], col, luz);
    this.quad([t1, y0, s1], [t1, y0, s0], [t1, y1, s0], [t1, y1, s1], [1, 0, 0], col, luz);
    this.quad([t0, y0, s0], [t0, y0, s1], [t0, y1, s1], [t0, y1, s0], [-1, 0, 0], col, luz);
    this.quad([t0, y1, s1], [t1, y1, s1], [t1, y1, s0], [t0, y1, s0], [0, 1, 0], arriba);
    if (abajo) this.quad([t0, y0, s0], [t1, y0, s0], [t1, y0, s1], [t0, y0, s1], [0, -1, 0], col);
  }
  // Barra plana en el plano s (barandas en X): de (ta, ya) a (tb, yb), de ancho e.
  barra(ta, ya, tb, yb, s, e, col) { const L = Math.hypot(tb - ta, yb - ya), nx = (-(yb - ya) / L) * e / 2, ny = ((tb - ta) / L) * e / 2; this.quad([ta + nx, ya + ny, s], [ta - nx, ya - ny, s], [tb - nx, yb - ny, s], [tb + nx, yb + ny, s], [0, 0, 1], col); }
  // Tramo que sube a lo largo de s: de (s0, y0) a (s1, y1), entre t0 y t1, con espesor e (vertical).
  rampa(t0, t1, s0, s1, y0, y1, e, col) {
    const L = Math.hypot(s1 - s0, y1 - y0), ny = Math.abs(s1 - s0) / L, ns = (-(y1 - y0) / L) * Math.sign(s1 - s0);
    const A = (t, s, y) => [t, y, s];
    this.quad(A(t0, s0, y0), A(t1, s0, y0), A(t1, s1, y1), A(t0, s1, y1), [0, ny, ns], col);
    this.quad(A(t1, s0, y0 - e), A(t0, s0, y0 - e), A(t0, s1, y1 - e), A(t1, s1, y1 - e), [0, -ny, -ns], col);
    this.quad(A(t1, s0, y0 - e), A(t1, s1, y1 - e), A(t1, s1, y1), A(t1, s0, y0), [1, 0, 0], col);
    this.quad(A(t0, s1, y1 - e), A(t0, s0, y0 - e), A(t0, s0, y0), A(t0, s1, y1), [-1, 0, 0], col);
  }
  geometria() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.f32(), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.f32(), 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.f32(), 3));
    g.setAttribute('aLuz', new THREE.BufferAttribute(this.luz.f32(), 1));
    const pat = this.pat.f32(); if (pat.some((v) => v)) g.setAttribute('aPat', new THREE.BufferAttribute(pat, 1));
    return g;
  }
}

// Block de 4 o 5 pisos. Local: t a lo largo, s de la cara A (s < 0: pasillos o balcones corridos) a la B (s > 0: balcones).
// Piezas: 'modulo' (de 0 a M en t), 'testero' (de -0,35 a 0, hacia afuera en -t) y 'escalera' (de 0 a largo, hacia afuera en +t).
function block(T, C) {
  const n = T.pisos, hp = T.alto_piso, M = T.modulo, W = T.ancho, A = T.cara_a, B = T.cara_b;
  const sA = -W / 2 + A.vuelo, sB = W / 2 - B.vuelo, H = n * hp, piezas = {};
  const m = new Pieza(), en = (l, f) => (l || []).includes(f);
  const muro = C.muro || C.gris, losa = C.losa || C.blanco, borde = C.borde || C.blanco, piedra = C.testero || C.piedra; // opcionales: muro, losas, canto del techo y testero
  m.caja(0.3, M, 0.25, H, sA + 0.04, sB - 0.04, muro); // muros
  m.caja(0, 0.3, 0, H + 0.1, sA - 0.06, sB + 0.06, C.blanco); // pilar entre módulos
  for (let f = 0; f <= n; f++) {
    if (f === n) m.caja(0, M, H, H + 0.55, sA - 0.3, sB + 0.3, borde, { arriba: C.techo, abajo: true }); // techo plano con alero
    else m.caja(0, M, f * hp - (f ? 0.12 : 0), f * hp + 0.22, sA - 0.05, sB + 0.05, losa, { abajo: f > 0 }); // losas
  }
  for (let f = 0; f < n; f++) {
    const y1 = f * hp + 0.22, y2 = (f + 1) * hp - 0.12;
    // --- cara A
    if (en(A.cajas, f)) { // caja saliente del dormitorio: antepecho rojo y ventana corrida, marco blanco
      const cj = A.caja || {}, a = 0.42, b = Math.min(M - 0.2, 0.42 + M * (cj.fraccion ?? 0.58));
      if (cj.ventanas) { // caja de muro liso con ventanas sueltas (opción por datos)
        m.caja(a, b, y1 - 0.1, y2, sA - 1.0, sA, muro, { abajo: true });
        for (let k = 0; k < cj.ventanas; k++) { const c = a + ((b - a) * (k + 0.5)) / cj.ventanas; m.caja(c - 0.6, c + 0.6, y1 + 0.85, y2 - 0.3, sA - 1.03, sA - 1.0, C.ventana, { luz: 1 }); }
      } else {
      m.caja(a, b, y1 - 0.1, y1 + 0.8, sA - 1.0, sA, C.ladrillo, { abajo: true });
      m.caja(a + 0.05, b - 0.05, y1 + 0.8, y2 - 0.22, sA - 0.92, sA, C.ventana, { luz: 1 });
      m.caja(a, b, y2 - 0.22, y2, sA - 1.05, sA, C.blanco, { abajo: true });
      m.caja(a - 0.15, a, y1 - 0.1, y2, sA - 1.05, sA, C.blanco); m.caja(b, b + 0.15, y1 - 0.1, y2, sA - 1.05, sA, C.blanco);
      m.caja(b + 0.6, M - 0.25, y1 + 0.9, y2 - 0.35, sA - 0.03, sA, C.ventana, { luz: 1 });
      }
    } else if (en(A.pasillos, f)) { // piso de acceso: puertas y ventanas sobre el pasillo
      m.caja(0.55, 0.55 + 0.9, y1, y1 + 2.0, sA - 0.03, sA, C.madera);
      m.caja(1.7, M * 0.62, y1 + (A.baranda === 'lisa' ? 0.25 : 0.9), y2 - 0.3, sA - 0.03, sA, C.ventana, { luz: 1 });
      if (A.baranda === 'lisa') m.caja(M * 0.62 + 0.3, M - 0.3, y1 + 0.25, y2 - 0.3, sA - 0.03, sA, C.ventana, { luz: 1 });
      else m.caja(M * 0.66, M * 0.66 + 0.9, y1, y1 + 2.0, sA - 0.03, sA, C.madera);
    } else if (f === 0) { // planta baja
      if (A.suelo === 'antepecho') { m.caja(0.6, M * 0.45, y1 + 0.05, y1 + 0.85, sA - 0.04, sA, C.ladrillo); m.caja(0.6, M * 0.45, y1 + 0.85, y2 - 0.3, sA - 0.03, sA, C.ventana, { luz: 1 }); m.caja(M * 0.55, M * 0.55 + 0.9, y1, y1 + 2.0, sA - 0.03, sA, C.madera); }
      else m.caja(0.5, M - 0.2, y1 + 0.3, y2 - 0.3, sA - 0.03, sA, C.reja, { luz: 1 });
    } else m.caja(0.5, M - 0.2, y1 + 0.85, y2 - 0.2, sA - 0.03, sA, C.ventana, { luz: 1 });
    if (en(A.pasillos, f)) { // pasillo (o balcón corrido) que sobresale, con baranda
      m.caja(0, M, f * hp - 0.2, f * hp + 0.18, -W / 2, sA, C.blanco, { abajo: true });
      if (A.baranda === 'lisa') m.caja(0, M, f * hp + 0.18, f * hp + 1.0, -W / 2, -W / 2 + 0.12, C.blanco);
      else { m.caja(0, M, f * hp + 0.18, f * hp + 0.3, -W / 2, -W / 2 + 0.06, C.blanco); for (let b = 0.1; b < M; b += A.paso_reja || 0.5) m.caja(b, b + 0.04, f * hp + 0.3, f * hp + 0.95, -W / 2 + 0.02, -W / 2 + 0.06, C.reja); m.caja(0, M, f * hp + 0.95, f * hp + 1.0, -W / 2 + 0.01, -W / 2 + 0.07, C.reja); }
    }
    // --- cara B: ventanas corridas, balcones y paños de ladrillo
    const bal = en(B.balcones, f), lad = en(B.ladrillo, f), bc = B.balcon || {}, sueltas = (t0, t1, k) => { for (let i = 0; i < k; i++) { const c = t0 + ((t1 - t0) * (i + 0.5)) / k; m.caja(c - 0.6, c + 0.6, y1 + 0.85, y2 - 0.3, sB, sB + 0.03, C.ventana, { luz: 1 }); } };
    if (bal) {
      const a = 0.4, b = M * (bc.fraccion ?? 0.52), lados = bc.lados === 'losa' ? losa : C.blanco, sf = sB + B.vuelo;
      m.caja(a, b, f * hp - 0.05, f * hp + 0.18, sB, sf, lados, { abajo: true });
      if (bc.baranda === 'x') { // marco blanco con cruces, como en la foto 1 de Villa Olímpica
        m.caja(a, b, f * hp + 0.92, f * hp + 1.0, sf - 0.06, sf, C.blanco); m.caja(a, b, f * hp + 0.18, f * hp + 0.26, sf - 0.06, sf, C.blanco);
        const k = Math.max(1, Math.round((b - a) / 1.3)), d = (b - a) / k;
        for (let i = 0; i <= k; i++) m.caja(a + i * d - 0.04, a + i * d + 0.04, f * hp + 0.18, f * hp + 1.0, sf - 0.06, sf, C.blanco);
        for (let i = 0; i < k; i++) { m.barra(a + i * d, f * hp + 0.26, a + (i + 1) * d, f * hp + 0.92, sf - 0.03, 0.07, C.blanco); m.barra(a + i * d, f * hp + 0.92, a + (i + 1) * d, f * hp + 0.26, sf - 0.03, 0.07, C.blanco); }
      } else m.caja(a, b, f * hp + 0.18, f * hp + 1.0, sf - 0.1, sf, C.blanco);
      m.caja(a, a + 0.1, f * hp + 0.18, f * hp + 1.0, sB, sf, lados); m.caja(b - 0.1, b, f * hp + 0.18, f * hp + 1.0, sB, sf, lados);
      m.caja(a + 0.2, b - 0.2, y1 + 0.1, y2 - 0.25, sB, sB + 0.03, C.ventana, { luz: 1 });
      if (lad) m.caja(b + 0.1, b + 0.1 + M * 0.2, y1, y2, sB, sB + 0.04, C.ladrillo);
      if (B.ventanas) sueltas(b + 0.2, M - 0.15, Math.max(1, Math.round(B.ventanas * (M - b) / M)));
      else m.caja(b + 0.2 + M * 0.2, M - 0.15, y1 + 0.8, y2 - 0.2, sB, sB + 0.03, C.ventana, { luz: 1 });
    } else if (B.ventanas && !(f === 0 && A.suelo === 'reja')) sueltas(0.35, M - 0.1, B.ventanas);
    else {
      if (lad && f > 0) m.caja(0.35, M * 0.5, y1 + 0.05, y1 + 0.75, sB, sB + 0.04, C.ladrillo);
      m.caja(0.35, M - 0.1, y1 + 0.75, y2 - 0.15, sB, sB + 0.03, f === 0 && A.suelo === 'reja' ? C.reja : C.ventana, { luz: 1 });
    }
  }
  piezas.modulo = m.geometria();
  // --- testero: piedra con marco blanco; en los dúplex, una columna de ventanas con antepecho rojo
  const t = new Pieza();
  t.caja(-0.35, 0, 0, H, sA, sB, piedra);
  t.caja(-0.45, 0, 0, H + 0.1, sA - 0.1, sA + 0.3, C.blanco); t.caja(-0.45, 0, 0, H + 0.1, sB - 0.3, sB + 0.1, C.blanco);
  t.caja(-0.6, 0, H, H + 0.55, sA - 0.3, sB + 0.3, borde, { arriba: C.techo, abajo: true });
  for (let f = 0; f < n; f++) {
    t.caja(-0.42, 0, f * hp - 0.1, f * hp + 0.15, sA, sB, losa);
    if (T.testero?.ventanas) { const c = sB - 2.2; t.caja(-0.4, 0, f * hp + 0.3, f * hp + 1.0, c - 1.0, c + 1.0, C.ladrillo); t.caja(-0.38, 0, f * hp + 1.0, f * hp + 2.3, c - 1.0, c + 1.0, C.ventana, { luz: 1 }); }
  }
  piezas.testero = t.geometria();
  // --- escalera exterior en el cabezal, del lado A: tramos de medio piso que van y vuelven (zigzag de antepechos blancos)
  if (T.escalera) {
    const e = new Pieza(), L = T.escalera.largo, s0 = -W / 2, s1 = s0 + T.escalera.ancho, des = 1.2, med = L / 2;
    for (let k = 0; k < 2 * n; k++) {
      const ya = (k * hp) / 2, yb = ((k + 1) * hp) / 2, ida = k % 2 === 0, ta = ida ? 0.1 : med, tb = ida ? med : L - 0.1;
      const [sa, sb] = ida ? [s0 + des, s1 - des] : [s1 - des, s0 + des];
      e.rampa(ta, tb, sa, sb, ya, yb, 0.22, C.blanco);
      e.rampa(tb - 0.12, tb, sa, sb, ya + 1.0, yb + 1.0, 1.0, C.blanco); // antepecho del tramo
      const [la, lb] = ida ? [s1 - des, s1] : [s0, s0 + des]; // descanso
      e.caja(0.1, L - 0.1, yb - 0.2, yb, la, lb, C.blanco, { abajo: true });
      e.caja(0.1, L - 0.1, yb, yb + 1.0, ida ? lb - 0.12 : la, ida ? lb : la + 0.12, C.blanco);
    }
    e.caja(L - 0.22, L - 0.1, 0, H + 0.2, s0 + des, s1 - des, C.piedra); // muro que cierra el ojo de la escalera
    piezas.escalera = e.geometria();
  }
  return piezas;
}

// Torre: piedra gris café con losas blancas a cada piso, ranuras de ventanas y, en la cara A (s < 0), logias blancas.
// Piezas: 'base' (planta baja), 'piso' (uno, de 0 a hp) y 'remate' (alero blanco del techo, a la altura de n pisos).
function torre(T, C) {
  const n = T.pisos, hp = T.alto_piso, L = T.largo, W = T.ancho, l = L / 2, w = W / 2, piezas = {};
  if (T.bandas) return torreBandas(T, C);
  const p = new Pieza();
  p.caja(-l, l, 0.18, hp, -w, w, C.piedra);
  p.caja(-l - 0.06, l + 0.06, 0, 0.18, -w - 0.06, w + 0.06, C.blanco);
  for (const sg of [-1, 1]) for (const c of [-0.2, 0.2]) { // ranuras en las caras ±t
    p.caja(sg > 0 ? l : -l - 0.12, sg > 0 ? l + 0.12 : -l, 0.18, hp, c * W - 0.95, c * W + 0.95, C.blanco);
    p.caja(sg > 0 ? l : -l - 0.16, sg > 0 ? l + 0.16 : -l, 0.4, hp - 0.15, c * W - 0.75, c * W + 0.75, C.ventana, { luz: 1 });
  }
  for (const c of [-0.28, 0.0, 0.28]) p.caja(c * L - 0.7, c * L + 0.7, 0.25, hp - 0.08, w, w + 0.04, C.ventana, { luz: 1 }); // cara B
  // cara A: columna de ventanas a un lado y logias con antepecho blanco al otro
  for (const c of [-l + 1.6, -l + 3.4]) { p.caja(c - 0.1, c + 1.3, 0.2, hp, -w - 0.12, -w, C.blanco); p.caja(c + 0.05, c + 1.15, 0.6, hp - 0.2, -w - 0.16, -w, C.ventana, { luz: 1 }); }
  const a = -l * 0.3, b = l - 0.6;
  p.caja(a, b, 0.0, 0.18, -w - 1.2, -w, C.blanco, { abajo: true });
  p.caja(a, b, 0.18, 1.0, -w - 1.2, -w - 1.08, C.blanco);
  p.caja(a - 0.12, a, 0.0, hp, -w - 1.2, -w, C.blanco); p.caja(b, b + 0.12, 0.0, hp, -w - 1.2, -w, C.blanco);
  p.caja(a + 0.2, b - 0.2, 0.25, hp - 0.15, -w - 0.03, -w, C.ventana, { luz: 1 });
  piezas.piso = p.geometria();
  const ba = new Pieza();
  ba.caja(-l + 1.2, l - 1.2, 0, hp, -w + 1.2, w - 1.2, C.ventana, { luz: 1 });
  for (const i of [-1, 1]) for (const j of [-1, 1]) ba.caja(i * l - 0.6, i * l + 0.6, 0, hp, j * w - 0.6, j * w + 0.6, C.blanco);
  for (const c of [-0.33, 0, 0.33]) { ba.caja(c * L - 0.35, c * L + 0.35, 0, hp, -w - 0.0, -w + 0.7, C.blanco); ba.caja(c * L - 0.35, c * L + 0.35, 0, hp, w - 0.7, w, C.blanco); }
  piezas.base = ba.geometria();
  const r = new Pieza(), H = n * hp;
  r.caja(-l - 0.6, l + 0.6, H, H + 1.1, -w - 0.6 - 1.2, w + 0.6, C.blanco, { arriba: C.techo, abajo: true });
  r.caja(-3, 3, H + 1.1, H + 3.4, -2, 2, C.piedra, { arriba: C.techo });
  piezas.remate = r.geometria();
  return piezas;
}
// Torre de balcones corridos (opción `bandas`): en las caras largas (±s), una losa-balcón por piso con antepecho y
// ventanas corridas detrás; en las cortas (±t), columnas de ventanas. Piezas como la otra torre.
function torreBandas(T, C) {
  const n = T.pisos, hp = T.alto_piso, l = T.largo / 2, w = T.ancho / 2, v = T.bandas.vuelo ?? 1.3, piezas = {};
  const muro = C.muro || C.gris, losa = C.losa || C.blanco, borde = C.borde || C.blanco;
  const p = new Pieza();
  p.caja(-l, l, 0.18, hp, -w, w, muro);
  p.caja(-l + 0.5, l - 0.5, 0.95, hp - 0.2, -w - 0.03, w + 0.03, C.ventana, { luz: 1 });
  for (const c of T.bandas.columnas || [-0.25, 0.25]) p.caja(-l - 0.03, l + 0.03, 0.8, hp - 0.3, c * T.ancho - 0.7, c * T.ancho + 0.7, C.ventana, { luz: 1 });
  p.caja(-l - 0.05, l + 0.05, 0, 0.18, -w - 0.05, w + 0.05, losa);
  for (const sg of [-1, 1]) {
    const s0 = sg < 0 ? -w - v : w, s1 = sg < 0 ? -w : w + v, sf = sg < 0 ? s0 : s1;
    p.caja(-l, l, -0.02, 0.18, s0, s1, losa, { abajo: true });
    p.caja(-l, l, 0.18, 1.0, sg < 0 ? sf : sf - 0.1, sg < 0 ? sf + 0.1 : sf, C.blanco);
    for (const t of [-l, l - 0.12]) p.caja(t, t + 0.12, 0.18, hp, s0, s1, C.blanco);
  }
  piezas.piso = p.geometria();
  const ba = new Pieza();
  ba.caja(-l + 1.0, l - 1.0, 0, hp, -w + 1.0, w - 1.0, C.ventana, { luz: 1 });
  for (let t = -l; t <= l + 0.01; t += (2 * l) / 4) for (const j of [-1, 1]) ba.caja(t - 0.35, t + 0.35, 0, hp, j * w - 0.35, j * w + 0.35, muro);
  piezas.base = ba.geometria();
  const r = new Pieza(), H = n * hp;
  r.caja(-l - 0.3, l + 0.3, H, H + 0.9, -w - v - 0.3, w + v + 0.3, borde, { arriba: C.techo, abajo: true });
  r.caja(-3, 3, H + 0.9, H + 3.2, -2, 2, muro, { arriba: C.techo });
  piezas.remate = r.geometria();
  return piezas;
}
// Casa pareada de población: dos pisos de muro, techo bajo a dos aguas con la cumbrera paralela a la calle y hastial claro
// en las puntas de cada tira. Local de UNA casa: t de 0 a M (frente), s de -D/2 (calle) a D/2 (fondo), y desde el suelo.
// Los muros pintados llevan rojo negativo y toman el color de cada casa (iCol). Las piezas de largo 1 en s ('lado',
// 'cobertizo', 'anexo', 'crecido', 'atras') se estiran al antejardín o al fondo de cada casa; 'lejos' va de 0 a 1 en t.
const PINTA = (f = 1) => [-1, f, 0], TECHO = [-2, 1, 0];
function casa_pareada(T, C) {
  const M = T.modulo, D = T.fondo, hp = T.alto_piso, np = T.pisos ?? 2, H = np * hp, al = T.alero ?? 0.4, tp = Math.tan((T.pendiente * Math.PI) / 180);
  const par = T.pareja === 2, calle = !!T.hastial_calle || (T.punta_saliente > 0), yE = H - al * tp, yR = par ? H + M * tp : H + (D / 2) * tp, sF = -D / 2, V = T.ventana || {}, piezas = {}, nl = 1 / Math.hypot(1, tp);
  const plano = (m, s, dir, a, b, y0, y1, col, luz = 0) => m.quad([a, y0, s], [b, y0, s], [b, y1, s], [a, y1, s], [0, 0, dir], col, luz);
  const ventana = (m, s, dir, y, forma) => { // marco, vidrio y (si la ficha la vio) reja, sobre la cara s
    const [w0, h] = forma === 'vertical' ? [0.8, 1.25] : forma === 'grande' ? [1.8, 1.2] : [1.5, 1.0], w = V.ancho ?? w0; // ancho en m: opción por datos
    const nV = V.n > 1 ? V.n : 1, cs = nV > 1 ? Array.from({ length: nV }, (_, i) => M * (0.32 + (0.36 * i) / (nV - 1))) : [M * (V.centro ?? 0.5)];
    for (const c of cs) {
      plano(m, s + dir * 0.02, dir, c - w / 2 - 0.08, c + w / 2 + 0.08, y - 0.08, y + h + 0.08, C.marco || C.blanco);
      plano(m, s + dir * 0.035, dir, c - w / 2, c + w / 2, y, y + h, C.ventana, 1);
      if (V.division > 1) { // montante vertical: solo si el tipo lo pide; Puente Alto no lo trae
        for (let i = 1; i < V.division; i++) { const x = c - w / 2 + (w * i) / V.division; plano(m, s + dir * 0.045, dir, x - 0.03, x + 0.03, y, y + h, C.marco || C.blanco); }
      }
      if (V.reja && dir < 0) { m.dibujo = 1; plano(m, s + dir * 0.07, dir, c - w / 2 - 0.04, c + w / 2 + 0.04, y - 0.04, y + h + 0.04, C.reja); m.dibujo = 0; }
    }
  };
  const aguas = (m, t0, t1) => { // dos aguas de plancha ondulada
    m.dibujo = 5;
    m.quad([t0, yE, sF - al], [t1, yE, sF - al], [t1, yR, 0], [t0, yR, 0], [0, nl, -tp * nl], TECHO);
    m.quad([t1, yE, -sF + al], [t0, yE, -sF + al], [t0, yR, 0], [t1, yR, 0], [0, nl, tp * nl], TECHO);
    m.dibujo = 0;
  };
  const triangulo = (m, t, col, pat = 0) => { m.dibujo = pat; m.quad([t, H, sF], [t, H, -sF], [t, yR, 0], [t, yR, 0], [-1, 0, 0], col); m.dibujo = 0; };
  const hastialCol = { plancha: C.plancha, estuco: C.blanco, entramado: C.crema || C.blanco, pintado: PINTA(1.04) }[T.hastial] || C.blanco;
  const cuerpo = (muro, pat) => {
    const m = new Pieza(); m.dibujo = pat; m.caja(0, M, 0, H, sF, -sF, muro, { arriba: C.techo }); m.dibujo = 0;
    if (T.bajo) plano(m, sF - 0.02, -1, 0, M, 0, hp, C[T.bajo] || C.ladrillo);
    if (T.faja) plano(m, sF - 0.02, -1, 0, M, hp - 0.1, hp + 0.15, C[T.faja]);
    if (T.franja) plano(m, sF - 0.025, -1, 0, 0.28, 0, H, C[T.franja]);
    if (np > 1) ventana(m, sF, -1, hp + (V.forma === 'vertical' ? 0.75 : 0.9), V.forma); // de un piso: solo la ventana de abajo, con su marco y reja
    ventana(m, -sF, 1, (np > 1 ? hp : 0) + 0.9, 'apaisada');
    plano(m, sF - 0.02, -1, M * 0.18, M * 0.18 + 0.85, 0, 2.0, C.puerta || C.madera); // planta baja simple: casi siempre la tapa el cierre
    if (V.division > 1 || np === 1) ventana(m, sF, -1, 0.9, V.forma);
    else plano(m, sF - 0.02, -1, M * 0.55, M * 0.55 + 1.2, 0.9, 2.0, C.ventana, 1);
    return m.geometria();
  };
  piezas.cuerpo = cuerpo(PINTA(), 6);
  piezas.cuerpo_ladrillo = cuerpo(C.ladrillo, 3);
  if (T.techo_piso) {
    const f = new Pieza(); f.dibujo = 5;
    f.quad([0, hp + 0.02, sF - 0.5], [M, hp + 0.02, sF - 0.5], [M, hp + 0.22, sF + 0.05], [0, hp + 0.22, sF + 0.05], [0, 0.95, 0.3], C.cobertizo || C.techo);
    piezas.techo_piso = f.geometria();
  }
  const t = new Pieza(); aguas(t, 0, M);
  plano(t, sF - al - 0.01, -1, 0, M, yE - 0.18, yE + 0.02, C[T.tapacan] || C.blanco); plano(t, -sF + al + 0.01, 1, 0, M, yE - 0.18, yE + 0.02, C[T.tapacan] || C.blanco);
  piezas.techo = t.geometria();
  if (par) { // un hastial bajo cubre DOS casas; pendiente suave, puntas apenas quebradas, alero corto
    const W = 2 * M, tm = M, yK = yE + (yR - yE) * 0.18, tK0 = M * 0.2, tK1 = W - M * 0.2, gcol = C[T.hastial_par_color] || C.crema || C.blanco, gpat = T.hastial_par_tablas ? 2 : 0;
    const tp2 = new Pieza(); tp2.dibujo = 5;
    tp2.quad([0, yE, sF - al], [0, yE, -sF + al], [tK0, yK, -sF + al], [tK0, yK, sF - al], [-nl, nl * 0.5, 0], TECHO);
    tp2.quad([tK0, yK, sF - al], [tK0, yK, -sF + al], [tm, yR, -sF + al], [tm, yR, sF - al], [-nl, nl, 0], TECHO);
    tp2.quad([W, yE, sF - al], [W, yE, -sF + al], [tK1, yK, -sF + al], [tK1, yK, sF - al], [nl, nl * 0.5, 0], TECHO);
    tp2.quad([tK1, yK, sF - al], [tK1, yK, -sF + al], [tm, yR, -sF + al], [tm, yR, sF - al], [nl, nl, 0], TECHO);
    tp2.dibujo = 0;
    plano(tp2, sF - al - 0.01, -1, 0, W, yE - 0.08, yE + 0.02, C[T.tapacan] || C.techo_oscuro || C.techo);
    piezas.techo_par = tp2.geometria();
    const hp2 = new Pieza(); hp2.dibujo = gpat; // tablas verticales si la ficha las vio
    hp2.quad([0, H, sF - 0.01], [W, H, sF - 0.01], [tm, yR, sF - 0.01], [tm, yR, sF - 0.01], [0, 0, -1], gcol);
    hp2.quad([0, H, -sF + 0.01], [W, H, -sF + 0.01], [tm, yR, -sF + 0.01], [tm, yR, -sF + 0.01], [0, 0, 1], gcol);
    hp2.dibujo = 0;
    if (T.franja_hastial) plano(hp2, sF - 0.02, -1, 0, W, H - 0.06, H + 0.24, C[T.franja_hastial]); // franja clara entre el hastial y el muro
    piezas.hastial_par = hp2.geometria();
    const lj2 = new Pieza(); lj2.dibujo = 7; lj2.caja(0, W, 0, H, sF, -sF, PINTA(), { arriba: TECHO }); lj2.dibujo = 0;
    lj2.quad([0, yE, sF - al], [0, yE, -sF + al], [tm, yR, -sF + al], [tm, yR, sF - al], [-nl, nl, 0], TECHO);
    lj2.quad([W, yE, sF - al], [W, yE, -sF + al], [tm, yR, -sF + al], [tm, yR, sF - al], [nl, nl, 0], TECHO);
    piezas.lejos_par = lj2.geometria();
  }
  if (calle) { // un hastial por casa hacia la calle; faldones 0..M para que no se crucen con el vecino
    const tm = M / 2, yC = H + tm * tp, nlc = 1 / Math.hypot(1, tp);
    const tc = new Pieza(); tc.dibujo = 5;
    tc.quad([0, H, sF - al], [0, H, -sF + al], [tm, yC, -sF + al], [tm, yC, sF - al], [-nlc, nlc, 0], TECHO);
    tc.quad([M, H, sF - al], [M, H, -sF + al], [tm, yC, -sF + al], [tm, yC, sF - al], [nlc, nlc, 0], TECHO);
    tc.dibujo = 0;
    piezas.techo_calle = tc.geometria();
    const hc = new Pieza();
    hc.quad([0, H, sF - 0.01], [M, H, sF - 0.01], [tm, yC, sF - 0.01], [tm, yC, sF - 0.01], [0, 0, -1], PINTA(1.04));
    hc.quad([0, H, -sF + 0.01], [M, H, -sF + 0.01], [tm, yC, -sF + 0.01], [tm, yC, sF - 0.01], [0, 0, 1], PINTA(1.04));
    if (T.hastial_calle_lineas) { // maderos a la vista en el hastial de la calle: opción por datos
      const col = C[T.hastial_calle_lineas] || C.madera, z = sF - 0.03;
      const b = (ta, ya, tb, yb) => { const k = 0.05 / Math.hypot(tb - ta, yb - ya), u = (ya - yb) * k, v = (tb - ta) * k; hc.quad([ta + u, ya + v, z], [ta - u, ya - v, z], [tb - u, yb - v, z], [tb + u, yb + v, z], [0, 0, -1], col); };
      b(0, H, M, H); b(0, H, tm, yC); b(tm, yC, M, H);
      for (const f of [0.25, 0.5, 0.75]) b(f * M, H, f * M, H + (1 - Math.abs(2 * f - 1)) * (yC - H));
    }
    if (T.hastial_ventana) { // ventana en el hastial de la calle: opción por datos {ancho, alto, base: m sobre el alero}
      const o = T.hastial_ventana, a = (o.ancho ?? 1.1) / 2, y = H + (o.base ?? 0.35), h = o.alto ?? 0.95, z = sF - 0.01, m = C.marco || C.blanco;
      plano(hc, z - 0.015, -1, tm - a - 0.08, tm + a + 0.08, y - 0.08, y + h + 0.08, m);
      plano(hc, z - 0.03, -1, tm - a, tm + a, y, y + h, C.ventana, 1);
      plano(hc, z - 0.04, -1, tm - 0.03, tm + 0.03, y, y + h, m);
    }
    piezas.hastial_frente = hc.geometria();
    const lj = new Pieza(); lj.dibujo = 7; lj.caja(0, M, 0, H, sF, -sF, PINTA(), { arriba: TECHO }); lj.dibujo = 0;
    lj.quad([0, H, sF - al], [0, H, -sF + al], [tm, yC, -sF + al], [tm, yC, sF - al], [-nlc, nlc, 0], TECHO);
    lj.quad([M, H, sF - al], [M, H, -sF + al], [tm, yC, -sF + al], [tm, yC, sF - al], [nlc, nlc, 0], TECHO);
    piezas.lejos_calle = lj.geometria();
  }
  if (T.buhardilla) { // casita con ventana sobre el faldón a la calle: muros, dos aguas propias y ventana (medidas en m por datos)
    const o = T.buhardilla, bw = (o.ancho ?? 1.7) / 2, hm = o.muro ?? 0.85, hg = o.punta ?? 0.55, c = M * (o.t ?? 0.55), a = c - bw, b = c + bw, s1 = sF + (o.retiro ?? 0.5), v = 0.12;
    const y0 = H + (s1 - sF) * tp, y1 = y0 + hm, y2 = y1 + hg, sm = s1 + hm / tp, sp = Math.min(0, s1 + (hm + hg) / tp), muro = C.blanco || PINTA(1), k = hg / bw, nb = 1 / Math.hypot(1, k);
    const bu = new Pieza();
    plano(bu, s1, -1, a, b, y0 - 0.05, y1, muro);
    bu.quad([a, y1, s1], [b, y1, s1], [c, y2, s1], [c, y2, s1], [0, 0, -1], muro);
    plano(bu, s1 - 0.02, -1, c - bw * 0.68, c + bw * 0.68, y0 + 0.1, y1 + 0.02, C.marco || muro); plano(bu, s1 - 0.04, -1, c - bw * 0.58, c - 0.03, y0 + 0.17, y1 - 0.05, C.ventana, 1); plano(bu, s1 - 0.04, -1, c + 0.03, c + bw * 0.58, y0 + 0.17, y1 - 0.05, C.ventana, 1);
    for (const [x, d] of [[a, -1], [b, 1]]) {
      bu.dibujo = 0; bu.quad([x, y0, s1], [x, y1, s1], [x, y1, sm], [x, y1, sm], [d, 0, 0], muro);
      bu.dibujo = 5; const xe = x + d * v, ye = y1 - v * k; bu.quad([xe, ye, s1 - v], [c, y2 + 0.03, s1 - v], [c, y2 + 0.03, sp], [xe, ye, sm], [d * k * nb, nb, 0], TECHO);
    }
    piezas.buhardilla = bu.geometria();
  }
  // hastial de la punta de la tira (hacia -t; la otra punta va espejada) con el alero del techo
  const h = new Pieza(); triangulo(h, -0.03, hastialCol, T.hastial === 'plancha' ? 4 : 0); aguas(h, -0.3, 0);
  if (T.hastial === 'entramado') { // falso entramado café sobre fondo claro
    const b = (sa, ya, sb, yb, e = 0.12) => { const L = Math.hypot(sb - sa, yb - ya), ns = (-(yb - ya) / L) * e / 2, ny = ((sb - sa) / L) * e / 2; h.quad([-0.05, ya + ny, sa + ns], [-0.05, ya - ny, sa - ns], [-0.05, yb - ny, sb - ns], [-0.05, yb + ny, sb + ns], [-1, 0, 0], C.cafe); };
    b(sF, H + 0.06, -sF, H + 0.06); b(sF, H, 0, yR); b(-sF, H, 0, yR); b(0, H, 0, yR - 0.1); b(sF * 0.5, H, 0, (H + yR) / 2); b(-sF * 0.5, H, 0, (H + yR) / 2);
  }
  piezas.hastial = h.geometria();
  if (T.maderos_ventana) { // maderos cruzados bajo la ventana del piso alto: opción por datos {proporcion, color, forma: 'x' | 'v'}
    const o = T.maderos_ventana, m = new Pieza(), col = C[o.color] || C.madera, w = (V.ancho ?? 1.5) / 2 + 0.08, c = M * (V.centro ?? 0.5), y0 = hp + 0.12, y1 = hp + 0.8, z = sF - 0.03;
    const b = (ta, ya, tb, yb) => { const k = 0.035 / Math.hypot(tb - ta, yb - ya), u = (ya - yb) * k, v = (tb - ta) * k; m.quad([ta + u, ya + v, z], [ta - u, ya - v, z], [tb - u, yb - v, z], [tb + u, yb + v, z], [0, 0, -1], col); };
    b(c - w, y0, c + w, y0); b(c - w, y1, c + w, y1);
    for (const t of [c - w, c, c + w]) b(t, y0, t, y1);
    if (o.forma === 'x') for (const p of [c - w, c]) { b(p, y0, p + w, y1); b(p, y1, p + w, y0); }
    else { b(c - w, y0, c, y1); b(c, y1, c + w, y0); }
    piezas.maderos = m.geometria();
  }
  const techos = [].concat(T.techo_porton || []); // techo sobre el portón o el auto: opción por datos {proporcion, tipo: 'dos_aguas' | 'plano', color}, o una lista
  techos.forEach((o, i) => { // s va de -1 (cierre) a 0 (fachada); queda bajo las ventanas del piso alto
    const m = new Pieza(), col = C[o.color] || C.madera, w = Math.min(3.0, M - 0.3), a = 0.15, b = a + w, c = a + w / 2, z = -0.97;
    for (const t of [a, b - 0.08]) m.caja(t, t + 0.08, 0, 2.45, z, z + 0.02, col);
    if (o.tipo === 'dos_aguas') {
      m.dibujo = 5;
      m.quad([a - 0.1, 2.45, -0.99], [c, 3.18, -0.99], [c, 3.18, 0], [a - 0.1, 2.45, 0], [-0.6, 0.8, 0], col);
      m.quad([b + 0.1, 2.45, -0.99], [c, 3.18, -0.99], [c, 3.18, 0], [b + 0.1, 2.45, 0], [0.6, 0.8, 0], col);
      m.dibujo = 0;
      const v = (p, y, q, u) => m.quad([p, y - 0.07, z], [q, u - 0.07, z], [q, u + 0.07, z], [p, y + 0.07, z], [0, 0, -1], col); // cercha a la vista
      v(a - 0.1, 2.45, b + 0.1, 2.45); v(a - 0.1, 2.45, c, 3.18); v(c, 3.18, b + 0.1, 2.45); m.caja(c - 0.04, c + 0.04, 2.45, 3.12, z, z + 0.01, col);
    } else {
      m.dibujo = 5; m.quad([a, 2.45, -0.99], [b, 2.45, -0.99], [b, 2.85, 0], [a, 2.85, 0], [0, 1, -0.25], col); m.dibujo = 0;
      m.quad([a, 2.27, -0.99], [b, 2.27, -0.99], [b, 2.47, -0.99], [a, 2.47, -0.99], [0, 0, -1], col);
    }
    piezas['porton_' + i] = m.geometria();
  });
  // cierres de unos 2 m en el borde del antejardín, de 0 a M en t sobre s = 0
  const hc = T.alto_cierre || 2.0;
  const cierre = (tipo) => {
    const m = new Pieza(), q = (y0, y1, col, pat) => { m.dibujo = pat; plano(m, 0, -1, 0, M, y0, y1, col); m.dibujo = 0; };
    if (tipo === 'tablas') q(0, hc, C.madera, 2);
    else if (tipo === 'pandereta') q(0, hc, C.pandereta || C.gris, 0);
    else {
      if (tipo === 'mixto') { q(0, 1.25, C.madera, 2); q(1.25, hc, C.reja, 1); } else if (tipo === 'zocalo') { q(0, 0.45, C.ladrillo, 3); q(0.45, hc, C.reja, 1); } else q(0, hc, C.reja, 1);
      q(hc - 0.07, hc, C.reja, 0); q(0.02, 0.1, C.reja, 0);
    }
    m.caja(-0.06, 0.06, 0, hc + 0.06, -0.06, 0.06, tipo === 'tablas' ? C.madera : tipo === 'pandereta' ? C.pandereta || C.gris : C.reja);
    return m.geometria();
  };
  if (T.cierre !== 'ninguno') for (const k of Object.keys(T.cierre || { barrotes: 1 })) piezas['cierre_' + k] = cierre(k);
  const lado = new Pieza(); lado.dibujo = 1; lado.quad([0, 0, -1], [0, 0, 0], [0, hc - 0.1, 0], [0, hc - 0.1, -1], [1, 0, 0], C.reja); piezas.lado = lado.geometria();
  const cob = new Pieza(); cob.dibujo = 5; cob.quad([0, 2.25, -1], [M, 2.25, -1], [M, 2.6, 0], [0, 2.6, 0], [0, 1, 0.3], C.cobertizo || C.techo); piezas.cobertizo = cob.geometria();
  const an = new Pieza(); an.caja(0.2, M - 0.2, 0, 2.5, -1, 0, PINTA(0.94), { arriba: C.techo }); plano(an, -1.01, -1, M * 0.3, M * 0.3 + 1.4, 0.9, 2.0, C.ventana, 1); piezas.anexo = an.geometria();
  const cr = new Pieza(); cr.caja(0, M, hp - 0.1, H - 0.05, -1, 0, PINTA(0.97), { arriba: C.techo, abajo: true }); plano(cr, -1.01, -1, M * 0.5 - 0.75, M * 0.5 + 0.75, hp + 0.8, hp + 1.8, C.ventana, 1); piezas.crecido = cr.geometria();
  // ampliación al costado (t de 0 a 1), de un piso con techo plano; y el cierre que dobla por el costado (s de 0 a 1)
  const la = new Pieza(); la.dibujo = 6; la.caja(0, 1, 0, 2.6, sF + 0.3, -sF, PINTA(0.95), { arriba: C.techo }); la.dibujo = 0; piezas.lateral = la.geometria();
  for (const [k, pat, col] of [['esquina_reja', 1, C.reja], ['esquina_pandereta', 0, C.pandereta || C.gris]]) {
    const e = new Pieza(); e.dibujo = pat; e.quad([0, 0, 0], [0, 0, 1], [0, hc, 1], [0, hc, 0], [1, 0, 0], col); e.dibujo = 0;
    if (pat) e.quad([0, hc - 0.07, 0], [0, hc - 0.07, 1], [0, hc, 1], [0, hc, 0], [1, 0, 0], col);
    piezas[k] = e.geometria();
  }
  const at = new Pieza(); at.caja(0.05, M - 0.05, 0, 2.5, 0, 1, PINTA(0.88), { arriba: C.techo }); piezas.atras = at.geometria();
  // lejos: cada casa (t de 0 a 1) con su color y su techo; por tira, los dos hastiales y el cierre
  const lj = new Pieza(); lj.dibujo = 7; lj.caja(0, 1, 0, H, sF, -sF, PINTA(), { arriba: TECHO }); lj.dibujo = 0;
  lj.quad([0, yE, sF - al], [1, yE, sF - al], [1, yR, 0], [0, yR, 0], [0, nl, -tp * nl], TECHO); lj.quad([1, yE, -sF + al], [0, yE, -sF + al], [0, yR, 0], [1, yR, 0], [0, nl, tp * nl], TECHO);
  piezas.lejos = lj.geometria();
  const lh = new Pieza(); triangulo(lh, -0.01, hastialCol); triangulo(lh, 1.01, hastialCol); piezas.lejos_hastial = lh.geometria();
  const lc = new Pieza(); plano(lc, 0, -1, 0, 1, 0, hc, C.cierre_lejos || C.madera); piezas.lejos_cierre = lc.geometria();
  return piezas;
}
const FAMILIAS = { block, torre };

// Edificio con ficha (data/conjuntos/*.json con `fichas`): uno por uno, con su contorno real (OSM) extruido y la fachada
// armada por datos: zócalo, losas, ventanas por módulo (sueltas, corridas o ciega con columna), balcones (salientes,
// logias o corridos), franjas verticales de otro material, parapeto y cuerpos sobre el techo (sala de máquinas, aguja).
// Cada lado toma la `fachada` general y encima las reglas de `lados` que le calzan por rumbo (grados desde el norte de su
// normal hacia afuera), por largo o por número. Coordenadas: relativas al ancla del grupo (ax, az).
const enPoligono = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
const aBorde = (x, z, P) => { let m = Infinity; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, az] = P[j], dx = P[i][0] - ax, dz = P[i][1] - az, L2 = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); m = Math.min(m, Math.hypot(x - ax - k * dx, z - az - k * dz)); } return m; };
const FICHA_CERCA = 1200; // m: más allá, una ventana mide menos de un píxel
function* ficha(F, C, ax, az, y0) { // cede después de cada lado
  const g = new Pieza(), P = F.contorno.map(([x, z]) => [x - ax, z - az]), N = P.length, hp = F.alto_piso, n = F.pisos, H = n * hp;
  g.marcas = []; // dónde empieza cada lado, para sacar su versión de lejos
  g.altura = []; // balcones y ventanas de cada lado [t0, t1, y0, y1, sale, baranda, piso], para altura_viva.js
  const col = (k, d) => (k == null ? d : Array.isArray(k) ? k : C[k] || d), muro = col(F.muro), vid = col(F.ventana || 'ventana'), losa = F.losa ? col(F.losa) : null;
  const Z = F.zocalo || {}, hz = Z.alto ?? 0, rem = F.remate || {}, hpar = rem.parapeto ?? 0.9;
  let A2 = 0; for (let i = 0; i < N; i++) { const [x1, z1] = P[i], [x2, z2] = P[(i + 1) % N]; A2 += x1 * z2 - x2 * z1; }
  const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  for (let i = 0; i < N; i++) {
    const A = P[i], B = P[(i + 1) % N], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.05) continue;
    const d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], nn = A2 > 0 ? [d[1], -d[0]] : [-d[1], d[0]], rumbo = ((Math.atan2(nn[0], -nn[1]) * 180) / Math.PI + 360) % 360;
    const R = { ...F.fachada }; // reglas del lado
    g.marcas.push([i, g.luz.n, L, nn]);
    for (const r of F.lados || []) {
      const dif = r.hacia == null ? 0 : Math.min(...[].concat(r.hacia).map((h) => Math.abs(((rumbo - h + 540) % 360) - 180)));
      if (dif <= (r.tol ?? 45) && L >= (r.min ?? 0) && L <= (r.max ?? 1e9) && (!r.lados || r.lados.includes(i))) Object.assign(R, r);
    }
    const pt = (t, y, o) => [A[0] + d[0] * t + nn[0] * o, y0 + y, A[1] + d[1] * t + nn[1] * o], N3 = [nn[0], 0, nn[1]];
    const q = (t0, t1, ya, yb, o, c, luz = 0) => { if (t1 > t0 && yb > ya) g.quad(pt(t0, ya, o), pt(t1, ya, o), pt(t1, yb, o), pt(t0, yb, o), N3, c, luz); };
    const caja = (t0, t1, ya, yb, o0, o1, c) => {
      q(t0, t1, ya, yb, o1, c);
      g.quad(pt(t0, yb, o0), pt(t1, yb, o0), pt(t1, yb, o1), pt(t0, yb, o1), [0, 1, 0], c); g.quad(pt(t0, ya, o1), pt(t1, ya, o1), pt(t1, ya, o0), pt(t0, ya, o0), [0, -1, 0], c);
      g.quad(pt(t0, ya, o0), pt(t0, ya, o1), pt(t0, yb, o1), pt(t0, yb, o0), [-d[0], 0, -d[1]], c); g.quad(pt(t1, ya, o1), pt(t1, ya, o0), pt(t1, yb, o0), pt(t1, yb, o1), [d[0], 0, d[1]], c);
    };
    const mur = col(R.muro, muro), zc = { ...Z, ...(R.zocalo || {}) }, hzi = zc.alto ?? hz;
    g.marcas[g.marcas.length - 1].push(hzi, R.min_ventanas);
    const vanos = [], vano = (...v) => vanos.push(v); g.altura.push({ ax: A[0] + ax, az: A[1] + az, bx: B[0] + ax, bz: B[1] + az, nx: nn[0], nz: nn[1], vanos });
    q(0, L, hzi, H, 0, mur, R.luz_muro || 0); // muro
    for (const [f0, f1, c] of R.franjas || []) q(f0 * L, f1 * L, hzi, H + hpar, 0.12, col(c)); // franjas verticales hasta el parapeto (separadas del muro: la profundidad por vértice no distingue 2 cm a 50 m)
    for (const [f0, f1, c] of R.panos || []) q(f0 * L, f1 * L, hzi, H, 0.01, col(c)); // paños de otro color, con sus ventanas encima
    if (F.bandas) for (let y = F.bandas.desde ?? 0.5; y < H; y += 2 * F.bandas.alto) q(0, L, y, Math.min(H, y + F.bandas.alto), 0.04, col(F.bandas.color)); // hiladas de otro color
    const enFranja = (t) => (R.franjas || []).some(([f0, f1]) => t > f0 * L - 0.2 && t < f1 * L + 0.2);
    // zócalo: muro, vitrinas o cortinas por módulo, pilastras y marquesina
    const ro = -(zc.retiro || 0) - (zc.hundido || 0); // hundido: deja delante los letreros que ya existían // planta baja retirada bajo el volumen, con pilares a plomo
    if (hzi > 0) {
      q(0, L, 0, hzi, 0.01 + ro, col(zc.color, mur), zc.luz || 0);
      if (!zc.retiro && zc.hundido) g.quad(pt(0, hzi, ro), pt(L, hzi, ro), pt(L, hzi, 0), pt(0, hzi, 0), [0, -1, 0], col(zc.color, mur));
      if (zc.retiro) { g.quad(pt(0, hzi, ro), pt(L, hzi, ro), pt(L, hzi, 0), pt(0, hzi, 0), [0, -1, 0], col(zc.cielo, mur)); for (let t = 0; t <= L + 0.01; t += L / Math.max(1, Math.round(L / (zc.paso_pilar || 6)))) caja(Math.max(0, t - 0.3), Math.min(L, t + 0.3), 0, hzi, -0.6, zc.pilar_frente ?? 0, col(zc.pilar, mur)); }
      const Mz = zc.modulo || 4.5, kz = Math.max(1, Math.round(L / Mz)), mz = L / kz;
      if (L > 2.5 && zc.tipo !== 'muro') for (let k = 0; k < kz; k++) {
        const a = k * mz + (zc.margen ?? 0.35), b = (k + 1) * mz - (zc.margen ?? 0.35), tipo = zc.tipo === 'mixto' ? (hash(F.numero, k) < 0.5 ? 'vitrina' : 'cortina') : zc.tipo;
        q(a, b, zc.vidrio_desde ?? 0.15, (zc.vidrio_hasta == null ? Math.min(hzi - 0.5, 3.2) : Math.min(hzi - 0.3, zc.vidrio_hasta)), 0.04 + ro, tipo === 'cortina' ? col(zc.cortina, [0.25, 0.25, 0.24]) : col(zc.vidrio, vid), tipo === 'cortina' ? 0 : 1);
        if (zc.pilastras) caja(Math.max(0, k * mz - 0.25), k * mz + 0.25, 0, hzi, ro, ro + (zc.vuelo_pilastra ?? 0.3), col(zc.pilastras));
        if (hzi > 4.5 && !zc.filas) q(a, b, hp + 0.9, hzi - 0.4, 0.04 + ro, vid, 1); // segundo piso del zócalo
      }
      if (zc.borde && L > 2 * zc.borde) { const b = zc.borde; caja(0, b, 0, hzi, 0, 0.2, col(zc.color, mur)); caja(L - b, L, 0, hzi, 0, 0.2, col(zc.color, mur)); }
      if (zc.filas && L > 2.5) for (let f = 1; f < zc.filas; f++) { const y = 0.15 + (Math.min(hzi - 0.3, zc.vidrio_hasta ?? 3.2) - 0.15) * f / zc.filas; q(0, L, y - 0.04, y + 0.04, (zc.vuelo_fila ?? 0.10) + ro, col(zc.perfil, mur)); }
      if (zc.marquesina && L > 2.5) caja(0, L, zc.marquesina_y ?? hzi - 0.45, (zc.marquesina_y ?? hzi - 0.45) + 0.35, 0, zc.marquesina, col(zc.marquesina_color, [0.2, 0.2, 0.2]));
      if (zc.rejilla && zc.marquesina && L > 2.5) for (let t = 0; t <= L; t += zc.rejilla) caja(t, Math.min(L, t + 0.035), hzi - 0.08, hzi - 0.04, 0, zc.marquesina, col(zc.rejilla_color, mur));
    }
    // Soportes inclinados: solo en las caras de las fichas que lo pidan.
    if (R.pilares_inclinados && hzi > 0) {
      const pp = R.pilares_inclinados, count = pp.cantidad || 1, w = pp.ancho || 0.5, o = pp.vuelo || 0.2, c = col(pp.color, mur);
      for (let k = 0; k < count; k++) {
        const t0 = (k + 0.5) * L / count, t1 = Math.max(w / 2, Math.min(L - w / 2, t0 + (pp.desplazamiento || 0)));
        const A = pt(t0 - w / 2, 0, o), B = pt(t0 + w / 2, 0, o), C = pt(t1 + w / 2, hzi, o), D = pt(t1 - w / 2, hzi, o);
        g.quad(A, B, C, D, N3, c); g.quad(pt(t0 - w / 2, 0, 0), A, D, pt(t1 - w / 2, hzi, 0), [-d[0], 0, -d[1]], c);
        g.quad(B, pt(t0 + w / 2, 0, 0), pt(t1 + w / 2, hzi, 0), C, [d[0], 0, d[1]], c);
        g.quad(pt(t0 + w / 2, 0, 0), pt(t0 - w / 2, 0, 0), pt(t1 - w / 2, hzi, 0), pt(t1 + w / 2, hzi, 0), [-nn[0], 0, -nn[1]], c);
        g.quad(pt(t1 - w / 2, hzi, 0), D, C, pt(t1 + w / 2, hzi, 0), [0, 1, 0], c);
        g.quad(pt(t0 + w / 2, 0, 0), B, A, pt(t0 - w / 2, 0, 0), [0, -1, 0], c);
      }
    }
    if (R.pilares) { const pp = R.pilares, k2 = Math.max(1, Math.round(L / pp.paso)), st = L / k2; for (let k = 0; k <= k2; k++) { const t = k * st; if ((pp.fuera || []).some(([a, b]) => t > a * L && t < b * L)) continue; caja(Math.max(0, t - pp.ancho / 2), Math.min(L, t + pp.ancho / 2), pp.desde ?? hzi, H + hpar + (pp.sobre || 0), 0, pp.vuelo, col(pp.color, mur)); } } // costillas o pilastras
    for (const [fa, fb, c] of R.fajas || []) q(0, L, fa, fb, R.vuelo_faja ?? 0.12, col(c)); // fajas horizontales (letrero sin texto)
    // cornisas que sobresalen (con canes debajo si se piden) y vanos puestos a mano, en metros desde el inicio del lado
    for (const k of R.cornisas || []) {
      const v = k.vuelo ?? 0.5, e = k.extremo ?? v * 0.41, cc = col(k.color, mur);
      for (const [a, b] of k.tramos || [[-e, L + e]]) {
        caja(a, b, k.y, k.y + k.alto, 0, v, cc);
        if (k.canes) { const nc = Math.max(1, Math.round((b - a) / k.canes)); for (let j = 0; j < nc; j++) { const t = a + ((j + 0.5) * (b - a)) / nc; caja(t - 0.18, t + 0.18, k.y - 0.4, k.y, 0, v * 0.8, cc); } }
      }
    }
    for (const k of R.vanos || []) {
      const nv = Math.max(1, Math.round(L / (k.paso || L))), en = k.en || Array.from({ length: nv }, (_, j) => ((j + 0.5) * L) / nv), w = k.ancho / 2, o = k.sale ?? 0.05, cv = col(k.color, vid), ce = col(k.detalle, mur);
      for (const t of en) for (const [ya, yb] of k.y) {
        q(t - w, t + w, ya, yb, o, cv, k.luz || 0);
        if (k.fronton) { const h = k.fronton; caja(t - w - 0.25, t + w + 0.25, yb + 0.05, yb + 0.17, 0, 0.3, ce); g.quad(pt(t - w - 0.25, yb + 0.17, 0.3), pt(t + w + 0.25, yb + 0.17, 0.3), pt(t, yb + 0.17 + h, 0.3), pt(t, yb + 0.17 + h, 0.3), N3, ce); }
        if (k.baranda) { const h = k.baranda, cb = col(k.baranda_color, ce), x = 0.05; for (const y of [ya, ya + h]) q(t - w - 0.1, t + w + 0.1, y, y + 0.07, 0.3, cb); g.quad(pt(t - w, ya, 0.3), pt(t - w + 2 * x, ya, 0.3), pt(t + w, ya + h, 0.3), pt(t + w - 2 * x, ya + h, 0.3), N3, cb); g.quad(pt(t + w - 2 * x, ya, 0.3), pt(t + w, ya, 0.3), pt(t - w + 2 * x, ya + h, 0.3), pt(t - w, ya + h, 0.3), N3, cb); }
      }
    }
    // losas
    const f1 = Math.max(1, Math.round(hzi / hp));
    const lo = R.losa === undefined ? losa : R.losa ? col(R.losa) : null;
    if (lo) for (let f = f1; f <= n; f++) q(0, L, f * hp - 0.1, f * hp + 0.18, R.franjas ? 0.14 : 0.03, lo); // sobre las franjas, si las hay: ventanas por piso
    // ventanas y balcones por piso y módulo
    const M = R.modulo || 3, K = Math.max(1, Math.round(L / M)), m = L / K, bal = R.balcon, mez = (R.mezcla || []).map((c) => col(c));
    const conBalcon = (k) => {
      if (!bal) return false; const w = bal.n || 1, c0 = Math.floor((K - w) / 2);
      return bal.donde === 'centro' ? k >= c0 && k < c0 + w : bal.donde === 'izq' ? k < w : bal.donde === 'der' ? k >= K - w : bal.donde === 'extremos' ? k < w || k >= K - w : bal.grupo ? (k - (bal.desfase || 0) + bal.cada) % bal.cada < bal.grupo : k % (bal.cada || 1) === (bal.desfase || 0);
    };
    if (L < (R.min_ventanas ?? 2.4)) continue;
    for (let f = f1; f < n; f++) {
      const y = f * hp, ya = y + (R.antepecho ?? 0.9), yb = y + hp - (R.dintel ?? 0.35);
      if (R.tipo === 'ciega') { if (R.columna) q(L / 2 - R.columna / 2, L / 2 + R.columna / 2, ya, yb, 0.03, vid, 1); continue; }
      if (bal && bal.tipo === 'corrido') { // losa-balcón por todo el lado, antepecho y ventanal corrido detrás
        const v = f < (bal.vuelo_desde ?? 0) ? 0.05 : bal.vuelo ?? 1.2; caja(0, L, y - 0.05, y + 0.15, 0, v, col(bal.losa, losa || mur));
        const pp = bal.por_piso?.[f], cb = col(bal.baranda, losa || mur); // por_piso: antepecho de un piso (color) o 'reja' de barrotes
        if (pp === 'reja') { q(0, L, y + 0.95, y + 1.03, v, cb); for (let t = 0; t < L; t += 0.3) q(t, Math.min(L, t + 0.05), y + 0.15, y + 0.95, v, cb); }
        else q(0, L, y + 0.15, y + 1.0, v, pp ? col(pp) : cb);
        q(0.2, L - 0.2, y + 0.2, y + hp - 0.3, R.dist_vidrio ?? 0.03, vid, 1);
        for (let k = 0; k < K; k++) vano(k * m + 0.15, (k + 1) * m - 0.15, y + 0.15, y + hp - 0.3, v, 0.85, f);
        if (bal.toldos) for (let k = 0; k < K; k++) if (hash(F.numero * 64 + i, f * 131 + k) < bal.toldos) q(k * m + 0.1, (k + 1) * m - 0.1, y + hp - 1.1, y + hp - 0.2, v * 0.6, col(bal.toldo, [0.4, 0.3, 0.2])); // toldos o cortinas de terraza
        continue;
      }
      for (let k = 0; k < K; k++) {
        const t0 = k * m, t1 = t0 + m, c = (t0 + t1) / 2; if (enFranja(c)) continue;
        if (conBalcon(k) && f >= (bal.desde ?? 1)) {
          const junto = bal.tipo === 'vidriado' ? 0 : 0.15; // unido: módulos vecinos forman un solo balcón, salvo en los `cortes`
          const sigue = (j) => bal.unido && j > 0 && j < K && conBalcon(j - 1) && conBalcon(j) && !(bal.cortes || []).includes(j);
          const a = t0 + (sigue(k) ? 0 : junto), b = t1 - (sigue(k + 1) ? 0 : junto);
          if (bal.tipo !== 'vidriado') vano(a, b, y + 0.15, y + hp - 0.15, bal.tipo === 'logia' ? 0.045 : bal.vuelo ?? 1.2, 0.85, f);
          if (bal.tipo === 'logia') { q(a, b, y + 0.1, y + hp - 0.15, 0.025, col(bal.fondo, [0.08, 0.08, 0.08])); q(a + 0.3, b - 0.3, y + 1.0, y + hp - 0.3, 0.03, vid, 1); q(a, b, y + 0.1, y + 1.0, 0.045, col(bal.baranda, losa || mur)); }
          else if (bal.tipo === 'vidriado') {
            const v = bal.vuelo ?? 1.0, marco = col(bal.baranda, losa || mur);
            caja(a, b, y - 0.05, y + 0.15, 0, v, col(bal.losa, losa || mur));
            q(a, b, y + 0.2, y + hp - 0.2, v, vid, 1);
            for (const t of [a, (a + b) / 2, b - 0.08]) caja(t, Math.min(b, t + 0.08), y + 0.15, y + hp - 0.15, v, v + 0.08, marco);
            caja(a, b, y + 0.98, y + 1.05, v, v + 0.05, marco);
            if (k === 0 || !conBalcon(k - 1)) caja(a, a + 0.08, y + 0.15, y + hp - 0.05, 0, v, marco);
            if (k === K - 1 || !conBalcon(k + 1)) caja(b - 0.08, b, y + 0.15, y + hp - 0.05, 0, v, marco);
            if (f === n - 1) caja(a, b, y + hp - 0.15, y + hp - 0.05, 0, v + 0.08, marco);
            caja(a, b, y + hp - 0.23, y + hp - 0.15, v, v + 0.08, marco);
          }
          else { const v = bal.vuelo ?? 1.2; caja(a, b, y - 0.05, y + 0.15, 0, v, col(bal.losa, losa || mur)); q(a, b, y + 0.15, y + 1.0, v, col(bal.baranda, losa || mur)); q(a + 0.2, b - 0.2, y + 0.2, y + hp - 0.3, 0.03, vid, 1); }
          continue;
        }
        { const w = R.tipo === 'corrida' ? m - 0.16 : m * (R.ancho ?? 0.5); vano(c - w / 2, c + w / 2, ya, yb, 0.03, 0, f); }
        if (R.tipo === 'corrida') q(t0 + 0.08, t1 - 0.08, ya, yb, R.dist_vidrio ?? 0.03, mez.length ? mez[Math.floor(hash(F.numero * 64 + i, f * 97 + k) * mez.length)] : vid, 1);
        else { const w = m * (R.ancho ?? 0.5), vp = (R.vidrio_pisos || []).find(([a, b]) => f >= a && f <= b); q(c - w / 2, c + w / 2, ya, yb, 0.03, vp ? col(vp[2]) : vid, 1); if (R.marco) caja(c - w / 2 - 0.08, c + w / 2 + 0.08, ya - 0.12, ya, 0, 0.1, col(R.marco)); }
      }
    }
    // parapeto (o baranda) con su canto
    q(0, L, H, H + hpar, 0, col(rem.color, mur)); g.quad(pt(0, H + hpar, 0), pt(L, H + hpar, 0), pt(L, H + hpar, -0.25), pt(0, H + hpar, -0.25), [0, 1, 0], col(rem.color, mur));
    yield;
  }
  g.marcas.push([-1, g.luz.n]);
  // techo plano
  const tri = THREE.ShapeUtils.triangulateShape(P.map(([x, z]) => new THREE.Vector2(x, z)), []), tc = col(rem.techo || 'techo');
  for (const [a, b, c] of tri) { const v = [a, b, c].map((k) => [P[k][0], y0 + H + 0.05, P[k][1]]); g.quad(v[0], v[1], v[2], v[2], [0, 1, 0], tc); }
  // Techo a dos aguas sobre un rectángulo (cumbrera a lo largo), con sus hastiales y las mismas hiladas.
  const plano = (cx, cz, b) => { const r = (b * Math.PI) / 180, nx = Math.sin(r), nz = -Math.cos(r); return (u, y, o = 0.05) => [cx - ax - nz * u + nx * o, y0 + y, cz - az + nx * u + nz * o]; }; // en un plano vertical que mira al rumbo b
  const disco = (W, u, y, r, c, luz = 0, k = 16) => { for (let i = 0; i < k; i++) { const a0 = (i / k) * 2 * Math.PI, a1 = ((i + 1) / k) * 2 * Math.PI; g.quad(W(u, y), W(u + r * Math.cos(a0), y + r * Math.sin(a0)), W(u + r * Math.cos(a1), y + r * Math.sin(a1)), W(u + r * Math.cos(a1), y + r * Math.sin(a1)), [0, 0, 1], c, luz); } };
  const T2 = F.dos_aguas;
  if (T2) {
    const r = (T2.rumbo * Math.PI) / 180, ux = Math.sin(r), uz = -Math.cos(r), l = T2.largo / 2, w = T2.ancho / 2, x = T2.c[0] - ax, z = T2.c[1] - az, cc = col(T2.color, muro), tt = col(T2.techo || rem.techo || 'techo');
    const V = (t, s, y) => [x + ux * t - uz * s, y0 + y, z + uz * t + ux * s], h2 = H + T2.alto;
    g.quad(V(-l, -w, H), V(l, -w, H), V(l, 0, h2), V(-l, 0, h2), [0, 1, 0], tt); g.quad(V(l, w, H), V(-l, w, H), V(-l, 0, h2), V(l, 0, h2), [0, 1, 0], tt);
    for (const t of [-l, l]) {
      g.quad(V(t, -w, H), V(t, w, H), V(t, 0, h2), V(t, 0, h2), [ux, 0, uz], cc);
      if (F.bandas) for (let y = H + (F.bandas.alto * 2 - ((H - (F.bandas.desde ?? 0.5)) % (2 * F.bandas.alto))) % (2 * F.bandas.alto); y < h2; y += 2 * F.bandas.alto) {
        const y2 = Math.min(h2, y + F.bandas.alto), wa = w * (1 - (y - H) / T2.alto), wb = w * (1 - (y2 - H) / T2.alto), o = Math.sign(t) * 0.015;
        g.quad(V(t + o, -wa, y), V(t + o, wa, y), V(t + o, wb, y2), V(t + o, -wb, y2), [ux, 0, uz], col(F.bandas.color));
      }
    }
  }
  // Adornos en un plano de fachada: discos (rosetón, reloj) y arcos (portal).
  for (const a of F.adornos || []) {
    const W = plano(a.p[0], a.p[1], a.rumbo), c = col(a.color, [0.05, 0.05, 0.05]);
    if (a.tipo === 'disco') { disco(W, 0, a.y, a.r, c, a.luz || 0); if (a.aro) disco((u, y) => W(u, y, 0.04), 0, a.y, a.r + a.aro, col(a.aro_color, muro)); }
    else if (a.tipo === 'rect') { const hw = a.ancho / 2; g.quad(W(-hw, a.y), W(hw, a.y), W(hw, a.y + a.alto), W(-hw, a.y + a.alto), [0, 0, 1], c, a.luz || 0); }
    else { const hw = a.ancho / 2, yr = a.y + a.alto - hw; g.quad(W(-hw, a.y), W(hw, a.y), W(hw, yr), W(-hw, yr), [0, 0, 1], c, a.luz || 0); disco((u, y) => W(u, y), 0, yr, hw, c, a.luz || 0, 12); }
  }
  // cuerpos: cajas (con punta opcional) apoyadas desde y0 (m sobre el suelo; por defecto el techo)
  for (const c of F.cuerpos || []) {
    const r = ((c.rumbo ?? 0) * Math.PI) / 180, ux = Math.sin(r), uz = -Math.cos(r), l = c.largo / 2, w = c.ancho / 2, x = c.c[0] - ax, z = c.c[1] - az, ya = c.y0 ?? H, yb = H + c.alto, cc = col(c.color, muro);
    const V = (t, s, y) => [x + ux * t - uz * s, y0 + y, z + uz * t + ux * s], cara = (p, q2, nrm) => g.quad(V(...p, ya), V(...q2, ya), V(...q2, yb), V(...p, yb), nrm, cc);
    cara([-l, -w], [l, -w], [uz, 0, -ux]); cara([l, -w], [l, w], [ux, 0, uz]); cara([l, w], [-l, w], [-uz, 0, ux]); cara([-l, w], [-l, -w], [-ux, 0, -uz]);
    if (c.ventanas_corridas) for (let y = ya; y < yb - 0.1; y += hp) for (const side of [-w - 0.10, w + 0.10])
      g.quad(V(-l + 0.4, side, y + 0.9), V(l - 0.4, side, y + 0.9), V(l - 0.4, side, Math.min(yb - 0.3, y + hp - 0.5)), V(-l + 0.4, side, Math.min(yb - 0.3, y + hp - 0.5)), [uz, 0, -ux], vid, 1);
    if (c.columna) for (let f = Math.ceil(ya / hp); f < n + c.alto / hp - 0.5; f++) { const yv = f * hp; g.quad(V(-c.columna / 2, -w - 0.03, yv + 0.8), V(c.columna / 2, -w - 0.03, yv + 0.8), V(c.columna / 2, -w - 0.03, yv + hp - 0.4), V(-c.columna / 2, -w - 0.03, yv + hp - 0.4), [uz, 0, -ux], vid, 1); }
    const caras = [[-l, -w, l, -w], [l, -w, l, w], [l, w, -l, w], [-l, w, -l, -w]].map(([t0, s0, t1, s1]) => { const tm = (t0 + t1) / 2, sm = (s0 + s1) / 2, k = Math.hypot(tm, sm) || 1; return [t0, s0, t1, s1, tm / k, sm / k]; });
    const enCara = ([t0, s0, t1, s1, nt2, ns2], f, y, o) => { const t = t0 + (t1 - t0) * f + nt2 * o, s = s0 + (s1 - s0) * f + ns2 * o; return V(t, s, y); };
    for (const K of caras) {
      const Lc = Math.hypot(K[2] - K[0], K[3] - K[1]);
      if (c.bandas) for (let y = Math.max(ya, c.bandas.desde ?? 0.5); y < yb; y += 2 * c.bandas.alto) g.quad(enCara(K, 0, y, 0.015), enCara(K, 1, y, 0.015), enCara(K, 1, Math.min(yb, y + c.bandas.alto), 0.015), enCara(K, 0, Math.min(yb, y + c.bandas.alto), 0.015), [0, 0, 1], col(c.bandas.color));
      for (const hq of c.huecos || []) for (let k = 0; k < hq.n; k++) { // vanos en arco del campanario
        const fc = (k + 0.5) / hq.n, hw = hq.ancho / 2 / Lc, yr = hq.y + hq.alto - hq.ancho / 2;
        g.quad(enCara(K, fc - hw, hq.y, 0.03), enCara(K, fc + hw, hq.y, 0.03), enCara(K, fc + hw, yr, 0.03), enCara(K, fc - hw, yr, 0.03), [0, 0, 1], col(hq.color, [0.04, 0.04, 0.04]));
        for (let i = 0; i < 8; i++) { const a0 = (i / 8) * Math.PI, a1 = ((i + 1) / 8) * Math.PI, R2 = hq.ancho / 2; g.quad(enCara(K, fc, yr, 0.03), enCara(K, fc + (R2 * Math.cos(a0)) / Lc, yr + R2 * Math.sin(a0), 0.03), enCara(K, fc + (R2 * Math.cos(a1)) / Lc, yr + R2 * Math.sin(a1), 0.03), enCara(K, fc + (R2 * Math.cos(a1)) / Lc, yr + R2 * Math.sin(a1), 0.03), [0, 0, 1], col(hq.color, [0.04, 0.04, 0.04])); }
      }
      if (c.reloj) for (let i = 0; i < 16; i++) { const a0 = (i / 16) * 2 * Math.PI, a1 = ((i + 1) / 16) * 2 * Math.PI, R2 = c.reloj.r; g.quad(enCara(K, 0.5, c.reloj.y, 0.04), enCara(K, 0.5 + (R2 * Math.cos(a0)) / Lc, c.reloj.y + R2 * Math.sin(a0), 0.04), enCara(K, 0.5 + (R2 * Math.cos(a1)) / Lc, c.reloj.y + R2 * Math.sin(a1), 0.04), enCara(K, 0.5 + (R2 * Math.cos(a1)) / Lc, c.reloj.y + R2 * Math.sin(a1), 0.04), [0, 0, 1], col(c.reloj.color, [0.85, 0.85, 0.8])); }
      if (c.cornisa) g.quad(enCara(K, -0.04, yb - c.cornisa, 0.25), enCara(K, 1.04, yb - c.cornisa, 0.25), enCara(K, 1.04, yb, 0.25), enCara(K, -0.04, yb, 0.25), [0, 0, 1], col(c.cornisa_color, cc));
    }
    if (c.cruz) { const yc = yb + (c.punta || c.hastial || 0), e = 0.12, tc2 = c.cruz_t || 0; for (const [t0, t1, ya2, yb2] of [[-e, e, yc, yc + c.cruz], [-c.cruz * 0.3, c.cruz * 0.3, yc + c.cruz * 0.6, yc + c.cruz * 0.6 + 2 * e]]) { g.quad(V(tc2 + t0, 0, ya2), V(tc2 + t1, 0, ya2), V(tc2 + t1, 0, yb2), V(tc2 + t0, 0, yb2), [uz, 0, -ux], col('cruz', [0.1, 0.1, 0.1])); g.quad(V(tc2, t0, ya2), V(tc2, t1, ya2), V(tc2, t1, yb2), V(tc2, t0, yb2), [ux, 0, uz], col('cruz', [0.1, 0.1, 0.1])); } }
    const top = V(0, 0, yb + (c.punta || 0));
    if (c.hastial) { const h3 = yb + c.hastial, tt3 = col(rem.techo || 'techo'); g.quad(V(-l, -w, yb), V(l, -w, yb), V(l, 0, h3), V(-l, 0, h3), [0, 1, 0], tt3); g.quad(V(l, w, yb), V(-l, w, yb), V(-l, 0, h3), V(l, 0, h3), [0, 1, 0], tt3); for (const t of [-l, l]) g.quad(V(t, -w, yb), V(t, w, yb), V(t, 0, h3), V(t, 0, h3), [ux, 0, uz], cc); }
    else if (c.punta) for (const [p, q2] of [[[-l, -w], [l, -w]], [[l, -w], [l, w]], [[l, w], [-l, w]], [[-l, w], [-l, -w]]]) g.quad(V(...p, yb), V(...q2, yb), top, top, [0, 1, 0], cc);
    else g.quad(V(-l, -w, yb), V(l, -w, yb), V(l, w, yb), V(-l, w, yb), [0, 1, 0], col(rem.techo || 'techo'));
  }
  return g;
}

// La misma ficha vista de lejos: igual contorno, alto, techo y cuerpos, pero cada lado liso, con el color medio de lo que tiene
// pintado (muro, ventanas, balcones) en su zócalo y en su cuerpo, y con su parte de vidrio para las luces de la noche.
function fichaLejos(F, C, ax, az, y0, g) {
  const H = F.pisos * F.alto_piso, lados = [];
  for (let k = 0; k < g.marcas.length - 1; k++) {
    const [i, ini, L, nn, hz, min_ventanas] = g.marcas[k], fin = g.marcas[k + 1][1];
    const franja = (ya, yb) => { // el primer paño es el fondo; el resto lo tapa según su superficie
      const P = g.pos.a, N = g.nrm.a, C = g.col.a, V = g.luz.a;
      const A = L * (yb - ya); let base = null, s = 0; const o = [0, 0, 0, 0]; if (A <= 0) return null;
      for (let v = ini; v < fin; v += 6) {
        const p = v * 3; if (N[p] * nn[0] + N[p + 2] * nn[1] < 0.98) continue;
        const u = Math.hypot(P[p + 3] - P[p], P[p + 5] - P[p + 2]), a = P[p + 1] - y0, b = P[p + 7] - y0, h = Math.min(b, yb) - Math.max(a, ya); if (h <= 0) continue;
        if (!base) { base = [C[p], C[p + 1], C[p + 2], V[v]]; continue; }
        const w = (u * h) / A; s += w; for (let q = 0; q < 3; q++) o[q] += w * C[p + q]; o[3] += w * V[v];
      }
      if (!base) return null; const m = s > 1 ? 1 / s : 1, r = Math.max(0, 1 - s); return base.map((c, q) => c * r + o[q] * m);
    };
    const abajo = franja(0, Math.min(hz, H)), arriba = franja(hz, H), l = { lados: [i], min_ventanas };
    if (arriba) { l.muro = arriba.slice(0, 3); l.luz_muro = arriba[3]; }
    l.zocalo = abajo ? { alto: hz, tipo: 'muro', color: abajo.slice(0, 3), luz: abajo[3] } : { alto: hz };
    lados.push(l);
  }
  const cuerpos = (F.cuerpos || []).map(({ ventanas_corridas, columna, bandas, huecos, reloj, cornisa, cruz, ...c }) => c);
  return ficha({ ...F, fachada: { tipo: 'ciega' }, zocalo: {}, losa: null, bandas: null, adornos: [], remate: { ...F.remate, color: F.remate?.color ?? F.muro }, lados, cuerpos }, C, ax, az, y0);
}

export class Conjuntos {
  static async carga({ hf, env }) {
    try {
      const url = (f) => new URL(`../data/conjuntos/${f}.json`, import.meta.url);
      const crudo = await (await fetch(url('indice'))).json();
      const indice = crudo.map((x) => (typeof x === 'string' ? { id: x, archivo: x } : { id: x.id, archivo: x.archivo || x.id, x0: x.x0, z0: x.z0, x1: x.x1, z1: x.z1, zonas: x.zonas || [], torres: x.torres || [], letrero: x.letrero || [], pasto: !!x.pasto }));
      const c = new Conjuntos({ hf, env, indice, url });
      // Las tiras de casas de estas villas salen de las mismas huellas satelitales corridas que las casas comunes (corre.js).
      // data/corre/villas.json: por conjunto, [dx, dz, ...] en 1/25 m, en el orden de sus `casas`. ?corre=0 lo apaga.
      c.corre = new URLSearchParams(location.search).get('corre') === '0' ? {} : await fetch(new URL('../data/corre/villas.json', import.meta.url)).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
      await Promise.all(indice.filter((m) => !m.zonas || !m.zonas.length).map((m) => c.baja(m.id)));
      return c;
    } catch (e) { console.warn('[conjuntos] no se cargaron:', e); return null; }
  }
  constructor({ hf, env, indice, url }) {
    this.hf = hf; this.url = url; this.indice = indice;
    this.villas = []; this.porId = new Map();
    this.group = new THREE.Group(); this.group.name = 'conjuntos';
    this.ax = 0; this.az = 0;
    this.uniforms = { ...env, uAnchorRel: { value: new THREE.Vector3() }, uCamY: { value: 0 }, uNight: { value: 0 } };
    this.bloques = []; this.ed = []; this.lejos = []; this.mallas = [];
    this.cerca = []; this.rejilla = new Map();
    this._geo = new Map(); this.juntas = new Map(); this.version = 0; // version: cambia al entrar o salir piezas (sombras.js)
    this._cola = []; this._ciudad = null; this._baseSolidos = null;
    this._zonasVivas = new Set(); this._promesas = new Map();
    this.tris = 0; this.trisFichas = 0; this._t = 0;
    for (const m of indice) {
      const ox = m.x0 != null ? (m.x0 + m.x1) / 2 : 0, oz = m.z0 != null ? (m.z0 + m.z1) / 2 : 0;
      this.porId.set(m.id, { meta: m, data: null, estado: 'idle', ox, oz, eds: [], bloques: [], mallas: [], lejos: [], chunks: new Map() });
    }
    this._cajasIndice();
  }
  // Muro donde cuelga el letrero de un edificio con ficha (`letrero` del índice: x, z, giro, fondo, largo, pisos), como si fuera una casa.
  muro(x, z, max = 7.5) { for (const m of this.indice) for (const [bx, bz, rot, L, W, floors, ux, uz] of m.letrero || []) if (Math.hypot(bx - x, bz - z) < max) return { x: bx, z: bz, rot, L, W, floors, semilla: 0, calle: ux == null ? null : { px: ux, pz: uz, d: 1 } }; return null; }
  // Cajas del índice (torres) hasta que baje el JSON: el skyline ya se vació, así no queda un hueco ni salen las dos a la vez.
  _cajasIndice() {
    const hf = this.hf, m = new THREE.Matrix4(), caja = new THREE.BoxGeometry(1, 1, 1); caja.translate(0, 0.5, 0); caja.deleteAttribute('uv');
    for (const rec of this.porId.values()) {
      const T = rec.meta.torres || []; if (!T.length) continue;
      const item = { name: `${rec.meta.id}:indice`, visible: true, n: T.length, m: new Float32Array(T.length * 16), datos: { aPar: new Float32Array(T.length * 4) }, ox: rec.ox, oz: rec.oz };
      T.forEach((t, i) => {
        const x = t[0], z = t[1], alto = t[2] || 18, largo = t[3] || 14, ancho = t[4] || 12, rumbo = t[5] || 0;
        const y0 = hf.height(x, z) - 0.15, ux = Math.cos(rumbo), uz = Math.sin(rumbo);
        m.makeRotationY(Math.atan2(-uz, ux)); m.setPosition(x - rec.ox, y0, z - rec.oz); m.multiply(new THREE.Matrix4().makeScale(largo, alto, ancho));
        m.toArray(item.m, i * 16); item.datos.aPar.set([2.7, Math.max(1, Math.round(alto / 2.7)), 1, 0], i * 4);
      });
      this._junta('indice', 16384, rec.ox, rec.oz, (x0, z0) => new Instancias(this.group, x0, z0, caja, this._matIndice())).pon(item);
      rec.placeholder = { mesh: item };
    }
  }
  _matIndice() {
    const col = (r, g, b) => ({ value: new THREE.Color(r, g, b) });
    return new THREE.ShaderMaterial({ defines: { ORI: 1 }, uniforms: { ...this.uniforms, uAnchorRel: { value: new THREE.Vector3() }, cBlanco: col(0.55, 0.55, 0.52), cPiedra: col(0.42, 0.4, 0.36), cLadrillo: col(0.45, 0.38, 0.32), cVentana: col(0.22, 0.26, 0.3), cTecho: col(0.35, 0.35, 0.34) }, vertexShader: VERT_LEJOS, fragmentShader: FRAG_LEJOS });
  }
  _matJunto(uVar, casa) {
    return new THREE.ShaderMaterial({ defines: casa ? { CASA: 1, ORI: 1 } : { ORI: 1 }, uniforms: { ...this.uniforms, uVar: { value: uVar }, uAnchorRel: { value: new THREE.Vector3() } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
  }
  // La junta de esa clase en el cuadro de `lado` metros donde cae el conjunto (juntas.js).
  _junta(clave, lado, ox, oz, crea) {
    const i = Math.floor(ox / lado), j = Math.floor(oz / lado), k = `${clave}|${i}|${j}`;
    let q = this.juntas.get(k); if (!q) this.juntas.set(k, (q = crea((i + 0.5) * lado, (j + 0.5) * lado)));
    this.version++; return q;
  }
  // Rehace lo que cambió, suelta lo vacío y pone cada junta respecto de la cámara.
  _juntas(c) {
    this.juntas.forEach((q, k) => {
      q.actualiza();
      if (!q.items.length) { q.dispose(); q.material.dispose(); this.juntas.delete(k); return; }
      q.material.uniforms.uAnchorRel.value.set(q.x0 - c.x, -c.y, q.z0 - c.z);
    });
  }
  _ph(rec, on) { if (rec.placeholder) rec.placeholder.mesh.visible = on; }
  enganchar(zones) {
    if (!zones) return;
    const prev = zones.preBin;
    zones.preBin = async (key, d) => { if (prev) await prev(key, d); await this.asegura(key); };
    const drop = zones.onDrop;
    zones.onDrop = (key, d) => { this.zonaFuera(key); if (drop) drop(key, d); };
  }
  asegura(key) {
    this._zonasVivas.add(key);
    const jobs = [];
    for (const m of this.indice) if ((m.zonas || []).includes(key)) jobs.push(this.baja(m.id));
    return Promise.all(jobs);
  }
  baja(id) {
    const rec = this.porId.get(id); if (!rec) return Promise.resolve();
    if (this._promesas.has(id)) return this._promesas.get(id);
    if (rec.data) return Promise.resolve();
    const p = (async () => {
      rec.estado = 'cargando';
      const r = await fetch(this.url(rec.meta.archivo)).catch(() => null);
      if (!r || !r.ok) { rec.estado = 'idle'; return; }
      const v = await r.json();
      const zs = rec.meta.zonas || [];
      if (zs.length && !zs.some((z) => this._zonasVivas.has(z))) { rec.estado = 'idle'; return; } // la zona se soltó mientras bajaba
      // De a una villa y de a pocos milisegundos (ver _arma): así el orden de casas y choques es el de armarlas enteras.
      const turno = this._turno; let listo; this._turno = new Promise((ok) => { listo = ok; });
      try {
        await turno;
        if (zs.length && !zs.some((z) => this._zonasVivas.has(z))) { rec.estado = 'idle'; return; }
        rec.data = v; rec.estado = 'listo'; rec.armando = true;
        if (!this.villas.includes(v)) this.villas.push(v);
        const pasos = v.casas ? this._preparaCasas(v, rec) : v.fichas ? this._fichas(v, rec) : this._preparaEdificios(v, rec);
        for (let fin = performance.now() + 3; !pasos.next().done;) {
          if (performance.now() < fin) continue;
          await new Promise((ok) => setTimeout(ok, 0));
          if (rec.data !== v) return; // se soltó a medio armar: _soltar ya sacó lo que había
          fin = performance.now() + 3;
        }
        rec.armando = false; this._ph(rec, false);
        if (v.quita_viejas) this._ponQuita(v);
        this._ciudad?.solidos.agrega(rec.bloques);
      } finally { listo(); }
      this._cx = 1e9; // que update reparta de nuevo cerca y lejos aunque la cámara no se mueva
    })().catch((e) => { // un conjunto malo no arrastra a su zona: se suelta entero y vuelven sus casas comunes
      console.error(`[conjuntos] ${id} no se pudo armar:`, e);
      if (rec.data) this._soltar(rec); else rec.estado = 'idle';
    }).finally(() => this._promesas.delete(id));
    this._promesas.set(id, p);
    return p;
  }
  zonaFuera(key) {
    this._zonasVivas.delete(key);
    for (const rec of this.porId.values()) {
      const zs = rec.meta.zonas || [];
      if (!zs.length || !rec.data) continue;
      if (zs.some((z) => this._zonasVivas.has(z))) continue;
      this._soltar(rec);
    }
  }
  _quita(item) {
    if (item?.partes) { for (const [, q] of item.partes) { q.junta.saca(q); this.version++; } return; }
    if (!item?.mesh) return;
    if (item.mesh.junta) { item.mesh.junta.saca(item.mesh); this.version++; return; }
    this.group.remove(item.mesh);
    if (item.geoPropia) item.mesh.geometry.dispose();
    if (item.matPropia) item.mesh.material.dispose();
    item.mesh.dispose();
  }
  _soltar(rec) {
    for (const m of rec.mallas) { this._quita(m); this.mallas = this.mallas.filter((q) => q !== m); }
    for (const l of rec.lejos) { this._quita(l); this.lejos = this.lejos.filter((q) => q !== l); }
    if (rec.matEd) { rec.matEd.dispose(); rec.matEd = null; }
    if (rec.matL) { rec.matL.dispose(); rec.matL = null; }
    rec.mallas = []; rec.lejos = []; rec.chunks = new Map();
    const quitar = new Set(rec.eds);
    this.ed = this.ed.filter((e) => !quitar.has(e));
    const qb = new Set(rec.bloques);
    this.bloques = this.bloques.filter((b) => !qb.has(b));
    if (!rec.armando) this._ciudad?.solidos.saca(qb); // a medio armar todavía no estaban
    rec.armando = false;
    rec.eds = []; rec.bloques = [];
    this.villas = this.villas.filter((v) => v !== rec.data);
    rec.data = null; rec.estado = 'idle';
    this._ph(rec, true);
    this._rehazRejilla();
  }
  _rehazRejilla() {
    this.rejilla = new Map();
    for (const e of this.ed) this._ponRejilla(e);
    this.cerca = this.ed.map(() => 2);
    this.ed.forEach((e, i) => { e.i = i; });
  }
  _ponRejilla(e) {
    const R = (e.largo + e.ancho) / 2 + 2, x = e.fx ?? e.x, z = e.fz ?? e.z;
    for (let i = Math.floor((x - R) / 32); i <= Math.floor((x + R) / 32); i++) for (let j = Math.floor((z - R) / 32); j <= Math.floor((z + R) / 32); j++) {
      const k = i * 65536 + j, l = this.rejilla.get(k); if (l) l.push(e); else this.rejilla.set(k, [e]);
    }
  }
  _refrescaSolidos() {
    if (!this._ciudad || !this._baseSolidos) return;
    Object.assign(this._ciudad.solidos, new Solidos(this.bloques, this._baseSolidos));
  }
  _ancla(rec, c) {
    const x = rec.ox - c.x, y = -c.y, z = rec.oz - c.z;
    const a = rec.matEd?.uniforms?.uAnchorRel, b = rec.matL?.uniforms?.uAnchorRel; // sin un arreglo por villa y por cuadro
    if (a) a.value.set(x, y, z); if (b) b.value.set(x, y, z);
  }
  // Un material por villa de edificios repetidos: uAnchorRel es el origen de esa villa.
  _matDe(v, rec) {
    if (rec.matEd) return rec.matEd;
    return (rec.matEd = new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, uVar: { value: v.variacion_ventanas ?? 0.25 }, uAnchorRel: { value: new THREE.Vector3() } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
  }
  // Un material de cada clase, para compilar sus sombreadores antes de llegar a la primera villa.
  muestras() { const g = new THREE.BufferGeometry(); return [this._matDe({}, {}), this._matJunto(0.25, true), this._matJunto(0.25, false), this._matIndice()].map((m) => new THREE.InstancedMesh(g, m, 1)); }
  _geoCasa(T, C) {
    const pintado = { ...C, ...(T.colores || {}) };
    const k = JSON.stringify({ T, C: pintado });
    if (this._geo.has(k)) return this._geo.get(k);
    const g = casa_pareada(T, pintado);
    this._geo.set(k, g); return g;
  }
  _geoFam(fam, T, C) {
    const pintado = { ...C, ...(T.colores || {}) };
    const k = JSON.stringify({ fam, T, C: pintado });
    if (this._geo.has(k)) return this._geo.get(k);
    const g = FAMILIAS[fam](T, pintado);
    this._geo.set(k, g); return g;
  }
  *_preparaCasas(v, rec) {
    const C = v.colores, cerca = v.cerca_m || 150, nombres = Object.keys(v.tipos), hf = this.hf, CELDA = 250, ox = rec.ox, oz = rec.oz;
    const azar = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const M4 = (e, t, y, s, ex, es, sx = 1) => {
      const m = new THREE.Matrix4().makeRotationY(Math.atan2(-e.uz, e.ux));
      m.setPosition(e.x - ox + e.ux * t - e.uz * s, e.y0 + y, e.z - oz + e.uz * t + e.ux * s);
      return m.multiply(new THREE.Matrix4().makeScale(sx * ex, 1, es));
    };
    const mueve = this.corre?.[rec.meta.id];
    for (const [i0, [x0, z0, L, F, r, n, a10, ti, num, ei10 = 0, ed10 = 0, al10 = 0, , ci10 = 0, cd10 = 0]] of v.casas.entries()) {
      // La tira se dibuja y choca corrida; las huellas comunes que reemplaza se siguen buscando en su lugar original (fx, fz).
      const x = x0 + (mueve ? mueve[i0 * 2] / 25 : 0), z = z0 + (mueve ? mueve[i0 * 2 + 1] / 25 : 0);
      const T = v.tipos[nombres[ti]], ux = Math.cos(r / 1000), uz = Math.sin(r / 1000), l = L / 2, f = F / 2, ante = a10 / 10, H = (T.pisos ?? 2) * T.alto_piso, ei = ei10 / 10, ed2 = ed10 / 10;
      const al = al10 / 10, ci = ci10 / 10, cd = cd10 / 10, hl = al < 0 ? -l - al : -l, hr = al > 0 ? l - al : l;
      let y0 = Infinity; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) y0 = Math.min(y0, hf.height(x + ux * l * i - uz * f * j, z + uz * l * i + ux * f * j));
      const ed = { x, z, fx: x0, fz: z0, largo: L, ancho: F, rumbo: r / 1000, ux, uz, y0: y0 - 0.15, cerca, i: this.ed.length, villa: v.id, alto: H };
      this.ed.push(ed); rec.eds.push(ed); this.cerca.push(2); this._ponRejilla(ed);
      const ck = Math.floor(x / CELDA) + '_' + Math.floor(z / CELDA);
      const ch = rec.chunks.get(ck) || { id: ck, usos: {}, lejos: false, detalle: false, mallas: [] };
      rec.chunks.set(ck, ch);
      const pon = (k, m, c, r2 = c) => (ch.usos[ti + ':' + k] ||= []).push([ed, m, c, r2]);
      const D = Math.min(F, T.fondo), es = D / T.fondo, sC = -f + D / 2, sF = -f, mod = (hr - hl) / n, ex = mod / T.modulo, pal = T.colores_casa, am = T.ampliaciones || {};
      const techos = v.techos || [['techo', 1]];
      let prev = -1, lad1, c0, c1, r0, r1, k0, k1;
      for (let k = 0; k < n; k++) {
        const h = (s) => azar(num * 16 + k, s), t0 = hl + k * mod;
        let coli = Math.floor(h(1) * pal.length); if (coli === prev) coli = (coli + 1) % pal.length;
        const igual = T.pareja === 2 && k % 2 === 1 && h(8) < (T.pareja_color || 0); // las dos casas del mismo hastial
        if (igual) coli = prev; prev = coli;
        const lad = igual ? lad1 : h(2) < (T.ladrillo_vista || 0), col = lad ? C.ladrillo : C[pal[coli]]; lad1 = lad;
        let u6 = h(6), tec = C[techos[0][0]]; for (const [q, p] of techos) { if (u6 < p) { tec = C[q]; break; } u6 -= p; }
        if (k === 0) { c0 = col; r0 = tec; } c1 = col; r1 = tec;
        pon(lad ? 'cuerpo_ladrillo' : 'cuerpo', M4(ed, t0, 0, sC, ex, es), col);
        if (T.maderos_ventana && h(9) < T.maderos_ventana.proporcion) pon('maderos', M4(ed, t0, 0, sC, ex, es), col);
        if (T.hastial_calle) {
          const w = T.hastial_por === 2 ? (k % 2 === 0 ? (k + 1 < n ? 2 : 1) : 0) : 1; // hastial_por:2 = una punta cubre dos casas; la impar queda con la suya
          if (w) {
            pon('techo_calle', M4(ed, t0, 0, sC, ex, es, w), col, tec);
            pon('hastial_frente', M4(ed, t0, 0, sC, ex, es, w), col, tec);
            pon('lejos_calle', M4(ed, t0, 0, sC, ex, es, w), col, tec);
          }
        } else if (T.punta_saliente && h(11) < T.punta_saliente) {
          pon('techo_calle', M4(ed, t0, 0, sC, ex, es), col, tec);
          pon('hastial_frente', M4(ed, t0, 0, sC, ex, es), col, tec);
          pon('lejos_calle', M4(ed, t0, 0, sC, ex, es), col, tec);
        } else if (T.pareja === 2) {
          if (k % 2 === 0) {
            const w = k + 1 < n ? 2 : 1;
            pon('techo_par', M4(ed, t0, 0, sC, ex, es, w / 2), col, tec);
            pon('hastial_par', M4(ed, t0, 0, sC, ex, es, w / 2), C.crema || C.blanco, tec);
            pon('lejos_par', M4(ed, t0, 0, sC, ex, es, w / 2), col, tec);
          }
        } else {
          pon('techo', M4(ed, t0, 0, sC, ex, es), col, tec);
          pon('lejos', M4(ed, t0, 0, sC, mod, es), col, tec);
        }
        if (T.techo_piso) pon('techo_piso', M4(ed, t0, 0, sC, ex, es), col, tec);
        if (T.buhardilla && h(12) < (T.buhardilla.proporcion ?? 1) && !(T.hastial_calle || (T.punta_saliente && h(11) < T.punta_saliente))) pon('buhardilla', M4(ed, t0, 0, sC, ex, es), col, tec);
        if (F - D > 1.5) pon('atras', M4(ed, t0, 0, sC + D / 2, ex, F - D), col);
        let tipo = 'barrotes';
        if (T.cierre !== 'ninguno') {
          let u = h(3); tipo = Object.keys(T.cierre)[0]; for (const [q, p] of Object.entries(T.cierre)) { if (u < p) { tipo = q; break; } u -= p; }
          pon('cierre_' + tipo, M4(ed, t0, 0, sF - ante, ex, 1), col);
          pon('lado', M4(ed, t0, 0, sF, 1, ante), col);
        }
        if (k === 0) k0 = tipo; k1 = tipo;
        const w = h(4);
        if (ante >= 2.2 && w < (am.anexo || 0)) pon('anexo', M4(ed, t0, 0, sF, ex, Math.min(3, ante - 0.6)), col);
        else if (ante >= 1.5 && w < (am.anexo || 0) + (am.crecido || 0)) pon('crecido', M4(ed, t0, 0, sF, ex, Math.min(2.5, ante - 0.4)), col);
        else if (!T.techo_porton && h(5) < (T.cobertizo || 0)) pon('cobertizo', M4(ed, t0, 0, sF, ex, ante), col);
        if (T.techo_porton && ante >= 0.8 && !(ante >= 1.5 && w < (am.anexo || 0) + (am.crecido || 0))) { // no encima de una ampliación
          let u10 = h(10); const tp = [].concat(T.techo_porton); for (let i = 0; i < tp.length; i++) { if (u10 < tp[i].proporcion) { pon('porton_' + i, M4(ed, t0, 0, sF, ex, ante), col); break; } u10 -= tp[i].proporcion; }
        }
      }
      if (T.cierre !== 'ninguno') pon('lado', M4(ed, hr, 0, sF, 1, ante), c1);
      if (al) {
        const ta = al > 0 ? hr : -l, ca = al > 0 ? c1 : c0, ka = al > 0 ? k1 : k0;
        pon('lateral', M4(ed, ta, 0, sC, Math.abs(al), es), ca);
        if (T.cierre !== 'ninguno') pon('cierre_' + ka, M4(ed, ta, 0, sF - ante, Math.abs(al) / T.modulo, 1), ca);
        if (al > 0 && T.cierre !== 'ninguno') pon('lado', M4(ed, l, 0, sF, 1, ante), ca);
      }
      const ii = ei + ci, dd = ed2 + cd, largoE = F + ante;
      if (T.cierre !== 'ninguno') {
        if (ii) pon('cierre_' + k0, M4(ed, -l - ii, 0, sF - ante, ii / T.modulo, 1), c0);
        if (dd) pon('cierre_' + k1, M4(ed, l, 0, sF - ante, dd / T.modulo, 1), c1);
        const esq = azar(num, 7) < 0.5 ? 'esquina_pandereta' : 'esquina_reja';
        if (ci) pon(esq, M4(ed, -l - ci, 0, sF - ante, 1, largoE), c0);
        if (cd) pon(esq, M4(ed, l + cd, 0, sF - ante, 1, largoE), c1);
        pon('lejos_cierre', M4(ed, -l - ii, 0, sF - ante, L + ii + dd, 1), c0);
      }
      if (T.pareja !== 2 && !T.hastial_calle) {
        pon('hastial', M4(ed, hl, 0, sC, 1, es), c0, r0); pon('hastial', M4(ed, hr, 0, sC, 1, es, -1), c1, r1);
        pon('lejos_hastial', M4(ed, hl, 0, sC, hr - hl, es), c0);
      }
      const nt = [ux, uz], ns = [-uz, ux], sc = sF - ante;
      const b1 = { x, z, nt, ns, S: f, vuelo: 0, izq: 0, der: 0, T: [[-l, ed.y0 + H], [l, ed.y0 + H]] };
      const b2 = { x: x - uz * sc, z: z + ux * sc, nt, ns, S: 0.06, vuelo: 0, izq: 0, der: 0, T: [[-l - ii, ed.y0 + 2], [l + dd, ed.y0 + 2]] };
      this.bloques.push(b1, b2); rec.bloques.push(b1, b2);
      for (const [c, t] of [[ci, -l - ci], [cd, l + cd]]) if (c) {
        const sm = sc + largoE / 2;
        const b = { x: x + ux * t - uz * sm, z: z + uz * t + ux * sm, nt: ns, ns: [-ux, -uz], S: 0.06, vuelo: 0, izq: 0, der: 0, T: [[-largoE / 2, ed.y0 + 2], [largoE / 2, ed.y0 + 2]] };
        this.bloques.push(b); rec.bloques.push(b);
      }
      if (!ch.queued) { ch.queued = true; this._cola.push({ tipo: 'lejos', rec, ch, v }); }
      yield;
    }
  }
  _armaChunk(rec, ch, v, lejos) {
    if (lejos ? ch.lejos : ch.detalle) return;
    const nombres = Object.keys(v.tipos), C = v.colores, uVar = v.variacion_ventanas ?? 0.25;
    const geos = nombres.map((n) => this._geoCasa(v.tipos[n], C));
    const d = this._distChunk(ch);
    for (const [clave, lista] of Object.entries(ch.usos)) {
      const [tiS, k] = clave.split(':'), ti = +tiS;
      if (lejos !== k.startsWith('lejos')) continue;
      const g0 = geos[ti][k]; if (!g0 || !lista.length) continue;
      const col = new Float32Array(lista.length * 3), tec = new Float32Array(lista.length * 3), ms = new Float32Array(lista.length * 16);
      lista.forEach(([, m, q, r], i) => { m.toArray(ms, i * 16); col.set([q[0], q[1], q[2]], i * 3); tec.set([r[0], r[1], r[2]], i * 3); });
      const mesh = { name: `${v.id}:${ch.id}:${k}`, visible: lejos ? d >= 420 || !ch.detalle : d < 420, n: lista.length, m: ms, datos: { iCol: col, iTec: tec }, ox: rec.ox, oz: rec.oz };
      this._junta(`casa|${firma(g0)}|${uVar}`, 4096, rec.ox, rec.oz, (x0, z0) => new Instancias(this.group, x0, z0, g0, this._matJunto(uVar, true))).pon(mesh);
      const item = { mesh, lista, lejos: k.startsWith('lejos'), villa: v.id, rec, ch };
      this.mallas.push(item); rec.mallas.push(item); ch.mallas.push(item);
    }
    if (lejos) ch.lejos = true; else { ch.detalle = true; for (const m of ch.mallas) m.mesh.visible = m.lejos ? d >= 420 : d < 420; }
  }
  _distChunk(ch) { // se pregunta por cada trozo en cada cuadro: su centro se calcula una vez
    if (ch.cx === undefined) { const [ix, iz] = ch.id.split('_').map(Number); ch.cx = (ix + 0.5) * 250; ch.cz = (iz + 0.5) * 250; }
    const dx = ch.cx - (this._px ?? 0), dz = ch.cz - (this._pz ?? 0); return Math.sqrt(dx * dx + dz * dz);
  }
  *_preparaEdificios(v, rec) {
    const C = v.colores, cerca = v.cerca_m || 600, hf = this.hf, mat = this._matDe(v, rec), ox = rec.ox, oz = rec.oz;
    const M4 = (e, t, y, s, sx = 1) => {
      const ux = Math.cos(e.rumbo), uz = Math.sin(e.rumbo);
      const m = new THREE.Matrix4().makeRotationY(Math.atan2(-uz, ux));
      m.setPosition(e.x - ox + ux * t - uz * s, e.y0 + y, e.z - oz + uz * t + ux * s);
      return m.multiply(new THREE.Matrix4().makeScale(sx * e.ex, 1, e.es));
    };
    const desde = this.ed.length;
    for (const [nombre, T] of Object.entries(v.tipos)) {
      const piezas = this._geoFam(T.familia, T, C), usos = Object.fromEntries(Object.keys(piezas).map((k) => [k, []]));
      for (const e of v.edificios.filter((q) => q.tipo === nombre)) {
        const ux = Math.cos(e.rumbo), uz = Math.sin(e.rumbo), L = e.largo, W = e.ancho, l = L / 2, w = W / 2;
        let y0 = Infinity; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) y0 = Math.min(y0, hf.height(e.x + ux * l * i - uz * w * j, e.z + uz * l * i + ux * w * j));
        const ed = { ...e, y0: y0 - 0.15, cerca, i: this.ed.length, hp: T.alto_piso, n: T.pisos, fam: T.familia === 'torre' ? 1 : 0, villa: v.id, T };
        this.ed.push(ed); rec.eds.push(ed); this.cerca.push(2); this._ponRejilla(ed);
        let alto;
        if (T.familia === 'block') {
          ed.ex = 1; ed.es = W / T.ancho;
          const esc = T.escalera ? T.escalera.largo : 0, t0 = -l + 0.35, t1 = l - esc - 0.35, N = Math.max(1, Math.round((t1 - t0) / T.modulo)), mod = (t1 - t0) / N;
          ed.modulos = N;
          for (let k = 0; k < N; k++) usos.modulo.push([ed, M4({ ...ed, ex: mod / T.modulo }, t0 + k * mod, 0, 0)]);
          usos.testero.push([ed, M4(ed, t0, 0, 0)], [ed, M4(ed, t1, 0, 0, -1)]);
          if (T.escalera) usos.escalera.push([ed, M4(ed, t1 + 0.35, 0, 0)]);
          alto = T.pisos * T.alto_piso + 0.55;
        } else {
          ed.ex = L / T.largo; ed.es = W / T.ancho;
          usos.base.push([ed, M4(ed, 0, 0, 0)]);
          for (let k = 1; k < T.pisos; k++) usos.piso.push([ed, M4(ed, 0, k * T.alto_piso, 0)]);
          usos.remate.push([ed, M4(ed, 0, 0, 0)]);
          alto = T.pisos * T.alto_piso + 1.1;
        }
        ed.alto = alto;
        const b = { x: e.x, z: e.z, nt: [ux, uz], ns: [-uz, ux], S: w, vuelo: 0, izq: 0, der: 0, T: [[-l, ed.y0 + alto], [l, ed.y0 + alto]] };
        this.bloques.push(b); rec.bloques.push(b);
        yield;
      }
      for (const [k, lista] of Object.entries(usos)) {
        if (!lista.length) continue;
        const mesh = new THREE.InstancedMesh(piezas[k], mat, lista.length); mesh.name = `${v.id}:${nombre}:${k}`;
        mesh.position.set(ox, 0, oz);
        lista.forEach(([, m], i) => mesh.setMatrixAt(i, m)); mesh.count = lista.length;
        this.group.add(mesh);
        const item = { mesh, lista }; this.mallas.push(item); rec.mallas.push(item);
        yield;
      }
    }
    const eds = this.ed.slice(desde); if (!eds.length) return;
    const caja = new THREE.BoxGeometry(1, 1, 1); caja.translate(0, 0.5, 0); caja.deleteAttribute('uv');
    caja.setAttribute('aPar', new THREE.InstancedBufferAttribute(new Float32Array(eds.length * 4), 4));
    const col = (...k) => ({ value: new THREE.Color(...C[k.find((q) => C[q])]) });
    const matL = new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, uAnchorRel: { value: new THREE.Vector3() }, cBlanco: col('losa', 'blanco'), cPiedra: col('testero', 'piedra', 'muro'), cLadrillo: col('ladrillo', 'muro'), cVentana: col('ventana'), cTecho: col('techo') }, vertexShader: VERT_LEJOS, fragmentShader: FRAG_LEJOS });
    rec.matL = matL;
    const mesh = new THREE.InstancedMesh(caja, matL, eds.length); mesh.name = `${v.id}:lejos`; mesh.count = 0;
    mesh.position.set(ox, 0, oz);
    this.group.add(mesh);
    const item = { mesh, eds, geoPropia: true, matPropia: false }; this.lejos.push(item); rec.lejos.push(item);
  }
  *_fichas(v, rec) {
    const hf = this.hf, ox = rec.ox, oz = rec.oz, uVar = v.variacion_ventanas ?? 0.25, partes = [];
    const il = { partes }; this.lejos.push(il); rec.lejos.push(il); // las versiones de lejos, que se prenden cuando su ficha está lejos. Va primero: si se suelta a medio armar, _soltar las saca
    for (const F of v.fichas) {
      const P = F.contorno, N = P.length; let y0 = Infinity, cx = 0, cz = 0;
      for (const [x, z] of P) { y0 = Math.min(y0, hf.height(x, z)); cx += x / N; cz += z / N; }
      y0 -= 0.15;
      let L = 0, r = 0; for (let i = 0; i < N; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % N], l = Math.hypot(c - a, d - b); if (l > L) { L = l; r = Math.atan2(d - b, c - a); } }
      const nt = [Math.cos(r), Math.sin(r)], ns = [-nt[1], nt[0]], T = P.map(([x, z]) => (x - cx) * nt[0] + (z - cz) * nt[1]), S = P.map(([x, z]) => (x - cx) * ns[0] + (z - cz) * ns[1]);
      const t0 = Math.min(...T), t1 = Math.max(...T), s0 = Math.min(...S), s1 = Math.max(...S), altoBase = F.pisos * F.alto_piso + (F.remate?.parapeto ?? 0.9), alto = F.alto_total ?? altoBase;
      const ed = { x: cx + nt[0] * (t0 + t1) / 2 + ns[0] * (s0 + s1) / 2, z: cz + nt[1] * (t0 + t1) / 2 + ns[1] * (s0 + s1) / 2, largo: t1 - t0, ancho: s1 - s0, rumbo: r, poly: P, y0, cerca: FICHA_CERCA, i: this.ed.length, villa: v.id, alto };
      this.ed.push(ed); rec.eds.push(ed); this.cerca.push(2); this._ponRejilla(ed);
      yield;
      const pz = yield* ficha(F, v.colores, ox, oz, y0); yield;
      const pl = yield* fichaLejos(F, v.colores, ox, oz, y0, pz); yield;
      const bolsa = this._junta(`ficha|${uVar}`, 4096, ox, oz, (x0, z0) => new Bolsa(this.group, x0, z0, this._matJunto(uVar, false)));
      ed.altura = { caras: pz.altura, y: y0 + F.pisos * F.alto_piso, F }; // para altura_viva.js
      const mesh = bolsa.pon(pz, ox, oz, true); partes.push([ed, bolsa.pon(pl, ox, oz, false)]); this.trisFichas = (this.trisFichas || 0) + pz.luz.n / 3;
      const im = { mesh, ed }; this.mallas.push(im); rec.mallas.push(im);
      const k = Math.max(1, Math.round((t1 - t0) / 3)), w = (t1 - t0) / k;
      for (let j = 0; j < k; j++) {
        const a = t0 + j * w, b = a + w; let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < N; i++) {
          const ta = T[i], tb = T[(i + 1) % N], sa = S[i], sb = S[(i + 1) % N];
          let u0 = 0, u1 = 1;
          if (Math.abs(tb - ta) < 1e-6) { if (ta < a || ta > b) continue; } else { const p = (a - ta) / (tb - ta), q = (b - ta) / (tb - ta); u0 = Math.max(0, Math.min(p, q)); u1 = Math.min(1, Math.max(p, q)); if (u0 > u1) continue; }
          for (const u of [u0, u1]) { const s = sa + (sb - sa) * u; lo = Math.min(lo, s); hi = Math.max(hi, s); }
        }
        if (hi <= lo) continue;
        const tm = (a + b) / 2, sm = (lo + hi) / 2;
        const bl = { x: cx + nt[0] * tm + ns[0] * sm, z: cz + nt[1] * tm + ns[1] * sm, nt, ns, S: (hi - lo) / 2, vuelo: 0, izq: 0, der: 0, T: [[-w / 2, y0 + altoBase], [w / 2, y0 + altoBase]] };
        this.bloques.push(bl); rec.bloques.push(bl);
      }
      for (const c of F.cuerpos || []) if (c.solido) {
        const a = (c.rumbo ?? 0) * Math.PI / 180, nt = [Math.sin(a), -Math.cos(a)], ns = [-nt[1], nt[0]], hh = F.pisos * F.alto_piso + c.alto;
        const bl = { x: c.c[0], z: c.c[1], nt, ns, S: c.ancho / 2, vuelo: 0, izq: 0, der: 0, T: [[-c.largo / 2, y0 + hh], [c.largo / 2, y0 + hh]] };
        this.bloques.push(bl); rec.bloques.push(bl);
      }
    }
  }
  _ponQuita(v) {
    for (const q of v.quita_viejas) {
      const x = q[0], z = q[1], L = q[2], F = q[3], r = (q[4] || 0) / 1000;
      this._ponRejilla({ x, z, largo: L, ancho: F, rumbo: r });
    }
  }
  en(x, z, m = 1, ficha = false) { // ficha: solo edificios con contorno propio
    for (const e of this.rejilla.get(Math.floor(x / 32) * 65536 + Math.floor(z / 32)) || []) {
      const dx = x - (e.fx ?? e.x), dz = z - (e.fz ?? e.z); if ((ficha && !e.poly) || dx * dx + dz * dz > (e.largo + e.ancho) ** 2) continue;
      if (e.poly) { if (enPoligono(x, z, e.poly) || aBorde(x, z, e.poly) < m) return true; continue; }
      const ux = Math.cos(e.rumbo), uz = Math.sin(e.rumbo), t = dx * ux + dz * uz, s = -dx * uz + dz * ux;
      if (Math.abs(t) < e.largo / 2 + m && Math.abs(s) < e.ancho / 2 + m) return true;
    }
    return false;
  }
  *filtra(d) { // generador (zones.porPartes)
    const toca = this.indice.some((m) => m.x0 == null || (m.x1 > d.x0 - 100 && m.x0 < d.x0 + 4196 && m.z1 > d.z0 - 100 && m.z0 < d.z0 + 4196));
    if (!toca && !this.ed.some((e) => e.x > d.x0 - 100 && e.x < d.x0 + 4196 && e.z > d.z0 - 100 && e.z < d.z0 + 4196)) return d;
    const saca = function* (yo, A, n, m, fuera = () => false, queda = () => false) { if (!A) return A; const o = yield* compactaPasos(A, n, (x, z, k) => queda(A, k) || (!yo.en(x, z, m) && !fuera(x, z))); return o.length === A.length ? A : o; };
    const despeje = this.villas.flatMap((v) => v.sin_arboles || []);
    const cierros = this._cierrosFichas(d);
    const bld = yield* saca(this, d.bld, 6, 1, undefined, (A, k) => A[k + 5] >= 5 && this.en(A[k], A[k + 1], 1, true)); // la huella alta no se dibuja, pero sin ella la vereda queda sin árboles (hileras.js)
    return { ...d, cierros, bld, trees: yield* saca(this, d.trees, 4, 0.3, (x, z) => despeje.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r)) };
  }
  // Cierro visto en foto de un edificio con ficha (`cierro: { tipo, tono }`): como su huella genérica ya no está, se entrega su
  // caja (x, z, giro, largo, ancho, tipo) a props.js, que arma el cierro igual que el de cualquier casa. Sin `cierro`, nada.
  _cierrosFichas(d) {
    const o = [];
    for (const v of this.villas) for (const F of v.fichas || []) {
      if (!F.cierro) continue;
      const P = F.contorno, N = P.length;
      let L = 0, r = 0; for (let i = 0; i < N; i++) { const [a, b] = P[i], [c, e] = P[(i + 1) % N], l = Math.hypot(c - a, e - b); if (l > L) { L = l; r = Math.atan2(e - b, c - a); } }
      const co = Math.cos(r), si = Math.sin(r), T = P.map(([x, z]) => x * co + z * si), S = P.map(([x, z]) => z * co - x * si);
      const t0 = Math.min(...T), t1 = Math.max(...T), s0 = Math.min(...S), s1 = Math.max(...S), tm = (t0 + t1) / 2, sm = (s0 + s1) / 2, x = tm * co - sm * si, z = tm * si + sm * co;
      if (x < d.x0 || x >= d.x0 + 4096 || z < d.z0 || z >= d.z0 + 4096) continue;
      anotaCierro(x, z, F.cierro.tipo); if (F.cierro.tono != null) anotaTono(x, z, F.cierro.tono);
      o.push([x, z, -r, t1 - t0, s1 - s0, F.cierro.tipo]);
    }
    return o;
  }
  sinTorres(skyline) {
    const T = this.indice.flatMap((m) => m.torres || []);
    if (!T.length) return skyline || [];
    return (skyline || []).filter(([x, z]) => !T.some((t) => Math.hypot(x - t[0], z - t[1]) < 3));
  }
  suma(city) { this._ciudad = city; this._baseSolidos = { b: city.solidos.b, celdas: city.solidos.celdas }; this._refrescaSolidos(); }
  update(camera, sunElevation) { this._reparte(camera, sunElevation); this._juntas(camera.position); }
  // Qué se ve de cerca y qué de lejos, y lo que falta armar.
  _reparte(camera, sunElevation) {
    const c = camera.position, t0 = performance.now();
    this._px = c.x; this._pz = c.z;
    this.uniforms.uCamY.value = c.y;
    this.uniforms.uNight.value = Math.min(1, Math.max(0, (9 - sunElevation) / 11));
    const recs = (this._recs ||= [...this.porId.values()]); // las villas son siempre las mismas: recorrer el Map pedía memoria
    for (let i = 0; i < recs.length; i++) this._ancla(recs[i], c);
    const ms = this._armando || this._cola.length ? turno.pide('villas', 4) : 4; this._armando = false; this._v ||= 0;
    while (this._cola.length && performance.now() - t0 < ms) {
      const q = this._cola.shift();
      if (q.tipo === 'lejos' && q.rec.chunks.get(q.ch.id) === q.ch) this._armaChunk(q.rec, q.ch, q.v, true);
    }
    // Buscar trozos por armar es repasar todas las villas: al moverse, si quedó algo pendiente, o cada ocho cuadros.
    const mira = this._armando || ++this._v >= 8 || Math.abs(c.x - this._mx) + Math.abs(c.z - this._mz) >= 1 || this._mx === undefined;
    if (mira) { this._v = 0; this._mx = c.x; this._mz = c.z; }
    if (mira) for (const rec of recs) {
      if (!rec.data || rec.armando || !rec.data.casas || performance.now() - t0 >= ms) { if (rec.data && performance.now() - t0 >= ms) this._armando = true; continue; }
      for (const ch of rec.chunks.values()) {
        const d = this._distChunk(ch);
        if (d < 900 && !ch.lejos) this._armaChunk(rec, ch, rec.data, true);
        if (d < 420 && !ch.detalle) this._armaChunk(rec, ch, rec.data, false);
        if (d > 900 && ch.detalle) this._sueltaDetalle(rec, ch);
        if (performance.now() - t0 >= ms) { this._armando = true; break; }
      }
    }
    if (Math.abs(c.x - (this._cx ?? 1e9)) + Math.abs(c.z - (this._cz ?? 0)) + Math.abs(c.y - (this._cy ?? 0)) < 15) return;
    this._cx = c.x; this._cz = c.z; this._cy = c.y;
    for (const rec of this.porId.values()) {
      if (!rec.data?.casas) continue;
      for (const ch of rec.chunks.values()) {
        const d = this._distChunk(ch);
        for (const m of ch.mallas) m.mesh.visible = m.lejos ? d >= 420 || !ch.detalle : d < 420;
      }
    }
    const cambia = new Set();
    for (const e of this.ed) { const k = Math.hypot(e.x - c.x, e.z - c.z, (e.y0 - c.y) * 0.5) < e.cerca ? 1 : 0; if (this.cerca[e.i] !== k) { this.cerca[e.i] = k; cambia.add(e); } }
    if (!cambia.size) return;
    for (const { mesh, lista, ch, ed } of this.mallas) {
      if (ed) { mesh.visible = !!this.cerca[ed.i]; continue; } // ficha
      if (ch || !lista || !lista.some(([e]) => cambia.has(e))) continue;
      let n = 0; for (const [e, m] of lista) if (this.cerca[e.i]) { mesh.setMatrixAt(n, m); n++; }
      mesh.count = n; mesh.boundingSphere = null; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true;
    }
    for (const { mesh, eds, partes } of this.lejos) {
      if (partes) { for (const [e, q] of partes) q.visible = !this.cerca[e.i]; continue; }
      let n = 0; const par = mesh.geometry.attributes.aPar;
      for (const e of eds) if (!this.cerca[e.i]) {
        const ux = Math.cos(e.rumbo), uz = Math.sin(e.rumbo); const m = new THREE.Matrix4().makeRotationY(Math.atan2(-uz, ux)); m.setPosition(e.x - mesh.position.x, e.y0, e.z - mesh.position.z); m.multiply(new THREE.Matrix4().makeScale(e.largo, e.alto, e.ancho));
        mesh.setMatrixAt(n, m); par.setXYZW(n, e.hp, e.n, e.fam, 0); n++;
      }
      mesh.count = n; mesh.boundingSphere = null; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; par.needsUpdate = true;
    }
  }
  _sueltaDetalle(rec, ch) {
    const keep = [];
    for (const m of ch.mallas) {
      if (!m.lejos) { this._quita(m); this.mallas = this.mallas.filter((q) => q !== m); rec.mallas = rec.mallas.filter((q) => q !== m); }
      else { m.mesh.visible = true; keep.push(m); }
    }
    ch.mallas = keep; ch.detalle = false;
  }
}
