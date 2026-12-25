// Cóndor andino (Vultur gryphus) procedural, un macho adulto: cuerpo negro, golilla blanca, cabeza pelada con cresta y
// alas anchas de 3,2 m con las primarias separadas como dedos y el panel blanco por encima. Las alas están hechas de
// plumas sueltas sobre un esqueleto de brazo, antebrazo y mano, así que se abren, baten y se pliegan como las de un ave.
// En tierra camina apoyando los pies; en el aire planea y solo aletea para subir. Misma interfaz que Cat (root, shade, update).
import * as THREE from 'three';
import { COMMON_VERT } from './shaders.js';
import { Piel, Huesos, dobla } from './cuerpo.js';

const VERT = /* glsl */ `
${COMMON_VERT}
#include <common>
#include <skinning_pars_vertex>
attribute vec4 aDat; // material, largo de la pluma 0..1, ancho de la pluma 0..1, matiz propio
varying vec3 vPos, vNrm, vViewPos, vViewNrm;
varying vec4 vDat;
void main() {
  vPos = position; vNrm = normal; vDat = aDat;
  #include <skinbase_vertex>
  #include <beginnormal_vertex>
  #include <skinnormal_vertex>
  vec3 transformed = position;
  #include <skinning_vertex>
  vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
  vViewPos = mv.xyz; vViewNrm = normalMatrix * objectNormal;
  gl_Position = logDepth(projectionMatrix * mv);
}`;
const FRAG = /* glsl */ `
uniform vec3 uSunDir, uSunColor, uAmbient;
uniform float uShade;
varying vec3 vPos, vNrm, vViewPos, vViewNrm;
varying vec4 vDat;
const vec3 BLACK = vec3(0.024, 0.023, 0.026), WHITE = vec3(0.60, 0.60, 0.58);
float hash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  float m = vDat.x, sheen = 1.0, px = length(vViewPos) * 0.0016; vec3 col = BLACK;
  bool arriba = gl_FrontFacing;                                        // de una pluma o del ala, la cara de encima
  float cerca = smoothstep(0.02, 0.006, px);                           // detalle que solo cabe de cerca
  if (m < 0.5) {                                                       // cuerpo: plumitas como escamas
    vec2 q = vec2(atan(vPos.x, vPos.y) * 6.0, vPos.z * 38.0); q.x += 0.5 * mod(floor(q.y), 2.0);
    col *= 0.85 + (0.9 * smoothstep(0.35, 0.05, fract(q.y)) + 0.5 * hash(floor(q))) * cerca;
  } else if (m < 2.5) {                                                // plumas de vuelo: 1 secundarias, 2 primarias y cola
    float cana = smoothstep(0.05, 0.015, abs(vDat.z - 0.5)), borde = smoothstep(0.36, 0.48, abs(vDat.z - 0.5));
    col *= 0.9 + 0.5 * vDat.w + 0.9 * cana * cerca;
    if (m < 1.5) col = arriba ? mix(WHITE * (0.86 + 0.14 * vDat.w), BLACK * 2.0, max(borde * 0.75, smoothstep(0.955, 0.985, vDat.y))) : mix(BLACK * 2.6, BLACK * 1.4, borde); // blancas solo por encima; el borde oscuro separa una de otra
    else if (!arriba) col = col * 1.5 + 0.006;
  } else if (m < 3.5) { col = WHITE * (1.0 + 0.25 * vnoise(vPos.xy * 90.0)) * (0.8 + 0.2 * vDat.w); sheen = 0.2; } // golilla de plumón
  else if (m < 4.5) {                                                  // cabeza y cuello pelados, con arrugas
    float a = vnoise(vec2(vPos.z * 170.0, atan(vPos.x, vPos.y - 0.08) * 2.5)); sheen = 0.15;
    col = mix(vec3(0.105, 0.058, 0.058), vec3(0.23, 0.140, 0.125), a);
    col = mix(col, vec3(0.32, 0.20, 0.11), smoothstep(0.095, 0.06, vPos.y) * 0.5);  // garganta amarillenta
    col = mix(col, vec3(0.10, 0.045, 0.05), smoothstep(0.142, 0.156, vPos.y) * 0.8); // cresta oscura
  } else if (m < 5.5) { col = mix(vec3(0.05, 0.045, 0.04), vec3(0.62, 0.56, 0.42), smoothstep(0.545, 0.575, vPos.z)); sheen = 0.6; } // pico: base oscura, punta marfil
  else if (m < 6.5) { col = vec3(0.20, 0.195, 0.19) * (0.8 + 0.4 * vnoise(vPos.xy * 120.0)); sheen = 0.1; } // tarsos y dedos grises
  else if (m < 7.5) {                                                  // cobertoras: hileras de plumas cortas; la última hilera ya es blanca
    vec2 q = vec2(vDat.z * 26.0, vDat.y * 5.0); float fila = floor(q.y); q.x += 0.5 * mod(fila, 2.0);
    float escama = smoothstep(0.30, 0.02, fract(q.y)) + 0.35 * smoothstep(0.38, 0.5, abs(fract(q.x) - 0.5));
    col *= 0.9 + (1.3 * escama + 0.5 * hash(vec2(floor(q.x), fila))) * cerca;
    float blanca = smoothstep(0.66, 0.70, vDat.y + 0.03 * sin(vDat.z * 163.0)) * smoothstep(0.84, 0.80, vDat.z) * smoothstep(0.10, 0.17, vDat.z);
    if (arriba) col = mix(col, WHITE * (0.9 - 0.35 * escama * cerca), blanca); else col = BLACK * 1.7;
  } else { col = vec3(0.09, 0.022, 0.012); sheen = 2.0; }              // ojo
  vec3 N = normalize(vViewNrm), V = normalize(-vViewPos);
  if (!gl_FrontFacing) N = -N;
  vec3 L = normalize((viewMatrix * vec4(uSunDir, 0.0)).xyz);
  float ndl = dot(N, L), wrap = clamp(ndl * 0.65 + 0.35, 0.0, 1.0);
  vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; float nu = dot(N, up);
  vec3 light = uSunColor * wrap * wrap * 0.85 * uShade + uAmbient * (0.62 + 0.38 * nu) + uSunColor * uShade * max(-nu, 0.0) * 0.06;
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  // El plumaje negro no es mate: con el sol encima devuelve un brillo azulado.
  vec3 c = col * light + sheen * (rim * 0.035 * vec3(0.8, 0.9, 1.15) + pow(max(dot(reflect(-L, N), V), 0.0), 14.0) * 0.045) * (uSunColor * uShade + uAmbient);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const { clamp, lerp } = THREE.MathUtils, suave = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), EJE = V3(0, 0, 1), LADO = V3(1, 0, 0), CERO = V3(), ARR = V3(0, 1, 0);
// Ala izquierda abierta y plegada, en metros y respecto del centro del cuerpo: dirección de brazo, antebrazo y mano. La derecha es su espejo.
const HOMBRO = V3(0.085, 0.072, 0.135), LARGO = [0.33, 0.47, 0.20];
const ABIERTA = [V3(0.955, 0.03, -0.29), V3(0.975, 0.0, 0.22), V3(0.985, 0.0, -0.17)], PLEGADA = [V3(0.17, -0.42, -0.89), V3(0.02, 0.36, 0.93), V3(-0.02, -0.16, -0.99)];
const NP = 9, NS = 13, NT = 11; // primarias, secundarias (con las terciarias del brazo) y timoneras
// Huesos: 0 cuerpo, 1 cuello, 2 cabeza, 3-8 patas (pierna, tarso, pie), 9 base de la cola, 10… timoneras, y por ala: brazo, antebrazo, mano, secundarias, primarias.
const COLA = 9, ALA = COLA + 1 + NT, POR_ALA = 3 + NS + NP;
// Cada pluma: de qué tramo nace y a qué altura de él, hacia dónde apunta abierta y plegada, largo y ancho.
const PLUMAS = [];
for (let i = 0; i < NS; i++) { const u = i / (NS - 1), br = u < 0.3; PLUMAS.push({ t: br ? 0 : 1, e: br ? 0.25 + u * 2.2 : (u - 0.3) / 0.7, ab: V3(lerp(-0.06, 0.20, u), 0, -1).normalize(), pl: V3(-0.05, lerp(-0.10, -0.20, u), -1).normalize(), l: lerp(0.36, 0.445, Math.sin(Math.min(1, u * 1.3) * 1.57)) - 0.03 * u, w: 0.092, m: 1 }); }
for (let i = 0; i < NP; i++) { const u = i / (NP - 1), a = lerp(0.30, 1.42, Math.pow(u, 0.9)); PLUMAS.push({ t: 2, e: 0.05 + 0.95 * u, ab: V3(Math.sin(a), 0, -Math.cos(a)), pl: V3(-0.07 + 0.02 * u, -0.10 - 0.04 * u, -1).normalize(), l: 0.44 + 0.16 * Math.sin(Math.PI * (0.18 + 0.62 * u)), w: 0.088, m: 2, u }); }

const P0 = V3(0.052, -0.075, -0.045), PIERNA = [0.175, 0.140], PIE_Y = 0.021; // cadera; pierna y tarso; altura del tobillo sobre el suelo
let geo = null;
const t1 = V3(), t2 = V3(), t3 = V3(), t4 = V3(), t5 = V3(), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e1 = new THREE.Euler(0, 0, 0, 'YXZ'), J = [V3(), V3(), V3(), V3()], DR = [V3(), V3(), V3()], ROL = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];

export class Condor {
  constructor(env, { scale = 1.0 } = {}) {
    this.root = new THREE.Group(); this.scale = scale; this.root.scale.setScalar(scale);
    this.shade = { value: 1 };
    this.hu = new Huesos(ALA + 2 * POR_ALA);
    this.legs = [1, -1].map((s) => ({ s, h: s > 0 ? 3 : 6, T: V3(s * 0.062, PIE_Y, 0.02), p: V3(s * 0.062, PIE_Y, 0.02), de: V3(), w: V3(), ap: false, paso: -1, alza: 0 }));
    this.air = 0; this.flap = 0; this.phase = 0; this.cycle = 0; this.bank = 0; this.pitch = 0; this.speedSmooth = 0; this.pliega = 1; this.toma = 0; this.golpe = 0; this.vg = 0; this.pica = 0; this.enAire = false; this.vyAnt = 0; this.corre = 0;
    this._up = V3(0, 1, 0); this._n = V3(); this._q = new THREE.Quaternion(); this._id = new THREE.Quaternion(); this._qi = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ');
    this._C = V3(); this._Q = new THREE.Quaternion(); this._cu = V3(); this._nl = V3(); this._planta = new THREE.Quaternion(); this._ca = V3();
    this._reposo(); if (!geo) geo = this._piel();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uSunDir: env.uSunDir, uSunColor: env.uSunColor, uAmbient: env.uAmbient, uLogF: env.uLogF, uShade: this.shade },
      vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide,
    });
    this.mesh = this.hu.malla(geo, this.mat); this.root.add(this.mesh);
  }
  // Pluma k de un ala con las articulaciones ya puestas en J y los giros en ROL: deja nacimiento, dirección y normal.
  _pluma(P, i, s, f, lev, a, d, n) {
    a.lerpVectors(J[P.t], J[P.t + 1], P.e); d.lerpVectors(P.ab, P.pl, f).normalize(); d.x *= s;
    n.set(s * 0.97 * f, 1 - 0.78 * f, 0.05).normalize();
    if (lev) d.applyAxisAngle(EJE, s * lev * (P.u ?? 0) * (1 - f)); // las puntas de las primarias se doblan hacia arriba con la carga
    d.applyQuaternion(ROL[P.t]); n.applyQuaternion(ROL[P.t]); n.addScaledVector(d, -n.dot(d)).normalize();
    a.addScaledVector(n, (P.m === 2 ? -0.004 : -0.006) - i * 0.0011); // cada pluma, una hoja sobre la siguiente
  }
  // f: plegado 0..1; b: altura del brazo, el antebrazo y la mano (rad); lev: cuánto se curvan las primarias
  _ala(s, f, b0, b1, b2, lev, C, Q) {
    const b = [b0, b1, b2], H = this.hu, base = ALA + (s > 0 ? 0 : POR_ALA);
    J[0].copy(HOMBRO); J[0].x *= s; J[0].applyQuaternion(Q).add(C);
    for (let i = 0; i < 3; i++) {
      const fi = i === 1 ? f : Math.min(1, f * 1.05); DR[i].lerpVectors(ABIERTA[i], PLEGADA[i], fi).normalize(); DR[i].x *= s;
      ROL[i].setFromAxisAngle(EJE, s * b[i] * (1 - f)).premultiply(Q); DR[i].applyQuaternion(ROL[i]); J[i + 1].copy(J[i]).addScaledVector(DR[i], LARGO[i]);
      t3.set(s * 0.97 * f, 1 - 0.78 * f, 0.05).applyQuaternion(ROL[i]); H.tramo(base + i, J[i], J[i + 1], t4.crossVectors(DR[i], t3));
    }
    PLUMAS.forEach((P, k) => { this._pluma(P, k, s, f, lev, t1, t2, t3); H.tramo(base + 3 + k, t1, t5.copy(t1).add(t2), t4.crossVectors(t2, t3)); });
  }
  _timonera(i, abre, baja, C, Q, a, d, n) { // cola: abanico que se abre y se cierra
    const u = (i / (NT - 1)) * 2 - 1; a.set(u * 0.045, 0.012 - Math.abs(u) * 0.004 + (0.5 - Math.abs(u)) * 0.002, -0.285 + Math.abs(u) * 0.012); d.set(Math.sin(u * abre), -Math.sin(baja), -Math.cos(u * abre)).normalize(); n.set(u * 0.14, 1, 0).normalize();
    a.applyQuaternion(Q).add(C); d.applyQuaternion(Q); n.applyQuaternion(Q); n.addScaledVector(d, -n.dot(d)).normalize(); a.addScaledVector(n, -Math.abs(i - (NT - 1) / 2) * 0.0015);
  }
  _reposo() { // la postura en que está modelada la piel: alas abiertas y planas, cuerpo horizontal, patas rectas
    const H = this.hu, C = CERO, Q = q2.identity(); for (const i of [0, 1, 2, COLA]) H.pon(i, C, Q);
    H.pon(1, this._cu.set(0, 0.045, 0.265), Q); H.pon(2, this._ca.set(0, 0.105, 0.445), Q);
    for (const L of this.legs) { t1.copy(P0); t1.x *= L.s; H.tramo(L.h, t1, t2.copy(t1).add(t3.set(0, -PIERNA[0], 0)), LADO); H.tramo(L.h + 1, t2, t1.copy(t2).add(t3.set(0, -PIERNA[1], 0)), LADO); H.pon(L.h + 2, t1, Q); }
    for (let i = 0; i < NT; i++) { this._timonera(i, 0.42, 0, C, Q, t1, t2, t3); H.tramo(COLA + 1 + i, t1, t5.copy(t1).add(t2), t4.crossVectors(t2, t3)); }
    for (const s of [1, -1]) this._ala(s, 0, 0, 0, 0, 0, C, q1.identity());
  }
  _piel() {
    const S = new Piel(); const hoja = (h, l, w, dat, forma) => { // pluma en el marco de su hueso: largo en +y, ancho en x, cara de arriba en +z
      const M = this.hu.h[h].matrixWorld, v = V3(), n = V3();
      S.lamina(4, 10, (u, k) => { const c = u - 0.5; v.set(c * w * forma(k), k * l, l * (dat[2] || 0) * k * k - c * c * 0.03).applyMatrix4(M); n.set(c * 0.5, 0, 1).transformDirection(M); return { p: v.toArray(), n: n.toArray(), dat: [dat[0], k, u, dat[1]], pesos: [[h, 1]] }; });
    };
    const punta = (k, r) => (k > 1 - r ? Math.sqrt(Math.max(0.0, 1 - ((k - 1 + r) / r) ** 2)) : 1), az = (i) => Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1;
    // Cuerpo y muslos emplumados.
    const cuerpo = [{ h: 0, a: [0, 0.004, 0.13], b: [0, 0.006, -0.12], ra: 0.128, rb: 0.105, sx: 0.98, k: 0.04 }, { h: 0, a: [0, -0.012, 0.17], b: [0, 0.028, 0.255], ra: 0.105, rb: 0.056, k: 0.04 }, { h: 0, a: [0, 0.006, -0.12], b: [0, 0.008, -0.33], ra: 0.098, rb: 0.03, k: 0.04 }];
    for (const s of [1, -1]) cuerpo.push({ h: s > 0 ? 3 : 6, a: [s * P0.x, P0.y + 0.02, P0.z], b: [s * P0.x, P0.y - 0.135, P0.z], ra: 0.056, rb: 0.027, k: 0.03, lado: s });
    S.funde(cuerpo, [-0.16, -0.29, -0.39, 0.16, 0.16, 0.34], 0.0125, { suave: 0.04, dat: () => [0, 0, 0, 0] });
    // Tarsos y pies: tres dedos largos adelante y uno corto atrás.
    for (const s of [1, -1]) {
      const h = s > 0 ? 3 : 6, x = s * P0.x, y1 = P0.y - PIERNA[0], y2 = y1 - PIERNA[1], z = P0.z, D = (dx, dz) => ({ h: h + 2, a: [x, y2, z], b: [x + dx, y2 - 0.008, z + dz], ra: 0.0125, rb: 0.0085, k: 0.008, suave: 0.012 });
      S.funde([{ h: h + 1, a: [x, y1 + 0.03, z], b: [x, y2, z], ra: 0.0165, rb: 0.0135, k: 0.008, suave: 0.012 }, D(0, 0.105), D(0.045, 0.085), D(-0.045, 0.085), D(0, -0.045)], [x - 0.07, y2 - 0.03, z - 0.08, x + 0.07, y1 + 0.06, z + 0.135], 0.0062, { dat: () => [6, 0, 0, 0] });
    }
    // Golilla: anillo de plumón, abierto por delante de la garganta en el macho.
    const g = []; for (let i = 0; i < 11; i++) { const a = -1.57 + 0.42 + (i / 10) * (6.283 - 0.84), r = 0.052; g.push({ h: i % 2 ? 0 : 1, a: [Math.cos(a) * r, 0.048 + Math.sin(a) * r * 0.95, 0.268 + 0.01 * Math.sin(a)], b: [Math.cos(a) * r * 1.12, 0.048 + Math.sin(a) * r, 0.246], ra: 0.029 + 0.005 * az(i), rb: 0.024, k: 0.014, suave: 0.05 }); }
    S.funde(g, [-0.11, -0.06, 0.2, 0.11, 0.15, 0.32], 0.0072, { dat: (x, y, z) => [3, 0, 0, az(x * 310 + y * 170 + z * 90)] });
    // Cuello y cabeza pelados, con la cresta del macho; pico ganchudo aparte.
    const cab = [{ h: 1, a: [0, 0.045, 0.25], b: [0, 0.095, 0.415], ra: 0.040, rb: 0.031, k: 0.02, suave: 0.06 }, { h: 2, a: [0, 0.108, 0.435], b: [0, 0.107, 0.475], ra: 0.036, rb: 0.028, k: 0.018, suave: 0.06 }, { h: 2, a: [0, 0.103, 0.48], b: [0, 0.101, 0.515], ra: 0.024, rb: 0.018, k: 0.015 }, { h: 2, a: [0, 0.146, 0.448], b: [0, 0.139, 0.505], ra: 0.0135, rb: 0.012, sx: 0.55, k: 0.008 }, { h: 1, a: [0, 0.058, 0.40], b: [0, 0.045, 0.34], ra: 0.013, rb: 0.010, sx: 0.6, k: 0.012, suave: 0.06 }];
    S.funde(cab, [-0.055, -0.01, 0.23, 0.055, 0.17, 0.545], 0.0052, { dat: () => [4, 0, 0, 0] });
    S.funde([{ h: 2, a: [0, 0.103, 0.51], b: [0, 0.102, 0.556], ra: 0.0185, rb: 0.0150, sx: 0.8, k: 0.01 }, { h: 2, a: [0, 0.101, 0.557], b: [0, 0.086, 0.573], ra: 0.0145, rb: 0.0065, sx: 0.8, k: 0.01 }], [-0.026, 0.07, 0.48, 0.026, 0.13, 0.59], 0.0045, { dat: () => [5, 0, 0, 0] });
    for (const s of [1, -1]) S.lamina(6, 10, (u, v) => { const a = v * 6.2832, t = u * 1.4, n = [s * Math.cos(t), Math.sin(t) * Math.cos(a), Math.sin(t) * Math.sin(a) * s]; return { p: [s * 0.0245 + n[0] * 0.0065, 0.116 + n[1] * 0.0065, 0.478 + n[2] * 0.0065], n, dat: [8, 0, 0, 0], pesos: [[2, 1]] }; });
    for (let i = 0; i < NT; i++) hoja(COLA + 1 + i, 0.34 - Math.abs(i / (NT - 1) - 0.5) * 0.05, 0.082, [2, az(i), 0], (k) => (0.6 + 0.4 * Math.min(1, k * 2)) * punta(k, 0.12));
    for (const s of [1, -1]) {
      const base = ALA + (s > 0 ? 0 : POR_ALA);
      PLUMAS.forEach((P, k) => hoja(base + 3 + k, P.l, P.w, [P.m, az(k + 3), P.m === 2 ? 0.10 : -0.03], P.m === 1 ? (q) => (0.75 + 0.25 * Math.min(1, q * 3)) * punta(q, 0.10) : (q) => lerp(1, 0.56, suave(0.30, 0.46, q)) * punta(q, 0.16))); // la primaria se angosta de golpe: de ahí los "dedos"
      // Brazo carnoso y cobertoras: el tercio delantero del ala, con espesor, sobre el nacimiento de las plumas.
      J[0].copy(HOMBRO).setX(s * HOMBRO.x); for (let i = 0; i < 3; i++) J[i + 1].copy(J[i]).addScaledVector(DR[i].copy(ABIERTA[i]).normalize().setX(s * ABIERTA[i].x), LARGO[i]);
      const X = [0, 1, 2, 3].map((i) => J[i].x * s), xb = X[0] - 0.075, xe = X[3] + 0.05;
      const px = PLUMAS.map((P) => { const a = J[P.t].clone().lerp(J[P.t + 1], P.e); return (z) => Math.abs(a.x) + (Math.min(P.ab.x, 1) / Math.max(0.35, -P.ab.z)) * (a.z - z); });
      const cobertora = (abajo) => S.lamina(30, 10, (uu, v) => {
        const u = s > 0 !== abajo ? uu : 1 - uu, x = lerp(xb, xe, u), i = x < X[1] ? 0 : x < X[2] ? 1 : 2, e = clamp((x - X[i]) / (X[i + 1] - X[i]), 0, 1), zj = lerp(J[i].z, J[i + 1].z, e);
        const zf = Math.max(zj + 0.018, lerp(HOMBRO.z + 0.03, J[2].z + 0.026, clamp((x - X[0]) / (X[2] - X[0]), 0, 1))) - 0.05 * suave(X[2], xe, x) - 0.03 * suave(X[0], xb, x), c = lerp(0.27, 0.235, u) * (1 - 0.72 * suave(X[2] - 0.05, xe, x)); // borde de ataque casi recto y cuerda
        const g = lerp(0.036, 0.013, Math.pow(u, 0.7)) * 3.2 * Math.sqrt(v) * (1 - v) * (abajo ? 0.45 : 1) + 0.0065 * v * (abajo ? 0 : 1);
        const y = lerp(J[i].y, J[i + 1].y, e) + (abajo ? -g - 0.004 * v : g), d = 0.10, W = [0, 0, 0];
        const a = suave(X[1] - d, X[1] + d, x), b = suave(X[2] - d * 0.6, X[2] + d * 0.6, x); W[0] = (1 - a); W[1] = a * (1 - b); W[2] = b; const pat = (1 - v) * 0.45 * Math.sin(Math.PI * clamp((x - X[0]) / (X[2] - X[0]), 0, 1)); // la membrana del borde cuelga entre hombro y muñeca
        const pesos = [[base, lerp(W[0], 0.5, pat)], [base + 1, lerp(W[1], 0.5, pat)], [base + 2, W[2] * (1 - pat)]]; const enC = suave(X[0] + 0.02, xb, x); if (enC > 0) { pesos.forEach((q) => (q[1] *= 1 - enC)); pesos.push([0, enC]); }
        // Hacia atrás la hoja sigue a las plumas que tapa: por eso al plegar el ala se cierra con ellas en vez de quedar tiesa.
        const z = zf - v * c, wp = suave(0.12, 0.60, v); let m = 0; while (m < px.length - 1 && px[m + 1](z) < x) m++;
        const xa = px[m](z), xc = m + 1 < px.length ? px[m + 1](z) : xa + 1, mz = clamp((x - xa) / (xc - xa), 0, 1);
        if (wp > 0) { pesos.sort((p, q) => q[1] - p[1]); pesos.length = 2; pesos.forEach((q) => (q[1] *= 1 - wp)); pesos.push([base + 3 + m, wp * (1 - mz)], [base + 3 + Math.min(px.length - 1, m + 1), wp * mz]); }
        return { p: [s * x, y, zf - v * c], dat: [7, v, u, 0], pesos };
      });
      cobertora(false); cobertora(true);
    }
    return S.geometria();
  }
  _suelo(x, z) { const f = this._sue, y = f ? f(x, z) : NaN, yp = this._py - (this._up.x * (x - this._px) + this._up.z * (z - this._pz)) / Math.max(0.2, this._up.y); return Math.abs(y - yp) < 0.3 ? y : yp; }
  _aMundo(p, o) { return o.copy(p).multiplyScalar(this.scale).applyQuaternion(this.root.quaternion).add(this.root.position); }
  _aLocal(p, o) { return o.copy(p).sub(this.root.position).applyQuaternion(this._qi).divideScalar(this.scale); }

  // Igual que Cat.update, más flap (0..1: cuánto aletea) y turn (rad/s: para ladearse en los virajes).
  update(dt, t, { x, y, z, heading, speed, normal, airborne, vy, flap = 0, turn = 0, spin = 0 }) {
    const k = (r) => 1 - Math.exp(-dt * r), salto = Math.hypot(x - this.root.position.x, z - this.root.position.z) > Math.max(2, speed * dt * 3 + 1);
    this._sue = normal.suelo; this._px = x; this._py = y; this._pz = z;
    const alto = airborne && this._sue ? y - this._sue(x, z) : 1e3;
    this.air += ((airborne ? 1 : 0) - this.air) * k(5); this.flap += (flap - this.flap) * k(6); this.speedSmooth += (speed - this.speedSmooth) * k(8);
    // Para posarse se frena: cuerpo erguido, cola abierta y patas adelante. En picada recoge las alas.
    this.toma += ((airborne ? suave(7, 1.5, alto) * suave(0.3, -0.7, vy) * suave(30, 16, speed) : 0) - this.toma) * k(4);
    this.pica += ((airborne ? suave(-5, -13, vy) : 0) - this.pica) * k(3);
    if (this.enAire && !airborne) this.vg = -clamp(-this.vyAnt * 0.05, 0, 0.7); this.enAire = airborne; if (airborne) this.vyAnt = vy;
    for (let i = 0, d = dt / 2; i < 2; i++) { this.vg += (-this.golpe * 170 - this.vg * 17) * d; this.golpe = clamp(this.golpe + this.vg * d, -0.08, 0.02); }
    const air = this.air, gnd = 1 - air, a = this.flap, tm = this.toma, v = this.speedSmooth / this.scale, anda = suave(0.1, 0.4, v) * gnd;
    this.phase = (this.phase + dt * Math.PI * 2 * (1.9 + 0.5 * a)) % (Math.PI * 2); const ph = this.phase;

    // Actitud: en tierra sigue la pendiente a medias; en el aire cabecea con la subida y se ladea en los virajes.
    const mece = (Math.sin(t * 0.83) * 0.028 + Math.sin(t * 1.9 + 1) * 0.014) * air * (1 - a); // planeando corrige todo el tiempo
    this.bank += (clamp(-turn * 0.62, -0.95, 0.95) * air - this.bank) * k(3.5);
    this.pitch += ((clamp(-Math.atan2(vy, Math.max(6, speed)) * 0.75, -0.6, 0.8) * (1 - tm) - 0.42 * tm) * air - this.pitch) * k(4);
    this.root.position.set(x, y, z); this.root.quaternion.setFromEuler(this._e.set(this.pitch, heading, this.bank + mece));
    if (gnd > 0.01) { this._up.lerp(airborne ? this._n.set(0, 1, 0) : normal, salto ? 1 : k(8)).normalize(); this._q.setFromUnitVectors(this._n.set(0, 1, 0), this._up); this.root.quaternion.premultiply(this._q.slerp(this._id, 1 - gnd * 0.5)); } else this._up.set(0, 1, 0);
    this._qi.copy(this.root.quaternion).invert();

    // --- pies: igual que en los gatos, el que apoya queda clavado en su punto del suelo. Al apurarse da trancos con las alas entreabiertas.
    this.corre += (suave(1.7, 3.2, v) * gnd - this.corre) * k(5); const co = this.corre;
    const lambda = lerp(Math.min(0.55, 0.24 + 0.24 * v), Math.max(0.6, v / 3.1), co), beta = Math.max(0.16, Math.min(lerp(0.62, 0.42, co), 0.31 / lambda)), S = beta * lambda; this.cycle = (this.cycle + (v / lambda) * dt) % 1;
    const cyc = this.cycle * Math.PI * 2, nl = this._nl.copy(this._up).applyQuaternion(this._qi), planta = this._planta.setFromUnitVectors(ARR, nl); nl.multiplyScalar(PIE_Y); // el cuerpo se inclina solo a medias con la ladera; los pies, del todo
    for (const L of this.legs) {
      const ph2 = (this.cycle + (L.s > 0 ? 0 : 0.5)) % 1, rx = L.s * lerp(0.062, 0.04, anda); if (salto) { L.ap = false; L.paso = -1; }
      if (airborne) { L.ap = false; L.paso = -1; t1.set(L.s * 0.05, lerp(-0.066, -0.215, tm), lerp(-0.335, 0.10, tm)); L.p.lerp(t1, k(6)); L.alza = 1 - tm; continue; }
      if (anda > 0.02) {
        L.paso = -1;
        if (ph2 < beta) {
          if (!L.ap) { this._aMundo(t1.set(rx, 0, 0.02 + S * (0.5 - ph2 / beta)), L.w); L.w.y = this._suelo(L.w.x, L.w.z); L.ap = true; }
          this._aLocal(L.w, L.p); L.p.add(nl); const ez = L.p.z - 0.02;
          if (Math.abs(ez) > S * 0.5 + 0.07 || Math.abs(L.p.x - rx) > 0.08) { L.p.z = 0.02 + clamp(ez, -S * 0.5 - 0.07, S * 0.5 + 0.07); L.p.x = rx + clamp(L.p.x - rx, -0.08, 0.08); this._aMundo(t2.copy(L.p).sub(nl), L.w); L.w.y = this._suelo(L.w.x, L.w.z); }
          L.alza = 0;
        } else {
          if (L.ap) { L.ap = false; L.de.copy(L.p); } const u = (ph2 - beta) / (1 - beta), e = u * u * (3 - 2 * u);
          this._aMundo(t1.set(rx, 0, 0.02 + S * 0.5), t2); t2.y = this._suelo(t2.x, t2.z); this._aLocal(t2, t1); t1.add(nl);
          L.p.lerpVectors(L.de, t1, e); L.alza = Math.sin(Math.PI * Math.pow(u, 0.8)); L.p.y += L.alza * lerp(0.082, 0.10, co);
        }
      } else {
        this._aMundo(t1.set(L.T.x, 0, 0.02), t3); t3.y = this._suelo(t3.x, t3.z); this._aLocal(t3, t2); t2.add(nl);
        if (L.paso < 0) { if (L.ap) { this._aLocal(L.w, L.p); L.p.add(nl); } const otra = this.legs[L.s > 0 ? 1 : 0].paso >= 0; if ((!L.ap || Math.hypot(L.p.x - t2.x, L.p.z - t2.z) > 0.035) && (!otra || !L.ap)) { L.paso = 0; L.de.copy(L.p); L.ap = false; } L.alza = 0; }
        if (L.paso >= 0) { L.paso = Math.min(1, L.paso + dt / 0.22); L.p.lerpVectors(L.de, t2, L.paso * L.paso * (3 - 2 * L.paso)); L.alza = Math.sin(Math.PI * L.paso); L.p.y += 0.055 * L.alza; if (L.paso >= 1) { L.paso = -1; L.ap = true; L.w.copy(t3); L.alza = 0; } }
      }
    }

    // --- cuerpo: erguido en tierra, horizontal en vuelo. Al andar se balancea de lado a lado sobre el pie que apoya.
    const up = lerp(0.72, 0.42, co) * gnd, C = this._C.set(Math.sin(cyc - 0.9) * 0.018 * anda, (0.372 - 0.024 * anda) * gnd + 0.05 * air + Math.sin(cyc * 2 + 0.5) * 0.010 * anda * (1 + co) + this.golpe * gnd - Math.sin(ph) * 0.055 * a * air + 0.002 * Math.sin(t * 1.7) * gnd, -0.03 * gnd);
    const Q = this._Q.setFromEuler(e1.set(-up + spin + Math.sin(cyc * 2) * 0.03 * anda - this.golpe * 2, 0, Math.sin(cyc - 0.9) * -0.07 * anda)), H = this.hu;
    H.pon(0, C, Q); H.pon(COLA, C, Q);

    // --- cuello y cabeza: en tierra el cuello sube en S y la cabeza va adelante; en vuelo se recoge. Al caminar cabecea.
    const mira = Math.sin(t * 0.37) * 0.7 * (Math.sin(t * 0.13) > 0.2 ? 1 : 0.25) * (1 - 0.6 * anda);
    q1.setFromEuler(e1.set(-0.42 * gnd + 0.10 * air + 0.10 * Math.sin(cyc * 2 + 0.8) * anda + 0.25 * co + 0.35 * tm + 0.03 * Math.sin(t * 0.6) + spin, mira * 0.35, 0));
    t1.set(0, 0.045, 0.265).applyQuaternion(Q).add(C); H.pon(1, t1, q1);
    t2.set(0, 0.06, 0.18).multiplyScalar(lerp(0.90, 0.70, air)).applyQuaternion(q1).add(t1); H.pon(2, t2, q1.setFromEuler(e1.set(0.16 * gnd + 0.20 * air - this.pitch * 0.6 * air + spin, mira, -(this.bank + mece) * 0.75)));

    // --- patas: rodilla bajo el plumaje, talón hacia atrás.
    for (const L of this.legs) {
      t1.copy(P0); t1.x *= L.s; t1.applyQuaternion(Q).add(C); t2.copy(L.p); if (spin) t2.sub(C).applyQuaternion(q1.setFromEuler(e1.set(spin, 0, 0))).add(C);
      dobla(t1, t2, PIERNA[0], PIERNA[1], t4.set(0, 0, airborne && !tm ? 0.3 : -1).applyQuaternion(Q), t3); H.tramo(L.h, t1, t3, LADO); H.tramo(L.h + 1, t3, t2, LADO);
      H.pon(L.h + 2, t2, q1.setFromEuler(e1.set(lerp(0.5 * L.alza, 2.7 * (1 - tm), airborne ? air : 0) + spin, L.s * 0.12, 0)).premultiply(airborne ? this._id : planta));
    }

    // --- cola: abanico corto; se abre para frenar y para virar.
    const abre = lerp(0.20, 0.40 + 0.25 * tm + 0.15 * Math.abs(this.bank), air), baja = 0.16 * gnd + (0.35 * tm + 0.05 * a * Math.sin(ph - 1)) * air;
    for (let i = 0; i < NT; i++) { this._timonera(i, abre, baja, C, Q, t1, t2, t3); H.tramo(COLA + 1 + i, t1, t5.copy(t1).add(t2), t4.crossVectors(t2, t3)); }

    // --- alas. Planeando van casi planas, con la mano apenas más alta; al batir, la bajada es amplia y extendida, y en la
    // subida la muñeca se dobla y el ala se acorta. La mano va atrasada respecto del brazo: de ahí el latigazo.
    this.pliega += ((airborne ? 0 : 1 - 0.30 * co - 0.25 * suave(0, -0.05, this.golpe)) - this.pliega) * k(airborne ? 7 : 3.2);
    const beat = Math.sin(ph), sube = suave(-0.15, 0.8, Math.cos(ph)) * a * air, lag = Math.sin(ph - 0.75), lag2 = Math.sin(ph - 1.25);
    const f = clamp(this.pliega + (0.24 * sube + 0.20 * this.pica) * (1 - this.pliega), 0, 1), carga = 0.30 + 0.22 * Math.abs(this.bank) + 0.30 * a * suave(0.2, -0.8, Math.cos(ph)) - 0.12 * this.pica;
    for (const s of [1, -1]) this._ala(s, f, 0.07 + beat * 0.52 * a + 0.20 * tm, 0.10 + lag * 0.68 * a + 0.16 * tm, 0.15 + lag2 * 0.85 * a + 0.10 * tm, carga, C, Q);
  }
}
