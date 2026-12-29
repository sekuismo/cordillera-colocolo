// Plaza Ñuñoa, al sur de Irarrázaval: odeón, senderos, prados con solera, escaños, faroles, parrón, juegos, pileta y árboles.
// Sitios y contornos: © colaboradores de OpenStreetMap (plaza_nunoa_datos.js). Formas, materiales y colores: fotos de Wikimedia Commons
// (Rjcastillo 2023, Carlos Figueroa 2020, Tommy Boy 2021, Rodrigo Fernández 2015, Crilling 2019) y de kaart_3 en Mapillary (2024).
// Estimado: medidas menores, el lado largo del odeón, alto y especie de los árboles que ninguna foto muestra de cerca.
import * as THREE from 'three';
import { ATMOS_GLSL } from './shaders.js';
import { Malla, VERT, PlazaArmas } from './plaza_armas.js';
import { PARQUE, PRADOS, JARDINERAS, TIERRA, ESCANOS, FAROLES, BASUREROS, ARBOLES } from './plaza_nunoa_datos.js';

const OX = 19105, OZ = 45001.6, CERCA = 700, VISIBLE = 1500; // origen en el juego y metros a los que se arma y se ve
const X0 = -26, Z0 = -42, AN = 88, LA = 168, NX = 352, NZ = 672; // plano de distancias: esquina, tamaño (m) y texels
const OD = [0.45, 0.55], PISO = 0.8, PILETA = [14.1, 113.6, 3.2], CANCHA = [-0.9, 73.2, 9.1], JUEGOS = [33.2, 75.5, 9.1], PARRON = [[22, 37.9], [21.6, 45.4], [41.6, 46.4], [42, 38.8]];
const GRADAS = 5, HUELLA = 0.3, CUERPO = [2.45, 3.65, 0.65]; // medio ancho, medio largo y ochava del odeón
const TERRACOTA = [0.27, 0.066, 0.046], OCRE = [0.60, 0.29, 0.03], CAL = [0.6, 0.56, 0.49], PIEDRA = [0.38, 0.37, 0.34], HORMIGON = [0.33, 0.325, 0.31], AMARILLO = [0.5, 0.3, 0.045], VERDE = [0.014, 0.055, 0.035], ROJO = [0.27, 0.035, 0.022], GRIS = [0.085, 0.095, 0.105], NEGRO = [0.02, 0.02, 0.022];

const BORDE = PARQUE.map(([x, z]) => (x < -14 && z > -36 && z < 118 ? [x - 1.7, z] : [x, z])); // la vereda poniente llega hasta la solera de la calle
export const caja = (P) => [Math.min(...P.map((p) => p[0])), Math.max(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[1]))];
export const dist = (P, x, z) => { // metros al borde del polígono; negativo adentro
  let d = 1e9, en = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const ax = P[i][0], az = P[i][1], ex = P[j][0] - ax, ez = P[j][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))), qx = x - ax - ex * t, qz = z - az - ez * t;
    d = Math.min(d, qx * qx + qz * qz); if (az > z !== P[j][1] > z && x < (ex * (z - az)) / ez + ax) en = !en;
  }
  d = Math.sqrt(d); return en ? -d : d;
};
const octo = (hx, hz, c) => [[-hx + c, -hz], [hx - c, -hz], [hx, -hz + c], [hx, hz - c], [hx - c, hz], [-hx + c, hz], [-hx, hz - c], [-hx, -hz + c]]; // desde el norponiente, mirando al norte primero
const enOcto = (x, z, [hx, hz, c]) => { x = Math.abs(x); z = Math.abs(z); return x < hx && z < hz && x + z < hx + hz - c; };

