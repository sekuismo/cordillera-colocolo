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
void main() {
  vec4 w = instanceMatrix * vec4(position, 1.0);
  vRel = w.xyz + uAnchorRel; vW = w.xyz; vN = normalize(mat3(instanceMatrix) * normal); vCol = color; vLuz = aLuz;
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
${LUZ}
void main() {
  float dist = length(vRel);
  vec3 col = vCol; if (vLuz > 0.5) col *= 1.0 + uVar * (hash(floor(vW.xz / 1.7) + floor(vW.y / 2.7) * 3.7 + 11.0) - 0.5) * 2.0; // vidrios desparejos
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
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.luz = []; }
  quad(a, b, c, d, n, col, luz = 0) { for (const p of [a, b, c, a, c, d]) { this.pos.push(...p); this.nrm.push(...n); this.col.push(...col); this.luz.push(luz); } }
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
const FAMILIAS = { block, torre };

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
    const X = villas.flatMap((v) => v.edificios.map((e) => e.x)), Z = villas.flatMap((v) => v.edificios.map((e) => e.z));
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
    for (const v of villas) {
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
    this.tris = this.mallas.reduce((s, { mesh, lista }) => s + (mesh.geometry.attributes.position.count / 3) * lista.length, 0);
  }
  // Dentro de una huella de conjunto (con margen m)
  en(x, z, m = 1) {
    for (const e of this.ed) {
      const dx = x - e.x, dz = z - e.z; if (dx * dx + dz * dz > (e.largo + e.ancho) ** 2) continue;
      const ux = Math.cos(e.rumbo), uz = Math.sin(e.rumbo), t = dx * ux + dz * uz, s = -dx * uz + dz * ux;
      if (Math.abs(t) < e.largo / 2 + m && Math.abs(s) < e.ancho / 2 + m) return true;
    }
    return false;
  }
  // Saca de los datos de una zona las casas genéricas (y los árboles) que caen dentro de las huellas.
  filtra(d) {
    if (!this.ed.some((e) => e.x > d.x0 - 100 && e.x < d.x0 + 4196 && e.z > d.z0 - 100 && e.z < d.z0 + 4196)) return d;
    const saca = (A, n, m) => { if (!A) return A; const o = []; for (let k = 0; k < A.length; k += n) if (!this.en(A[k], A[k + 1], m)) for (let i = 0; i < n; i++) o.push(A[k + i]); return o.length === A.length ? A : new Float32Array(o); };
    return { ...d, bld: saca(d.bld, 6, 1), trees: saca(d.trees, 4, 0.3) };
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
    let cambia = false;
    for (const e of this.ed) { const k = Math.hypot(e.x - c.x, e.z - c.z, (e.y0 - c.y) * 0.5) < e.cerca ? 1 : 0; if (k !== this.cerca[e.i]) { this.cerca[e.i] = k; cambia = true; } }
    if (!cambia) return;
    for (const { mesh, lista } of this.mallas) { // cerca: las piezas; lejos: la caja
      let n = 0; for (const [e, m] of lista) if (this.cerca[e.i]) mesh.setMatrixAt(n++, m);
      mesh.count = n; mesh.visible = n > 0; mesh.instanceMatrix.needsUpdate = true;
    }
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
