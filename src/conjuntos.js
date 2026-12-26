// Conjuntos de vivienda por tipología (data/conjuntos/*.json): cada tipo de edificio se arma UNA vez, por piezas
// (módulo de fachada, testero, escalera; en las torres, un piso), y se repite con instancias en todas sus huellas.
// El número de módulos sale del largo de cada huella. Colores planos y pocas caras, sin fotos pegadas.
// De lejos, cada edificio es una caja con los mismos colores pintados por piso.
// Para sumar otra villa: su JSON en data/conjuntos y su nombre en data/conjuntos/indice.json; no se toca el código.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { Solidos } from './centros_ski.js';

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color;
attribute float aLuz;
uniform vec3 uAnchorRel;
varying vec3 vRel, vN, vCol, vW;
varying float vLuz;
#ifdef CASA
attribute vec3 iCol, iTec; // color de cada casa y de su techo (casa_pareada): reemplazan a los vértices marcados con rojo -1 y -2
attribute float aPat; // dibujo: 1 barrotes, 2 tablas, 3 ladrillo, 4 plancha, 5 techo ondulado
varying float vPat, vU;
#endif
void main() {
  vec4 w = instanceMatrix * vec4(position, 1.0);
  vRel = w.xyz + uAnchorRel; vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vCol = color; vLuz = aLuz;
  #ifdef CASA
  if (color.r < -1.5) vCol = iTec * color.g; else if (color.r < -0.5) vCol = iCol * color.g;
  vPat = aPat; vU = dot(w.xyz, normalize(abs(normal.x) < 0.5 ? instanceMatrix[0].xyz : instanceMatrix[2].xyz)); // a lo largo de la cara (en los techos, a lo largo de la calle)
  #endif
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * w);
}`;
// Lejos: una caja por edificio; el color sale del piso y de la cara (losa blanca, antepecho, ventana; testero de piedra).
const VERT_LEJOS = /* glsl */ `
${COMMON_VERT}
attribute vec4 aPar; // alto de piso, pisos, familia (0 block, 1 torre), sin uso
uniform vec3 uAnchorRel;
varying vec3 vRel, vN, vW, vLoc, vNl;
varying vec4 vPar;
void main() {
  vec4 w = instanceMatrix * vec4(position, 1.0);
  vec3 esc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
  vLoc = position * esc; vNl = normal; vPar = aPar;
  vRel = w.xyz + uAnchorRel; vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal);
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * w);
}`;
const LUZ = /* glsl */ `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
vec3 alumbra(vec3 col, vec3 N, float dist, float lit) {
  float ndl = max(dot(N, uSunDir), 0.0);
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.45) * (0.6 + 0.4 * N.y);
  vec3 c = col * (uSunColor * ndl + amb + uSunColor * vec3(1.0, 0.92, 0.8) * 0.11 * max(uSunDir.y, 0.0) * (1.0 - 0.5 * N.y));
  c += vec3(1.0, 0.72, 0.38) * lit * uNight * 0.9;
  return applyFog(c, uCamY, vRel, dist);
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform float uCamY, uNight, uVar;
varying vec3 vRel, vN, vCol, vW;
varying float vLuz;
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
  if (vLuz > 0.5) col *= 1.0 + uVar * (hash(floor(vW.xz / 1.7) + floor(vW.y / 2.7) * 3.7 + 11.0) - 0.5) * 2.0; // vidrios desparejos
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N; // caras dobles (piezas espejadas)
  float lit = vLuz * step(0.58, hash(floor(vW.xz / 3.1) + floor(vW.y / 2.7) * 7.13));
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
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.luz = []; this.pat = []; this.dibujo = 0; }
  quad(a, b, c, d, n, col, luz = 0) { for (const p of [a, b, c, a, c, d]) { this.pos.push(...p); this.nrm.push(...n); this.col.push(...col); this.luz.push(luz); this.pat.push(this.dibujo); } }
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
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aLuz', new THREE.Float32BufferAttribute(this.luz, 1));
    if (this.pat.some((v) => v)) g.setAttribute('aPat', new THREE.Float32BufferAttribute(this.pat, 1));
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
  const M = T.modulo, D = T.fondo, hp = T.alto_piso, H = 2 * hp, al = 0.4, tp = Math.tan((T.pendiente * Math.PI) / 180);
  const yE = H - al * tp, yR = H + (D / 2) * tp, sF = -D / 2, V = T.ventana || {}, piezas = {}, nl = 1 / Math.hypot(1, tp);
  const plano = (m, s, dir, a, b, y0, y1, col, luz = 0) => m.quad([a, y0, s], [b, y0, s], [b, y1, s], [a, y1, s], [0, 0, dir], col, luz);
  const ventana = (m, s, dir, y, forma) => { // marco, vidrio y (si la ficha la vio) reja, sobre la cara s
    const [w, h] = forma === 'vertical' ? [0.8, 1.25] : forma === 'grande' ? [1.8, 1.2] : [1.5, 1.0], c = M * (V.centro ?? 0.5);
    plano(m, s + dir * 0.02, dir, c - w / 2 - 0.08, c + w / 2 + 0.08, y - 0.08, y + h + 0.08, C.marco || C.blanco);
    plano(m, s + dir * 0.035, dir, c - w / 2, c + w / 2, y, y + h, C.ventana, 1);
    if (V.reja && dir < 0) { m.dibujo = 1; plano(m, s + dir * 0.07, dir, c - w / 2 - 0.04, c + w / 2 + 0.04, y - 0.04, y + h + 0.04, C.reja); m.dibujo = 0; }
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
    if (T.faja) plano(m, sF - 0.02, -1, 0, M, hp - 0.1, hp + 0.15, C[T.faja]);
    if (T.franja) plano(m, sF - 0.025, -1, 0, 0.28, 0, H, C[T.franja]);
    ventana(m, sF, -1, hp + (V.forma === 'vertical' ? 0.75 : 0.9), V.forma);
    ventana(m, -sF, 1, hp + 0.9, 'apaisada');
    plano(m, sF - 0.02, -1, M * 0.18, M * 0.18 + 0.85, 0, 2.0, C.puerta || C.madera); // planta baja simple: casi siempre la tapa el cierre
    plano(m, sF - 0.02, -1, M * 0.55, M * 0.55 + 1.2, 0.9, 2.0, C.ventana, 1);
    return m.geometria();
  };
  piezas.cuerpo = cuerpo(PINTA(), 6);
  piezas.cuerpo_ladrillo = cuerpo(C.ladrillo, 3);
  const t = new Pieza(); aguas(t, 0, M);
  plano(t, sF - al - 0.01, -1, 0, M, yE - 0.18, yE + 0.02, C[T.tapacan] || C.blanco); plano(t, -sF + al + 0.01, 1, 0, M, yE - 0.18, yE + 0.02, C[T.tapacan] || C.blanco);
  piezas.techo = t.geometria();
  // hastial de la punta de la tira (hacia -t; la otra punta va espejada) con el alero del techo
  const h = new Pieza(); triangulo(h, -0.03, hastialCol, T.hastial === 'plancha' ? 4 : 0); aguas(h, -0.3, 0);
  if (T.hastial === 'entramado') { // falso entramado café sobre fondo claro
    const b = (sa, ya, sb, yb, e = 0.12) => { const L = Math.hypot(sb - sa, yb - ya), ns = (-(yb - ya) / L) * e / 2, ny = ((sb - sa) / L) * e / 2; h.quad([-0.05, ya + ny, sa + ns], [-0.05, ya - ny, sa - ns], [-0.05, yb - ny, sb - ns], [-0.05, yb + ny, sb + ns], [-1, 0, 0], C.cafe); };
    b(sF, H + 0.06, -sF, H + 0.06); b(sF, H, 0, yR); b(-sF, H, 0, yR); b(0, H, 0, yR - 0.1); b(sF * 0.5, H, 0, (H + yR) / 2); b(-sF * 0.5, H, 0, (H + yR) / 2);
  }
  piezas.hastial = h.geometria();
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
  for (const k of Object.keys(T.cierre || { barrotes: 1 })) piezas['cierre_' + k] = cierre(k);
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
function ficha(F, C, ax, az, y0) {
  const g = new Pieza(), P = F.contorno.map(([x, z]) => [x - ax, z - az]), N = P.length, hp = F.alto_piso, n = F.pisos, H = n * hp;
  const col = (k, d) => (k == null ? d : Array.isArray(k) ? k : C[k] || d), muro = col(F.muro), vid = col(F.ventana || 'ventana'), losa = F.losa ? col(F.losa) : null;
  const Z = F.zocalo || {}, hz = Z.alto ?? 0, rem = F.remate || {}, hpar = rem.parapeto ?? 0.9;
  let A2 = 0; for (let i = 0; i < N; i++) { const [x1, z1] = P[i], [x2, z2] = P[(i + 1) % N]; A2 += x1 * z2 - x2 * z1; }
  const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  for (let i = 0; i < N; i++) {
    const A = P[i], B = P[(i + 1) % N], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 0.05) continue;
    const d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], nn = A2 > 0 ? [d[1], -d[0]] : [-d[1], d[0]], rumbo = ((Math.atan2(nn[0], -nn[1]) * 180) / Math.PI + 360) % 360;
    const R = { ...F.fachada }; // reglas del lado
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
    q(0, L, hzi, H, 0, mur); // muro
    for (const [f0, f1, c] of R.franjas || []) q(f0 * L, f1 * L, hzi, H + hpar, 0.12, col(c)); // franjas verticales hasta el parapeto (separadas del muro: la profundidad por vértice no distingue 2 cm a 50 m)
    for (const [f0, f1, c] of R.panos || []) q(f0 * L, f1 * L, hzi, H, 0.01, col(c)); // paños de otro color, con sus ventanas encima
    if (F.bandas) for (let y = F.bandas.desde ?? 0.5; y < H; y += 2 * F.bandas.alto) q(0, L, y, Math.min(H, y + F.bandas.alto), 0.04, col(F.bandas.color)); // hiladas de otro color
    const enFranja = (t) => (R.franjas || []).some(([f0, f1]) => t > f0 * L - 0.2 && t < f1 * L + 0.2);
    // zócalo: muro, vitrinas o cortinas por módulo, pilastras y marquesina
    const ro = -(zc.retiro || 0); // planta baja retirada bajo el volumen, con pilares a plomo
    if (hzi > 0) {
      q(0, L, 0, hzi, 0.01 + ro, col(zc.color, mur));
      if (ro) { g.quad(pt(0, hzi, ro), pt(L, hzi, ro), pt(L, hzi, 0), pt(0, hzi, 0), [0, -1, 0], col(zc.cielo, mur)); for (let t = 0; t <= L + 0.01; t += L / Math.max(1, Math.round(L / (zc.paso_pilar || 6)))) caja(Math.max(0, t - 0.3), Math.min(L, t + 0.3), 0, hzi, -0.6, 0, col(zc.pilar, mur)); }
      const Mz = zc.modulo || 4.5, kz = Math.max(1, Math.round(L / Mz)), mz = L / kz;
      if (L > 2.5 && zc.tipo !== 'muro') for (let k = 0; k < kz; k++) {
        const a = k * mz + 0.35, b = (k + 1) * mz - 0.35, tipo = zc.tipo === 'mixto' ? (hash(F.numero, k) < 0.5 ? 'vitrina' : 'cortina') : zc.tipo;
        q(a, b, 0.15, Math.min(hzi - 0.5, 3.2), 0.04 + ro, tipo === 'cortina' ? col(zc.cortina, [0.25, 0.25, 0.24]) : vid, tipo === 'cortina' ? 0 : 1);
        if (zc.pilastras) caja(Math.max(0, k * mz - 0.25), k * mz + 0.25, 0, hzi, ro, ro + 0.3, col(zc.pilastras));
        if (hzi > 4.5) q(a, b, hp + 0.9, hzi - 0.4, 0.04 + ro, vid, 1); // segundo piso del zócalo
      }
      if (zc.marquesina && L > 2.5) caja(0, L, hzi - 0.45, hzi - 0.1, 0, zc.marquesina, col(zc.marquesina_color, [0.2, 0.2, 0.2]));
    }
    if (R.pilares) { const pp = R.pilares, k2 = Math.max(1, Math.round(L / pp.paso)), st = L / k2; for (let k = 0; k <= k2; k++) { const t = k * st; caja(Math.max(0, t - pp.ancho / 2), Math.min(L, t + pp.ancho / 2), pp.desde ?? hzi, H + hpar + (pp.sobre || 0), 0, pp.vuelo, col(pp.color, mur)); } } // costillas o pilastras
    for (const [fa, fb, c] of R.fajas || []) q(0, L, fa, fb, 0.12, col(c)); // fajas horizontales (letrero sin texto)
    // losas
    const f1 = Math.max(1, Math.round(hzi / hp));
    const lo = R.losa === undefined ? losa : R.losa ? col(R.losa) : null;
    if (lo) for (let f = f1; f <= n; f++) q(0, L, f * hp - 0.1, f * hp + 0.18, R.franjas ? 0.14 : 0.03, lo); // sobre las franjas, si las hay: ventanas por piso
    // ventanas y balcones por piso y módulo
    const M = R.modulo || 3, K = Math.max(1, Math.round(L / M)), m = L / K, bal = R.balcon, mez = (R.mezcla || []).map((c) => col(c));
    const conBalcon = (k) => {
      if (!bal) return false; const w = bal.n || 1, c0 = Math.floor((K - w) / 2);
      return bal.donde === 'centro' ? k >= c0 && k < c0 + w : bal.donde === 'izq' ? k < w : bal.donde === 'der' ? k >= K - w : bal.donde === 'extremos' ? k < w || k >= K - w : k % (bal.cada || 1) === (bal.desfase || 0);
    };
    if (L < (R.min_ventanas ?? 2.4)) continue;
    for (let f = f1; f < n; f++) {
      const y = f * hp, ya = y + (R.antepecho ?? 0.9), yb = y + hp - (R.dintel ?? 0.35);
      if (R.tipo === 'ciega') { if (R.columna) q(L / 2 - R.columna / 2, L / 2 + R.columna / 2, ya, yb, 0.03, vid, 1); continue; }
      if (bal && bal.tipo === 'corrido') { // losa-balcón por todo el lado, antepecho y ventanal corrido detrás
        const v = bal.vuelo ?? 1.2; caja(0, L, y - 0.05, y + 0.15, 0, v, col(bal.losa, losa || mur));
        q(0, L, y + 0.15, y + 1.0, v, col(bal.baranda, losa || mur)); q(0.2, L - 0.2, y + 0.2, y + hp - 0.3, 0.03, vid, 1);
        if (bal.toldos) for (let k = 0; k < K; k++) if (hash(F.numero * 64 + i, f * 131 + k) < bal.toldos) q(k * m + 0.1, (k + 1) * m - 0.1, y + hp - 1.1, y + hp - 0.2, v * 0.6, col(bal.toldo, [0.4, 0.3, 0.2])); // toldos o cortinas de terraza
        continue;
      }
      for (let k = 0; k < K; k++) {
        const t0 = k * m, t1 = t0 + m, c = (t0 + t1) / 2; if (enFranja(c)) continue;
        if (conBalcon(k) && f >= (bal.desde ?? 1)) {
          const a = t0 + 0.15, b = t1 - 0.15;
          if (bal.tipo === 'logia') { q(a, b, y + 0.1, y + hp - 0.15, 0.025, col(bal.fondo, [0.08, 0.08, 0.08])); q(a + 0.3, b - 0.3, y + 1.0, y + hp - 0.3, 0.03, vid, 1); q(a, b, y + 0.1, y + 1.0, 0.045, col(bal.baranda, losa || mur)); }
          else { const v = bal.vuelo ?? 1.2; caja(a, b, y - 0.05, y + 0.15, 0, v, col(bal.losa, losa || mur)); q(a, b, y + 0.15, y + 1.0, v, col(bal.baranda, losa || mur)); q(a + 0.2, b - 0.2, y + 0.2, y + hp - 0.3, 0.03, vid, 1); }
          continue;
        }
        if (R.tipo === 'corrida') q(t0 + 0.08, t1 - 0.08, ya, yb, 0.03, mez.length ? mez[Math.floor(hash(F.numero * 64 + i, f * 97 + k) * mez.length)] : vid, 1);
        else { const w = m * (R.ancho ?? 0.5); q(c - w / 2, c + w / 2, ya, yb, 0.03, vid, 1); if (R.marco) caja(c - w / 2 - 0.08, c + w / 2 + 0.08, ya - 0.12, ya, 0, 0.1, col(R.marco)); }
      }
    }
    // parapeto (o baranda) con su canto
    q(0, L, H, H + hpar, 0, col(rem.color, mur)); g.quad(pt(0, H + hpar, 0), pt(L, H + hpar, 0), pt(L, H + hpar, -0.25), pt(0, H + hpar, -0.25), [0, 1, 0], col(rem.color, mur));
  }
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

