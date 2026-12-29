// Interior de la Plaza de Armas de San José de Maipo: suelo, jardines, pileta, faroles, escaños, maceteros, toldos y árboles.
// Fuentes: © colaboradores de OpenStreetMap (contorno, senderos, prados, sitio de la pileta y de cada árbol) y fotos de
// Wikimedia Commons: 21578647 y 21578648 (2012), 28757165 y 28757166 (2013), 33958551 (2012) y 146018833 a 146018838 (2009).
// Medido en OSM: plano y sitios. Visto en las fotos: formas, materiales y colores. Supuesto: medidas menores, alto de los
// árboles, especie de los que ninguna foto muestra y el sitio exacto de maceteros y toldos.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';

const CERCA = 420, LADO = 126, N = 420; // m a los que se arma; lado (m) y texels del plano de distancias
const C0 = [-33.64038, -70.3529], PILETA = [-0.1, -1.0]; // origen de todo lo que sigue, en metros (x al oriente, z al sur)
const PLAZA = [[-37.8, -42.7], [-43.6, 31.2], [-39.8, 37.6], [33.9, 43.2], [39.6, 41], [45.3, -35.1], [39.1, -38.9], [-33.9, -45.6]];
// Lo pavimentado suma, al norte, De La Inmaculada: en OSM es calle peatonal y en la foto 28757165 el suelo sigue hasta el pórtico.
const BORDE = [[-37.8, -42.7], ...PLAZA.slice(1, 6), [46.6, -50.8], [38.2, -51.6], [37.8, -55], [-8, -58.9], [-37.6, -61.4]];
const PRADOS = [[[8.4, 2.1], [31.6, 4.1], [29.3, 31.9], [28.3, 32.2], [5.8, 6.8], [7.6, 4.8]], [[7.9, -6.1], [34, -25.4], [31.7, 0], [9.7, -1.5], [8.4, -4]],
  [[-32.4, -2.5], [-9.2, 0.5], [-8.3, 3.5], [-36.3, 27.6]], [[-28.6, -33.1], [-8.1, -7.4], [-9.3, -2.8], [-32.1, -5.3], [-29.5, -32.2]]];
const JARDINERAS = [[1.2, -20.4, 4.7], [4, 17, 5.3]]; // redondas, con muro bajo de piedra
// [x, z, alto, forma]: formas de data/arboles_formas.json, o las tres de aquí (secuoya, cedro, ciruelo)
const ARBOLES = [
  [18.1, 8, 24, 'secuoya'], [1.8, -20.4, 17, 'cedro'], [4.2, 16.7, 16, 'cedro'], [24.4, 25.1, 6.5, 'ciruelo'], [28, 28.3, 6, 'ciruelo'], [-12.9, 26.1, 6, 'ciruelo'],
  [-11.2, 2, 13, 'palma_abanico'], [-2.3, 11.4, 11, 'palma_abanico'], [-25.7, 2.6, 3.6, 'palma_datilera'], [-26.3, 10.8, 7, 'caduco_medio'], [-33.2, 15.1, 8, 'caduco_medio'],
  [25.2, -8.3, 16, 'perenne_alto'], [29.4, -17.2, 18, 'perenne_alto'], [20.7, -28.4, 15, 'perenne_alto'], [13.2, -18.7, 14, 'perenne_alto'], [-14, -23.9, 14, 'perenne_alto'], [-23.2, -10.7, 13, 'perenne_alto'], [-23.8, -24.9, 12.5, 'perenne_alto'],
  [-34.8, 24.7, 9, 'caduco_medio'], [-24.8, 16.7, 8, 'caduco_medio'], [-25.9, 29.4, 9, 'caduco_medio'], [18.6, 33.4, 9, 'caduco_medio'], [-29.6, -8.7, 9, 'caduco_medio'], [-28.2, -31.7, 9, 'caduco_medio'], [-28.9, -25.1, 10, 'caduco_medio'], [-21.8, -34.1, 9, 'caduco_medio'], [-14.4, -36.3, 8, 'caduco_medio'], [-2.7, -34.8, 9, 'caduco_medio'], [8, -32.1, 9, 'caduco_medio'],
  [-39.1, -2.5, 11, 'platano'], [-38.5, -16.5, 11, 'platano'],
  ...[[43.6, -28.5], [43.5, -23.5], [43.1, -18.6], [42.6, -14.1], [42.1, -9], [41.9, -4.3], [41.5, 0.7], [41.2, 5.4], [40.3, 11.2], [39.9, 15.9], [39.5, 20.5], [38.7, 26.6]].map((p) => [...p, 6, 'platano']), // fila podada junto a Comercio
  [33.2, -36.9, 13, 'perenne_alto'], [29.4, -37.3, 15, 'perenne_alto'], [24.1, -37.7, 17, 'perenne_alto'], [18.9, -37.7, 14, 'perenne_alto'], // los oscuros de la foto 28757165
  ...[[14.2, -38.8], [9.2, -39.4], [4.3, -39.6], [-0.2, -40.4], [-5.9, -40.9], [-11.5, -41.5], [-17.3, -41.9], [-23.4, -42.2], [-28.1, -42.9], [-38.4, 35.5], [-33.8, 35.7], [-28.7, 36.5], [-19.2, 37.4], [-14.6, 37.6], [-10.1, 38.1], [-4.9, 38.5], [-0.5, 38.8], [3.7, 39.1], [8.2, 39.8], [15, 40.4], [19.7, 40.9], [24.2, 41.2]].map((p) => [...p, 5.5, 'parasol']),
];
const PROPIAS = new Set(['secuoya', 'cedro', 'ciruelo']);
const FIERRO = [0.018, 0.02, 0.02], BRONCE = [0.10, 0.115, 0.085], PIEDRA = [0.25, 0.235, 0.205], LISTON = [0.24, 0.13, 0.065], DUELA = [0.25, 0.155, 0.08], TRONCO = [0.062, 0.042, 0.032];

