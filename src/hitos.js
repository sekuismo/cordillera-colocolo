// Los edificios y lugares que todo santiaguino reconoce, con su forma propia (data/hitos/, contornos de OpenStreetMap;
// tools/hitos/construye.mjs; las fichas en hitos_fichas.js). Dos llamadas de dibujo: todos en versión simple, que se ve a
// cualquier distancia, y los cercanos completos. Se arman de a poco después de partir; antes solo se pide el índice.
// Donde hay uno no se dibujan las casas, la torre del skyline ni el edificio de equipamiento. ?hitos=0 lo apaga.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL } from './shaders.js';
import { turno } from './turno.js';

const DE_CERCA = 127; // número que llevan los vértices de la malla de cerca en uOculto; los lugares van del 0 al 126
const CERCA = [520, 300], VERTICES_CERCA = [170000, 110000], VERTICES_LEJOS = 130000, PASO = 14, PLAZO = 2, CELDA = 64;

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 tinte; // rgb: color; a: luz propia (hasta 0,5 alumbrado de noche, sobre 0,5 encendida)
attribute vec4 fach;  // u a lo largo (m), v sobre la cota (m), largo del muro (m), estilo + 32 · (2 · alto de piso)
attribute float lugar;
uniform vec4 uOculto[32]; // los lugares que ahora se dibujan completos no se dibujan simples: uno por número, de a cuatro; el 127 es la malla de cerca
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vLuz, vW; varying vec3 vF; flat varying float vCod;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = tinte.rgb * tinte.rgb; vLuz = tinte.a * 2.0; vN = normal; vF = fach.xyz; vCod = fach.w;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0)); vW = gl_Position.w; gl_Position.z = 0.0; // la profundidad la pone el píxel
  int k = int(lugar + 0.5); if (uOculto[k / 4][k % 4] > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;
// Ventanas, arcos, ladrillos, asientos y rejas se calculan aquí: no hay texturas.
const FRAG = /* glsl */ `
${ATMOS_GLSL}
uniform vec2 uCoreSize; uniform sampler2D uShadow; uniform float uLogF;
varying vec3 vRel, vN, vCol; varying vec2 vXZ; varying float vLuz, vW; varying vec3 vF; flat varying float vCod;
float banda(float a, float b, float x, float w) { return smoothstep(a - w, a + w, x) - smoothstep(b - w, b + w, x); }
float azar(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
void main() {
  gl_FragDepth = log2(max(1e-6, 1.0 + vW)) * uLogF * 0.5;
  int c_ = int(vCod + 0.5), est = c_ & 31;
  float H = float(c_ >> 5) * 0.5;
  vec3 col = vCol;
  float u = vF.x, v = vF.y, L = vF.z, vidrio = 0.0;
  if (est > 0) {
    float au = fwidth(u) * 0.7 + 1e-3, av = fwidth(v) * 0.7 + 1e-3, cerca = 1.0 - smoothstep(0.08, 0.5, au);
    vec3 cristal = vec3(0.030, 0.034, 0.038); // vidrio oscuro y neutro, como se ve en las fotos
    if (est == 1) { // ventanas por piso
      float n = max(1.0, floor(L / 3.2 + 0.5)), bw = L / n, fx = mod(u, bw), fv = mod(v, H);
      float w = banda(bw * 0.2, bw * 0.8, fx, au) * banda(H * 0.3, H * 0.82, fv, av) * step(0.0, v);
      w = mix(0.3 * step(0.0, v), w, 1.0 - smoothstep(0.4, 1.4, au));
      col = mix(col, cristal, w); vidrio = w;
    } else if (est == 2) { // muro cortina
      float m = max(1.0 - banda(0.05, 1.45, mod(u, 1.5), au), 1.0 - banda(0.08, H - 0.08, mod(v, max(H, 1.0)), av)) * cerca;
      col = mix(col, vec3(0.4, 0.42, 0.44), m); vidrio = 1.0 - m;
    } else if (est == 3 || est == 15) { // un arco por piso (15: ojival, angosto y alto)
      float bw0 = est == 15 ? 3.4 : clamp(H * 0.62, 2.6, 5.0), n = max(1.0, floor(L / bw0 + 0.5)), bw = L / n, fx = abs(mod(u, bw) - bw * 0.5), fv = mod(v, H);
      float r = min(bw * (est == 15 ? 0.2 : 0.29), H * 0.3), y1 = H * 0.84 - r * (est == 15 ? 1.6 : 1.0), y0 = H * 0.2;
      float dy = max(0.0, fv - y1);
      float d = est == 15 ? fx + dy * dy / (2.2 * r) + dy * 0.25 : length(vec2(fx, dy));
      float dentro = (1.0 - smoothstep(r - au, r + au, d)) * smoothstep(y0 - av, y0 + av, fv);
      float marco = (1.0 - smoothstep(r + 0.3 - au, r + 0.3 + au, d)) * smoothstep(y0 - 0.3 - av, y0 - 0.3 + av, fv);
      float val = step(0.0, v) * step(v, floor(max(v, 0.0) / H) * H + H), lej = 1.0 - smoothstep(0.5, 1.6, au);
      col = mix(col, min(vCol * 1.35 + 0.03, vec3(0.8)), marco * val * cerca * 0.8);
      vec3 fondo = est == 15 ? mix(cristal, vec3(0.08, 0.03, 0.09), step(0.5, azar(floor(vec2(u * 3.0, v * 2.0))))) : cristal;
      float w = mix(0.28, dentro, lej) * val;
      col = mix(col, fondo, w); vidrio = w * (1.0 - (1.0 - banda(0.06, 0.9, mod(u, 0.95), au)) * cerca);
    } else if (est == 4) { // ventanas altas y angostas
      float n = max(1.0, floor(L / 2.6 + 0.5)), bw = L / n, fx = abs(mod(u, bw) - bw * 0.5), fv = mod(v, H);
      float w = (1.0 - smoothstep(0.42 - au, 0.42 + au, fx)) * banda(H * 0.2, H * 0.85, fv, av);
      w = mix(0.2, w, 1.0 - smoothstep(0.4, 1.2, au));
      col = mix(col, cristal, w); vidrio = w;
    } else if (est == 5) { // franjas de ventanas
      float fv = mod(v, H), w = banda(H * 0.36, H * 0.8, fv, av);
      w = mix(0.44, w, 1.0 - smoothstep(0.4, 1.4, av));
      col = mix(col, cristal * (0.8 + 0.5 * azar(floor(vec2(u / 1.6, v / H)))), w); vidrio = w;
    } else if (est == 6) { // lamas o planchas verticales
      col *= 1.0 - (0.34 * (1.0 - banda(0.3, 1.3, mod(u, 1.6), au)) - 0.05) * cerca;
      col *= 0.9 + 0.2 * azar(vec2(floor(u / 1.6), 3.0));
    } else if (est == 7) { // ladrillo
      col *= mix(1.0, 0.72 + 0.5 * step(0.14, fract(v / 0.085)), cerca) * (0.93 + 0.14 * azar(floor(vec2(u / 0.3, v / 0.085))) * cerca);
    } else if (est == 8) { // sillares
      float f = floor(v / 0.55), j = 1.0 - banda(0.03, 1.37, mod(u + mod(f, 2.0) * 0.7, 1.4), au) * banda(0.03, 0.52, mod(v, 0.55), av);
      col *= 1.0 - (0.25 * j - 0.1 * (azar(vec2(floor(u / 1.4), f)) - 0.5)) * cerca;
    } else if (est == 9) { // reja: lo de entre medio se ve
      float bar = step(fract(u / 0.16), 0.2), riel = max(step(v - floor(v / L) * L, 0.0), max(step(mod(v, L), 0.12), step(L - 0.14, mod(v, L))));
      if (au > 0.04) bar = step(mod(floor(gl_FragCoord.x) + 2.0 * floor(gl_FragCoord.y), 4.0), 0.5);
      if (max(bar, riel) < 0.5) discard;
    } else if (est == 10) { // enredaderas que cubren la fachada, piso a piso
      float fv = mod(v, H), losa = 1.0 - banda(0.25, H - 0.05, fv, av);
      float a = azar(floor(vec2(u / 0.7, v / 0.6))), b = azar(floor(vec2(u / 3.1, v / 2.2)) + 5.0);
      vec3 hoja = mix(vec3(0.014, 0.042, 0.014), vec3(0.045, 0.085, 0.022), a); hoja = mix(hoja, vec3(0.08, 0.038, 0.018), step(0.90, b));
      float m = mix(0.75, step(0.22, azar(floor(vec2(u / 1.3, v / 0.9)) + 2.0)), cerca);
      col = mix(cristal * 1.2, hoja, m); vidrio = 1.0 - m; col = mix(col, vec3(0.45, 0.44, 0.40), losa * 0.8);
    } else if (est == 11) { // paños de cobre verde perforado, cada uno de su tono
      vec2 p = vec2(u / 1.15, v / H); float a = azar(floor(p));
      col *= 0.72 + 0.6 * a;
      float junta = max(1.0 - banda(0.04, 0.96, fract(p.x), au), 1.0 - banda(0.03, 0.97, fract(p.y), av));
      col = mix(col, vCol * 0.35, junta * cerca);
      col = mix(col, cristal, step(0.82, azar(floor(p) + 9.0)) * 0.7); vidrio = step(0.82, azar(floor(p) + 9.0)) * 0.6;
    } else if (est == 12) { // graderías: filas de asientos y pasillos
      float fila = 1.0 - banda(0.04, 0.55, mod(v, 0.85), av), pas = 1.0 - banda(0.55, 8.45, mod(u, 9.0), au);
      col *= 1.0 - 0.45 * fila * (1.0 - smoothstep(0.2, 0.8, av));
      col *= 0.9 + 0.2 * azar(floor(vec2(u / 0.55, v / 0.85))) * cerca;
      col = mix(col, vec3(0.30, 0.29, 0.27), pas * cerca);
    } else if (est == 13) { // celosía
      vec2 p = vec2(u + v, u - v) / 1.2; if (min(fract(p.x), fract(p.y)) > 0.16) discard;
    } else if (est == 16) { // pocas ventanas angostas en un muro macizo
      float n = max(1.0, floor(L / 5.2 + 0.5)), bw = L / n, fx = abs(mod(u, bw) - bw * 0.5), fv = mod(v, H);
      float w = (1.0 - smoothstep(0.48 - au, 0.48 + au, fx)) * banda(H * 0.25, H * 0.78, fv, av) * step(0.0, v);
      w = mix(0.09 * step(0.0, v), w, 1.0 - smoothstep(0.5, 1.6, au));
      col = mix(col, cristal, w); vidrio = w;
    } else if (est == 14) { // tejas o pizarra
      col *= 1.0 + cerca * (-0.2 * (1.0 - banda(0.06, 0.55, mod(v, 0.6), av)) + 0.14 * (azar(floor(vec2(u / 0.3, v / 0.6))) - 0.5));
      col *= 1.0 - 0.1 * (1.0 - banda(0.1, 1.9, mod(u, 2.0), au));
    }
    if ((est >= 1 && est <= 8 || est == 16) && v > 0.0) col *= 0.84 + 0.16 * smoothstep(0.0, 2.5, v); // pie más sucio
  }
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r * sombraDe(vRel);
  vec3 N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.6);
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * shade + amb * (0.95 + 0.25 * N.y));
  if (N.y < -0.5) c += col * dot(uSunColor, vec3(0.333)) * 0.16;
  float noche = clamp((0.156 - uSunDir.y) / 0.19, 0.0, 1.0);
  vec3 cielo = skyColor(reflect(normalize(vRel), N)); // el reflejo, casi sin color: si no, todo vidrio sale celeste
  c += mix(cielo, vec3(dot(cielo, vec3(0.3, 0.6, 0.1))), 0.75) * vidrio * 0.06;
  c += col * min(vLuz, 1.0) * noche * 1.1;
  c = mix(c, col * (1.0 + 1.1 * noche), clamp(vLuz - 1.0, 0.0, 1.0));
  if (vidrio > 0.0) c = mix(c, vec3(0.75, 0.55, 0.26), vidrio * noche * step(0.68, azar(vec2(floor(u / 3.2), floor(v / 3.3) + floor(L * 7.0)))) * 0.8);
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const dentro = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
const aTramo = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
const corta = (a, b, c, d) => { const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])); return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0; };

export function cargaIndice() {
  return fetch(new URL('../data/hitos/indice.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
}

export class Hitos {
  constructor({ indice, hf, manifest, env, shadowTex, liviano }) {
    this.hf = hf; this.q = liviano ? 1 : 0;
    this.lugares = indice.lugares.map(([id, x, z, r, polys], n) => ({
      id, n, x, z, r, obra: null, lejos: null,
      fuera: polys.map((p) => { const q = []; for (let i = 0; i < p.length; i += 2) q.push([x + p[i], z + p[i + 1]]); return q; }),
    }));
    if (this.lugares.length > DE_CERCA) console.warn('[hitos] más lugares que cupos en uOculto:', this.lugares.length);
    this.group = new THREE.Group(); this.group.name = 'hitos';
    this.env = env; this.manifest = manifest; this.shadowTex = shadowTex;
    this.cola = []; this.armando = null; this.ux = this.uz = 1e9; this.puestos = ''; this.copia = null; this.cargando = null; this.listo = false;
    this.alCargar = null; this.stats = { tris: 0, trisLejos: 0, peor: 0, ms: 0 };
    this._p = [0, 0];
  }

  // ---------- lo que queda despejado ----------
  // ¿El punto cae en un lugar (o a menos de m metros de su planta)?
  despejado(x, z, m = 0) {
    for (const l of this.lugares) {
      if (Math.abs(x - l.x) > l.r + m || Math.abs(z - l.z) > l.r + m) continue;
      for (const p of l.fuera) {
        if (dentro(p, x, z)) return l;
        if (m) for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (aTramo(x, z, p[j][0], p[j][1], p[i][0], p[i][1]) < m) return l;
      }
    }
    return null;
  }
  // ¿La huella de una casa (centro, largo, ancho y giro) pisa un lugar?
  pisa(x, z, L, W, giro) {
    const R = Math.hypot(L, W) / 2;
    for (const l of this.lugares) {
      if (Math.abs(x - l.x) > l.r + R || Math.abs(z - l.z) > l.r + R) continue;
      const co = Math.cos(giro), si = Math.sin(giro), h = L / 2, a = W / 2;
      const c = [[-h, -a], [h, -a], [h, a], [-h, a]].map(([u, v]) => [x + co * u - si * v, z + si * u + co * v]);
      for (const p of l.fuera) {
        if (dentro(p, x, z) || c.some((q) => dentro(p, q[0], q[1])) || p.some((q) => dentro(c, q[0], q[1]))) return true;
        for (let i = 0; i < p.length; i++) for (let k = 0; k < 4; k++) if (corta(c[k], c[(k + 1) % 4], p[i], p[(i + 1) % p.length])) return true;
      }
    }
    return false;
  }
  // ¿Un contorno pisa un lugar? (edificios de equipamiento)
  pisaContorno(P) {
    for (const q of P) if (this.despejado(q[0], q[1], 1)) return true;
    for (const l of this.lugares) for (const p of l.fuera) if (p.some((q) => dentro(P, q[0], q[1]))) return true;
    return false;
  }
  // Los pisos de un lugar que va dentro de una plaza (contornos [x, z, x, z…]): la plaza se queda, con esos hoyos.
  enPlaza(o) {
    const l = this.lugares.find((q) => q.id === 'palestro' && q.x > o.x0 && q.x < o.x1 && q.z > o.z0 && q.z < o.z1);
    return l ? l.fuera.map((p) => p.flat()) : null;
  }
  // Las casas de una zona que quedan debajo se quitan antes de repartirla.
  sinCasas(d) {
    const B = d.bld; let fuera = null;
    for (let k = 0; k < B.length; k += 6) if (this.pisa(B[k], B[k + 1], B[k + 2] + 3, B[k + 3] + 3, B[k + 4])) // con holgura: la casa puede salir corrida (corre.js)
      (fuera ||= new Set()).add(k);
    if (!fuera) return d;
    const n = new B.constructor(B.length - fuera.size * 6); let m = 0;
    for (let k = 0; k < B.length; k += 6) if (!fuera.has(k)) for (let i = 0; i < 6; i++) n[m++] = B[k + i];
    return { ...d, bld: n };
  }
  sinTorres(skyline) { return skyline && skyline.filter(([x, z, L, W, a]) => !this.despejado(x, z, 6) && !this.pisa(x, z, L * 0.7, W * 0.7, a / 1000)); }
  // Para props.js: cierros, árboles y matas que no van.
  engancha(props) {
    const ab = props.abreCierro, ar = props.sinArbol, ma = props.sinMatas;
    props.abreCierro = (x, z, giro, largo) => {
      if (ab && ab(x, z, giro, largo)) return true;
      const ax = Math.cos(giro) * largo * 0.45, az = -Math.sin(giro) * largo * 0.45;
      return !!(this.despejado(x, z, 0.8) || this.despejado(x + ax, z + az, 0.8) || this.despejado(x - ax, z - az, 0.8));
    };
    props.sinArbol = (x, z) => (ar ? ar(x, z) : false) || !!this.despejado(x, z, 1.6);
    props.sinMatas = (x, z) => (ma ? ma(x, z) : false) || !!this.despejado(x, z, 0.3);
  }

  // ---------- la malla ----------
  _carga() {
    this.cargando = Promise.all([
      fetch(new URL('../data/hitos/datos.bin', import.meta.url)).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json(); }),
      import('./hitos_fichas.js'), import('./hitos_formas.js'),
    ]).then(([datos, fichas, formas]) => {
      this.Obra = formas.Obra;
      const pares = (p, x, z) => { const q = []; for (let i = 0; i < p.length; i += 2) q.push([p[i] / 10, p[i + 1] / 10]); return q; };
      for (const l of this.lugares) {
        const d = datos[l.id], f = fichas.FICHAS[l.id]; if (!d || !f) continue;
        l.ficha = f; l.x0 = d.x; l.z0 = d.z;
        l.d = { o: pares(d.o), i: (d.i || []).map((p) => pares(p)), p: Object.fromEntries(Object.entries(d.p || {}).map(([k, p]) => [k, pares(p)])), j: (d.j || []).map((j) => ({ k: j.k, n: j.n, p: pares(j.p) })) };
        l.d.x0 = d.x; l.d.z0 = d.z; this.cola.push(l);
      }
      this._mallas(); this.listo = true;
      this.alCargar?.(this.lugares.filter((l) => l.ficha).map((l) => ({ name: l.ficha.n, note: l.ficha.nota, x: l.x, z: l.z })));
    }).catch((e) => console.warn('[hitos]', e));
  }
  _mallas() {
    this.oculto = new Float32Array(128);
    const uniforms = { ...this.env, uCoreSize: { value: new THREE.Vector2(this.manifest.core.sizeX, this.manifest.core.sizeZ) }, uShadow: { value: this.shadowTex }, uOculto: { value: this.oculto } };
    const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide });
    const malla = (max) => {
      const geo = new THREE.BufferGeometry(), at = (n, T, s, norm) => { const a = new THREE.BufferAttribute(new T(max * s), s, norm); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); return a; };
      const atr = [at('position', Float32Array, 3), at('normal', Int8Array, 4, true), at('tinte', Uint8Array, 4, true), at('fach', Float32Array, 4), at('lugar', Uint8Array, 1)];
      geo.setDrawRange(0, 0);
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.visible = false; this.group.add(m);
      return { m, atr, max, n: 0 };
    };
    this.lejos = malla(VERTICES_LEJOS); this.cerca = malla(VERTICES_CERCA[this.q]);
    // las dos parten del centro, para no perder precisión
    this.ancla = [15000, 44000];
    for (const M of [this.lejos, this.cerca]) { M.m.position.set(this.ancla[0], 0, this.ancla[1]); M.m.updateMatrixWorld(); M.m.matrixAutoUpdate = false; }
  }
  // La cota del lugar: la mediana de su borde; pie: hasta dónde hay que bajar los muros para que no floten.
  _cota(l, fino) {
    const h = (x, z) => (fino ? this.hf.height(x + l.x0, z + l.z0, true) : this.hf.base(x + l.x0, z + l.z0));
    const P = l.d.o, v = [];
    for (let i = 0; i < P.length; i += Math.max(1, Math.floor(P.length / 12))) v.push(h(P[i][0], P[i][1]));
    v.sort((a, b) => a - b);
    const cota = v[v.length >> 1];
    return { cota, pie: Math.min(30, cota - v[0]) + 0.8 };
  }
  *_arma(l, simple) {
    const { cota, pie } = this._cota(l, !simple), O = new this.Obra(pie);
    yield; // medir la cota tiene su costo
    O.simple = simple;
    O.suelo = (x, z) => (simple ? 0 : this.hf.height(x + l.x0, z + l.z0, true) - cota); // el terreno, visto desde la cota del lugar
    yield* l.ficha.forma(O, l.d, simple);
    return { M: Float32Array.from(O.M), solidos: O.solidos, pisos: O.pisos, cota };
  }
  // Copia vértices de un molde a una malla, desde k y hasta que se acabe el plazo.
  _copia(M, l, molde, k, fin) {
    const [P, N, C, F, I] = M.atr.map((a) => a.array), A = molde.M, nv = A.length / PASO, dx = l.x0 - this.ancla[0], dz = l.z0 - this.ancla[1];
    while (k < nv) {
      const hasta = Math.min(nv, k + 1500);
      for (let j = k, m = j * PASO, n = M.n + j; j < hasta; j++, m += PASO, n++) {
        P[n * 3] = A[m] + dx; P[n * 3 + 1] = A[m + 1] + molde.cota; P[n * 3 + 2] = A[m + 2] + dz;
        N[n * 4] = A[m + 3] * 127; N[n * 4 + 1] = A[m + 4] * 127; N[n * 4 + 2] = A[m + 5] * 127;
        C[n * 4] = Math.sqrt(A[m + 6]) * 255; C[n * 4 + 1] = Math.sqrt(A[m + 7]) * 255; C[n * 4 + 2] = Math.sqrt(A[m + 8]) * 255; C[n * 4 + 3] = A[m + 9] * 127.5;
        F[n * 4] = A[m + 10]; F[n * 4 + 1] = A[m + 11]; F[n * 4 + 2] = A[m + 12]; F[n * 4 + 3] = A[m + 13];
        I[n] = M === this.lejos ? l.n : DE_CERCA;
      }
      k = hasta;
      if (performance.now() > fin) break;
    }
    return k;
  }
  _sube(M, desde, hasta) {
    for (const a of M.atr) { a.addUpdateRange(desde * a.itemSize, Math.max(1, hasta - desde) * a.itemSize); a.needsUpdate = true; }
  }

  update(camera) {
    if (!this.cargando) { this._carga(); return; }
    if (!this.listo) return;
    const x = camera.position.x, z = camera.position.z, R = CERCA[this.q], lejos = Math.hypot(x - 15000, z - 44000) > 90000;
    this.group.visible = !lejos; if (lejos) return;
    const t0 = performance.now(), quedan = this.cola.length > 0;
    // Con todo armado y sin haberse movido, no hay nada que mirar (ni se pide memoria).
    if (!quedan && !this.armando && !this.copia && Math.abs(x - this.ux) < 8 && Math.abs(z - this.uz) < 8) return;
    // qué lugares van completos ahora (con holgura para no ir y venir en el borde)
    const quiero = [];
    for (const l of this.lugares) {
      if (!l.ficha) continue;
      const d = Math.hypot(l.x - x, l.z - z) - l.r;
      if (d < R + (l.cercano ? 40 : 0)) quiero.push([d, l]);
      l.cercano = d < R + (l.cercano ? 40 : 0);
      if (d > R * 3) l.obra = null; // lo que quedó lejos se suelta
    }
    quiero.sort((a, b) => a[0] - b[0]);
    const falta = quiero.find(([, l]) => !l.obra);
    const firma = quiero.map(([, l]) => l.id).join();
    if (!quedan && !falta && !this.copia && firma === this.puestos) { this.ux = x; this.uz = z; return; }
    this.ux = this.uz = 1e9;
    const fin = t0 + turno.pide('hitos', PLAZO, quiero.length && quiero[0][0] < 120 ? 2 : 1);
    if (falta) {
      const l = falta[1];
      if (this.armando?.l !== l || this.armando.simple) this.armando = { l, simple: false, g: this._arma(l, false) };
      this._avanza(fin);
    } else if (this.copia || firma !== this.puestos) {
      // todo armado: se copia a la malla de cerca y recién al final se cambia
      let c = this.copia;
      if (!c || c.firma !== firma) { c = this.copia = { firma, lista: quiero.map(([, l]) => l), i: 0, k: 0, ids: [] }; this.cerca.n = 0; this.puestos = null; } // lo dibujado no cambia hasta subir la copia
      while (c.i < c.lista.length && performance.now() < fin) {
        const l = c.lista[c.i], nv = l.obra.M.length / PASO;
        if (this.cerca.n + nv > this.cerca.max) { c.i++; continue; }
        c.k = this._copia(this.cerca, l, l.obra, c.k, fin);
        if (c.k >= nv) { this.cerca.n += nv; c.ids.push(l.n); c.i++; c.k = 0; }
      }
      if (c.i >= c.lista.length) {
        if (this.cerca.n) this._sube(this.cerca, 0, this.cerca.n);
        this.cerca.m.geometry.setDrawRange(0, this.cerca.n); this.cerca.m.visible = this.cerca.n > 0;
        this.oculto.fill(0);
        for (const n of c.ids) this.oculto[n] = 1;
        this.puestos = c.firma; this.copia = null; this.stats.tris = this.cerca.n / 3;
      }
    } else if (quedan) { // la versión simple de todos, de a uno
      const l = this.cola[0];
      if (this.armando?.l !== l || !this.armando.simple) this.armando = { l, simple: true, g: this._arma(l, true) };
      this._avanza(fin);
    }
    const t = performance.now() - t0; this.stats.ms += t; if (t > this.stats.peor) this.stats.peor = t;
    this.stats.cuadros = (this.stats.cuadros || 0) + 1;
  }
  _avanza(fin) {
    const a = this.armando;
    let r; do r = a.g.next(); while (!r.done && performance.now() < fin);
    if (!r.done) return;
    this.armando = null;
    const l = a.l, molde = r.value;
    if (!a.simple) { l.obra = molde; return; }
    this.cola.shift(); l.base = molde;
    const M = this.lejos, nv = molde.M.length / PASO;
    if (M.n + nv > M.max) { console.warn('[hitos] no cabe de lejos', l.id); return; }
    this._copia(M, l, molde, 0, Infinity);
    this._sube(M, M.n, M.n + nv); M.n += nv; M.m.geometry.setDrawRange(0, M.n); M.m.visible = true; this.stats.trisLejos = M.n / 3;
  }

  // ---------- choques ----------
  // El molde del lugar si el punto está cerca (o null). Se pregunta en cada cuadro: sin armar listas.
  _molde(l, x, z, m) {
    const o = l.obra || l.base;
    return o && Math.abs(x - l.x) <= l.r + 30 + m && Math.abs(z - l.z) <= l.r + 30 + m ? o : null;
  }
  // Corrige (x, z) para que un cuerpo de radio r no atraviese muros, rejas ni pilares. y: altura de las patas.
  choca(x, z, y, r = 0.33) {
    const p = this._p; p[0] = x; p[1] = z;
    for (const l of this.lugares) {
      const o = this._molde(l, x, z, 2); if (!o) continue;
      const h = y - o.cota, ox = l.x0, oz = l.z0;
      let px = p[0] - ox, pz = p[1] - oz;
      const sale = (ax, az, bx, bz, m) => {
        const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1))), ex = px - ax - dx * t, ez = pz - az - dz * t, d = Math.hypot(ex, ez);
        if (d < m && d > 1e-4) { px += (ex / d) * (m - d); pz += (ez / d) * (m - d); }
      };
      for (const s of o.solidos) {
        if (h > s.y - 0.9 || h < -6) continue;
        if (s.s) sale(s.s[0], s.s[1], s.s[2], s.s[3], r);
        else if (s.c) sale(s.c[0], s.c[1], s.c[0], s.c[1], s.r + r);
        else {
          const P = s.p;
          if (dentro(P, px, pz) && !s.hoyos.some((q) => dentro(q, px, pz))) { // adentro no se queda: sale por el borde más cercano
            let m = 1e9, qx = 0, qz = 0;
            for (const Q of [P, ...s.hoyos]) for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) {
              const [ax, az] = Q[j], dx = Q[i][0] - ax, dz = Q[i][1] - az, L = Math.hypot(dx, dz) || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (L * L))), cx = ax + dx * t, cz = az + dz * t, d = Math.hypot(px - cx, pz - cz);
              if (d >= m) continue;
              let nx = -dz / L, nz = dx / L; // hacia afuera del volumen
              const fuera = !dentro(P, cx + nx * 0.05, cz + nz * 0.05) || s.hoyos.some((w) => dentro(w, cx + nx * 0.05, cz + nz * 0.05));
              if (!fuera) { nx = -nx; nz = -nz; }
              m = d; qx = cx + nx * r; qz = cz + nz * r;
            }
            px = qx; pz = qz;
          } else for (const Q of [P, ...s.hoyos]) for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) sale(Q[j][0], Q[j][1], Q[i][0], Q[i][1], r);
        }
      }
      p[0] = px + ox; p[1] = pz + oz;
    }
    return p;
  }
  // Para quien vuela o va muy rápido: el primer muro que cruza el tramo, o null.
  barre(x, z, y, qx, qz, r = 0.4) {
    let f = 2, nx = 0, nz = 0;
    const largo = Math.hypot(qx - x, qz - z);
    for (const l of this.lugares) {
      const o = this._molde(l, x, z, largo); if (!o) continue;
      const h = y - o.cota, ux = x - l.x0, uz = z - l.z0, dx = qx - x, dz = qz - z;
      const tramo = (ax, az, bx, bz) => {
        const ex = bx - ax, ez = bz - az, den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return;
        const t = ((ax - ux) * ez - (az - uz) * ex) / den, s = ((ax - ux) * dz - (az - uz) * dx) / den;
        if (t >= 0 && t < f && s >= 0 && s <= 1) { f = t; const L = Math.hypot(ex, ez), g = dz * ex - dx * ez > 0 ? -1 : 1; nx = (-g * ez) / L; nz = (g * ex) / L; } // contra el que viene
      };
      for (const s of o.solidos) {
        if (h > s.y - 0.9 || h < -6) continue;
        if (s.s) tramo(...s.s); else if (s.p) for (const Q of [s.p, ...s.hoyos]) for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) tramo(Q[j][0], Q[j][1], Q[i][0], Q[i][1]);
      }
    }
    return f <= 1 ? { x: x + (qx - x) * f + nx * r, z: z + (qz - z) * f + nz * r, nx, nz } : null;
  }
  // Sobre un volumen se puede posar, y las escalinatas se suben.
  piso(x, z, y) {
    let alto = -Infinity;
    for (const l of this.lugares) {
      const o = this._molde(l, x, z, 2); if (!o) continue;
      const px = x - l.x0, pz = z - l.z0;
      for (const s of o.pisos) if (y > o.cota + s.y - 0.7 && dentro(s.p, px, pz)) alto = Math.max(alto, o.cota + s.y);
      for (const s of o.solidos) if (s.p && y > o.cota + s.y - 1.3 && dentro(s.p, px, pz) && !s.hoyos.some((q) => dentro(q, px, pz))) alto = Math.max(alto, o.cota + s.y);
    }
    return alto;
  }
}
