// Los edificios de uso público donde dice OpenStreetMap (data/equip/, por zona; tools/lugares/equipamiento.mjs, ODbL):
// colegios, templos, tiendas grandes, bomberos, carabineros, salud, municipales, universidades y gimnasios, para que se
// reconozcan a simple vista (formas en equipamiento_formas.js). Todo lo cercano va junto en una sola malla (una llamada
// de dibujo) que se arma de a poco al caminar: completa de cerca, simple de lejos. Las casas que ocupaban su lugar dejan
// de dibujarse cuando llega la zona, y los cierros que quedan bajo un edificio, su reja o su entrada se abren.
// ?equip=0 lo apaga. Antes de jugar solo se pide el índice.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { ACENTOS, moldePaso, lados } from './equipamiento_formas.js';

const ZONA = 4096, CELDA = 64, RENUEVA = 30, PLAZO = 1.6; // m, m caminados para rehacer, ms por cuadro
// Hasta dónde se ve (m): completo, simple. Calidad alta y liviana.
const ALCANCE = [[280, 1600], [150, 800]];
const VERTICES = [390000, 180000];
const PASO = 14; // números por vértice en un molde

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 tinte; // rgb: color; a: luz (hasta 0,5 alumbrado de noche, sobre 0,5 cosa encendida)
attribute vec4 fach;  // u a lo largo del muro (m), v sobre el piso (m), largo del muro (m), estilo + 32 · acento
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vLuz, vW; varying vec3 vF; flat varying float vCod;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = tinte.rgb * tinte.rgb; vLuz = tinte.a * 2.0; vN = normal; vF = fach.xyz; vCod = fach.w;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0)); vW = gl_Position.w; gl_Position.z = 0.0; // la profundidad la pone el píxel
}`;
// Las ventanas, pilares, barandas, barrotes, ladrillos y murales se calculan aquí: no hay texturas.
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow;
uniform vec3 uAcento[${ACENTOS.length}];
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vLuz, vW; varying vec3 vF; flat varying float vCod;
uniform float uLogF;
float banda(float a, float b, float x, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
float azar(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  // la profundidad, por píxel: puertas, vidrios y letreros van a centímetros del muro y por vértice se cruzaban con él
  gl_FragDepth = log2(max(1e-6, 1.0 + vW)) * uLogF * 0.5;
  int cod = int(vCod + 0.5), est = cod & 31;
  vec3 col = vCol, ac = uAcento[cod >> 5];
  float u = vF.x, v = vF.y, L = vF.z, vidrio = 0.0;
  if (est > 0) {
    float au = fwidth(u) * 0.7 + 1e-3, av = fwidth(v) * 0.7 + 1e-3, cerca = 1.0 - smoothstep(0.05, 0.25, au);
    float n = max(1.0, floor(L / 3.5 + 0.5)), bw = L / n, fx = mod(u, bw), bahia = floor(u / bw);
    if (est == 1) { // ventanas corridas entre pilares, antepecho pintado
      float fv = mod(v, 3.1), pil = 1.0 - banda(0.17, bw - 0.17, fx, au);
      col = mix(col, ac, banda(0.12, 0.98, fv, av));
      float w = banda(1.05, 2.45, fv, av) * (1.0 - pil) * step(0.0, v);
      float marco = max(1.0 - banda(0.05, 0.62, mod(fx, 0.67), au), 1.0 - banda(0.05, 2.0, abs(fv - 2.05), av)) * cerca;
      col = mix(col, mix(vec3(0.07, 0.11, 0.14), vec3(0.5), marco * 0.7), w); vidrio = w * (1.0 - marco);
      col = mix(col, vec3(0.42, 0.41, 0.38), pil);
    } else if (est == 2) { // corredor abierto con baranda
      float fv = mod(v, 3.1), losa = 1.0 - banda(0.02, 2.82, fv, av), pil = 1.0 - banda(0.14, bw - 0.14, fx, au);
      vec3 fondo = col * 0.26;
      float puerta = banda(bw * 0.3, bw * 0.3 + 0.95, fx, au) * (1.0 - smoothstep(2.15 - av, 2.15 + av, fv));
      float vent = banda(bw * 0.3 + 1.2, bw - 0.35, fx, au) * banda(1.15, 2.15, fv, av);
      fondo = mix(mix(fondo, ac * 0.45, puerta), vec3(0.03, 0.045, 0.06), vent);
      float bar = max(1.0 - banda(0.0, 0.09, mod(u, 0.16), au), banda(0.95, 1.08, fv, av));
      bar = mix(0.45, bar, cerca) * (1.0 - smoothstep(1.08 - av, 1.08 + av, fv));
      col = mix(fondo, ac, bar);
      col = mix(col, vCol, max(losa, pil));
    } else if (est == 3) { // franjas de ventanas
      float fv = mod(v, 3.4), w = banda(1.05, 2.45, fv, av) * banda(0.35, L - 0.35, u, au);
      float marco = (1.0 - banda(0.04, 1.16, mod(u, 1.2), au)) * cerca;
      col = mix(col, mix(vec3(0.07, 0.11, 0.14), vec3(0.45), marco), w); vidrio = w * (1.0 - marco);
      col = mix(col, ac, banda(2.45, 2.6, fv, av) * 0.6);
    } else if (est == 4 || est == 12) { // una ventana por tramo (12: en ladrillo)
      if (est == 12) col *= mix(1.0, 0.72 + 0.5 * step(0.14, fract(v / 0.085)), cerca) * (0.93 + 0.14 * azar(floor(vec2(u / 0.3 + step(0.5, fract(v / 0.17)) * 0.5, v / 0.085))) * cerca);
      float fv = mod(v, 3.1), an = min(1.7, bw - 0.9), c = abs(fx - bw * 0.5);
      float m = (1.0 - smoothstep(an * 0.5 + 0.09 - au, an * 0.5 + 0.09 + au, c)) * banda(0.93, 2.37, fv, av);
      float w = (1.0 - smoothstep(an * 0.5 - au, an * 0.5 + au, c)) * banda(1.02, 2.28, fv, av);
      float par = (1.0 - banda(0.035, 10.0, abs(fx - bw * 0.5), au)) * cerca;
      col = mix(col, vec3(0.5, 0.5, 0.48), m); col = mix(col, vec3(0.06, 0.095, 0.125), w * (1.0 - par)); vidrio = w * (1.0 - par);
    } else if (est == 5) { // ventanas altas y angostas
      float c = abs(fx - bw * 0.5), w = (1.0 - smoothstep(0.34 - au, 0.34 + au, c)) * banda(1.0, 2.75, v, av);
      col = mix(col, vec3(0.5, 0.5, 0.48), (1.0 - smoothstep(0.43 - au, 0.43 + au, c)) * banda(0.9, 2.85, v, av));
      col = mix(col, vec3(0.06, 0.1, 0.15), w); vidrio = w;
    } else if (est == 6) { // panel acanalado, ciego
      col *= 1.0 + cerca * (0.07 * sin(u * 26.0) * (1.0 - smoothstep(0.03, 0.08, au)) - 0.12 * (1.0 - banda(0.04, 2.96, mod(u, 3.0), au)));
      col *= 1.0 - 0.22 * (1.0 - smoothstep(0.5 - av, 0.5 + av, v));
    } else if (est == 7) { // mampara vidriada
      float m = max(1.0 - banda(0.05, 1.3, mod(u, 1.35), au), banda(2.15, 2.27, v, av));
      col = mix(col, vec3(0.42, 0.43, 0.44), m); vidrio = 1.0 - m;
    } else if (est == 8) { // portón de paños con una corrida de vidrios
      col *= 1.0 - 0.4 * (1.0 - banda(0.04, 0.76, mod(v, 0.8), av)) * cerca;
      float w = banda(1.68, 2.3, v, av) * banda(0.1, 0.82, mod(u, 0.92), au);
      col = mix(col, vec3(0.07, 0.11, 0.14), w); vidrio = w;
    } else if (est == 9) { // barrotes: lo de entre medio se ve
      float bar = step(fract(u / 0.14), 0.22), rail = max(step(v, 0.09), step(abs(v - (L - 0.16)), 0.05));
      if (au > 0.035) bar = step(mod(floor(gl_FragCoord.x) + 2.0 * floor(gl_FragCoord.y), 4.0), 0.5); // de lejos, una trama pareja
      if (max(bar, rail) < 0.5) discard;
    } else if (est == 10) { // muro con mural
      float a = sin(u * 0.83 + sin(u * 0.31) * 2.0) * 0.5 + sin(u * 2.1 + v * 2.7) * 0.22, k = floor((v * 1.3 + a * 2.0 + u * 0.21));
      float r = azar(vec2(k, floor(u / 3.7 + a * 0.4)));
      vec3 p = r < 0.18 ? vec3(0.45, 0.04, 0.02) : r < 0.36 ? vec3(0.01, 0.1, 0.35) : r < 0.52 ? vec3(0.75, 0.45, 0.01) : r < 0.66 ? vec3(0.02, 0.22, 0.07) : r < 0.78 ? vec3(0.02, 0.3, 0.42) : col;
      col = mix(col, p, banda(0.2, 1.95, v, av));
      col = mix(col, ac, smoothstep(2.15 - av, 2.15 + av, v));
    } else if (est == 14) { // muro pintado y rayado: letras infladas con contorno, de a un paño cada 4,2 m
      float s = floor(u / 4.2), fu = mod(u, 4.2), r = azar(vec2(s, 3.0)), r2 = azar(vec2(s, 9.0)), fv = clamp(v, 0.0, 2.2);
      float f = sin(u * 2.9 + sin(fv * 3.6 + s * 2.1) * 1.4 + s) + 0.75 * sin(fv * 4.4 + sin(u * 1.7 + s) * 1.6), borde = 1.0 - smoothstep(0.10, 0.10 + 6.0 * max(au, av) + 0.05, abs(f - 0.15));
      float zona = banda(0.12, 4.08, fu, au) * banda(0.18, 1.55 + 0.4 * r2, fv, av) * step(r, 0.74);
      vec3 fondo = r < 0.2 ? vec3(0.03, 0.03, 0.035) : r < 0.36 ? vec3(0.22, 0.035, 0.03) : r < 0.5 ? vec3(0.05, 0.10, 0.20) : col * 0.8, letra = r2 < 0.5 ? vec3(0.50, 0.50, 0.48) : r2 < 0.75 ? vec3(0.13, 0.27, 0.33) : vec3(0.36, 0.20, 0.20);
      col = mix(col, mix(mix(fondo, letra, step(0.15, f)), vec3(0.02), borde), zona * 0.92);
      col *= 0.78 + 0.22 * smoothstep(0.0, 0.4, v);
    } else if (est == 13) { // nave de ladrillo: ventanales altos con arco
      col *= mix(1.0, 0.72 + 0.5 * step(0.14, fract(v / 0.085)), cerca) * (0.93 + 0.14 * azar(floor(vec2(u / 0.3 + step(0.5, fract(v / 0.17)) * 0.5, v / 0.085))) * cerca);
      float c = abs(fx - bw * 0.5), arco = 3.3 + sqrt(max(0.0, 0.25 - c * c));
      float m = (1.0 - smoothstep(0.62 - au, 0.62 + au, c)) * banda(1.35, arco + 0.12, v, av), w = (1.0 - smoothstep(0.5 - au, 0.5 + au, c)) * banda(1.47, arco, v, av);
      col = mix(col, vec3(0.52, 0.5, 0.45), m); col = mix(col, vec3(0.06, 0.09, 0.14), w); vidrio = w;
    } else { // 11: ladrillo a la vista
      col *= mix(1.0, 0.72 + 0.5 * step(0.14, fract(v / 0.085)), cerca) * (0.93 + 0.14 * azar(floor(vec2(u / 0.3 + step(0.5, fract(v / 0.17)) * 0.5, v / 0.085))) * cerca);
    }
  }
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.95 + 0.25 * N.y));
  if (N.y < -0.5) c += col * dot(uSunColor, vec3(0.333)) * 0.16;
  float noche = clamp((0.156 - uSunDir.y) / 0.19, 0.0, 1.0);
  c += skyColor(reflect(normalize(vRel), N)) * vidrio * 0.1;
  c += col * min(vLuz, 1.0) * noche * 1.1;
  c = mix(c, col * (1.0 + 1.1 * noche), clamp(vLuz - 1.0, 0.0, 1.0));
  if (vidrio > 0.0) c = mix(c, vec3(0.75, 0.55, 0.26), vidrio * noche * step(0.7, azar(vec2(floor(u / 3.5), floor(v / 3.1) + floor(L * 7.0)))) * 0.8);
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- datos ----------
function dentro(p, x, z) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d;
  return d;
}
const aTramo = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
const llave = (x, z) => Math.round(x * 16) * 1e7 + Math.round(z * 16);

export function leerZona(j, ix, iz) {
  const x0 = ix * ZONA, z0 = iz * ZONA, X = (v) => x0 + v / 10, Z = (v) => z0 + v / 10;
  const pares = (l) => { const o = []; if (l) for (let i = 0; i < l.length; i += 2) o.push([X(l[i]), Z(l[i + 1])]); return o; };
  const obj = j.o.map(([ct, H, pisos, mm, f, d, n, e = {}]) => {
    const P = []; let ax = 0, az = 0; for (let i = 0; i < d.length; i += 2) { ax += d[i]; az += d[i + 1]; P.push([X(ax), Z(az)]); }
    const o = { cls: ct >> 4, tp: ct & 15, H: H / 10, pisos, marca: mm >> 1, main: !!(mm & 1), f, P, n: n || '', mastiles: pares(e.m), totem: null, antena: e.a ? [X(e.a[0]), Z(e.a[1])] : null, spire: e.s ? [X(e.s[0]), Z(e.s[1])] : null, reja: null };
    if (e.t) o.totem = { x: X(e.t[0]), z: Z(e.t[1]), a: e.t[2] / 100 };
    if (e.r) { o.reja = []; for (let i = 0; i < e.r.length; i += 4) o.reja.push([X(e.r[i]), Z(e.r[i + 1]), X(e.r[i + 2]), Z(e.r[i + 3])]); }
    o.x = P.reduce((s, q) => s + q[0], 0) / P.length; o.z = P.reduce((s, q) => s + q[1], 0) / P.length;
    o.R = Math.max(...P.map(([x, z]) => Math.hypot(x - o.x, z - o.z)));
    // la entrada: desde el medio del frente hacia la calle
    const F = lados(P)[Math.min(f, P.length - 1)], mx = (F[0] + F[2]) / 2, mz = (F[1] + F[3]) / 2;
    o.puerta = { x: mx, z: mz, nx: F[4], nz: F[5], w: Math.min(3.2, Math.max(1.8, F[6] * 0.4)) };
    // Se despeja el frente entero donde va la reja propia, y en los que dan abiertos a la calle (bomberos, tiendas, parroquias
    // y mercados); en los demás, solo el ancho de la entrada.
    const delante = (x, z) => { const v = (x - mx) * F[4] + (z - mz) * F[5]; return v > -1 && v < 15 && Math.abs((x - mx) * F[5] - (z - mz) * F[4]) < F[6] / 2; };
    if (o.cls === 2 || o.cls === 5 || (o.cls === 1 && o.tp === 1) || (o.cls === 6 && o.tp === 2) || (o.reja || []).some((s) => delante(s[0], s[1]) || delante(s[2], s[3]) || delante((s[0] + s[2]) / 2, (s[1] + s[3]) / 2))) o.puerta.w = F[6] + 1;
    return o;
  });
  const tapadas = []; let ux = 0; for (let i = 0; i < j.q.length; i += 2) { ux += j.q[i]; tapadas.push((x0 * 16 + ux) * 1e7 + (z0 * 16 + j.q[i + 1])); }
  return { obj, tapadas };
}

export class Equipamiento {
  constructor({ hf, manifest, env, shadowTex, calles, liviano }) {
    this.hf = hf; this.calles = calles; this.q = liviano ? 1 : 0; this.max = VERTICES[this.q];
    this.zonas = new Map(); this.celdas = new Map(); this.piezas = new Map(); this.tapadas = new Set(); this.stats = { objetos: 0, tris: 0, peor: 0 };
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex }, uAcento: { value: ACENTOS.map((c) => new THREE.Vector3(...c)) } };
    const geo = new THREE.BufferGeometry(), at = (n, T, s, norm) => { const a = new THREE.BufferAttribute(new T(this.max * s), s, norm); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
    this.at = [at('position', Float32Array, 3), at('normal', Int8Array, 4, true), at('tinte', Uint8Array, 4, true), at('fach', Float32Array, 4)]; geo.setDrawRange(0, 0);
    this.malla = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.malla.frustumCulled = false; this.malla.visible = false; this.group = new THREE.Group(); this.group.name = 'equipamiento'; this.group.add(this.malla);
    // se arma en estos, de a poco, y al terminar se copia a la malla de una vez
    this.borrador = this.at.map((a) => new a.array.constructor(a.array.length));
    this.obra = null; this.cx = this.cz = 1e9; this.cambios = 0; this.visto = 0; this.conMolde = new Set(); this.props = null;
    this.indice = fetch(new URL('../data/equip/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).catch(() => []).then((l) => (this.hay = new Set(l)));
  }

  zona(key) {
    let p = this.zonas.get(key); if (p) return p;
    p = this.indice.then(() => {
      if (!this.hay.has(key)) return null;
      return fetch(new URL(`../data/equip/${key}.bin`, import.meta.url))
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json(); })
        .then((j) => this._suma(j, key));
    }).catch((e) => { console.warn('[equip]', key, e); this.zonas.delete(key); });
    this.zonas.set(key, p); return p;
  }
  _pon(m, x0, z0, x1, z1, v) {
    for (let i = Math.floor(x0 / CELDA); i <= Math.floor(x1 / CELDA); i++) for (let j = Math.floor(z0 / CELDA); j <= Math.floor(z1 / CELDA); j++) { const k = i * 65536 + j; let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(v); }
  }
  _suma(j, key) {
    const [i, k] = key.split('_').map(Number), z = leerZona(j, i, k);
    for (const o of z.obj) {
      if (this.omite?.(o)) continue; // ahí va un edificio emblemático (hitos.js)
      const kk = Math.floor(o.x / CELDA) * 65536 + Math.floor(o.z / CELDA);
      let c = this.celdas.get(kk); if (!c) this.celdas.set(kk, (c = [])); c.push(o);
      // lo que ocupa el suelo: la planta, la reja, la entrada y los palos
      const xs = o.P.map((q) => q[0]), zs = o.P.map((q) => q[1]);
      this._pon(this.piezas, Math.min(...xs) - 2, Math.min(...zs) - 2, Math.max(...xs) + 2, Math.max(...zs) + 2, { p: o.P, o });
      for (const s of o.reja || []) this._pon(this.piezas, Math.min(s[0], s[2]) - 2, Math.min(s[1], s[3]) - 2, Math.max(s[0], s[2]) + 2, Math.max(s[1], s[3]) + 2, { s, o });
      if (o.main) {
        const d = o.puerta;
        d.largo = 1; while (d.largo < 14 && !this.calles?.pisa(d.x + d.nx * d.largo, d.z + d.nz * d.largo, 0)) d.largo += 0.5; // el despeje llega hasta la calle, no la cruza
        const x1 = d.x + d.nx * 14, z1 = d.z + d.nz * 14;
        this._pon(this.piezas, Math.min(d.x, x1) - 3, Math.min(d.z, z1) - 3, Math.max(d.x, x1) + 3, Math.max(d.z, z1) + 3, { d, o });
      }
      const palos = [...o.mastiles.map((q) => [q, 0.09, 7]), ...(o.spire ? [[o.spire, 0.8, 12]] : []), ...(o.antena ? [[o.antena, 0.9, 14]] : []), ...(o.totem ? [[[o.totem.x, o.totem.z], 0.3, 6]] : [])];
      for (const [q, r, h] of palos) this._pon(this.piezas, q[0] - 2, q[1] - 2, q[0] + 2, q[1] + 2, { c: q, r, h, o });
    }
    for (const t of z.tapadas) this.tapadas.add(t);
    this.cambios++;
    this._despeja(i * ZONA, k * ZONA);
  }

  _en(x, z) { return this.piezas.get(Math.floor(x / CELDA) * 65536 + Math.floor(z / CELDA)) || NADA; }
  // ¿El punto cae en un edificio nuevo (o a menos de m metros)?
  edificio(x, z, m = 0) {
    for (const s of this._en(x, z)) {
      if (!s.p) continue;
      const o = s.o; if (Math.abs(x - o.x) > o.R + m || Math.abs(z - o.z) > o.R + m) continue;
      if (dentro(s.p, x, z)) return o;
      if (m) for (let i = 0, j = s.p.length - 1; i < s.p.length; j = i++) if (aTramo(x, z, s.p[j][0], s.p[j][1], s.p[i][0], s.p[i][1]) < m) return o;
    }
    return null;
  }
  tapada(x, z) { return this.tapadas.has(llave(x, z)); }
  // ¿Ese tramo de cierro queda bajo un edificio nuevo, donde va su reja o frente a su puerta?
  abre(x, z, giro, largo) {
    const ax = Math.cos(giro) * largo * 0.45, az = -Math.sin(giro) * largo * 0.45;
    for (const [px, pz] of [[x, z], [x + ax, z + az], [x - ax, z - az]]) {
      if (this.edificio(px, pz, 0.6)) return true;
      for (const s of this._en(px, pz)) {
        if (s.s) { if (aTramo(px, pz, ...s.s) < 1.2) return true; } else if (s.d) {
          const d = s.d, v = (px - d.x) * d.nx + (pz - d.z) * d.nz;
          if (v > -0.5 && v < d.largo && Math.abs((px - d.x) * d.nz - (pz - d.z) * d.nx) < d.w / 2 + 0.2) return true;
        }
      }
    }
    return false;
  }
  // Para props.js: casas que no se reparten, cierros que se abren y árboles y matas que no van.
  engancha(props) {
    this.props = props;
    const t = props.tapada, ac = props.alCerrar, ar = props.sinArbol, ma = props.sinMatas;
    props.tapada = (x, z) => (t ? t(x, z) : false) || this.tapada(x, z);
    // los cierros se quitan cuando la zona ya está armada: hacerlo a mitad de camino cambiaba lo que deciden las rejas de OSM
    props.alCerrar = (x0, z0) => { ac?.(x0, z0); this._despeja(x0, z0); };
    props.sinArbol = (x, z) => (ar ? ar(x, z) : false) || !!this.edificio(x, z, 1.4);
    props.sinMatas = (x, z) => (ma ? ma(x, z) : false) || !!this.edificio(x, z, 0.3);
  }
  // Lo que ya estaba repartido sobre la zona se limpia y sus celdas se rehacen.
  _despeja(x0, z0) {
    const P = this.props; if (!P || !P.real) return;
    for (const [ti, quita] of [[5, (l, k) => this.tapada(l[k], l[k + 1])], [8, (l, k) => this.abre(l[k], l[k + 1], l[k + 2], l[k + 3])]]) {
      const m = P.real[ti], C = P.types[ti].cell; if (!m) continue;
      for (let i = Math.floor(x0 / C) - 1; i <= Math.floor((x0 + ZONA) / C) + 1; i++) for (let j = Math.floor(z0 / C) - 1; j <= Math.floor((z0 + ZONA) / C) + 1; j++) {
        const l = m.get(i * 65536 + j); if (!l) continue;
        let o = null;
        for (let k = 0; k < l.length; k += 5) {
          if (quita(l, k)) o ||= l.slice(0, k); else if (o) o.push(l[k], l[k + 1], l[k + 2], l[k + 3], l[k + 4]);
        }
        if (o) m.set(i * 65536 + j, o);
      }
    }
    if (P.zoneCells) { P._invalidate(x0, z0, [3, 5, 6, 8, 9]); P.zoneVersion++; }
  }

  // ---------- la malla ----------
  _pide(x, z) {
    const R = ALCANCE[this.q][1];
    for (let i = Math.floor((x - R) / ZONA); i <= Math.floor((x + R) / ZONA); i++) for (let j = Math.floor((z - R) / ZONA); j <= Math.floor((z + R) / ZONA); j++) this.zona(i + '_' + j);
  }
  _lista(x, z) {
    const [a, b] = ALCANCE[this.q], cerca = [];
    for (let i = Math.floor((x - b) / CELDA); i <= Math.floor((x + b) / CELDA); i++) for (let j = Math.floor((z - b) / CELDA); j <= Math.floor((z + b) / CELDA); j++) {
      for (const o of this.celdas.get(i * 65536 + j) || NADA) {
        const d = Math.hypot(o.x - x, o.z - z) - o.R;
        if (d < b) cerca.push([d, o, d < a ? 0 : 1]);
      }
    }
    cerca.sort((p, q) => p[0] - q[0]);
    return { x, z, cerca, i: 0, n: 0, total: 0, paso: null, M: null, v: 0 };
  }

  update(camera) {
    if (!this.hay) return;
    const x = camera.position.x, z = camera.position.z, t0 = performance.now(), fin = t0 + PLAZO;
    if (!this.obra) { // al caminar y cuando llegan datos
      const lejos = Math.hypot(x - this.cx, z - this.cz) >= RENUEVA;
      if (!lejos && this.visto === this.cambios) return;
      if (lejos) { this._pide(x, z); this.cx = x; this.cz = z; }
      this.visto = this.cambios; this.obra = this._lista(x, z);
      return; // ordenar la lista ya gastó su parte
    }
    this._avanza(fin);
    const t = performance.now() - t0; if (t > this.stats.peor) this.stats.peor = t;
  }

  _avanza(fin) {
    const O = this.obra, [P, N, C, F] = this.borrador;
    while (O.i < O.cerca.length) {
      const [, o, simple] = O.cerca[O.i];
      if (!O.M) {
        O.M = simple ? o.lejos : o.cerca;
        if (!O.M) {
          O.paso ||= moldePaso(o, this.hf, this.calles, !!simple);
          let r; do r = O.paso.next(); while (!r.done && performance.now() < fin);
          if (!r.done) return;
          O.paso = null; O.M = r.value; this.conMolde.add(o); if (simple) o.lejos = O.M; else o.cerca = O.M;
        }
        O.v = 0;
      }
      const M = O.M, nv = M.length / PASO;
      if (O.n + nv > this.max) break;
      const dx = o.x - O.x, dz = o.z - O.z;
      while (O.v < nv) {
        const hasta = Math.min(nv, O.v + 900);
        for (let k = O.v, m = k * PASO, n = O.n + k; k < hasta; k++, m += PASO, n++) {
          P[n * 3] = M[m] + dx; P[n * 3 + 1] = M[m + 1]; P[n * 3 + 2] = M[m + 2] + dz;
          N[n * 4] = M[m + 3] * 127; N[n * 4 + 1] = M[m + 4] * 127; N[n * 4 + 2] = M[m + 5] * 127;
          C[n * 4] = Math.sqrt(M[m + 6]) * 255; C[n * 4 + 1] = Math.sqrt(M[m + 7]) * 255; C[n * 4 + 2] = Math.sqrt(M[m + 8]) * 255; C[n * 4 + 3] = M[m + 9] * 127.5;
          F[n * 4] = M[m + 10]; F[n * 4 + 1] = M[m + 11]; F[n * 4 + 2] = M[m + 12]; F[n * 4 + 3] = M[m + 13];
        }
        O.v = hasta;
        if (performance.now() > fin) break;
      }
      if (O.v >= nv) { O.n += nv; O.i++; O.total++; O.M = null; }
      if (performance.now() > fin) return;
    }
    for (let k = 0; k < this.at.length; k++) {
      const a = this.at[k]; a.array.set(this.borrador[k].subarray(0, O.n * a.itemSize));
      a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, O.n) * a.itemSize); a.needsUpdate = true;
    }
    this.malla.position.set(O.x, 0, O.z); this.malla.updateMatrixWorld();
    this.malla.geometry.setDrawRange(0, O.n); this.malla.visible = O.n > 0;
    this.stats.objetos = O.total; this.stats.tris = O.n / 3; this.obra = null;
    for (const o of this.conMolde) if (Math.hypot(o.x - O.x, o.z - O.z) - o.R > 1.5 * ALCANCE[this.q][1]) { o.cerca = o.lejos = null; this.conMolde.delete(o); } else if (o.cerca && Math.hypot(o.x - O.x, o.z - O.z) - o.R > 2 * ALCANCE[this.q][0]) o.cerca = null; // lo que quedó lejos se suelta
  }

  // ---------- choques ----------
  _cota(o) { if (o.cota === undefined) o.cota = this.hf.height(o.x, o.z, true); return o.cota; }
  // Corrige (x, z) para que un cuerpo de radio r no atraviese muros, rejas ni palos. y: altura de las patas.
  choca(x, z, y, r = 0.33) {
    const p = this._p || (this._p = [0, 0]); p[0] = x; p[1] = z;
    const sale = (ax, az, bx, bz, m) => {
      const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz || 1))), ox = p[0] - ax - dx * t, oz = p[1] - az - dz * t, d = Math.hypot(ox, oz);
      if (d < m && d > 1e-4) { p[0] += (ox / d) * (m - d); p[1] += (oz / d) * (m - d); }
    };
    for (const s of this._en(x, z)) {
      const cota = this._cota(s.o);
      if (s.p) {
        const P = s.p; if (y > cota + s.o.H - 0.9 || y < cota - 4) continue;
        if (dentro(P, p[0], p[1])) { // adentro no se queda: sale por el lado más cercano
          let m = 1e9, qx = 0, qz = 0;
          for (const [ax, az, bx, bz, nx, nz] of lados(P)) {
            const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - az) * dz) / (dx * dx + dz * dz || 1))), d = Math.hypot(p[0] - ax - dx * t, p[1] - az - dz * t);
            if (d < m) { m = d; qx = ax + dx * t + nx * r; qz = az + dz * t + nz * r; }
          }
          p[0] = qx; p[1] = qz;
        } else for (let i = 0, j = P.length - 1; i < P.length; j = i++) sale(P[j][0], P[j][1], P[i][0], P[i][1], r);
      } else if (s.s) {
        if (y > cota + 2.6 || y < cota - 3 || this._porton(s.o, p[0], p[1])) continue;
        sale(s.s[0], s.s[1], s.s[2], s.s[3], r * 0.7);
      } else if (s.c) {
        if (y > cota + s.h || y < cota - 3) continue;
        sale(s.c[0], s.c[1], s.c[0], s.c[1], s.r + r * 0.6);
      }
    }
    return p;
  }
  // Frente a la puerta se pasa la reja: ahí está el portón.
  _porton(o, x, z) {
    const d = o.puerta, v = (x - d.x) * d.nx + (z - d.z) * d.nz;
    return o.main && v > 0 && v < 30 && Math.abs((x - d.x) * d.nz - (z - d.z) * d.nx) < 1.7;
  }
  // Para quien vuela o va muy rápido: el primer muro que cruza el tramo, o null.
  barre(x, z, y, qx, qz, r = 0.4) {
    let f = 2, nx = 0, nz = 0;
    const n = Math.max(1, Math.ceil(Math.hypot(qx - x, qz - z) / CELDA)), vistos = new Set();
    for (let k = 0; k <= n; k++) for (const s of this._en(x + (qx - x) * k / n, z + (qz - z) * k / n)) {
      if (!s.p || vistos.has(s) || y > this._cota(s.o) + s.o.H - 0.9 || y < this._cota(s.o) - 4) continue;
      vistos.add(s);
      for (const [ax, az, bx, bz, lx, lz] of lados(s.p)) {
        const dx = qx - x, dz = qz - z, ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex;
        if (dx * lx + dz * lz >= 0 || Math.abs(den) < 1e-9) continue; // solo entrando
        const t = ((ax - x) * ez - (az - z) * ex) / den, u = ((ax - x) * dz - (az - z) * dx) / den;
        if (t >= 0 && t < f && u >= 0 && u <= 1) { f = t; nx = lx; nz = lz; }
      }
    }
    return f <= 1 ? { x: x + (qx - x) * f + nx * r, z: z + (qz - z) * f + nz * r, nx, nz } : null;
  }
  // Sobre un edificio se puede posar.
  techo(x, z, y) { const o = this.edificio(x, z); if (!o) return -Infinity; const t = this._cota(o) + o.H; return y > t - 1.3 ? t : -Infinity; }
}
const NADA = [];