const dist = (P, x, z) => { // metros al borde del polígono; negativo adentro
  let d = 1e9, en = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const ax = P[i][0], az = P[i][1], bx = P[j][0], bz = P[j][1], ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez))), qx = x - ax - ex * t, qz = z - az - ez * t;
    d = Math.min(d, qx * qx + qz * qz); if (az > z !== bz > z && x < (ex * (z - az)) / ez + ax) en = !en;
  }
  d = Math.sqrt(d); return en ? -d : d;
};

export const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 aT; // tipo de superficie y dos coordenadas propias
varying vec3 vRel, vN, vCol, vT; varying vec2 vL, vXZ; varying float vW;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0); vRel = w.xyz - cameraPosition; vL = position.xz; vXZ = w.xz; vN = normal; vCol = color; vT = aT;
  gl_Position = logDepth(projectionMatrix * viewMatrix * w); vW = 1.0 + gl_Position.w; gl_Position.z = 0.0;
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform float uLogF, uNight; uniform vec2 uCoreSize; uniform sampler2D uShadow, uPlano;
varying vec3 vRel, vN, vCol, vT; varying vec2 vL, vXZ; varying float vW;
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float junta(vec2 p, vec2 paso, float ancho, float px) { vec2 q = abs(fract(p / paso) - 0.5) * paso; float d = min(paso.x * 0.5 - q.x, paso.y * 0.5 - q.y); return (1.0 - smoothstep(ancho, ancho + px, d)) * clamp(paso.y / (px * 3.0) - 0.4, 0.0, 1.0); }
void main() {
  gl_FragDepth = log2(vW) * uLogF * 0.5;
  float dist = length(vRel), shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel), tipo = floor(vT.x + 0.5), px = max(length(fwidth(vL)), 0.002), brillo = 0.0; vec3 V = vRel / dist, N = normalize(vN), col = vCol, emite = vec3(0.0);
  if (!gl_FrontFacing) N = -N;
  if (tipo == 1.0) { // suelo: el plano de distancias dice qué es prado y dónde termina la plaza
    vec2 S = (texture2D(uPlano, vL / ${LADO}.0 + 0.5).rg - 0.5) * 8.0; if (S.g > 0.0) discard;
    vec2 q = mat2(0.9955, 0.0945, -0.0945, 0.9955) * vL; float r = length(vL - vec2(${PILETA[0]}, ${PILETA[1]}));
    // adoquín de hormigón claro en hiladas, con franjas oscuras: anillo de la pileta y retícula de las explanadas
    vec2 g = abs(fract(q / vec2(5.2, 6.4)) - 0.5) * vec2(5.2, 6.4); float franja = 1.0 - smoothstep(0.32, 0.32 + px, min(2.6 - g.x, 3.2 - g.y));
    franja *= smoothstep(10.8, 10.9, r); franja = max(franja, (1.0 - smoothstep(0.3, 0.3 + px, abs(r - 7.7))));
    vec3 ado = mix(vec3(0.255, 0.23, 0.19), vec3(0.085, 0.086, 0.09), franja) * (0.88 + 0.24 * mix(0.5, h2(floor(q / vec2(0.25, 0.25))), clamp(0.12 / px, 0.0, 1.0))) * (0.9 + 0.2 * ruido(q * 0.6));
    ado *= 1.0 - 0.5 * junta(q, vec2(0.25, 0.25), 0.007, px);
    float n = ruido(vL * 1.3) * 0.6 + ruido(vL * 7.0) * 0.4, fino = mix(0.5, ruido(vL * vec2(38.0, 31.0)), clamp(0.05 / px, 0.0, 1.0));
    vec3 pasto = mix(vec3(0.075, 0.125, 0.022), vec3(0.145, 0.20, 0.04), n) * (0.7 + 0.6 * fino), tierra = vec3(0.115, 0.082, 0.055) * (0.75 + 0.5 * n);
    pasto = mix(tierra, pasto, smoothstep(0.12, 0.6, -S.r + (n - 0.5) * 0.5));
    float en = 1.0 - smoothstep(-0.5 * px, 0.5 * px, S.r); col = mix(ado, pasto, en);
    if (px < 0.05) N = normalize(N + en * vec3(fino - 0.5, 0.0, ruido(vL * 33.0 + 9.0) - 0.5) * 0.6);
  } else if (tipo == 2.0) { // agua baja y quieta: se ve el fondo claro y se refleja el cielo
    float t = uTime * 0.6; vec2 q = vL * 2.6; vec2 on = vec2(ruido(q + t) - ruido(q + vec2(0.35, 0.0) + t), ruido(q * 1.1 - t) - ruido(q * 1.1 + vec2(0.0, 0.35) - t)) * clamp(0.3 / px, 0.0, 1.0);
    vec3 fondo = mix(vec3(0.15, 0.15, 0.085), vec3(0.23, 0.22, 0.135), ruido(vL * 1.4 + on)) * (0.92 + 0.16 * ruido(vL * 9.0)); N = normalize(vec3(on.x * 0.16, 1.0, on.y * 0.16));
    vec3 R = reflect(V, N); float F = 0.02 + 0.98 * pow(1.0 - max(dot(-V, N), 0.0), 5.0); col = fondo * (1.0 - F); emite = skyColor(vec3(R.x, abs(R.y), R.z)) * F * 0.7;
  } else if (tipo == 3.0) { // manojo de hojas recortado
    vec2 u = vT.yz; float s = floor(h2(floor(vCol.rg * 997.0)) * 40.0), k = ruido(u * 5.0 + s) * 0.65 + ruido(u * 12.0 - s) * 0.35; if (k < 0.30 + 0.42 * dot(u, u)) discard;
    col *= 0.55 + 0.9 * k; brillo = 0.25;
  } else if (tipo == 4.0) col *= 0.8 + 0.4 * ruido(vec2(vT.y * 3.0, vT.z * 60.0)); // madera
  else if (tipo == 5.0) { // piedra en lajas: vT.y a lo largo, vT.z a lo ancho
    float l = floor(vT.y / 0.55), a = abs(fract(vT.y / 0.55 + 0.25 * step(0.3, vT.z)) - 0.5) * 0.55; col *= (0.8 + 0.4 * h2(vec2(l, floor(vT.z / 0.3)))) * (0.85 + 0.3 * ruido(vL * 9.0)); col *= 1.0 - 0.55 * (1.0 - smoothstep(0.012, 0.012 + px, 0.275 - a));
  } else if (tipo == 6.0) emite = vec3(1.0, 0.72, 0.38) * uNight * 1.6; // vidrio del farol
  else if (tipo == 7.0) { vec2 q = vec2(vL.x + vL.y * 0.8, vRel.y + cameraPosition.y + vL.y * 0.37 - vL.x * 0.29); q += vec2(ruido(q * 5.0), ruido(q.yx * 5.3 + 4.0)) * 0.35; float k = ruido(mat2(0.8, 0.6, -0.6, 0.8) * q * 14.0) * 0.6 + ruido(q * 31.0) * 0.4; col *= 0.45 + 1.1 * k; N = normalize(N + vec3(k - 0.5, 0.3, 0.5 - k)); } // seto
  col = mix(col, vec3(0.64, 0.68, 0.74), 0.88 * smoothstep(uSnowLine - 40.0, uSnowLine + 220.0, vRel.y + cameraPosition.y) * smoothstep(0.1, 0.7, N.y));
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.55 + 0.45 * N.y); float ndl = mix(max(dot(N, uSunDir), 0.0), 0.6 * max(uSunDir.y, 0.0) + 0.25, brillo);
  vec3 c = col * (uSunColor * ndl * shade + amb + vec3(0.30, 0.28, 0.24) * uSunColor * (0.5 - 0.5 * N.y) * max(uSunDir.y, 0.0) * 0.35 * shade) + emite;
  gl_FragColor = vec4(applyFog(c, cameraPosition.y, vRel, dist), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Malla {
  constructor() { this.pos = []; this.nrm = []; this.col = []; this.t = []; }
  v(p, n, c, t) { this.pos.push(p[0], p[1], p[2]); this.nrm.push(n[0], n[1], n[2]); this.col.push(c[0], c[1], c[2]); this.t.push(t[0], t[1], t[2]); }
  quad(P, n, c, T) { for (const i of [0, 1, 2, 0, 2, 3]) this.v(P[i], n[0].length ? n[i] : n, c, T[i]); }
  caja(x, y, z, sx, sy, sz, a, c, tipo = 0) { // apoyada en y; sx sobre su eje local x (misma convención de giro que Mesher.box)
    const co = Math.cos(a), si = Math.sin(a), P = (u, v, w) => [x + co * u * sx + si * w * sz, y + v * sy, z - si * u * sx + co * w * sz], h = 0.5;
    for (const [n, A, L, H] of [[[1, 0, 0], [[h, 0, -h], [h, 1, -h], [h, 1, h], [h, 0, h]], sz, sy], [[-1, 0, 0], [[-h, 0, h], [-h, 1, h], [-h, 1, -h], [-h, 0, -h]], sz, sy], [[0, 0, 1], [[h, 0, h], [h, 1, h], [-h, 1, h], [-h, 0, h]], sx, sy], [[0, 0, -1], [[-h, 0, -h], [-h, 1, -h], [h, 1, -h], [h, 0, -h]], sx, sy], [[0, 1, 0], [[-h, 1, -h], [-h, 1, h], [h, 1, h], [h, 1, -h]], sx, sz]])
      this.quad(A.map((p) => P(...p)), [co * n[0] + si * n[2], n[1], -si * n[0] + co * n[2]], c, [[tipo, 0, 0], [tipo, 0, H], [tipo, L, H], [tipo, L, 0]]);
  }
  // Pieza torneada: perfil de [radio, alto] de abajo arriba. onda(a, i): cuánto se corren [radio, alto] del punto i.
  torno(x, y, z, perfil, n, c, tipo = 0, onda = null) {
    const p = (i, k) => { const a = (k / n) * Math.PI * 2, o = onda ? onda(a, i) : [0, 0], r = perfil[i][0] + o[0]; return [x + Math.sin(a) * r, y + perfil[i][1] + o[1], z + Math.cos(a) * r]; };
    for (let i = 0; i + 1 < perfil.length; i++) {
      const dr = perfil[i + 1][0] - perfil[i][0], dy = perfil[i + 1][1] - perfil[i][1], l = Math.hypot(dr, dy) || 1, R = Math.max(perfil[i][0], perfil[i + 1][0]);
      for (let k = 0; k < n; k++) { const N = (q) => { const a = (q / n) * Math.PI * 2; return [(Math.sin(a) * dy) / l, -dr / l, (Math.cos(a) * dy) / l]; }, u0 = (k / n) * 6.2832 * R, u1 = ((k + 1) / n) * 6.2832 * R; this.quad([p(i, k), p(i, k + 1), p(i + 1, k + 1), p(i + 1, k)], [N(k), N(k + 1), N(k + 1), N(k)], c, [[tipo, u0, 0], [tipo, u1, 0], [tipo, u1, l], [tipo, u0, l]]); }
    }
  }
  hoja(p, u, v, n, c) { this.quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [p[0] + u[0] * a + v[0] * b, p[1] + u[1] * a + v[1] * b, p[2] + u[2] * a + v[2] * b]), n, c, [[3, -1, -1], [3, 1, -1], [3, 1, 1], [3, -1, 1]]); }
  malla(mat) {
    const g = new THREE.BufferGeometry(); for (const [k, a] of [['position', this.pos], ['normal', this.nrm], ['color', this.col], ['aT', this.t]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, 3));
    return new THREE.Mesh(g, mat);
  }
}