// Material de la plaza; `franjas` agrega dibujo al adoquín (la mitad norte: plaza_nunoa_norte.js).
export const fragPlaza = ({ X0, Z0, AN, LA, PILETA, CANCHA, JUEGOS }, franjas = '') => /* glsl */ `
${ATMOS_GLSL}
uniform float uLogF, uNight; uniform vec2 uCoreSize; uniform sampler2D uShadow, uPlano;
varying vec3 vRel, vN, vCol, vT; varying vec2 vL, vXZ; varying float vW;
float h2(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float ruido(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float junta(vec2 p, vec2 paso, float ancho, float px) { vec2 q = abs(fract(p / paso) - 0.5) * paso; float d = min(paso.x * 0.5 - q.x, paso.y * 0.5 - q.y); return (1.0 - smoothstep(ancho, ancho + px, d)) * clamp(paso.y / (px * 3.0) - 0.4, 0.0, 1.0); }
void main() {
  float dist = length(vRel), tipo = floor(vT.x + 0.5);
  gl_FragDepth = log2(vW - (tipo == 1.0 ? min(0.35, vW * 0.012) : 0.0)) * uLogF * 0.5;
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel), px = max(length(fwidth(vL)), 0.002), brillo = 0.0; vec3 V = vRel / dist, N = normalize(vN), col = vCol, emite = vec3(0.0);
  if (!gl_FrontFacing) N = -N;
  if (tipo == 1.0) { // suelo: el plano dice qué es prado, tierra, jardinera y dónde termina la plaza
    vec4 S = (texture2D(uPlano, (vL - vec2(${X0}.0, ${Z0}.0)) / vec2(${AN}.0, ${LA}.0)) - 0.5) * 2.0; if (S.g > 0.0) discard;
    float sur = smoothstep(89.0, 90.0, vL.y), vereda = 1.0 - smoothstep(-12.6, -12.4, vL.x + vL.y * 0.043), m = ruido(vL * 0.5);
    // adoquín hexagonal beige de los senderos; pastelón claro con franjas hacia la pileta sur; baldosa gris en la vereda poniente
    vec2 h = vec2(vL.x / 0.26, vL.y / 0.225), c = floor(h); vec2 a = fract(h) - 0.5; a.x = fract(a.x + 0.5 * mod(c.y, 2.0) + 0.5) - 0.5;
    float jh = smoothstep(0.42, 0.5, max(abs(a.x), abs(a.y) * 0.58 + abs(a.x) * 0.5)) * clamp(0.09 / px - 0.4, 0.0, 1.0);
    vec3 ado = mix(vec3(0.345, 0.255, 0.18), vec3(0.40, 0.315, 0.235), h2(c + step(0.0, a.x))) * (1.0 - 0.4 * jh);
    vec2 r = vL - vec2(${PILETA[0]}, ${PILETA[1]}); float R = length(r), an = atan(r.y, r.x) * 7.639; // 48 gajos
    float fr = (1.0 - smoothstep(0.03, 0.03 + px, abs(fract(an) - 0.5) * R * 0.131)) * clamp(0.12 / px, 0.0, 1.0);
    ado = mix(ado, vec3(0.37, 0.33, 0.275) * (1.0 - 0.45 * fr), sur);
    ado = mix(ado, vec3(0.30, 0.29, 0.27) * (1.0 - 0.3 * junta(vL, vec2(0.4), 0.006, px)), vereda) * (0.86 + 0.24 * m);${franjas}
    float n = ruido(vL * 1.3) * 0.6 + ruido(vL * 7.0) * 0.4, fino = mix(0.5, ruido(vL * vec2(38.0, 31.0)), clamp(0.05 / px, 0.0, 1.0));
    vec3 tierra = vec3(0.27, 0.205, 0.145) * (0.8 + 0.4 * n), pasto = mix(vec3(0.040, 0.068, 0.016), vec3(0.082, 0.115, 0.028), n) * (0.7 + 0.6 * fino);
    pasto = mix(pasto, tierra * 0.5, 0.6 * smoothstep(0.6, 0.9, ruido(vL * 0.33 + 5.0))); // pelones bajo los árboles
    float en = 1.0 - smoothstep(-0.5 * px, 0.5 * px, S.r); col = mix(ado, tierra, 1.0 - smoothstep(-0.5 * px, 0.5 * px, S.b)); col = mix(col, pasto, en);
    col = mix(col, vec3(0.095, 0.065, 0.045) * (0.7 + 0.6 * n), 1.0 - smoothstep(-0.5 * px, 0.5 * px, S.a));
    float dc = length(vL - vec2(${CANCHA[0]}, ${CANCHA[1]})), dj = length(vL - vec2(${JUEGOS[0]}, ${JUEGOS[1]}));
    col = mix(col, vec3(0.25, 0.25, 0.24) * (0.9 + 0.2 * m), 1.0 - smoothstep(9.0, 9.0 + px, dc)); col = mix(col, vec3(0.38, 0.31, 0.215) * (0.85 + 0.3 * n), 1.0 - smoothstep(9.0, 9.0 + px, dj));
    if (px < 0.05) N = normalize(N + en * vec3(fino - 0.5, 0.0, ruido(vL * 33.0 + 9.0) - 0.5) * 0.6);
  } else if (tipo == 2.0) { // agua
    float t = uTime * 0.6; vec2 q = vL * 2.6; vec2 on = vec2(ruido(q + t) - ruido(q + vec2(0.35, 0.0) + t), ruido(q * 1.1 - t) - ruido(q * 1.1 + vec2(0.0, 0.35) - t)) * clamp(0.3 / px, 0.0, 1.0);
    N = normalize(vec3(on.x * 0.16, 1.0, on.y * 0.16)); vec3 R = reflect(V, N); float F = 0.02 + 0.98 * pow(1.0 - max(dot(-V, N), 0.0), 5.0); col *= (0.85 + 0.3 * ruido(vL * 1.4 + on)) * (1.0 - F); emite = skyColor(vec3(R.x, abs(R.y), R.z)) * F * 0.7;
  } else if (tipo == 3.0) { // manojo de hojas recortado
    vec2 u = vT.yz; float s = floor(h2(floor(vCol.rg * 997.0)) * 40.0), k = ruido(u * 5.0 + s) * 0.65 + ruido(u * 12.0 - s) * 0.35; if (k < 0.30 + 0.42 * dot(u, u)) discard;
    col *= 0.55 + 0.9 * k; brillo = 0.25;
  } else if (tipo == 4.0) col *= 0.8 + 0.4 * ruido(vec2(vT.y * 3.0, vT.z * 60.0)); // madera
  else if (tipo == 5.0) { // piedra tosca
    vec2 q = vT.yz * 3.4 + vec2(ruido(vT.yz * 5.0), ruido(vT.zy * 5.0 + 7.0)) * 0.5; float f = floor(q.y); q.x = q.x * 0.7 + f * 0.43; vec2 b = abs(fract(q) - 0.5); col *= (0.72 + 0.5 * h2(vec2(floor(q.x), f))) * (0.85 + 0.3 * ruido(vT.yz * 11.0)) * (1.0 - 0.5 * smoothstep(0.4, 0.5, max(b.x, b.y)) * clamp(0.1 / px, 0.0, 1.0));
  } else if (tipo == 6.0) emite = vec3(1.0, 0.78, 0.5) * uNight * 1.6; // globo o vidrio del farol
  else if (tipo == 8.0) { // teja de arcilla: canales que bajan por vT.z, hiladas de 0,33 m
    float f = abs(fract(vT.y / 0.24) - 0.5) * 2.0, pa = max(fwidth(vT.y), 0.001), v = clamp(0.16 / pa, 0.0, 1.0), h = fract(vT.z / 0.33), t = h2(floor(vec2(vT.y / 0.24, vT.z / 0.33)));
    col = mix(vec3(0.27, 0.115, 0.066), vec3(0.34, 0.205, 0.135), t) * mix(0.72, mix(1.12, 0.3, smoothstep(0.35, 1.0, f)), v) * (1.0 - 0.3 * v * smoothstep(0.12, 0.0, h)) * (0.85 + 0.3 * ruido(vT.yz * 1.7));
  } else col *= 0.93 + 0.14 * ruido(vec2(vL.x + vL.y, vRel.y + cameraPosition.y) * 2.3); // pintura y hormigón con uso
  col = mix(col, vec3(0.64, 0.68, 0.74), 0.88 * smoothstep(uSnowLine - 40.0, uSnowLine + 220.0, vRel.y + cameraPosition.y) * smoothstep(0.1, 0.7, N.y));
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.55 + 0.45 * N.y); float ndl = mix(max(dot(N, uSunDir), 0.0), 0.6 * max(uSunDir.y, 0.0) + 0.25, brillo);
  vec3 c = col * (uSunColor * ndl * shade + amb + vec3(0.30, 0.28, 0.24) * uSunColor * (0.5 - 0.5 * N.y) * max(uSunDir.y, 0.0) * 0.35 * shade) + emite;
  gl_FragColor = vec4(applyFog(c, cameraPosition.y, vRel, dist), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class PlazaNunoa {
  constructor({ hf, env, shadowTex, manifest, liviana = false }) {
    this.hf = hf; this.liviana = liviana; this.group = new THREE.Group(); this.noche = { value: 0 }; this.redondos = []; this.muros = []; // [x, z, radio, alto] y [ax, az, bx, bz, medio grueso, alto]
    this.u = { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uNight: this.noche, uPlano: { value: null } };
  }
  cerca(x, z) { return x > OX - 26 && x < OX + 62 && z > OZ - 42 && z < OZ + 126; }
  dentro(x, z) { return this.cerca(x, z) && dist(BORDE, x - OX, z - OZ) < 0; }
  // De la zona salen los árboles genéricos de la plaza y entran los de OSM. La plaza cae entre dos zonas (4_10 y 4_11): cada una recibe lo suyo.
  filtra(d, formas) {
    const en = (x, z) => x >= d.x0 && x < d.x0 + 4096 && z >= d.z0 && z < d.z0 + 4096; if (!en(OX, OZ - 30) && !en(OX, OZ + 110)) return d;
    const id = (f) => formas.findIndex((q) => q.id === f) + 1, A = d.trees, T = new Float32Array(A.length + ARBOLES.length * 4); let n = 0; // tipados de una vez: con listas, cientos de miles de números pasaban por el recolector
    for (let k = 0; k < A.length; k += 4) if (!this.dentro(A[k], A[k + 1])) { T[n++] = A[k]; T[n++] = A[k + 1]; T[n++] = A[k + 2]; T[n++] = A[k + 3]; }
    for (const [x, z, h, f] of ARBOLES) if (f !== 'ciruelo' && en(OX + x, OZ + z)) { T[n++] = OX + x; T[n++] = OZ + z; T[n++] = h; T[n++] = id(f) ? -id(f) : 2; }
    const C = d.bld, B = new Float32Array(C.length); let m = 0; for (let k = 0; k < C.length; k += 6) if (!this.dentro(C[k], C[k + 1])) for (let i = 0; i < 6; i++) B[m++] = C[k + i]; // una huella falsa caía sobre los juegos
    return { ...d, bld: B.slice(0, m), trees: T.slice(0, n) };
  }
  choca(x, z, y) {
    if (!this.cerca(x, z)) return [x, z];
    const g = this.hf.height(x, z, true); let a = x - OX, b = z - OZ;
    for (const [p, q, r, h] of this.redondos) { const dx = a - p, dz = b - q, l = Math.hypot(dx, dz), R = r + 0.25; if (l < R && l > 1e-4 && !(y > g + h)) { a = p + (dx / l) * R; b = q + (dz / l) * R; } }
    for (const [p, q, s, t, r, h] of this.muros) {
      const ex = s - p, ez = t - q, k = Math.max(0, Math.min(1, ((a - p) * ex + (b - q) * ez) / (ex * ex + ez * ez))), dx = a - p - ex * k, dz = b - q - ez * k, l = Math.hypot(dx, dz), R = r + 0.22;
      if (l < R && l > 1e-4 && !(y > g + h)) { a = p + ex * k + (dx / l) * R; b = q + ez * k + (dz / l) * R; }
    }
    return [a + OX, b + OZ];
  }
  piso(x, z) { // suelo de la plaza, gradas y piso del odeón
    if (!this.dentro(x, z)) return -Infinity;
    const y = this.hf.height(x, z, true) + 0.05, a = x - OX - OD[0], b = z - OZ - OD[1];
    if (Math.abs(a) > 3 || Math.abs(b) > 6) return y;
    const base = this.hf.height(OX + OD[0], OZ + OD[1], true) + 0.05;
    if (enOcto(a, b, CUERPO)) return base + PISO;
    const k = (-CUERPO[1] - b) / HUELLA; return Math.abs(a) < 1.9 && k >= 0 && k < GRADAS - 1 ? base + PISO * (1 - (Math.floor(k) + 1) / GRADAS) : y;
  }
  update(camera, elev) {
    this.noche.value = 1 - Math.min(1, Math.max(0, (elev + 5) / 7)); const d = Math.hypot(camera.position.x - OX, camera.position.z - OZ - 40);
    if (!this.lista && d < CERCA) { this.pasos ??= this._pasos(); const t = performance.now(); while (performance.now() - t < 4 && !(this.lista = this.pasos.next().done)); } // de a 4 ms por cuadro
    this.group.visible = d < VISIBLE; if (this.fina) this.fina.visible = d < 260;
  }
  *_plano() { // distancias (±1 m) al borde de: prados (r), plaza (g), tierra (b) y jardineras (a)
    const D = new Uint8Array(NX * NZ * 4).fill(255), px = AN / NX, pz = LA / NZ;
    for (const [k, L] of [[1, [BORDE]], [0, PRADOS], [2, TIERRA], [3, JARDINERAS]]) for (const P of L) {
      const [a, b, c, d] = caja(P);
      for (let j = Math.max(0, Math.floor((c - 1 - Z0) / pz)); j < Math.min(NZ, (d + 1 - Z0) / pz); j++) {
        if (j % 4 === 0) yield;
        for (let i = Math.max(0, Math.floor((a - 1 - X0) / px)); i < Math.min(NX, (b + 1 - X0) / px); i++) { const q = (j * NX + i) * 4 + k; if (D[q] > 0) D[q] = Math.min(D[q], Math.max(0, Math.min(255, (dist(P, X0 + (i + 0.5) * px, Z0 + (j + 0.5) * pz) * 0.5 + 0.5) * 255))); }
      }
    }
    const t = new THREE.DataTexture(D, NX, NZ); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
  }
  *_pasos() {
    const hf = this.hf, y0 = hf.height(OX, OZ, true), L = this.liviana, h = (x, z) => hf.height(OX + x, OZ + z, true) - y0 + 0.05; this.u.uPlano.value = yield* this._plano();
    const mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: VERT, fragmentShader: fragPlaza({ X0, Z0, AN, LA, PILETA, CANCHA, JUEGOS }), vertexColors: true, side: THREE.DoubleSide });
    let sem = 11; const az = () => ((sem = (Math.imul(sem, 1664525) + 1013904223) >>> 0) / 4294967296);
    const G = new Malla(), F = new Malla(); // G: lo que se ve de lejos; F: escaños, faroles y demás piezas chicas
    // Cara de cuatro puntos que mira hacia `hacia`: ordena el giro para que la normal salga bien.
    const cara = (M, P, hacia, c, tipo = 0, T = null) => {
      const u = P[1].map((v, i) => v - P[0][i]), w = P[2].map((v, i) => v - P[0][i]), v = P[3].map((q, i) => q - P[0][i]); let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n);
      if (l < 1e-9) { n = [w[1] * v[2] - w[2] * v[1], w[2] * v[0] - w[0] * v[2], w[0] * v[1] - w[1] * v[0]]; l = Math.hypot(...n) || 1; } n = n.map((q) => q / l);
      T = (T || [[0, 0], [1, 0], [1, 1], [0, 1]]).map((t) => [tipo, ...t]); if (n[0] * hacia[0] + n[1] * hacia[1] + n[2] * hacia[2] < 0) { P = [...P].reverse(); T.reverse(); n = n.map((q) => -q); }
      M.quad(P, n, c, T);
    };
    const mata = (M, x, z, r, alto, c, n, flor = null) => { const y = h(x, z); for (let i = 0; i < n; i++) { const a = az() * 6.283, q = Math.sqrt(az()) * r, e = r * (0.4 + 0.25 * az()), k = 0.7 + 0.6 * az(), b = az() * 6.283, cc = flor && az() < 0.3 ? flor : c; M.hoja([x + Math.sin(a) * q, y + alto * (0.3 + 0.55 * az()), z + Math.cos(a) * q], [Math.cos(b) * e, 0, Math.sin(b) * e], [0, e, 0], [Math.sin(a) * 0.6, 0.8, Math.cos(a) * 0.6], cc.map((v) => v * k)); } };
    { // suelo en celdas de 1,5 m que siguen el relieve
      const T = [1, 0, 0], P = 1.5, H = new Map(), alto = (i, j) => { const k = i * 1000 + j; let v = H.get(k); if (v === undefined) H.set(k, (v = h(i * P, j * P))); return v; };
      for (let j = -26; j < 84; j++) { yield; for (let i = -17; i < 40; i++) {
        if (dist(BORDE, (i + 0.5) * P, (j + 0.5) * P) > 1.1) continue; const a = alto(i, j), b = alto(i, j + 1), c = alto(i + 1, j + 1), d = alto(i + 1, j), n = new THREE.Vector3(a - d, P, a - b).normalize().toArray();
        G.quad([[i * P, a, j * P], [i * P, b, (j + 1) * P], [(i + 1) * P, c, (j + 1) * P], [(i + 1) * P, d, j * P]], n, [1, 1, 1], [T, T, T, T]);
      } }
    }
    // Soleras: amarillas; de hormigón a la vista junto a la entrada del busto (foto de 2023) y en las jardineras de la vereda.
    const solera = (P, ancho, alto, color) => { for (let i = 0; i < P.length; i++) {
      const [ax, az_] = P[i], [bx, bz] = P[(i + 1) % P.length], l = Math.hypot(bx - ax, bz - az_); if (l < 0.05) continue; let nx = (bz - az_) / l, nz = -(bx - ax) / l; if (dist(P, (ax + bx) / 2 + nx * 0.05, (az_ + bz) / 2 + nz * 0.05) < 0) { nx = -nx; nz = -nz; }
      const c = typeof color === 'function' ? color((ax + bx) / 2, (az_ + bz) / 2) : color, ya = h(ax, az_), yb = h(bx, bz), A = (x, z, y, o, v) => [x - nx * o, y + v, z - nz * o];
      cara(G, [A(ax, az_, ya, 0, -0.1), A(bx, bz, yb, 0, -0.1), A(bx, bz, yb, 0, alto), A(ax, az_, ya, 0, alto)], [nx, 0, nz], c); cara(G, [A(ax, az_, ya, 0, alto), A(bx, bz, yb, 0, alto), A(bx, bz, yb, ancho, alto), A(ax, az_, ya, ancho, alto)], [0, 1, 0], c); cara(G, [A(ax, az_, ya, ancho, alto), A(bx, bz, yb, ancho, alto), A(bx, bz, yb, ancho, 0), A(ax, az_, ya, ancho, 0)], [-nx, 0, -nz], c);
    } };
    for (const P of PRADOS) solera(P, 0.17, 0.2, (x, z) => (x > 11 && x < 30 && z < -12 ? HORMIGON : AMARILLO));
    for (const P of JARDINERAS) { solera(P, 0.14, 0.18, PIEDRA); const [a, b, c, d] = caja(P), n = Math.min(26, Math.round((b - a) * (d - c) * (L ? 0.6 : 1.3))); for (let i = 0; i < n; i++) { const x = a + az() * (b - a), z = c + az() * (d - c); if (dist(P, x, z) < -0.35) mata(F, x, z, 0.35, 0.45, [0.05, 0.085, 0.025], 3, i % 2 ? [0.42, 0.05, 0.2] : null); } }
    solera(BORDE, 0.16, 0.06, (x, z) => (z < -30 ? AMARILLO : PIEDRA)); yield;
    this._odeon(G, h(...OD), cara); yield;
    const aro = (x, z, r, g, alto, c, tipo, huecos = []) => { // muro bajo circular; huecos: rumbos sin muro
      const y = h(x, z), n = L ? 30 : 48; for (let k = 0; k < n; k++) { const a = (k / n) * 6.2832, b = ((k + 1) / n) * 6.2832, m = (a + b) / 2; if (huecos.some((q) => Math.cos(m - q) > 0.965)) continue; const p = (t, R, v) => [x + Math.sin(t) * R, y + v, z - Math.cos(t) * R], s = [Math.sin(m), 0, -Math.cos(m)], T = [[a * r, 0], [b * r, 0], [b * r, alto], [a * r, alto]];
        cara(G, [p(a, r + g, -0.1), p(b, r + g, -0.1), p(b, r + g, alto), p(a, r + g, alto)], s, c, tipo, T); cara(G, [p(a, r, -0.1), p(b, r, -0.1), p(b, r, alto), p(a, r, alto)], s.map((v) => -v), c, tipo, T); cara(G, [p(a, r, alto), p(b, r, alto), p(b, r + g, alto), p(a, r + g, alto)], [0, 1, 0], c, tipo, T); }
    };
    { // pileta sur: brocal de piedra oscura, agua y copa de piedra clara de dos platos (kaart_3, 2024)
      const [x, z, r] = PILETA, y = h(x, z), C = [0.5, 0.42, 0.32], n = L ? 10 : 16; aro(x, z, r - 0.35, 0.4, 0.42, [0.10, 0.075, 0.078], 5); G.torno(x, y + 0.2, z, [[r - 0.34, 0], [0.01, 0]], 32, [0.42, 0.43, 0.4], 2);
      G.torno(x, y, z, [[1.05, 0.1], [1.05, 0.34], [0.32, 0.36], [0.2, 0.5], [0.16, 0.85], [0.3, 1.0], [0.72, 1.18], [0.76, 1.32], [0.66, 1.3], [0.14, 1.26], [0.11, 1.55], [0.28, 1.72], [0.3, 1.8], [0.12, 1.8], [0.1, 2.0], [0.01, 2.05]], n, C); this.redondos.push([x, z, r + 0.05, 0.5]);
    }
    aro(CANCHA[0], CANCHA[1], CANCHA[2], 0.35, 0.38, HORMIGON, 0, [0.06, 1.62, 3.26]); aro(JUEGOS[0], JUEGOS[1], JUEGOS[2], 0.35, 0.38, [0.52, 0.36, 0.11], 0, [0.05, 4.62, 3.2]); yield;
    { // parrón: pies de fierro verde con brazos curvos y ramaje seco encima; al lado, la glorieta redonda
      const [A, B, C, D] = PARRON, p = (u, v) => [0, 1].map((i) => (A[i] * (1 - u) + D[i] * u) * (1 - v) + (B[i] * (1 - u) + C[i] * u) * v), alto = 3.1, giro = 0.05;
      const pie = (x, z) => { const y = h(x, z); G.caja(x, y - 0.05, z, 0.075, alto, 0.075, giro, VERDE); this.redondos.push([x, z, 0.08, 3]); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) cara(F, [[x, y + 2.3, z], [x + a * 0.75, y + alto, z + b * 0.75], [x + a * 0.68, y + alto, z + b * 0.68], [x, y + 2.42, z]], [b, 0.01, a], VERDE); };
      for (let i = 0; i <= 7; i++) for (const v of [0.04, 0.34, 0.66, 0.96]) pie(...p(i / 7, v)); // cuatro filas: el paso del medio queda libre
      for (const v of [0.04, 0.34, 0.66, 0.96]) { const q = p(0.5, v); G.caja(q[0], h(...q) + alto - 0.05, q[1], 20.2, 0.07, 0.07, -giro, VERDE); } for (let i = 0; i <= 7; i++) { const q = p(i / 7, 0.5); G.caja(q[0], h(...q) + alto, q[1], 0.06, 0.06, 7.7, -giro, VERDE); }
      for (let i = 0, n = L ? 200 : 480; i < n; i++) { const q = p(az(), az()), e = 0.4 + az() * 0.4, b = az() * 6.283, y = h(...q) + alto + 0.05 + az() * 0.45, t = az(), c = q[0] < 29 && q[1] > 43 && t < 0.5 ? [0.27, 0.015, 0.12] : t < 0.55 ? [0.036, 0.062, 0.016] : [0.075, 0.055, 0.038]; G.hoja([q[0], y, q[1]], [Math.cos(b) * e, 0.1, Math.sin(b) * e], [-Math.sin(b) * e, i % 3 ? 0.12 : -0.8, Math.cos(b) * e * (i % 3 ? 1 : 0.2)], [0, 1, 0], c); }
      const [x, z] = [11.3, 41.1], y = h(x, z); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.2832, b = a + 0.62832, s = [x + Math.sin(a) * 3.8, z + Math.cos(a) * 3.8], t = [x + Math.sin(b) * 3.8, z + Math.cos(b) * 3.8]; G.caja(s[0], y - 0.05, s[1], 0.075, 2.95, 0.075, a, VERDE); this.redondos.push([...s, 0.08, 3]); G.caja((s[0] + t[0]) / 2, y + 2.85, (s[1] + t[1]) / 2, 2.4, 0.07, 0.07, (a + b) / 2, VERDE); cara(G, [[s[0], y + 2.9, s[1]], [s[0], y + 2.98, s[1]], [x, y + 3.75, z], [x, y + 3.67, z]], [Math.cos(a), 0, -Math.sin(a)], VERDE); }
      for (let i = 0; i < 5; i++) { const q = p(0.12 + i * 0.19, i % 2 ? 0.8 : 0.2), Y = h(...q); F.caja(q[0], Y, q[1], 0.12, 1.5, 0.12, 0, [0.015, 0.04, 0.2]); F.caja(q[0], Y + 1.45, q[1], 1.1, 0.06, 0.06, giro, [0.015, 0.04, 0.2]); for (const s of [-0.4, 0.4]) { F.caja(q[0] + s, Y + 0.35, q[1], 0.06, 1.1, 0.06, 0, [0.62, 0.38, 0.02]); F.caja(q[0] + s, Y + 0.3, q[1], 0.18, 0.05, 0.4, 0, [0.62, 0.38, 0.02]); } this.redondos.push([...q, 0.4, 1.5]); }
    }
    yield;
    { // juegos: torres con techo de color, puentes, resbalines y columpios (sitios de OSM, colores de la foto de 2015)
      const AZ = [0.02, 0.05, 0.28], AM = [0.66, 0.42, 0.03], RO = [0.5, 0.03, 0.03], NA = [0.62, 0.17, 0.02];
      const torre = (x, z, c) => { const y = h(x, z); for (const a of [-0.65, 0.65]) for (const b of [-0.65, 0.65]) G.caja(x + a, y, z + b, 0.09, 2.9, 0.09, 0, c === RO ? AZ : RO); G.caja(x, y + 1.15, z, 1.4, 0.08, 1.4, 0, GRIS); for (const [a, b, u, v] of [[0.68, 0, 0.05, 1.3], [-0.68, 0, 0.05, 1.3]]) G.caja(x + a, y + 1.3, z + b, u, 0.6, v, 0, AM); if (c) for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) cara(G, [[x + a * 0.9 - b * 0.9, y + 2.85, z + b * 0.9 - a * 0.9], [x + a * 0.9 + b * 0.9, y + 2.85, z + b * 0.9 + a * 0.9], [x, y + 3.6, z], [x, y + 3.6, z]], [a, 0.9, b], c); this.redondos.push([x, z, 0.75, 1.2]); };
      torre(30.6, 78.4, AM); torre(32.2, 73.8, RO); torre(32.2, 70.4, null); torre(34.9, 78.3, AZ); torre(36.4, 78.2, null);
      const puente = (ax, bz, cx, dz) => { const l = Math.hypot(cx - ax, dz - bz), a = Math.atan2(-(dz - bz), cx - ax), y = h(ax, bz); G.caja((ax + cx) / 2, y + 1.15, (bz + dz) / 2, l, 0.07, 0.8, a, GRIS); }; puente(31.2, 78.4, 34.3, 78.3); puente(32.1, 74.4, 32.1, 77.7);
      for (const [x, z, a, b] of [[37, 78.3, 1, 0], [32.9, 74.1, 1, 0], [32, 79.2, 0, 1], [30.6, 77.6, -0.5, -0.86]]) { const y = h(x, z), s = [-b * 0.27, a * 0.27]; cara(G, [[x - s[0], y + 1.2, z - s[1]], [x + s[0], y + 1.2, z + s[1]], [x + s[0] + a * 2.2, y + 0.2, z + s[1] + b * 2.2], [x - s[0] + a * 2.2, y + 0.2, z - s[1] + b * 2.2]], [0, 1, 0], NA); for (const k of [-1, 1]) cara(G, [[x + k * s[0], y + 1.2, z + k * s[1]], [x + k * s[0] + a * 2.2, y + 0.2, z + k * s[1] + b * 2.2], [x + k * s[0] + a * 2.2, y + 0.38, z + k * s[1] + b * 2.2], [x + k * s[0], y + 1.42, z + k * s[1]]], [k * s[0], 0, k * s[1]], NA); }
      for (const [x, z, c] of [[36, 53.2, RO], [24.9, 55.9, AZ]]) { const y = h(x, z); for (const s of [-1.4, 1.4]) { for (const t of [-0.55, 0.55]) cara(G, [[x + s, y, z + t - 0.04], [x + s, y, z + t + 0.04], [x + s, y + 2.3, z + 0.04], [x + s, y + 2.3, z - 0.04]], [s, 0, 0], c); this.redondos.push([x + s, z, 0.3, 2]); } G.caja(x, y + 2.26, z, 2.9, 0.08, 0.08, 0, c); for (const s of [-0.6, 0.6]) { G.caja(x + s, y + 0.5, z, 0.4, 0.06, 0.25, 0, NEGRO); for (const t of [-0.18, 0.18]) F.caja(x + s + t, y + 0.5, z, 0.015, 1.8, 0.015, 0, GRIS); } }
    }
    yield;
    { // busto de bronce verde sobre pedestal gris y, delante, la placa clara con su jardinera de piedra rosada; sin texto
      const [x, z] = [20.8, -23], y = h(x, z), B = [0.05, 0.17, 0.115]; G.caja(x, y - 0.05, z, 0.78, 1.95, 0.7, 0, [0.27, 0.265, 0.27]); G.caja(x, y + 1.25, z - 0.36, 0.56, 0.45, 0.02, 0, [0.05, 0.035, 0.03]);
      const T = (yy, P, chato) => G.torno(x, y + 1.88 + yy, z, P, L ? 10 : 16, B, 0, (a, i) => [-P[i][0] * chato * Math.cos(a) ** 2, 0]); T(0, [[0.26, 0], [0.35, 0.05], [0.39, 0.17], [0.37, 0.27], [0.27, 0.35], [0.14, 0.4], [0.105, 0.44], [0.1, 0.54]], 0.45); T(0.46, [[0.08, 0], [0.125, 0.05], [0.155, 0.14], [0.165, 0.24], [0.15, 0.33], [0.1, 0.4], [0.01, 0.43]], -0.1); G.caja(x, y + 2.5, z - 0.18, 0.04, 0.09, 0.06, 0, B); this.redondos.push([x, z, 0.5, 2.5]); mata(F, x - 0.9, z, 0.45, 0.6, [0.055, 0.085, 0.03], 8); mata(F, x + 0.9, z, 0.45, 0.6, [0.055, 0.085, 0.03], 8);
      const [p, q] = [21.1, -31.9], w = h(p, q); G.caja(p, w - 0.05, q, 1.0, 1.05, 0.28, 0, [0.62, 0.58, 0.40]); G.caja(p, w + 0.17, q - 0.15, 0.74, 0.7, 0.02, 0, [0.52, 0.52, 0.52]); this.redondos.push([p, q, 0.45, 1.1]);
      const k = h(-4.4, -31.2), V = [0.015, 0.075, 0.055]; G.caja(-4.4, k - 0.05, -31.2, 1.9, 2.25, 1.6, 0.05, V); G.caja(-4.4, k + 1.0, -32.03, 1.5, 0.75, 0.03, 0.05, NEGRO); // kiosco verde con su techo quebrado
      for (const [s, t] of [[-1, 0.55], [1, 0.95]]) { const P = [[-4.4 + s * 1.5, k + 2.1, -32.4], [-4.4 + s * 1.5, k + 2.1, -30], [-4.4 - s * 0.1, k + 2.3 + t, -30], [-4.4 - s * 0.1, k + 2.3 + t, -32.4]]; cara(G, P, [s * 0.4, 1, 0], [0.03, 0.12, 0.09]); for (const i of [0, 1]) cara(G, [P[i], P[3 - i], [-4.4 - s * 0.1, k + 2.1, i ? -30 : -32.4], P[i]], [0, 0, i ? 1 : -1], V); } this.redondos.push([-4.4, -31.2, 1.05, 3]);
      const f = h(48.3, -28.1); G.caja(48.3, f, -28.1, 2, 2.2, 1.6, 0.05, [0.03, 0.09, 0.065]); cara(G, [[47, f + 2.15, -29.9], [49.6, f + 2.15, -29.9], [49.6, f + 2.6, -27], [47, f + 2.6, -27]], [0, 1, -0.2], [0.25, 0.27, 0.24]); this.redondos.push([48.3, -28.1, 1.05, 3]); for (let i = 0; i < 7; i++) mata(F, 47.2 + i * 0.37, -29.3, 0.22, 0.7, [0.06, 0.11, 0.03], 3, [[0.55, 0.04, 0.05], [0.6, 0.4, 0.03], [0.6, 0.55, 0.5]][i % 3]); // florista
    }
    for (const [x, z, r, c] of [[-4.5, -8.6, 1.1, [0.45, 0.07, 0.13]], [23.9, 48.3, 0.9, null], [7.4, 56.1, 0.9, null], [-6.3, 59.2, 0.9, null], [31.5, -14, 0.8, null], [11.5, 16.5, 0.7, null], [28, 25, 0.9, [0.45, 0.07, 0.13]]]) mata(G, x, z, r, r * 1.7, [0.045, 0.075, 0.025], L ? 14 : 26, c);
    yield;
    let n = 0;
    for (const [x, z, a, t] of ESCANOS) { this._escano(t === 2 ? G : F, x, h(x, z), z, a, t); if (++n % 12 === 0) yield; }
    for (const [x, z, t] of FAROLES) { this._farol(F, x, h(x, z), z, t); if (++n % 8 === 0) yield; }
    for (const [x, z] of BASUREROS) { const y = h(x, z); F.caja(x, y - 0.05, z, 0.42, 0.95, 0.42, 0, HORMIGON); F.caja(x, y + 0.9, z, 0.46, 0.05, 0.46, 0, GRIS); this.redondos.push([x, z, 0.22, 1]); }
    for (const [x, z, alto, f] of ARBOLES) if (f === 'ciruelo') { yield; const k = G.col.length; PlazaArmas.prototype._arbol.call(this, G, x, h(x, z) - 0.1, z, alto, f, az); for (let i = k; i < G.col.length; i++) G.col[i] *= 0.5; }
    yield;
    for (const M of [G, F]) { const m = M.malla(mat); m.position.set(OX, y0, OZ); m.updateMatrixWorld(); m.matrixAutoUpdate = false; this.group.add(m); if (M === F) this.fina = m; }
    this.triangulos = [G.pos.length / 9, F.pos.length / 9];
  }
  _escano(M, x, y, z, a, tipo) { // mira hacia el -z propio
    const s = Math.sin(a), c = Math.cos(a), p = (u, v) => [x + c * u + s * v, z - s * u + c * v], C = (u, v, yy, sx, sy, sz, col, t = 0) => { const q = p(u, v); M.caja(q[0], y + yy, q[1], sx, sy, sz, a, col, t); };
    if (tipo === 2) { // banca corrida del anillo: muro bajo amarillo, asiento de tabla, baranda verde y machones
      C(0, 0.25, -0.05, 3.5, 0.45, 0.2, AMARILLO); C(0, -0.03, 0.4, 3.4, 0.06, 0.42, ROJO, 4); for (const k of [-1, 1]) { C(k * 1.85, 0.2, -0.05, 0.45, 0.92, 0.42, AMARILLO); C(k * 1.0, -0.12, 0, 0.06, 0.4, 0.06, VERDE); } for (const v of [0.6, 0.8]) C(0, 0.25, v, 3.4, 0.05, 0.05, VERDE);
      const A = p(-2, 0.1), B = p(2, 0.1); this.muros.push([...A, ...B, 0.28, 0.75]); return;
    }
    if (tipo) { C(0, 0, 0.36, 1.8, 0.1, 0.45, HORMIGON); if (tipo === 1) C(0, 0.24, 0.42, 1.8, 0.42, 0.09, HORMIGON); for (const k of [-0.6, 0.6]) C(k, 0.05, -0.05, 0.14, 0.43, 0.36, HORMIGON); }
    else { for (let i = 0; i < 4; i++) { C(0, -0.2 + i * 0.12, 0.42, 1.75, 0.035, 0.09, ROJO, 4); if (i < 3) C(0, 0.24 + i * 0.03, 0.52 + i * 0.13, 1.75, 0.09, 0.035, ROJO, 4); } for (const k of [-0.8, 0.8]) { C(k, -0.18, -0.05, 0.05, 0.65, 0.05, NEGRO); C(k, 0.25, -0.05, 0.05, 0.95, 0.05, NEGRO); C(k, 0.02, 0.36, 0.05, 0.05, 0.48, NEGRO); C(k, 0, 0.6, 0.05, 0.04, 0.45, NEGRO); } }
    this.redondos.push([...p(-0.5, 0.05), 0.3, 0.5], [...p(0.5, 0.05), 0.3, 0.5]);
  }
  _farol(M, x, y, z, tipo) {
    const n = this.liviana ? 5 : 7; this.redondos.push([x, z, 0.13, 9]);
    if (tipo) { // gris con linterna plana de luz LED
      M.torno(x, y - 0.05, z, [[0.075, 0], [0.07, 1], [0.045, 1.05], [0.04, 3.9]], n, GRIS); for (const s of [-1, 1]) for (const [a, b, u, v] of [[0.03, 3.85, 0.24, 4.15], [0.24, 4.15, 0.2, 4.5]]) M.quad([[x + s * a, y + b, z - 0.02], [x + s * a, y + b, z + 0.02], [x + s * u, y + v, z + 0.02], [x + s * u, y + v, z - 0.02]], [s, 0, 0], GRIS, [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]);
      M.torno(x, y + 4.46, z, [[0.2, 0], [0.01, 0]], n, [0.55, 0.55, 0.52], 6); M.torno(x, y + 4.48, z, [[0.27, 0], [0.25, 0.05], [0.08, 0.17], [0.01, 0.2]], n + 2, GRIS); return;
    }
    M.torno(x, y - 0.05, z, [[0.24, 0], [0.24, 0.14], [0.16, 0.24], [0.17, 0.5], [0.1, 0.72], [0.12, 0.8], [0.06, 0.95], [0.05, 3.1], [0.09, 3.16], [0.05, 3.25], [0.04, 3.55]], n, VERDE);
    const globo = (a, b, yy) => M.torno(a, y + yy, b, [[0.05, 0], [0.165, 0.09], [0.2, 0.21], [0.165, 0.33], [0.01, 0.41]], n, [0.62, 0.61, 0.57], 6); globo(x, z, 3.52);
    for (let k = 0; k < 3; k++) { const a = k * 2.0944 + 0.4, s = Math.sin(a), c = Math.cos(a); M.caja(x + s * 0.24, y + 3.1, z + c * 0.24, 0.045, 0.06, 0.5, a, VERDE); globo(x + s * 0.46, z + c * 0.46, 3.16); }
  }
  // Odeón: octógono alargado, zócalo de piedra, pilares terracota, friso ocre con arcos rebajados, cielo blanco y techo de teja a ocho aguas.
  _odeon(M, y, cara) {
    const [X, Z] = OD, [hx, hz, oc] = CUERPO, O = octo(hx, hz, oc), g = 0.42, I = octo(hx - g, hz - g, oc - 0.24), P = PISO, IM = P + 1.5, TOP = P + 2.75, AL = y + TOP, q = (p, v) => [X + p[0], y + v, Z + p[1]], mz = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    for (let i = 0; i < 8; i++) {
      const a = O[i], b = O[(i + 1) % 8], c = I[i], d = I[(i + 1) % 8], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, n = [nx, 0, nz], m = [-nx, 0, -nz], recta = i % 2 === 0;
      const Q = (A, B, v0, v1, dir, col, t = 0) => cara(M, [q(A, v0), q(B, v0), q(B, v1), q(A, v1)], dir, col, t, [[0, v0], [l, v0], [l, v1], [0, v1]]), fuera = (p, o) => [p[0] + nx * o, p[1] + nz * o];
      Q(fuera(a, 0.06), fuera(b, 0.06), -0.2, P - 0.02, n, PIEDRA, 5); cara(M, [q(a, P), q(b, P), q([0, b[1] * 0.4], P), q([0, a[1] * 0.4], P)], [0, 1, 0], [0.23, 0.15, 0.115]); // zócalo y piso
      cara(M, [q(a, TOP - 0.05), q(b, TOP - 0.05), q([0, b[1] * 0.4], TOP - 0.05), q([0, a[1] * 0.4], TOP - 0.05)], [0, -1, 0], CAL);
      const w = recta ? (i % 4 === 0 ? 1.4 : 1.95) / l : 0, E = recta ? [[0, 0.5 - w], [0.5 + w, 1]] : [[0, 1]];
      for (const [s, t] of E) {
        const A = mz(a, b, s), B = mz(a, b, t), C = [A[0] - nx * g, A[1] - nz * g], D = [B[0] - nx * g, B[1] - nz * g]; // pilar: por fuera, por dentro, canto e imposta
        Q(A, B, P - 0.02, IM, n, TERRACOTA); Q(C, D, P, IM, m, TERRACOTA); Q(fuera(A, 0.07), fuera(B, 0.07), IM, IM + 0.14, n, OCRE); for (const [v, dir] of [[IM, -1], [IM + 0.14, 1]]) cara(M, [q(A, v), q(B, v), q(fuera(B, 0.07), v), q(fuera(A, 0.07), v)], [0, dir, 0], OCRE);
        if (recta) { const e = s === 0 ? B : A, f = s === 0 ? D : C, k = s === 0 ? 1 : -1, tx = ((b[0] - a[0]) / l) * k, tz = ((b[1] - a[1]) / l) * k; Q(e, f, P, IM, [tx, 0, tz], TERRACOTA); }
        else { const u = mz(a, b, 0.34), v = mz(a, b, 0.66); Q(fuera(u, 0.012), fuera(v, 0.012), P + 0.7, IM - 0.1, n, TERRACOTA.map((k) => k * 0.5)); Q(fuera(u, 0.012), fuera(v, 0.012), IM + 0.16, IM + 0.44, n, CAL.map((k) => k * 0.7)); } // nichos
      }
      if (!recta) { Q(a, b, IM, TOP, n, OCRE); Q(c, d, IM, TOP, m, CAL); }
      else {
        const N = 10, arco = (t) => IM + 0.05 + 0.72 * Math.pow(1 - Math.pow(Math.abs(t), 2.6), 1 / 2.2); let pr = null;
        for (const [s, t] of E) { const A = mz(a, b, s), B = mz(a, b, t); Q(A, B, IM, TOP, n, OCRE); Q([A[0] - nx * g, A[1] - nz * g], [B[0] - nx * g, B[1] - nz * g], IM, TOP, m, CAL); }
        for (let k = 0; k <= N; k++) { const t = -1 + (2 * k) / N, p = mz(a, b, 0.5 + w * t), r = [p[0] - nx * g, p[1] - nz * g], v = arco(t); if (pr) { cara(M, [q(pr.p, pr.v), q(p, v), q(p, TOP), q(pr.p, TOP)], n, OCRE); cara(M, [q(pr.r, pr.v), q(r, v), q(r, TOP), q(pr.r, TOP)], m, CAL); cara(M, [q(pr.p, pr.v), q(p, v), q(r, v), q(pr.r, pr.v)], [0, -1, 0], CAL); } pr = { p, r, v }; }
        if (i) { const A = mz(a, b, 0.5 - w), B = mz(a, b, 0.5 + w); for (const v of [0.45, 0.85]) { const u = mz(A, B, 0.5); M.caja(X + u[0] - nx * 0.2, y + P + v, Z + u[1] - nz * 0.2, l * w * 2, 0.04, 0.04, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), NEGRO); } for (let k = 1; k < 4; k++) { const u = mz(A, B, k / 4); M.caja(X + u[0] - nx * 0.2, y + P, Z + u[1] - nz * 0.2, 0.05, 0.9, 0.05, 0, NEGRO); } } // baranda en los tres lados sin gradas
      }
      if (i) this.muros.push([X + a[0] - nx * 0.2, Z + a[1] - nz * 0.2, X + b[0] - nx * 0.2, Z + b[1] - nz * 0.2, 0.2, P + 1.3]); else for (const [s, t] of E) { const A = mz(a, b, s), B = mz(a, b, t); this.muros.push([X + A[0] - nx * 0.2, Z + A[1] - nz * 0.2, X + B[0] - nx * 0.2, Z + B[1] - nz * 0.2, 0.18, P + 1.3]); }
    }
    // techo: alero, tapacán blanco, canes rojos y teja
    const R = octo(2.98, 4.18, 1.02), Y0 = TOP - 0.02, Y1 = TOP + 1.8, cum = 1.25;
    for (let i = 0; i < 8; i++) {
      const a = R[i], b = R[(i + 1) % 8], l = Math.hypot(b[0] - a[0], b[1] - a[1]), nx = (b[1] - a[1]) / l, nz = -(b[0] - a[0]) / l, ra = [0, Math.sign(a[1]) * cum], rb = [0, Math.sign(b[1]) * cum], al = Math.hypot(1.8, 2.95), s = (p) => ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l;
      cara(M, [q(a, Y0 + 0.2), q(b, Y0 + 0.2), q(rb, Y1), q(ra, Y1)], [nx, 1, nz], [1, 1, 1], 8, [[0, 0], [l, 0], [s(rb), al], [s(ra), al]]);
      cara(M, [q(a, Y0), q(b, Y0), q(b, Y0 + 0.2), q(a, Y0 + 0.2)], [nx, 0, nz], CAL); cara(M, [q(a, Y0), q(b, Y0), q(O[(i + 1) % 8], Y0), q(O[i], Y0)], [0, -1, 0], [0.4, 0.11, 0.05], 4);
      for (let k = 0, n = Math.max(1, Math.round(l / 0.75)); k < n; k++) { const p = mz(a, b, (k + 0.5) / n); M.caja(X + p[0] - nx * 0.28, AL - 0.14, Z + p[1] - nz * 0.28, 0.09, 0.13, 0.5, Math.atan2(nx, nz), TERRACOTA); }
    }
    M.caja(X, y + Y1 - 0.06, Z, 0.24, 0.14, cum * 2 + 0.2, 0, [0.45, 0.3, 0.2]);
    // gradas al norte, con baranda negra a cada lado
    for (let k = 0; k < GRADAS - 1; k++) M.caja(X, y - 0.1, Z - hz - (k + 0.5) * HUELLA, 3.3 + k * 0.17, 0.1 + PISO * (1 - (k + 1) / GRADAS), HUELLA, 0, HORMIGON);
    for (const s of [-1, 1]) { const x = X + s * 1.5, za = Z - hz - 0.1, zb = Z - hz - 1.1, ya = y + PISO * 0.8, yb = y + 0.16; for (let k = 0; k <= 5; k++) { const t = k / 5; M.caja(x, ya + (yb - ya) * t, za + (zb - za) * t, 0.03, 0.9, 0.03, 0, NEGRO); } for (const v of [0.12, 0.9]) cara(M, [[x, ya + v, za], [x, yb + v, zb], [x, yb + v + 0.05, zb], [x, ya + v + 0.05, za]], [s, 0, 0], NEGRO); this.muros.push([x, za, x, zb, 0.02, 1.5]); }
  }
}