export class Conjuntos {
  static async carga({ hf, env, manifest }) {
    try {
      const url = (f) => new URL(`../data/conjuntos/${f}.json`, import.meta.url);
      const nombres = await (await fetch(url('indice'))).json();
      const villas = await Promise.all(nombres.map(async (n) => (await fetch(url(n))).json()));
      return new Conjuntos({ hf, env, manifest, villas });
    } catch (e) { console.warn('[conjuntos] no se cargaron:', e); return null; }
  }
  constructor({ hf, env, villas }) {
    this.villas = villas; this.group = new THREE.Group(); this.group.name = 'conjuntos'; this.bloques = []; this.ed = []; this.lejos = [];
    const X = villas.flatMap((v) => [...(v.edificios || []).map((e) => e.x), ...(v.casas || []).map((c) => c[0]), ...(v.fichas || []).map((f) => f.contorno[0][0])]), Z = villas.flatMap((v) => [...(v.edificios || []).map((e) => e.z), ...(v.casas || []).map((c) => c[1]), ...(v.fichas || []).map((f) => f.contorno[0][1])]);
    this.ax = Math.round((Math.min(...X) + Math.max(...X)) / 2); this.az = Math.round((Math.min(...Z) + Math.max(...Z)) / 2);
    this.group.position.set(this.ax, 0, this.az);
    this.uniforms = { ...env, uAnchorRel: { value: new THREE.Vector3() }, uCamY: { value: 0 }, uNight: { value: 0 } };
    this.mallas = []; // { mesh, pieza: lista de [edificio, matriz local] }
    const M4 = (e, t, y, s, sx = 1) => { // matriz de una pieza: (t, y, s) en el edificio, con su rumbo
      const ux = Math.cos(e.rumbo), uz = Math.sin(e.rumbo);
      const m = new THREE.Matrix4().makeRotationY(Math.atan2(-uz, ux));
      m.setPosition(e.x - this.ax + ux * t - uz * s, e.y0 + y, e.z - this.az + uz * t + ux * s);
      return m.multiply(new THREE.Matrix4().makeScale(sx * e.ex, 1, e.es));
    };
    for (const [vi, v] of villas.entries()) {
      if (v.casas) { this._casas(v, vi, hf); continue; }
      if (v.fichas) { this._fichas(v, vi, hf); continue; }
      const C = v.colores, cerca = v.cerca_m || 600, desde = this.ed.length;
      const mat = new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, uVar: { value: v.variacion_ventanas ?? 0 } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
      for (const [nombre, T] of Object.entries(v.tipos)) {
        const piezas = FAMILIAS[T.familia](T, { ...C, ...(T.colores || {}) }), usos = Object.fromEntries(Object.keys(piezas).map((k) => [k, []]));
        for (const e of v.edificios.filter((q) => q.tipo === nombre)) {
          const ux = Math.cos(e.rumbo), uz = Math.sin(e.rumbo), L = e.largo, W = e.ancho, l = L / 2, w = W / 2;
          let y0 = Infinity; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) y0 = Math.min(y0, hf.height(e.x + ux * l * i - uz * w * j, e.z + uz * l * i + ux * w * j));
          const ed = { ...e, y0: y0 - 0.15, cerca, i: this.ed.length, hp: T.alto_piso, n: T.pisos, fam: T.familia === 'torre' ? 1 : 0 };
          this.ed.push(ed);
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
          // choque y techo: la huella completa, como las torres de city.js (Solidos)
          this.bloques.push({ x: e.x, z: e.z, nt: [ux, uz], ns: [-uz, ux], S: w, vuelo: 0, izq: 0, der: 0, T: [[-l, ed.y0 + alto], [l, ed.y0 + alto]] });
        }
        for (const [k, lista] of Object.entries(usos)) {
          if (!lista.length) continue;
          const mesh = new THREE.InstancedMesh(piezas[k], mat, lista.length); mesh.frustumCulled = false; mesh.name = `${v.id}:${nombre}:${k}`;
          lista.forEach(([, m], i) => mesh.setMatrixAt(i, m));
          this.group.add(mesh); this.mallas.push({ mesh, lista });
        }
      }
      // Lejos: una caja por edificio, del alto total, con los colores de su villa.
      const eds = this.ed.slice(desde); if (!eds.length) continue;
      const caja = new THREE.BoxGeometry(1, 1, 1); caja.translate(0, 0.5, 0); caja.deleteAttribute('uv');
      caja.setAttribute('aPar', new THREE.InstancedBufferAttribute(new Float32Array(eds.length * 4), 4));
      const col = (...k) => ({ value: new THREE.Color(...C[k.find((q) => C[q])]) });
      const matL = new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, cBlanco: col('losa', 'blanco'), cPiedra: col('testero', 'piedra', 'muro'), cLadrillo: col('ladrillo', 'muro'), cVentana: col('ventana'), cTecho: col('techo') }, vertexShader: VERT_LEJOS, fragmentShader: FRAG_LEJOS });
      const mesh = new THREE.InstancedMesh(caja, matL, eds.length); mesh.frustumCulled = false; mesh.name = `${v.id}:lejos`; mesh.count = 0;
      this.group.add(mesh); this.lejos.push({ mesh, eds });
    }
    this.cerca = new Uint8Array(this.ed.length).fill(2); this._t = 0;
    this.tris = this.mallas.reduce((s, { mesh, lista, lejos }) => s + (lejos ? 0 : (mesh.geometry.attributes.position.count / 3) * lista.length), 0) + (this.trisFichas || 0);
    this.rejilla = new Map(); // huellas por celda de 32 m, para en(): las casas son miles
    for (const e of this.ed) {
      const R = (e.largo + e.ancho) / 2 + 2;
      for (let i = Math.floor((e.x - R) / 32); i <= Math.floor((e.x + R) / 32); i++) for (let j = Math.floor((e.z - R) / 32); j <= Math.floor((e.z + R) / 32); j++) {
        const k = i * 65536 + j, l = this.rejilla.get(k); if (l) l.push(e); else this.rejilla.set(k, [e]);
      }
    }
  }
  // Casas pareadas (familia casa_pareada): cada casa de cada tira con su color, su cierre y, en parte, una ampliación;
  // todo sale del número del elemento, así que no cambia al recargar. Lejos, una pieza por tira.
  _casas(v, vi, hf) {
    const C = v.colores, cerca = v.cerca_m || 150, nombres = Object.keys(v.tipos);
    const mat = new THREE.ShaderMaterial({ defines: { CASA: 1 }, uniforms: { ...this.uniforms, uVar: { value: v.variacion_ventanas ?? 0 } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const azar = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b + 1, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    const piezas = nombres.map((n) => casa_pareada(v.tipos[n], { ...C, ...(v.tipos[n].colores || {}) })), usos = nombres.map(() => ({}));
    const pon = (ti, k, ed, m, c, r = c) => (usos[ti][k] ||= []).push([ed, m, c, r]);
    const techos = v.techos || [['techo', 1]];
    const M4 = (e, t, y, s, ex, es, sx = 1) => {
      const m = new THREE.Matrix4().makeRotationY(Math.atan2(-e.uz, e.ux));
      m.setPosition(e.x - this.ax + e.ux * t - e.uz * s, e.y0 + y, e.z - this.az + e.uz * t + e.ux * s);
      return m.multiply(new THREE.Matrix4().makeScale(sx * ex, 1, es));
    };
    for (const [x, z, L, F, r, n, a10, ti, num, ei10 = 0, ed10 = 0, al10 = 0, , ci10 = 0, cd10 = 0] of v.casas) {
      const T = v.tipos[nombres[ti]], ux = Math.cos(r / 1000), uz = Math.sin(r / 1000), l = L / 2, f = F / 2, ante = a10 / 10, H = 2 * T.alto_piso, ei = ei10 / 10, ed2 = ed10 / 10;
      const al = al10 / 10, ci = ci10 / 10, cd = cd10 / 10, hl = al < 0 ? -l - al : -l, hr = al > 0 ? l - al : l; // casas entre hl y hr; el resto, ampliación al costado
      let y0 = Infinity; for (const i of [-1, 0, 1]) for (const j of [-1, 0, 1]) y0 = Math.min(y0, hf.height(x + ux * l * i - uz * f * j, z + uz * l * i + ux * f * j));
      const ed = { x, z, largo: L, ancho: F, rumbo: r / 1000, ux, uz, y0: y0 - 0.15, cerca, i: this.ed.length, villa: vi, alto: H };
      this.ed.push(ed);
      const D = Math.min(F, T.fondo), es = D / T.fondo, sC = -f + D / 2, sF = -f, mod = (hr - hl) / n, ex = mod / T.modulo, pal = T.colores_casa, am = T.ampliaciones || {};
      let prev = -1, c0, c1, r0, r1, k0, k1;
      for (let k = 0; k < n; k++) {
        const h = (s) => azar(num * 16 + k, s), t0 = hl + k * mod;
        let ci = Math.floor(h(1) * pal.length); if (ci === prev) ci = (ci + 1) % pal.length; prev = ci; // la vecina, de otro color
        const lad = h(2) < (T.ladrillo_vista || 0), col = lad ? C.ladrillo : C[pal[ci]];
        let u6 = h(6), tec = C[techos[0][0]]; for (const [q, p] of techos) { if (u6 < p) { tec = C[q]; break; } u6 -= p; }
        if (k === 0) { c0 = col; r0 = tec; } c1 = col; r1 = tec;
        pon(ti, lad ? 'cuerpo_ladrillo' : 'cuerpo', ed, M4(ed, t0, 0, sC, ex, es), col);
        pon(ti, 'techo', ed, M4(ed, t0, 0, sC, ex, es), col, tec);
        pon(ti, 'lejos', ed, M4(ed, t0, 0, sC, mod, es), col, tec);
        if (F - D > 1.5) pon(ti, 'atras', ed, M4(ed, t0, 0, sC + D / 2, ex, F - D), col);
        let u = h(3), tipo = Object.keys(T.cierre)[0]; for (const [q, p] of Object.entries(T.cierre)) { if (u < p) { tipo = q; break; } u -= p; }
        pon(ti, 'cierre_' + tipo, ed, M4(ed, t0, 0, sF - ante, ex, 1), col);
        if (k === 0) k0 = tipo; k1 = tipo;
        pon(ti, 'lado', ed, M4(ed, t0, 0, sF, 1, ante), col);
        const w = h(4);
        if (ante >= 2.2 && w < (am.anexo || 0)) pon(ti, 'anexo', ed, M4(ed, t0, 0, sF, ex, Math.min(3, ante - 0.6)), col);
        else if (ante >= 1.5 && w < (am.anexo || 0) + (am.crecido || 0)) pon(ti, 'crecido', ed, M4(ed, t0, 0, sF, ex, Math.min(2.5, ante - 0.4)), col);
        else if (h(5) < (T.cobertizo || 0)) pon(ti, 'cobertizo', ed, M4(ed, t0, 0, sF, ex, ante), col);
      }
      pon(ti, 'lado', ed, M4(ed, hr, 0, sF, 1, ante), c1);
      if (al) { // ampliación lateral con el color de la casa de esa punta, y el cierre sigue por delante
        const ta = al > 0 ? hr : -l, ca = al > 0 ? c1 : c0, ka = al > 0 ? k1 : k0;
        pon(ti, 'lateral', ed, M4(ed, ta, 0, sC, Math.abs(al), es), ca); pon(ti, 'cierre_' + ka, ed, M4(ed, ta, 0, sF - ante, Math.abs(al) / T.modulo, 1), ca);
        if (al > 0) pon(ti, 'lado', ed, M4(ed, l, 0, sF, 1, ante), ca);
      }
      const ii = ei + ci, dd = ed2 + cd;
      if (ii) pon(ti, 'cierre_' + k0, ed, M4(ed, -l - ii, 0, sF - ante, ii / T.modulo, 1), c0); // el cierre sigue hasta la tira vecina o dobla en la esquina
      if (dd) pon(ti, 'cierre_' + k1, ed, M4(ed, l, 0, sF - ante, dd / T.modulo, 1), c1);
      const esq = azar(num, 7) < 0.5 ? 'esquina_pandereta' : 'esquina_reja', largoE = F + ante;
      if (ci) pon(ti, esq, ed, M4(ed, -l - ci, 0, sF - ante, 1, largoE), c0);
      if (cd) pon(ti, esq, ed, M4(ed, l + cd, 0, sF - ante, 1, largoE), c1);
      pon(ti, 'hastial', ed, M4(ed, hl, 0, sC, 1, es), c0, r0); pon(ti, 'hastial', ed, M4(ed, hr, 0, sC, 1, es, -1), c1, r1);
      pon(ti, 'lejos_hastial', ed, M4(ed, hl, 0, sC, hr - hl, es), c0); pon(ti, 'lejos_cierre', ed, M4(ed, -l - ii, 0, sF - ante, L + ii + dd, 1), c0);
      // choque: la huella completa, el cierre y lo que dobla por el costado
      const nt = [ux, uz], ns = [-uz, ux], sc = sF - ante;
      this.bloques.push({ x, z, nt, ns, S: f, vuelo: 0, izq: 0, der: 0, T: [[-l, ed.y0 + H], [l, ed.y0 + H]] });
      this.bloques.push({ x: x - uz * sc, z: z + ux * sc, nt, ns, S: 0.06, vuelo: 0, izq: 0, der: 0, T: [[-l - ii, ed.y0 + 2], [l + dd, ed.y0 + 2]] });
      for (const [c, t] of [[ci, -l - ci], [cd, l + cd]]) if (c) {
        const sm = sc + largoE / 2;
        this.bloques.push({ x: x + ux * t - uz * sm, z: z + uz * t + ux * sm, nt: ns, ns: [-ux, -uz], S: 0.06, vuelo: 0, izq: 0, der: 0, T: [[-largoE / 2, ed.y0 + 2], [largoE / 2, ed.y0 + 2]] });
      }
    }
    usos.forEach((u, ti) => {
      for (const [k, lista] of Object.entries(u)) {
        const g = piezas[ti][k], col = new THREE.InstancedBufferAttribute(new Float32Array(lista.length * 3), 3), tec = new THREE.InstancedBufferAttribute(new Float32Array(lista.length * 3), 3);
        g.setAttribute('iCol', col); g.setAttribute('iTec', tec);
        const mesh = new THREE.InstancedMesh(g, mat, lista.length); mesh.frustumCulled = false; mesh.name = `${v.id}:${nombres[ti]}:${k}`; mesh.count = 0;
        this.group.add(mesh); this.mallas.push({ mesh, lista, col, tec, lejos: k.startsWith('lejos'), villa: vi });
      }
    });
  }
  // Edificios con ficha: una malla fija por edificio (siempre a la vista: son pocos y livianos), su contorno para en()
  // y, para el choque y el techo, franjas de 3 m a lo largo del eje mayor con el ancho que el contorno tiene en cada una.
  _fichas(v, vi, hf) {
    const mat = new THREE.ShaderMaterial({ uniforms: { ...this.uniforms, uVar: { value: v.variacion_ventanas ?? 0 } }, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    for (const F of v.fichas) {
      const P = F.contorno, N = P.length; let y0 = Infinity, cx = 0, cz = 0;
      for (const [x, z] of P) { y0 = Math.min(y0, hf.height(x, z)); cx += x / N; cz += z / N; }
      y0 -= 0.15;
      let L = 0, r = 0; for (let i = 0; i < N; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % N], l = Math.hypot(c - a, d - b); if (l > L) { L = l; r = Math.atan2(d - b, c - a); } } // eje mayor
      const nt = [Math.cos(r), Math.sin(r)], ns = [-nt[1], nt[0]], T = P.map(([x, z]) => (x - cx) * nt[0] + (z - cz) * nt[1]), S = P.map(([x, z]) => (x - cx) * ns[0] + (z - cz) * ns[1]);
      const t0 = Math.min(...T), t1 = Math.max(...T), s0 = Math.min(...S), s1 = Math.max(...S), alto = F.pisos * F.alto_piso + (F.remate?.parapeto ?? 0.9);
      const ed = { x: cx + nt[0] * (t0 + t1) / 2 + ns[0] * (s0 + s1) / 2, z: cz + nt[1] * (t0 + t1) / 2 + ns[1] * (s0 + s1) / 2, largo: t1 - t0, ancho: s1 - s0, rumbo: r, poly: P, y0, cerca: 1e9, i: this.ed.length, villa: vi, alto };
      this.ed.push(ed);
      const g = ficha(F, v.colores, this.ax, this.az, y0).geometria(), mesh = new THREE.InstancedMesh(g, mat, 1);
      mesh.setMatrixAt(0, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.name = `${v.id}:${F.numero}`;
      this.group.add(mesh); this.trisFichas = (this.trisFichas || 0) + g.attributes.position.count / 3;
      const k = Math.max(1, Math.round((t1 - t0) / 3)), w = (t1 - t0) / k;
      for (let j = 0; j < k; j++) { // ancho del contorno en cada franja: cortes del borde con la franja
        const a = t0 + j * w, b = a + w; let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < N; i++) {
          const ta = T[i], tb = T[(i + 1) % N], sa = S[i], sb = S[(i + 1) % N];
          let u0 = 0, u1 = 1;
          if (Math.abs(tb - ta) < 1e-6) { if (ta < a || ta > b) continue; } else { const p = (a - ta) / (tb - ta), q = (b - ta) / (tb - ta); u0 = Math.max(0, Math.min(p, q)); u1 = Math.min(1, Math.max(p, q)); if (u0 > u1) continue; }
          for (const u of [u0, u1]) { const s = sa + (sb - sa) * u; lo = Math.min(lo, s); hi = Math.max(hi, s); }
        }
        if (hi <= lo) continue;
        const tm = (a + b) / 2, sm = (lo + hi) / 2;
        this.bloques.push({ x: cx + nt[0] * tm + ns[0] * sm, z: cz + nt[1] * tm + ns[1] * sm, nt, ns, S: (hi - lo) / 2, vuelo: 0, izq: 0, der: 0, T: [[-w / 2, y0 + alto], [w / 2, y0 + alto]] });
      }
    }
  }
  // Dentro de una huella de conjunto (con margen m)
  en(x, z, m = 1) {
    for (const e of this.rejilla.get(Math.floor(x / 32) * 65536 + Math.floor(z / 32)) || []) {
      const dx = x - e.x, dz = z - e.z; if (dx * dx + dz * dz > (e.largo + e.ancho) ** 2) continue;
      if (e.poly) { if (enPoligono(x, z, e.poly) || aBorde(x, z, e.poly) < m) return true; continue; }
      const ux = Math.cos(e.rumbo), uz = Math.sin(e.rumbo), t = dx * ux + dz * uz, s = -dx * uz + dz * ux;
      if (Math.abs(t) < e.largo / 2 + m && Math.abs(s) < e.ancho / 2 + m) return true;
    }
    return false;
  }
  // Saca de los datos de una zona las casas genéricas (y los árboles) que caen dentro de las huellas.
  filtra(d) {
    if (!this.ed.some((e) => e.x > d.x0 - 100 && e.x < d.x0 + 4196 && e.z > d.z0 - 100 && e.z < d.z0 + 4196)) return d;
    const saca = (A, n, m, fuera = () => false) => { if (!A) return A; const o = []; for (let k = 0; k < A.length; k += n) if (!this.en(A[k], A[k + 1], m) && !fuera(A[k], A[k + 1])) for (let i = 0; i < n; i++) o.push(A[k + i]); return o.length === A.length ? A : new Float32Array(o); };
    const despeje = this.villas.flatMap((v) => v.sin_arboles || []); // árboles que no están en la foto tomada desde ese mismo punto
    return { ...d, bld: saca(d.bld, 6, 1), trees: saca(d.trees, 4, 0.3, (x, z) => despeje.some(([a, b, r]) => (x - a) ** 2 + (z - b) ** 2 < r * r)) };
  }
  // Los edificios de 5 pisos o más de skyline.json que ya dibuja el conjunto.
  sinTorres(skyline) { return (skyline || []).filter(([x, z]) => !this.en(x, z, 1)); }
  // Suma sus cajas a las de la ciudad: mismo choque y mismos techos.
  suma(city) { city.solidos = new Solidos([...city.solidos.b, ...this.bloques]); }
  update(camera, sunElevation) {
    const c = camera.position;
    this.uniforms.uAnchorRel.value.set(this.ax - c.x, -c.y, this.az - c.z);
    this.uniforms.uCamY.value = c.y;
    this.uniforms.uNight.value = Math.min(1, Math.max(0, (9 - sunElevation) / 11));
    if (Math.abs(c.x - (this._cx ?? 1e9)) + Math.abs(c.z - this._cz) + Math.abs(c.y - this._cy) < 15) return;
    this._cx = c.x; this._cz = c.z; this._cy = c.y;
    const cambia = new Set();
    for (const e of this.ed) { const k = Math.hypot(e.x - c.x, e.z - c.z, (e.y0 - c.y) * 0.5) < e.cerca ? 1 : 0; if (k !== this.cerca[e.i]) { this.cerca[e.i] = k; cambia.add(e.villa ?? -1); } }
    if (!cambia.size) return;
    for (const { mesh, lista, col, tec, lejos, villa } of this.mallas) { // cerca: las piezas; lejos: la caja (o la pieza lejana de las casas)
      if (villa !== undefined && !cambia.has(villa)) continue;
      let n = 0; for (const [e, m, q, r] of lista) if (lejos ? !this.cerca[e.i] : this.cerca[e.i]) { mesh.setMatrixAt(n, m); if (col) { col.setXYZ(n, q[0], q[1], q[2]); tec.setXYZ(n, r[0], r[1], r[2]); } n++; }
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; if (col) { col.needsUpdate = true; tec.needsUpdate = true; }
    }
    if (!cambia.has(-1)) return;
    const m = new THREE.Matrix4();
    for (const { mesh, eds } of this.lejos) {
      let n = 0; const par = mesh.geometry.attributes.aPar;
      for (const e of eds) if (!this.cerca[e.i]) {
        const ux = Math.cos(e.rumbo), uz = Math.sin(e.rumbo); m.makeRotationY(Math.atan2(-uz, ux)); m.setPosition(e.x - this.ax, e.y0, e.z - this.az); m.multiply(new THREE.Matrix4().makeScale(e.largo, e.alto, e.ancho));
        mesh.setMatrixAt(n, m); par.setXYZW(n, e.hp, e.n, e.fam, 0); n++;
      }
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true; par.needsUpdate = true;
    }
  }
}