export class PlazaArmas {
  constructor({ hf, env, shadowTex, manifest, liviana = false }) {
    this.hf = hf; this.liviana = liviana; this.group = new THREE.Group(); this.noche = { value: 0 }; this.redondos = []; // [x, z, radio, alto]: lo que choca
    this.cx = (C0[1] - manifest.core.west) * manifest.mPerDegLon; this.cz = (manifest.core.north - C0[0]) * manifest.mPerDegLat;
    this.u = { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uNight: this.noche, uPlano: { value: null } };
  }
  dentro(x, z, P = BORDE) { x -= this.cx; z -= this.cz; return Math.abs(x) < 62 && Math.abs(z) < 62 && dist(P, x, z) < 0; }
  // De la zona salen los árboles genéricos de la plaza y entran los de OSM; alrededor, el cono oscuro pasa a siempreverde.
  filtra(d, formas) {
    if (this.cx < d.x0 || this.cx > d.x0 + 4096 || this.cz < d.z0 || this.cz > d.z0 + 4096) return d;
    const id = (f) => formas.findIndex((q) => q.id === f) + 1, cono = id('conifera_cono'), A = d.trees, T = new Float32Array(A.length + ARBOLES.length * 4); let n = 0;
    for (let k = 0; k < A.length; k += 4) { const x = A[k], z = A[k + 1], e = A[k + 3]; if (!this.dentro(x, z, PLAZA)) { T[n++] = x; T[n++] = z; T[n++] = A[k + 2]; T[n++] = cono && e === -cono && Math.hypot(x - this.cx, z - this.cz) < 130 && A[k + 2] >= 12 && id('perenne_alto') ? -id('perenne_alto') : e; } }
    for (const [x, z, h, f] of ARBOLES) if (!PROPIAS.has(f)) { T[n++] = this.cx + x; T[n++] = this.cz + z; T[n++] = h; T[n++] = id(f) ? -id(f) : 2; }
    return { ...d, trees: T.slice(0, n) };
  }
  choca(x, z, y) {
    if (Math.abs(x - this.cx) > 60 || Math.abs(z - this.cz) > 60) return [x, z];
    for (const [a, b, r, h] of this.redondos) { const dx = x - this.cx - a, dz = z - this.cz - b, l = Math.hypot(dx, dz), R = r + 0.3; if (l < R && l > 1e-4 && !(y !== undefined && y > this.hf.height(x, z, true) + h)) { x = this.cx + a + (dx / l) * R; z = this.cz + b + (dz / l) * R; } }
    return [x, z];
  }
  piso(x, z) { return this.malla && this.dentro(x, z) ? this.hf.height(x, z, true) + 0.05 : -Infinity; }
  update(camera, elev) {
    this.noche.value = 1 - Math.min(1, Math.max(0, (elev + 5) / 7)); const d = Math.hypot(camera.position.x - this.cx, camera.position.z - this.cz);
    if (!this.malla && d < CERCA) { this.pasos ??= this._pasos(); const t = performance.now(); while (performance.now() - t < 4 && !this.pasos.next().done); } // de a 4 ms por cuadro
    this.group.visible = d < 2500;
  }
  arma() { for (const _ of this._pasos()); }
  *_plano() { // distancias (±4 m) al borde de los prados y al de la plaza
    const D = new Uint8Array(N * N * 4), P = LADO / N;
    for (let j = 0; j < N; j++) { yield; for (let i = 0; i < N; i++) {
      const x = (i + 0.5) * P - LADO / 2, z = (j + 0.5) * P - LADO / 2; let s = 4; const b = dist(BORDE, x, z);
      if (b < 1) { for (const g of PRADOS) s = Math.min(s, dist(g, x, z)); for (const [a, c, r] of JARDINERAS) s = Math.min(s, Math.hypot(x - a, z - c) - r); if (s > 1) for (const [a, c] of ARBOLES) s = Math.min(s, Math.hypot(x - a, z - c) - 0.55); }
      const k = (j * N + i) * 4; D[k] = Math.max(0, Math.min(255, (s / 8 + 0.5) * 255)); D[k + 1] = Math.max(0, Math.min(255, (b / 8 + 0.5) * 255)); D[k + 3] = 255;
    } }
    const t = new THREE.DataTexture(D, N, N); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }
  *_pasos() {
    const hf = this.hf, M = new Malla(), y0 = hf.height(this.cx, this.cz, true), L = this.liviana, h = (x, z) => hf.height(this.cx + x, this.cz + z, true) - y0 + 0.05; this.u.uPlano.value = yield* this._plano();
    let sem = 7; const az = () => ((sem = (Math.imul(sem, 1664525) + 1013904223) >>> 0) / 4294967296);
    { // suelo, en celdas de 1 m que siguen el relieve
      const H = new Map(), alto = (i, j) => { const k = i * 1000 + j; let v = H.get(k); if (!v) { const y = h(i, j); H.set(k, (v = [y])); } return v; }, T = [1, 0, 0];
      for (let j = -62; j < 47; j++) { yield; for (let i = -46; i < 48; i++) {
        if (dist(BORDE, i + 0.5, j + 0.5) > 0.8) continue; const a = alto(i, j), b = alto(i, j + 1), c = alto(i + 1, j + 1), d = alto(i + 1, j);
        const n = new THREE.Vector3(a[0] - d[0], 1, a[0] - b[0]).normalize().toArray(); M.quad([[i, a[0], j], [i, b[0], j + 1], [i + 1, c[0], j + 1], [i + 1, d[0], j]], n, [1, 1, 1], [T, T, T, T]);
      } }
    }
    const laja = (x, z, r0, r1, y, alto, n) => M.torno(x, y - 0.3, z, [[r1, 0], [r1, alto + 0.3], [r0, alto + 0.3], [r0, 0]], n, PIEDRA, 5);
    yield;
    { // pileta: pretil ancho de lajas, agua baja, disco claro al centro y fuente de fierro fundido de tres platos
      const [x, z] = PILETA, y = h(x, z), n = L ? 40 : 64; laja(x, z, 2.8, 3.4, y, 0.42, n); this.redondos.push([x, z, 3.4, 0.42]); // medida en la foto 21578648 con la cámara a 1,75 m; OSM solo da el sitio
      M.torno(x, y + 0.22, z, [[2.82, 0], [0.01, 0]], n, [1, 1, 1], 2); M.torno(x, y, z, [[0.86, 0.1], [0.86, 0.26], [0.01, 0.27]], n, [0.33, 0.30, 0.23]);
      // Fuente en unidades de su plato grande; E la lleva a la medida de la foto (1,8 m de alto)
      const E = 0.56, B = y + 0.27, pie = (e, k) => [[0.26, 0], [0.26, 0.05], [0.15, 0.09], [0.13, 0.16], [0.2, 0.25], [0.2, 0.32], [0.12, 0.42], [0.17, 0.62], [0.19, 0.78], [0.12, 0.94], [0.17, 1]].map(([r, v]) => [r * k, v * e]);
      const plato = (r) => [[0.1, 0], [r * 0.45, 0.05], [r * 0.85, 0.13], [r, 0.2], [r * 0.97, 0.21], [r * 0.8, 0.15], [r * 0.3, 0.09], [0.05, 0.09]], ola = (r, k) => (a, i) => (i > 1 && i < 6 ? [Math.cos(a * k) * r * 0.045 * E, Math.cos(a * k) * r * 0.035 * E] : [0, 0]), m = L ? 10 : 16, q = L ? 36 : 72;
      const pieza = (v, P, k, c, o) => M.torno(x, B + v * E, z, P.map(([a, b]) => [a * E, b * E]), k, c, 0, o);
      pieza(0, [[0.62, 0], [0.62, 0.05], [0.4, 0.08], [0.4, 0.13], [0.2, 0.15]], 8, BRONCE); pieza(0.13, pie(0.95, 1), m, BRONCE); pieza(1.03, plato(1.02), q, [0.27, 0.26, 0.21], ola(1.02, 12));
      pieza(1.15, pie(0.85, 0.95), m, BRONCE); pieza(1.95, plato(0.64), q, [0.25, 0.245, 0.2], ola(0.64, 10)); pieza(2.06, pie(0.5, 0.6), m, BRONCE); pieza(2.51, plato(0.33), L ? 24 : 48, [0.22, 0.22, 0.18], ola(0.33, 8));
      pieza(2.6, [[0.09, 0], [0.05, 0.1], [0.07, 0.3], [0.05, 0.36], [0.02, 0.4], [0.035, 0.44], [0.005, 0.52]], m, BRONCE);
    }
    for (const [x, z, r] of JARDINERAS) { const y = h(x, z), T = [1, 0, 0]; laja(x, z, r - 0.4, r, y, 0.5, L ? 30 : 48); this.redondos.push([x, z, r, 0.5]); for (let k = 0; k < 32; k++) { const p = (q) => [x + Math.sin((q / 32) * 6.2832) * (r - 0.38), y + 0.4, z + Math.cos((q / 32) * 6.2832) * (r - 0.38)]; M.quad([[x, y + 0.45, z], p(k), p(k + 1), [x, y + 0.45, z]], [0, 1, 0], [1, 1, 1], [T, T, T, T]); } }
    // Setos bajos por el borde interior de los prados, en los lados que dan a las diagonales y a la explanada de Comercio.
    for (const [g, l, alto] of [[0, 3, 0.75], [0, 1, 0.6], [1, 0, 0.7], [1, 1, 0.6], [2, 2, 0.65], [3, 0, 0.7]]) {
      const P = PRADOS[g], [ax, bz] = P[l], [cx, dz] = P[(l + 1) % P.length], len = Math.hypot(cx - ax, dz - bz), ux = (cx - ax) / len, uz = (dz - bz) / len, s = dist(P, (ax + cx) / 2 - uz * 0.5, (bz + dz) / 2 + ux * 0.5) < 0 ? 1 : -1;
      for (let t = 2.2; t < len - 1.2; t += 1.25) { if (az() < 0.06) continue; const x = ax + ux * t - uz * 0.75 * s, z = bz + uz * t + ux * 0.75 * s, k = az(); M.caja(x, h(x, z) - 0.05, z, 1.3, alto * (0.88 + 0.24 * k), 0.7 + 0.15 * k, Math.atan2(-uz, ux), t < 8 ? [0.035, 0.06, 0.018] : [0.13 + 0.04 * k, 0.15 + 0.03 * k, 0.022], 7);
        for (let i = 0; i < (L ? 2 : 5); i++) { const a = az() * 6.28, e = 0.2 + az() * 0.1, u = (az() - 0.5) * 1.1, w = (az() - 0.5) * 0.7, c = t < 8 ? [0.04, 0.07, 0.02] : [0.15 + az() * 0.05, 0.18, 0.025]; M.hoja([x + ux * u - uz * w, h(x, z) + alto * (0.75 + az() * 0.3), z + uz * u + ux * w], [Math.cos(a) * e, 0, Math.sin(a) * e], [0, e, 0], [0, 1, 0], c); } }
    }
    yield;
    // Faroles de fierro negro: basa torneada, fuste y linterna de cuatro caras con remate.
    const farol = (x, z) => {
      const y = h(x, z), n = L ? 6 : 10; M.torno(x, y - 0.05, z, [[0.2, 0], [0.2, 0.12], [0.13, 0.2], [0.15, 0.45], [0.09, 0.62], [0.1, 0.72], [0.055, 0.8], [0.045, 3.2], [0.08, 3.25], [0.05, 3.32], [0.1, 3.4]], n, FIERRO);
      M.torno(x, y + 3.35, z, [[0.1, 0], [0.17, 0.42]], 4, [0.5, 0.48, 0.4], 6); M.torno(x, y + 3.77, z, [[0.23, 0], [0.2, 0.05], [0.09, 0.2], [0.04, 0.26], [0.05, 0.31], [0.005, 0.4]], n, FIERRO); this.redondos.push([x, z, 0.15, 9]);
    };
    for (const [ux, uz] of [[39.5, -32.6], [33.7, 39.7], [-42, 34.5], [-33.5, -39.5], [36.6, 3.1], [-37.3, -3.4]]) { const l = Math.hypot(ux, uz); for (let d = 11; d < l - 7; d += 13) farol((ux * d - uz * 1.75) / l, (uz * d + ux * 1.75) / l); }
    for (let z = -34; z < 28; z += 6.1) farol(33.4 - z * 0.075, z); // cada 6 m junto al prado (foto 28757165)
    // Escaños de listones claros con costados de fierro.
    const escano = (x, z, a) => {
      const y = h(x, z), s = Math.sin(a), c = Math.cos(a), p = (u, v) => [x + c * u + s * v, z - s * u + c * v];
      for (let i = 0; i < 4; i++) { const q = p(0, -0.2 + i * 0.13); M.caja(q[0], y + 0.42, q[1], 2.2, 0.035, 0.1, a, LISTON, 4); }
      for (let i = 0; i < 4; i++) { const q = p(0, 0.27 + i * 0.03); M.caja(q[0], y + 0.5 + i * 0.12, q[1], 2.2, 0.095, 0.035, a, LISTON, 4); }
      for (const k of [-1, 1]) { let q = p(k * 0.98, 0.02); M.caja(q[0], y + 0.36, q[1], 0.05, 0.05, 0.52, a, FIERRO); M.caja(q[0], y + 0.62, q[1], 0.05, 0.04, 0.5, a, FIERRO); for (const v of [-0.22, 0.26]) { q = p(k * 0.98, v); M.caja(q[0], y - 0.05, q[1], 0.05, v > 0 ? 1.0 : 0.7, 0.05, a, FIERRO); } }
    };
    for (const g of [28, 66, 112, 152, 205, 248, 292, 335]) { const a = (g * Math.PI) / 180; escano(PILETA[0] + Math.sin(a) * 9.4, PILETA[1] + Math.cos(a) * 9.4, a); } // de cara a la pileta, contra los prados
    for (const z of [-26, -16.3, -6.6, 3.2, 13.6, 23.6]) escano(41.1 - (z + 26) * 0.09, z, Math.PI / 2 - 0.097); // entre los troncos, de espaldas a la calle
    for (const [x, z] of [[-34.6, -20], [-35.8, -11], [-37.8, 9], [-39, 18]]) escano(x, z, -Math.PI / 2 - 0.09);
    yield;
    // Medios toneles con flores.
    const tonel = (x, z) => {
      const y = h(x, z), n = L ? 10 : 16; M.torno(x, y + 0.13, z, [[0.4, 0], [0.48, 0.24], [0.5, 0.45], [0.46, 0.46], [0.45, 0.4], [0.01, 0.41]], n, DUELA, 4); for (const [r, v] of [[0.435, 0.06], [0.49, 0.2], [0.508, 0.36]]) M.torno(x, y + 0.13 + v, z, [[r, 0], [r + 0.012, 0.05]], n, FIERRO);
      for (let i = 0; i < 3; i++) { const a = i * 2.094; M.caja(x + Math.sin(a) * 0.44, y - 0.05, z + Math.cos(a) * 0.44, 0.09, 0.4, 0.12, a, [0.16, 0.05, 0.03], 4); }
      for (let i = 0; i < (L ? 5 : 9); i++) { const a = az() * 6.28, r = az() * 0.3, e = 0.13 + az() * 0.09, f = az(); M.hoja([x + Math.sin(a) * r, y + 0.62 + az() * 0.08, z + Math.cos(a) * r], [Math.cos(a) * e, 0, -Math.sin(a) * e], [0, e, 0], [0, 1, 0], f < 0.35 ? [0.5, 0.3 + az() * 0.1, 0.02] : [0.06 + az() * 0.02, 0.12, 0.03]); }
      this.redondos.push([x, z, 0.5, 0.6]);
    };
    for (const g of [45, 100, 130, 180, 232, 270, 312, 358]) { const a = (g * Math.PI) / 180; tonel(PILETA[0] + Math.sin(a) * 5.4, PILETA[1] + Math.cos(a) * 5.4); }
    for (let z = -31; z < 28; z += 6.1) tonel(33 - z * 0.075, z);
    // Toldos de la feria: carpa de cuatro aguas con faldón, patas de fierro y mesa. Los azules del poniente se ven en 2025.
    const toldo = (x, z, c, a = -0.09) => {
      const y = h(x, z), co = Math.cos(a), si = Math.sin(a), p = (u, v, w) => [x + co * u + si * w, y + v, z - si * u + co * w];
      for (const u of [-1.45, 1.45]) for (const w of [-1.45, 1.45]) { const q = p(u, 0, w); M.caja(q[0], y - 0.05, q[2], 0.05, 2.25, 0.05, a, [0.3, 0.3, 0.31]); }
      const E = [[-1.5, -1.5], [-1.5, 1.5], [1.5, 1.5], [1.5, -1.5]]; for (let i = 0; i < 4; i++) { const A = E[i], B = E[(i + 1) % 4], n0 = [(A[0] + B[0]) / 3, 0, (A[1] + B[1]) / 3], n = (v) => { const l = Math.hypot(1, v); return [(co * n0[0] + si * n0[2]) / l, v / l, (-si * n0[0] + co * n0[2]) / l]; }, T = [0, 0, 0]; M.quad([p(A[0], 2.2, A[1]), p(B[0], 2.2, B[1]), p(0, 3.05, 0), p(0, 3.05, 0)], n(1.8), c, [T, T, T, T]); M.quad([p(A[0], 1.92, A[1]), p(B[0], 1.92, B[1]), p(B[0], 2.2, B[1]), p(A[0], 2.2, A[1])], n(0), c.map((v) => v * 0.85), [T, T, T, T]); }
      M.caja(x, y - 0.05, z, 0.8, 0.8, 2.2, a, c.map((v) => 0.03 + v * 0.45)); this.redondos.push([x, z, 0.8, 1]);
    };
    const AZUL = [0.025, 0.05, 0.2], MORADO = [0.07, 0.04, 0.18]; for (const [z, c] of [[3.5, AZUL], [7, MORADO], [13, AZUL], [21.5, AZUL]]) toldo(-35.2 - z * 0.09, z, c);
    toldo(38.2, 10, [0.42, 0.10, 0.24]); toldo(39.3, -1, AZUL); toldo(37.2, 21, [0.5, 0.38, 0.05]);
    for (const [x, z, alto, f] of ARBOLES) if (PROPIAS.has(f)) { yield; this._arbol(M, x, h(x, z) + (f === 'cedro' ? 0.35 : -0.1), z, alto, f, az); }
    yield;
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: FRAG, vertexColors: true, side: THREE.DoubleSide });
    this.malla = M.malla(mat); this.malla.position.set(this.cx, y0, this.cz); this.malla.updateMatrixWorld(); this.malla.matrixAutoUpdate = false; this.group.add(this.malla); this.triangulos = M.pos.length / 9;
  }
  // Las tres especies que el juego no tiene: ramas en pisos (cedro), cono denso de ramas caídas (secuoya) y copa redonda granate (ciruelo).
  _arbol(M, x, y, z, H, f, az) {
    const paso = this.liviana ? 1.6 : 1, r0 = f === 'secuoya' ? 0.75 : f === 'cedro' ? 0.42 : 0.12, base = f === 'secuoya' ? 4.2 : f === 'cedro' ? 3.6 : H * 0.36; this.redondos.push([x, z, r0, 9]);
    M.torno(x, y, z, [[r0 * 1.5, 0], [r0 * 1.12, 0.5], [r0, 1.4], [r0 * 0.8, base + 1], [r0 * 0.12, f === 'ciruelo' ? H * 0.75 : H * 0.96]], 9, f === 'ciruelo' ? [0.07, 0.055, 0.05] : TRONCO, 4);
    const mata = (r, a, yy, e, cae, c) => { // manojo a r del tronco: una hoja tendida, que cae hacia afuera, y otra parada
      const s = Math.sin(a), k = Math.cos(a), p = [x + s * r, y + yy, z + k * r], n = [s * 0.55, 0.8, k * 0.55];
      M.hoja(p, [k * e * 0.8, 0, -s * e * 0.8], [s * e, -cae * e, k * e], n, c); M.hoja(p, [s * e, -cae * e, k * e], [k * 0.2 * e, -0.62 * e, -s * 0.2 * e], [k * 0.5 + s * 0.4, 0.6, k * 0.4 - s * 0.5], c);
    };
    if (f === 'ciruelo') { for (let i = 0; i < 120 / paso; i++) { const u = az() * 2 - 1, a = az() * 6.283, q = Math.sqrt(1 - u * u), R = H * 0.33 * (0.55 + 0.45 * Math.sqrt(az())), t = az(); mata(q * R, a, H * 0.66 + u * R * 1.02, H * 0.09 * paso ** 0.5, 0.3, [0.075 + 0.045 * t, 0.018 + 0.012 * t, 0.018 + 0.01 * t]); } return; }
    for (let v = base, piso = 0; v < H; v += (f === 'cedro' ? 1.25 : 0.72) * paso ** 0.5, piso++) {
      const t = (v - base) / (H - base), R = f === 'cedro' ? 7 * (1 - t ** 1.6) * (0.8 + 0.35 * az()) + 0.4 : 4.7 * (1 - t) ** 0.75 * (0.85 + 0.3 * az()) + 0.25, ramas = Math.max(4, Math.round((f === 'cedro' ? 10 : 14) * (0.45 + 0.55 * (1 - t))));
      for (let i = 0; i < ramas; i++) { const a = ((i + az() * 0.7) / ramas) * 6.283 + piso * 1.9, l = R * (0.75 + 0.35 * az()); for (let r = l; r > 0.5; r -= 1.35 * paso) { const k = az(), o = 0.6 + 0.4 * (r / l); mata(r, a + (az() - 0.5) * 0.35, v + (f === 'cedro' ? 0.25 * r * 0.3 : -0.32 * r) + (az() - 0.5) * 0.4, (f === 'cedro' ? 1.15 : 1.05) * paso ** 0.4, f === 'cedro' ? 0.12 : 0.65, f === 'cedro' ? [(0.026 + 0.014 * k) * o, (0.044 + 0.018 * k) * o, (0.028 + 0.01 * k) * o] : [(0.022 + 0.012 * k) * o, (0.036 + 0.016 * k) * o, (0.017 + 0.007 * k) * o]); } }
    }
  }
}
