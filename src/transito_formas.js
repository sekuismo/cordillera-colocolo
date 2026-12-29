// Lo que transito.js dibuja de nuevo, en dos llamadas: una malla con la moto de reparto, la bicicleta, la carga del camión
// de gas, la tolva de la basura, el letrero del furgón escolar y las puertas abiertas de la micro (cada instancia muestra una
// sola pieza), y otra con las lentes de los semáforos. Sin marcas, textos ni patentes.
import * as THREE from 'three';
import { ATMOS_GLSL } from './shaders.js';

export const MOTO = 0, BICI = 1, GAS = 2, BASURA = 3, ESCOLAR = 4, PUERTAS = 5;
const MAXP = 90, MAXL = 260;
// Materiales: 0 negro, 1 color de la instancia (ropa y caja), 2 fierro, 3 piel, 4 naranja, 5 luz roja, 6 amarillo, 7 verde oscuro, 8 oscuro
function geometria() {
  const P = [], N = [], A = [], I = [];
  const cara = (q, pieza, mat) => {
    const [a, b, c] = q, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1, o = P.length / 3;
    for (const p of q) { P.push(...p); N.push(n[0] / l, n[1] / l, n[2] / l); A.push(pieza, mat); }
    I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  };
  const caja = (x, y, z, w, h, d, pieza, mat) => {
    const [a, b, c, e, f, g] = [x - w / 2, x + w / 2, y, y + h, z - d / 2, z + d / 2];
    cara([[a, c, g], [b, c, g], [b, e, g], [a, e, g]], pieza, mat); cara([[b, c, f], [a, c, f], [a, e, f], [b, e, f]], pieza, mat); cara([[a, c, f], [a, c, g], [a, e, g], [a, e, f]], pieza, mat);
    cara([[b, c, g], [b, c, f], [b, e, f], [b, e, g]], pieza, mat); cara([[a, e, g], [b, e, g], [b, e, f], [a, e, f]], pieza, mat);
  };
  // barra inclinada en el plano del avance, de (z0, y0) a (z1, y1)
  const barra = (x, z0, y0, z1, y1, w, h, pieza, mat) => {
    const dz = z1 - z0, dy = y1 - y0, l = Math.hypot(dz, dy), nz = (-dy / l) * (h / 2), ny = (dz / l) * (h / 2), a = x - w / 2, b = x + w / 2;
    const q = (s, k) => [[a, y0 + ny * k, z0 + nz * k], [b, y0 + ny * k, z0 + nz * k], [b, y1 + ny * k, z1 + nz * k], [a, y1 + ny * k, z1 + nz * k]][s];
    cara([q(0, 1), q(1, 1), q(2, 1), q(3, 1)].reverse(), pieza, mat); cara([q(0, -1), q(1, -1), q(2, -1), q(3, -1)], pieza, mat);
    for (const [s, t] of [[1, 2], [3, 0]]) cara([q(s, -1), q(s, 1), q(t, 1), q(t, -1)], pieza, mat);
  };
  const rueda = (z, r, ancho, pieza) => { for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.2832, b = ((i + 1) / 10) * 6.2832; barra(0, z + Math.cos(a) * r, r + Math.sin(a) * r, z + Math.cos(b) * r, r + Math.sin(b) * r, ancho, ancho, pieza, 0); } for (let i = 0; i < 3; i++) { const a = (i / 3) * 3.1416; barra(0, z - Math.cos(a) * r, r - Math.sin(a) * r, z + Math.cos(a) * r, r + Math.sin(a) * r, 0.015, 0.015, pieza, 2); } };
  const persona = (z, asiento, adelante, manos, pieza, casco) => {
    for (const x of [-0.11, 0.11]) { barra(x, z, asiento + 0.03, z + 0.36, asiento - 0.04, 0.12, 0.13, pieza, 0); barra(x, z + 0.36, asiento - 0.04, z + 0.42, asiento - 0.46, 0.1, 0.11, pieza, 0); }
    barra(0, z - 0.02, asiento + 0.04, z + adelante, asiento + 0.58, 0.34, 0.22, pieza, 1);
    for (const x of [-0.2, 0.2]) barra(x, z + adelante, asiento + 0.52, manos[0], manos[1], 0.08, 0.08, pieza, 1);
    caja(0, asiento + 0.62, z + adelante + 0.05, 0.17, 0.22, 0.19, pieza, 3); caja(0, asiento + 0.76, z + adelante + 0.05, 0.22, casco, 0.24, pieza, casco > 0.1 ? 8 : 2);
  };
  // moto de reparto con su caja atrás
  rueda(-0.66, 0.3, 0.11, MOTO); rueda(0.68, 0.3, 0.09, MOTO);
  caja(0, 0.34, 0.02, 0.24, 0.32, 0.66, MOTO, 2); barra(0, -0.55, 0.72, 0.2, 0.74, 0.22, 0.16, MOTO, 0); caja(0, 0.62, 0.3, 0.28, 0.26, 0.36, MOTO, 8);
  barra(0, 0.68, 0.3, 0.45, 1.02, 0.08, 0.08, MOTO, 2); caja(0, 1.02, 0.45, 0.62, 0.05, 0.05, MOTO, 0); caja(0, 0.86, 0.58, 0.16, 0.16, 0.1, MOTO, 2);
  caja(0, 0.82, -0.72, 0.46, 0.44, 0.42, MOTO, 1); caja(0, 0.7, -0.93, 0.14, 0.08, 0.03, MOTO, 5);
  persona(-0.22, 0.82, 0.14, [0.45, 1.05], MOTO, 0.16);
  // bicicleta
  rueda(-0.52, 0.33, 0.035, BICI); rueda(0.54, 0.33, 0.035, BICI);
  barra(0, -0.52, 0.33, 0.02, 0.33, 0.04, 0.035, BICI, 2); barra(0, -0.52, 0.33, -0.18, 0.82, 0.04, 0.035, BICI, 2); barra(0, 0.02, 0.33, -0.2, 0.9, 0.04, 0.045, BICI, 2);
  barra(0, -0.18, 0.82, 0.36, 0.84, 0.04, 0.045, BICI, 2); barra(0, 0.02, 0.33, 0.36, 0.84, 0.04, 0.05, BICI, 2); barra(0, 0.54, 0.33, 0.35, 0.98, 0.04, 0.035, BICI, 2);
  caja(0, 0.98, 0.35, 0.46, 0.035, 0.035, BICI, 0); caja(0, 0.9, -0.21, 0.11, 0.05, 0.25, BICI, 0);
  persona(-0.2, 0.9, 0.27, [0.35, 1.0], BICI, 0.1);
  // gas: cilindros parados en el pick-up
  for (const x of [-0.56, -0.19, 0.19, 0.56]) for (const z of [-2.3, -1.9, -1.5]) { caja(x, 0.78, z, 0.3, 0.62, 0.3, GAS, 4); caja(x, 1.4, z, 0.12, 0.08, 0.12, GAS, 2); }
  for (const x of [-0.82, 0.82]) { caja(x, 1.3, -1.9, 0.04, 0.05, 1.35, GAS, 2); for (const z of [-2.55, -1.25]) caja(x, 0.9, z, 0.05, 0.45, 0.05, GAS, 2); }
  // basura: la tolva atrás de la caja del camión, con dos luces arriba
  caja(0, 0.75, -3.25, 2.06, 1.75, 0.55, BASURA, 7); caja(0, 0.55, -3.42, 2.1, 0.45, 0.3, BASURA, 8); for (const x of [-0.8, 0.8]) caja(x, 3.04, -2.7, 0.16, 0.12, 0.16, BASURA, 6);
  // furgón escolar: el letrero amarillo sobre el techo (sin letras)
  caja(0, 1.93, -0.1, 1.15, 0.26, 0.09, ESCOLAR, 6); caja(0, 2.02, -0.04, 0.8, 0.07, 0.01, ESCOLAR, 0); caja(0, 2.02, -0.16, 0.8, 0.07, 0.01, ESCOLAR, 0);
  // puertas abiertas de la micro, por la derecha (x negativo): el hueco oscuro y las hojas hacia afuera
  for (const z of [4.95, 0.5]) { caja(-1.285, 0.42, z, 0.03, 2.18, 1.1, PUERTAS, 0); caja(-1.3, 0.34, z, 0.16, 0.06, 1.1, PUERTAS, 6); for (const s of [-0.57, 0.57]) caja(-1.42, 0.46, z + s, 0.3, 2.1, 0.05, PUERTAS, 8); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aM', new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I);
  return g;
}
const COMUN = /* glsl */ `
uniform float uLogF;
varying vec3 vRel, vN, vCol; varying float vSol, vPres, vLuz;
void pon(vec3 rel) { vRel = rel; vec4 p = projectionMatrix * viewMatrix * vec4(rel + cameraPosition, 1.0); p.z = (log2(max(1e-6, 1.0 + p.w * 0.996)) * uLogF - 1.0) * p.w; gl_Position = p; }`;
const VERT = /* glsl */ `
${COMUN}
attribute vec2 aM;            // pieza y material
attribute vec4 iP;            // posición relativa a la cámara y rumbo
attribute vec4 iV;            // inclinación, presencia, sol, freno
attribute vec3 iQ;            // pieza, color, escala de largo
const vec3 ROPA[4] = vec3[4](vec3(0.30, 0.025, 0.02), vec3(0.02, 0.07, 0.22), vec3(0.62, 0.30, 0.01), vec3(0.025, 0.13, 0.06));
void main() {
  if (abs(aM.x - iQ.x) > 0.5 || iV.y <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 p = position, n = normal; p.z *= iQ.z;
  float cp = cos(iV.x), sp = sin(iV.x), co = cos(iP.w), si = sin(iP.w);
  p = vec3(p.x, cp * p.y + sp * p.z, cp * p.z - sp * p.y); n = vec3(n.x, cp * n.y + sp * n.z, cp * n.z - sp * n.y);
  float m = aM.y;
  vCol = m < 0.5 ? vec3(0.012) : m < 1.5 ? ROPA[int(mod(iQ.y, 4.0))] : m < 2.5 ? vec3(0.09, 0.095, 0.10) : m < 3.5 ? vec3(0.28, 0.15, 0.09) : m < 4.5 ? vec3(0.62, 0.17, 0.012) : m < 5.5 ? vec3(0.3, 0.01, 0.01) : m < 6.5 ? vec3(0.65, 0.42, 0.01) : m < 7.5 ? vec3(0.02, 0.14, 0.05) : vec3(0.03, 0.032, 0.036);
  vLuz = m > 4.5 && m < 5.5 ? 0.25 + iV.w : 0.0; vSol = iV.z; vPres = iV.y;
  vN = vec3(co * n.x + si * n.z, n.y, co * n.z - si * n.x);
  pon(iP.xyz + vec3(co * p.x + si * p.z, p.y, co * p.z - si * p.x));
}`;
const VERT_L = /* glsl */ `
${COMUN}
attribute vec4 iP;            // centro relativo a la cámara y rumbo
attribute vec4 iQ;            // color (0 verde, 1 ámbar, 2 rojo), encendida, ancho, fondo
void main() {
  vec3 p = position * vec3(iQ.z, iQ.z * (iQ.w > 0.1 ? 0.88 : 1.0), iQ.w); float co = cos(iP.w), si = sin(iP.w);
  if (iQ.w < 0.1 && abs(position.x * position.y) > 0.1) p.xy *= 0.75; // las esquinas, adentro: la lente se ve redonda
  vec3 c = iQ.x < 0.5 ? vec3(0.02, 0.8, 0.45) : iQ.x < 1.5 ? vec3(1.0, 0.5, 0.02) : vec3(1.0, 0.03, 0.02);
  vCol = iQ.y > 0.5 ? c : c * 0.06; vLuz = iQ.y; vSol = 1.0; vPres = 1.0; vN = vec3(si * normal.z + co * normal.x, normal.y, co * normal.z - si * normal.x);
  pon(iP.xyz + vec3(co * p.x + si * p.z, p.y, co * p.z - si * p.x));
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform float uNoche;
varying vec3 vRel, vN, vCol; varying float vSol, vPres, vLuz;
void main() {
  if (vPres < 0.999 && vPres <= fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.68 + 0.32 * N.y);
  vec3 c = vCol * (uSunColor * max(dot(N, uSunDir), 0.0) * vSol * sombraDe(vRel) + amb * (0.62 + 0.38 * vSol)) + vec3(1.0, 0.70, 0.38) * vCol * uNoche * 0.35;
  c = mix(c, vCol * 1.3, min(1.0, vLuz));
  gl_FragColor = vec4(applyFog(c, cameraPosition.y, vRel, length(vRel)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

function tanda(geo, max, campos, material) {
  const s = campos.reduce((m, [, k]) => m + k, 0), a = new Float32Array(max * s), b = new THREE.InstancedInterleavedBuffer(a, s, 1); b.setUsage(THREE.DynamicDrawUsage);
  let o = 0; for (const [k, n] of campos) { geo.setAttribute(k, new THREE.InterleavedBufferAttribute(b, n, o)); o += n; }
  geo.instanceCount = 0; const mesh = new THREE.Mesh(geo, material); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false;
  const rango = { start: 0, count: 0 };
  return { a, b, s, max, n: 0, mesh, cierra() { geo.instanceCount = this.n; mesh.visible = this.n > 0; if (this.n) { rango.count = this.n * s; b.updateRanges.length = 0; b.updateRanges.push(rango); b.needsUpdate = true; } } };
}

export class Extras {
  constructor(env, uNoche) {
    const mat = (vertexShader) => new THREE.ShaderMaterial({ uniforms: { ...env, uNoche }, vertexShader, fragmentShader: FRAG });
    this.p = tanda(geometria(), MAXP, [['iP', 4], ['iV', 4], ['iQ', 3]], mat(VERT));
    const caja = new THREE.BoxGeometry(1, 1, 1), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', caja.attributes.position); g.setAttribute('normal', caja.attributes.normal); g.setIndex(caja.index);
    this.l = tanda(g, MAXL, [['iP', 4], ['iQ', 4]], mat(VERT_L));
    this.meshes = [this.p.mesh, this.l.mesh];
  }
  empieza() { this.p.n = this.l.n = 0; }
  pon(pieza, x, y, z, giro, inc, pres, sol, freno, tono = 0, largo = 1) {
    const t = this.p; if (t.n >= t.max) return; const a = t.a; let i = t.n++ * t.s;
    a[i++] = x; a[i++] = y; a[i++] = z; a[i++] = giro; a[i++] = inc; a[i++] = pres; a[i++] = sol; a[i++] = freno; a[i++] = pieza; a[i++] = tono % 4; a[i] = pieza === MOTO || pieza === BICI || pieza === PUERTAS ? 1 : largo;
  }
  lampara(x, y, z, giro, color, on, ancho, fondo) {
    const t = this.l; if (t.n >= t.max) return; const a = t.a; let i = t.n++ * t.s;
    a[i++] = x; a[i++] = y; a[i++] = z; a[i++] = giro; a[i++] = color; a[i++] = on ? 1 : 0; a[i++] = ancho; a[i] = fondo;
  }
  cierra() { this.p.cierra(); this.l.cierra(); }
}
