// Autopistas (data/autopistas.bin; tools/calles/autopistas.py): pórticos de TAG y peajes, letreros de destino y pantallas
// acústicas. El lugar de los pórticos y los textos son de OpenStreetMap; formas y colores, de las fotos: verde para la
// salida, azul para las pistas que siguen. Tres mallas: estructuras, caras de los letreros (una lámina de casillas que se
// pintan de a poco) y pantallas (instanciadas). Lo cercano se arma en trozos de pocos milisegundos.
import { pideDespues } from './boton.js';
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { sube } from './sube.js';

const PIEZA = 3, CELDA = 128, PLAZO = 3, CUPO_P = 2600; // m, m, ms por cuadro, paños de pantalla
const COLS = 4, ROWS = 10, CW = 512, CH = 192;
const LETRA = '"Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", Arial, sans-serif';
const GALV = [0.2, 0.212, 0.225], OSCURO = [0.09, 0.095, 0.1], HORM = [0.34, 0.33, 0.3], DORSO = [0.2, 0.21, 0.22], NEGRO = [0.015, 0.015, 0.017];
const VERDE = [0.004, 0.17, 0.05], AZUL = [0.008, 0.09, 0.39], AMBAR = [1.0, 0.45, 0.02];
// verdosas y grises como en las fotos (allí dejan ver algo detrás; aquí son parejas, con el color apagado)
const PANTALLAS = [[0.11, 0.21, 0.21], [0.13, 0.2, 0.16], [0.11, 0.17, 0.25]];

const LUZ = /* glsl */ `
  float shade = textureLod(uShadow, vXZ / uCoreSize, 0.0).r;
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.65);
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * shade * 0.9 + amb * (1.0 + 0.2 * N.y)) + col * luz;
  c = applyFog(c, cameraPosition.y, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec3 color;
varying vec3 vRel, vN, vCol; varying vec2 vXZ;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color; vN = normal;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const VERT_P = /* glsl */ `
${COMMON_VERT}
attribute vec3 color; attribute vec3 iC;
varying vec3 vRel, vN, vCol; varying vec2 vXZ;
void main() {
  vec4 q = instanceMatrix * vec4(position, 1.0);
  vec3 wp = (modelMatrix * q).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color.r < 0.0 ? iC * color.g : color;
  vN = normalize(instanceMatrix[0].xyz) * normal.x + vec3(0.0, normal.y, 0.0) + instanceMatrix[2].xyz * normal.z;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * q);
}`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec2 uCoreSize; uniform sampler2D uShadow;
varying vec3 vRel, vN, vCol; varying vec2 vXZ;
void main() {
  HONDURA
  vec3 col = vCol, N = normalize(vN); if (dot(N, vRel) > 0.0) N = -N;
  float luz = vCol.r > 0.9 && vCol.b < 0.1 ? 0.9 : 0.0; // el ámbar del letrero variable alumbra
  ${LUZ}
}`;
// Cara de un letrero: de la lámina (uv.x >= 0) o, de lejos, el color parejo.
const VERT_L = /* glsl */ `
${COMMON_VERT}
attribute vec3 color;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv;
void main() {
  vec3 wp = (modelMatrix * vec4(position, 1.0)).xyz;
  vRel = wp - cameraPosition; vXZ = wp.xz; vCol = color; vN = normal; vUv = uv;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0));
}`;
const FRAG_L = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec2 uCoreSize; uniform sampler2D uShadow, tMap;
varying vec3 vRel, vN, vCol; varying vec2 vXZ, vUv;
void main() {
  HONDURA
  vec4 t = texture2D(tMap, max(vUv, vec2(0.0)));
  vec3 col = vUv.x < 0.0 ? vCol : t.rgb, N = normalize(vN);
  float luz = 0.12; // lámina reflectante: no se apaga del todo en la sombra
  ${LUZ}
}`;

// ---------- geometría ----------
// Se arma en ejes del letrero: a = a la derecha de quien llega, y = alto, f = hacia adelante. Vértice: 9 números.
function marco(e) {
  const fx = e.tx, fz = e.tz, ax = -e.tz, az = e.tx;
  return { p: (a, y, f) => [e.x + ax * a + fx * f, y, e.z + az * a + fz * f], n: (a, y, f) => [ax * a + fx * f, y, az * a + fz * f] };
}
function cara(G, m, A, B, C, D, n, col) { const nn = m.n(...n); for (const v of [A, B, C, A, C, D]) G.push(...m.p(...v), ...nn, ...col); }
function caja(G, m, a0, a1, y0, y1, f0, f1, col, tapas = true) {
  cara(G, m, [a0, y0, f0], [a1, y0, f0], [a1, y1, f0], [a0, y1, f0], [0, 0, -1], col);
  cara(G, m, [a0, y0, f1], [a1, y0, f1], [a1, y1, f1], [a0, y1, f1], [0, 0, 1], col);
  cara(G, m, [a0, y0, f0], [a0, y0, f1], [a0, y1, f1], [a0, y1, f0], [-1, 0, 0], col);
  cara(G, m, [a1, y0, f0], [a1, y0, f1], [a1, y1, f1], [a1, y1, f0], [1, 0, 0], col);
  if (!tapas) return;
  cara(G, m, [a0, y1, f0], [a1, y1, f0], [a1, y1, f1], [a0, y1, f1], [0, 1, 0], col);
  cara(G, m, [a0, y0, f0], [a1, y0, f0], [a1, y0, f1], [a0, y0, f1], [0, -1, 0], col);
}
// Diagonal plana de ancho g en el plano del pórtico, a la distancia f.
function diagonal(G, m, a0, y0, a1, y1, f, g, col) {
  const l = Math.hypot(a1 - a0, y1 - y0) || 1, da = (-(y1 - y0) / l) * g / 2, dy = ((a1 - a0) / l) * g / 2;
  cara(G, m, [a0 - da, y0 - dy, f], [a1 - da, y1 - dy, f], [a1 + da, y1 + dy, f], [a0 + da, y0 + dy, f], [0, 0, -1], col);
}
// Viga reticulada entre a0 y a1: dos cordones (y0, y1) en las caras f = ±fondo, montantes y diagonales.
function viga(G, m, a0, a1, y0, y1, fondo, col, g = 0.14) {
  const n = Math.max(1, Math.round((a1 - a0) / (y1 - y0 + 0.5))), d = (a1 - a0) / n;
  for (const f of fondo ? [-fondo, fondo] : [0]) {
    caja(G, m, a0, a1, y0, y0 + g, f - g / 2, f + g / 2, col); caja(G, m, a0, a1, y1 - g, y1, f - g / 2, f + g / 2, col);
    for (let i = 0; i < n; i++) {
      const x = a0 + i * d;
      diagonal(G, m, x, i % 2 ? y1 - g : y0 + g, x + d, i % 2 ? y0 + g : y1 - g, f, g * 0.7, col);
      diagonal(G, m, x + d / 2, y0, x + d / 2, y1, f, g * 0.5, col);
    }
  }
}
const columna = (G, m, a, base, alto, g, col) => { caja(G, m, a - g / 2, a + g / 2, base, alto, -g / 2, g / 2, col); caja(G, m, a - g, a + g, base, base + 0.55, -g, g, HORM); };

// Estructura de un ítem. suelo: cota de la calzada; base(a): cota del suelo bajo la pata.
function arma(e, suelo, base) {
  const G = [], m = marco(e), caras = [], Y = (h) => suelo + h;
  if (e.k === 'tag') {
    const i = e.i ?? e.L, d = e.d ?? e.R;
    for (const a of [e.i, e.d]) if (a !== null) { for (const f of [-0.55, 0.55]) caja(G, m, a - 0.16, a + 0.16, base(a), Y(7.25), f - 0.16, f + 0.16, GALV); caja(G, m, a - 0.45, a + 0.45, base(a), base(a) + 0.6, -0.9, 0.9, HORM); diagonal(G, m, a - 0.16, Y(4.6), a + 0.16, Y(5.9), -0.71, 0.1, GALV); }
    viga(G, m, i, d, Y(5.9), Y(7.3), 0.55, GALV, 0.24);
    caja(G, m, i, d, Y(7.2), Y(7.28), -0.75, 0.75, OSCURO); // pasarela
    for (const f of [-0.75, 0.75]) { caja(G, m, i, d, Y(8.2), Y(8.26), f - 0.03, f + 0.03, GALV); for (let a = i; a <= d; a += 1.6) caja(G, m, a - 0.03, a + 0.03, Y(7.28), Y(8.2), f - 0.03, f + 0.03, GALV, false); }
    // cámaras y antenas, una por pista
    const n = Math.max(1, Math.round((e.R - e.L) / 3.5));
    for (let k = 0; k < n; k++) { const a = e.L + ((k + 0.5) * (e.R - e.L)) / n; caja(G, m, a - 0.2, a + 0.2, Y(5.55), Y(5.9), -0.85, -0.45, OSCURO); caja(G, m, a + 0.55, a + 1.0, Y(5.65), Y(5.9), -0.35, -0.1, DORSO); caja(G, m, a - 0.05, a + 0.05, Y(5.8), Y(5.9), -0.6, 0.6, GALV); }
    if (e.n % 3 !== 0 && d - i > 7) { const c = (e.L + e.R) / 2; caja(G, m, c - 1.2, c + 1.2, Y(8.3), Y(9.0), -0.8, -0.55, NEGRO); caja(G, m, c - 0.95, c + 0.95, Y(8.5), Y(8.8), -0.82, -0.8, AMBAR); }
  } else if (e.k === 'peaje') {
    const i = e.i ?? e.L, d = e.d ?? e.R;
    for (const a of [e.i, e.d]) if (a !== null) for (const f of [-3, 3]) caja(G, m, a - 0.25, a + 0.25, base(a), Y(6.0), f - 0.25, f + 0.25, HORM);
    caja(G, m, i - 0.6, d + 0.6, Y(6.0), Y(6.25), -4, 4, [0.55, 0.55, 0.53]);
    caja(G, m, i - 0.7, d + 0.7, Y(6.25), Y(6.95), -4.1, 4.1, [0.03, 0.09, 0.28]);
    for (let a = e.L + 1.75; a < e.R; a += 3.5) caja(G, m, a - 0.3, a + 0.3, Y(5.6), Y(6.0), -4.15, -4.0, OSCURO);
  } else if (e.s) {
    // al lado del camino el tablero va a 2,2–2,4 m; sobre la calzada, con 5,5 m libres
    const bajo = e.k === 'poste' ? 2.3 : 5.6, alto = Math.max(...e.s.map((s) => s.h));
    const aMin = Math.min(...e.s.map((s) => s.o - s.w / 2)), aMax = Math.max(...e.s.map((s) => s.o + s.w / 2));
    if (e.k === 'letrero') {
      const i = e.i ?? aMin, d = e.d ?? aMax, a0 = Math.min(i, aMin), a1 = Math.max(d, aMax), tope = bajo + Math.min(alto, 2.2) + 0.15;
      for (const a of [e.i, e.d]) if (a !== null) columna(G, m, a, base(a), Y(tope), 0.34, GALV);
      viga(G, m, a0, a1, Y(bajo + 0.3), Y(tope - 0.2), 0, GALV, 0.16);
      caja(G, m, a0, a1, Y(tope - 0.2), Y(tope), 0.16, 0.4, GALV); caja(G, m, a0, a1, Y(bajo + 0.3), Y(bajo + 0.5), 0.16, 0.4, GALV);
    } else if (e.k === 'bandera') {
      const d = e.d, lejos = d > 0 ? Math.min(aMin, d) : Math.max(aMax, d), a0 = Math.min(d, lejos), a1 = Math.max(d, lejos);
      columna(G, m, d, base(d), Y(bajo + alto + 0.1), 0.42, GALV);
      viga(G, m, a0, a1, Y(bajo + 0.3), Y(bajo + Math.max(1.4, alto - 0.3)), 0, GALV, 0.16);
    } else {
      columna(G, m, e.d, base(e.d), Y(bajo + 0.1), 0.14, GALV);
      if (e.s[0].w > 2.2) columna(G, m, e.s[0].o + Math.sign(e.d) * (e.s[0].w / 2 - 0.3), base(e.d), Y(bajo + 0.1), 0.12, GALV);
    }
    for (const s of e.s) {
      const a0 = s.o - s.w / 2, a1 = s.o + s.w / 2, y0 = Y(bajo), y1 = Y(bajo + s.h), f = -0.2;
      caja(G, m, a0, a1, y0, y1, f, f + 0.08, DORSO);
      caras.push({ s, v: [m.p(a0, y0, f - 0.01), m.p(a1, y0, f - 0.01), m.p(a1, y1, f - 0.01), m.p(a0, y1, f - 0.01)], n: m.n(0, 0, -1) });
    }
  }
  return { G: new Float32Array(G), caras };
}

// Paño de pantalla: x de 0 a 1 (se estira al largo). color.r < 0: toma el color de la zona por color.g.
function pano() {
  const pos = [], nrm = [], col = [];
  const q = (a, b, c, d, n, k) => { for (const v of [a, b, c, a, c, d]) { pos.push(...v); nrm.push(...n); col.push(...k); } };
  const bloque = (x0, x1, y0, y1, g, k) => { for (const s of [-1, 1]) q([x0, y0, s * g], [x1, y0, s * g], [x1, y1, s * g], [x0, y1, s * g], [0, 0, s], k); q([x0, y1, -g], [x1, y1, -g], [x1, y1, g], [x0, y1, g], [0, 1, 0], k); };
  bloque(0, 1, -0.3, 1.0, 0.17, HORM);
  bloque(0, 1, 1.0, 1.7, 0.05, [-1, 0.8, 0]); bloque(0, 1, 1.7, 3.2, 0.05, [-1, 1.15, 0]); bloque(0, 1, 3.2, 3.4, 0.06, [-1, 0.6, 0]);
  bloque(0, 0.06, 1.0, 3.55, 0.1, OSCURO); bloque(0.5, 0.515, 1.0, 3.2, 0.065, OSCURO);
  const g = new THREE.BufferGeometry(), at = (a) => new THREE.Float32BufferAttribute(a, 3);
  g.setAttribute('position', at(pos)); g.setAttribute('normal', at(nrm)); g.setAttribute('color', at(col));
  return g;
}

// ---------- pintura de un letrero ----------
function entra(g, t, px, ancho) { g.font = `700 ${px}px ${LETRA}`; while (px > 9 && g.measureText(t).width > ancho) g.font = `700 ${--px}px ${LETRA}`; return px; }
function flecha(g, x, y, l, giro) { // punta arriba con giro 0
  g.save(); g.translate(x, y); g.rotate(giro); g.beginPath(); g.moveTo(0, -l / 2); g.lineTo(l * 0.34, -l * 0.05); g.lineTo(l * 0.1, -l * 0.05); g.lineTo(l * 0.1, l / 2); g.lineTo(-l * 0.1, l / 2); g.lineTo(-l * 0.1, -l * 0.05); g.lineTo(-l * 0.34, -l * 0.05); g.closePath(); g.fill(); g.restore();
}
// s: la plancha; W, H: la casilla en píxeles; u: píxeles por metro
export function pinta(g, s, W, H) {
  const u = H / s.h, fondo = s.c === 'v' ? '#0d7a3c' : '#14539f';
  g.fillStyle = fondo; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#f2f4f2'; g.lineWidth = Math.max(2, 0.05 * u); g.beginPath(); g.roundRect(0.07 * u, 0.07 * u, W - 0.14 * u, H - 0.14 * u, 0.14 * u); g.stroke();
  g.fillStyle = '#f2f4f2'; g.textBaseline = 'middle'; g.textAlign = 'center';
  let y = 0.14 * u;
  if (s.cab) { const h = 0.55 * u; entra(g, s.cab, 0.4 * u, W - 0.4 * u); g.fillText(s.cab, W / 2, y + h / 2 + 0.02 * u); g.fillRect(0.14 * u, y + h, W - 0.28 * u, Math.max(1, 0.035 * u)); y += h + 0.06 * u; }
  const pie = 0.72 * u, rutas = s.r || [], alto = H - y - pie - 0.05 * u, n = s.l.length, paso = alto / Math.max(1, n);
  s.l.forEach((t, i) => { entra(g, t, Math.min(0.46 * u, paso * 0.92), W - 0.4 * u); g.fillText(t, W / 2, y + paso * (i + 0.5)); });
  const py = H - pie / 2 - 0.08 * u;
  const escudos = (x) => { // número de ruta en un cuadro blanco
    const l = Math.min(0.56 * u, n ? pie * 0.82 : alto * 0.8), yy = n ? py : y + alto / 2;
    rutas.forEach((r, i) => { const cx = x + (i - (rutas.length - 1) / 2) * l * 1.35; g.fillStyle = '#f4f4ef'; g.beginPath(); g.roundRect(cx - l / 2, yy - l / 2, l, l, l * 0.22); g.fill(); g.fillStyle = '#111'; entra(g, r, l * 0.72, l * 0.86); g.fillText(r, cx, yy + l * 0.04); });
    g.fillStyle = '#f2f4f2';
  };
  if (s.f === 'd') {
    const xs = s.x && s.x.length ? s.x : [0];
    for (const x of xs) flecha(g, W * (0.5 + x), py, pie * 0.72, Math.PI);
    if (rutas.length && xs.length > 1) escudos(W * (0.5 + (xs[0] + xs[1]) / 2)); else if (rutas.length) escudos(W * 0.22);
  } else {
    flecha(g, W * (s.f === 'l' ? 0.2 : 0.8), py, pie * 0.9, s.f === 'l' ? -Math.PI / 4 : Math.PI / 4);
    if (rutas.length) escudos(W * 0.45);
  }
}

export class Autopistas {
  constructor({ hf, manifest, env, shadowTex, deck, renderer, liviano }) {
    Object.assign(this, { hf, deck, renderer }); this.R = liviano ? 550 : 850; this.RT = liviano ? 260 : 450; this.RP = liviano ? 320 : 600; this.k = liviano ? 0.5 : 1;
    this.items = null; this.celdas = new Map(); this.stats = { estructuras: 0, letreros: 0, panos: 0, tris: 0 };
    const uniforms = { ...env, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uShadow: { value: shadowTex } };
    const W = COLS * CW * this.k, H = ROWS * CH * this.k;
    this.tex = new THREE.DataTexture(new Uint8Array(W * H * 4), W, H); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.generateMipmaps = true; this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.magFilter = THREE.LinearFilter; this.tex.anisotropy = 8; this.tex.needsUpdate = true;
    this.cv = document.createElement('canvas'); this.cv.width = CW * this.k; this.cv.height = CH * this.k; this.g = this.cv.getContext('2d', { willReadFrequently: true });
    this.casillas = new Map(); this.libres = Array.from({ length: COLS * ROWS }, (_, i) => COLS * ROWS - 1 - i); this.cola = []; this.vuelta = 0;
    this.group = new THREE.Group();
    const malla = (attrs, max, mat) => {
      const geo = new THREE.BufferGeometry(); geo.setDrawRange(0, 0);
      for (const [n, s] of attrs) { const a = new THREE.BufferAttribute(new Float32Array(max * s), s); a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, a); }
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.visible = false; this.group.add(m); return m;
    };
    this.max = liviano ? 30000 : 60000; this.maxL = 900;
    this.estr = malla([['position', 3], ['normal', 3], ['color', 3]], this.max, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms, vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide }));
    this.caras = malla([['position', 3], ['normal', 3], ['color', 3], ['uv', 2]], this.maxL, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms: { ...uniforms, tMap: { value: this.tex } }, vertexShader: VERT_L, fragmentShader: FRAG_L, side: THREE.DoubleSide }));
    const gp = pano(); this.iC = new THREE.InstancedBufferAttribute(new Float32Array(CUPO_P * 3), 3); gp.setAttribute('iC', this.iC);
    this.pant = new THREE.InstancedMesh(gp, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms, vertexShader: VERT_P, fragmentShader: FRAG, side: THREE.DoubleSide }), CUPO_P);
    this.pant.count = 0; this.pant.visible = false; this.pant.frustumCulled = false; this.pant.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.group.add(this.pant);
    this.cx = this.cz = 1e9; this.rumbo = 9; this.falta = false; this.cerca = []; this.fwd = new THREE.Vector3();
    pideDespues(new URL('../data/autopistas.bin', import.meta.url))
      .then((r) => (r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).json() : null))
      .then((d) => this.carga(d || { e: [], p: [] }))
      .catch((e) => { console.warn('[autopistas]', e); this.carga({ e: [], p: [] }); });
  }

  carga({ e, p }) {
    const celda = (x, z) => { const k = Math.floor(x / CELDA) * 65536 + Math.floor(z / CELDA); let c = this.celdas.get(k); if (!c) this.celdas.set(k, (c = { e: [], p: [] })); return c; };
    for (const o of e) celda(o.x, o.z).e.push(o);
    for (const l of p) for (let i = 0; i + 3 < l.p.length; i += 2) {
      const [x0, z0, x1, z1] = l.p.slice(i, i + 4);
      celda((x0 + x1) / 2, (z0 + z1) / 2).p.push({ x0, z0, x1, z1, c: l.c });
    }
    this.items = e; this.cx = 1e9;
  }

  // ¿hay un letrero de destino de aquí a r metros? (para no repetir el chico de src/letreros.js)
  anuncia(x, z, r = 150) {
    for (let i = Math.floor((x - r) / CELDA); i <= Math.floor((x + r) / CELDA); i++) for (let j = Math.floor((z - r) / CELDA); j <= Math.floor((z + r) / CELDA); j++)
      for (const o of this.celdas.get(i * 65536 + j)?.e || []) if (o.s && Math.hypot(o.x - x, o.z - z) < r) return true;
    return false;
  }

  _suelo(x, z, puente) {
    const y = this.hf.height(x, z, true), d = this.deck ? this.deck(x, z) : -Infinity;
    return d > y - 0.5 && (puente || d < y + 1.5) ? Math.max(y, d) : y;
  }
  _armado(o) {
    const s = this._suelo(o.x, o.z, o.b);
    if (o.a && Math.abs(o.a.s - s) < 0.25) return o.a;
    const ax = -o.tz, az = o.tx;
    // sobre un puente la pata queda al borde del tablero; en tierra baja hasta el suelo
    const base = (a) => { const x = o.x + ax * a, z = o.z + az * a; return o.b ? s - 1.0 : Math.min(this.hf.height(x, z, true), s) - 0.3; };
    o.a = arma(o, s, base); o.a.s = s;
    return o.a;
  }

  _casilla(s) {
    const key = [s.c, s.f, s.cab, s.l, s.r, s.x, s.w, s.h].join('|'); let t = this.casillas.get(key);
    if (!t) {
      if (!this.libres.length) {
        let v = null; for (const q of this.casillas) if (q[1].uso !== this.vuelta && (!v || q[1].uso < v[1].uso)) v = q;
        if (!v) return null; this.casillas.delete(v[0]); v[1].muerta = true; this.libres.push(v[1].i);
      }
      const e = Math.min(CW / s.w, CH / s.h);
      t = { i: this.libres.pop(), lista: false, s, W: Math.round(s.w * e * this.k), H: Math.round(s.h * e * this.k) }; this.casillas.set(key, t); this.cola.push(t);
    }
    t.uso = this.vuelta; return t;
  }
  _pinta() {
    let t; while ((t = this.cola.shift()) && t.muerta); if (!t) return;
    const g = this.g; g.clearRect(0, 0, this.cv.width, this.cv.height); pinta(g, t.s, t.W, t.H);
    sube(this.renderer, this.cv, this.tex, (t.i % COLS) * CW * this.k, Math.floor(t.i / COLS) * CH * this.k, true);
    t.lista = true; this.sucia = true;
  }

  update(camera) {
    if (!this.items) return;
    if (this.cola.length) this._pinta();
    const x = camera.position.x, z = camera.position.z; camera.getWorldDirection(this.fwd);
    const rumbo = Math.atan2(this.fwd.z, this.fwd.x), giro = Math.abs(Math.atan2(Math.sin(rumbo - this.rumbo), Math.cos(rumbo - this.rumbo)));
    const lejos = Math.hypot(x - this.cx, z - this.cz) > 30, ahora = performance.now();
    if (!lejos && !this.falta && !this.sucia && giro < 0.35 && ahora - this.cuando < 2000) return;
    this.cx = x; this.cz = z; this.rumbo = rumbo; this.cuando = ahora; this.sucia = false; this.falta = false; this.vuelta++;
    const R = Math.max(this.R, this.RP), fl = Math.hypot(this.fwd.x, this.fwd.z) || 1, fx = this.fwd.x / fl, fz = this.fwd.z / fl;
    // lo que está detrás de la cámara no se manda a dibujar
    const ve = (px, pz, d) => d < 70 || ((px - x) * fx + (pz - z) * fz) / d > -0.2;
    const es = [], ps = [];
    for (let i = Math.floor((x - R) / CELDA); i <= Math.floor((x + R) / CELDA); i++) for (let j = Math.floor((z - R) / CELDA); j <= Math.floor((z + R) / CELDA); j++) {
      const c = this.celdas.get(i * 65536 + j); if (!c) continue;
      for (const o of c.e) { const d = Math.hypot(o.x - x, o.z - z); if (d < this.R && ve(o.x, o.z, d)) es.push([d, o]); }
      for (const q of c.p) { const mx = (q.x0 + q.x1) / 2, mz = (q.z0 + q.z1) / 2, d = Math.hypot(mx - x, mz - z); if (d < this.RP && ve(mx, mz, d)) ps.push([d, q]); }
    }
    es.sort((a, b) => a[0] - b[0]); ps.sort((a, b) => a[0] - b[0]);
    const fin = ahora + PLAZO;
    this.estr.position.set(x, 0, z); this.caras.position.set(x, 0, z); this.pant.position.set(x, 0, z);
    const A = this.estr.geometry.attributes, B = this.caras.geometry.attributes, P = A.position.array, N = A.normal.array, C = A.color.array;
    let n = 0, m = 0, tot = 0;
    for (const [d, o] of es) {
      if (!o.a && performance.now() > fin) { this.falta = true; continue; }
      const a = this._armado(o), G = a.G; if (n + G.length / 9 > this.max) break;
      for (let i = 0; i < G.length; i += 9, n++) { const k = n * 3; P[k] = G[i] - x; P[k + 1] = G[i + 1]; P[k + 2] = G[i + 2] - z; N[k] = G[i + 3]; N[k + 1] = G[i + 4]; N[k + 2] = G[i + 5]; C[k] = G[i + 6]; C[k + 1] = G[i + 7]; C[k + 2] = G[i + 8]; }
      tot++;
      for (const c of a.caras) {
        if (m + 6 > this.maxL) break;
        const t = d < this.RT ? this._casilla(c.s) : null, col = c.s.c === 'v' ? VERDE : AZUL;
        let uv = [-1, -1, -1, -1, -1, -1, -1, -1];
        if (t && t.lista) { const u0 = (t.i % COLS + 0.5 / (CW * this.k)) / COLS, u1 = (t.i % COLS + (t.W - 0.5) / (CW * this.k)) / COLS, v0 = (Math.floor(t.i / COLS) + 0.5 / (CH * this.k)) / ROWS, v1 = (Math.floor(t.i / COLS) + (t.H - 0.5) / (CH * this.k)) / ROWS; uv = [u0, v1, u1, v1, u1, v0, u0, v0]; }
        for (const q of [0, 1, 2, 0, 2, 3]) {
          const v = c.v[q]; B.position.array.set([v[0] - x, v[1], v[2] - z], m * 3); B.normal.array.set(c.n, m * 3); B.color.array.set(col, m * 3); B.uv.array.set([uv[q * 2], uv[q * 2 + 1]], m * 2); m++;
        }
      }
    }
    let p = 0; const E = this.pant.instanceMatrix.array;
    for (const [, q] of ps) {
      if (p >= CUPO_P) break;
      if (q.y0 === undefined) { if (performance.now() > fin) { this.falta = true; continue; } q.y0 = this._suelo(q.x0, q.z0, false); q.y1 = this._suelo(q.x1, q.z1, false); }
      const dx = q.x1 - q.x0, dz = q.z1 - q.z0, l = Math.hypot(dx, dz) || 1, o = p * 16;
      E[o] = dx; E[o + 1] = q.y1 - q.y0; E[o + 2] = dz; E[o + 3] = 0; E[o + 4] = 0; E[o + 5] = 1; E[o + 6] = 0; E[o + 7] = 0;
      E[o + 8] = -dz / l; E[o + 9] = 0; E[o + 10] = dx / l; E[o + 11] = 0; E[o + 12] = q.x0 - x; E[o + 13] = q.y0; E[o + 14] = q.z0 - z; E[o + 15] = 1;
      this.iC.array.set(PANTALLAS[q.c], p * 3); p++;
    }
    for (const [malla, cuenta] of [[this.estr, n], [this.caras, m]]) {
      malla.geometry.setDrawRange(0, cuenta); malla.visible = cuenta > 0; malla.updateMatrixWorld();
      for (const a of Object.values(malla.geometry.attributes)) { a.clearUpdateRanges(); a.addUpdateRange(0, cuenta * a.itemSize); a.needsUpdate = true; }
    }
    this.pant.count = p; this.pant.visible = p > 0; this.pant.instanceMatrix.needsUpdate = true; this.iC.needsUpdate = true; this.pant.updateMatrixWorld();
    this.stats = { estructuras: tot, letreros: m / 6, panos: p, tris: n / 3 + m / 3 + p * this.pant.geometry.attributes.position.count / 3 };
  }

  // Corrige (x, z) para que un cuerpo de radio r no atraviese patas ni pantallas; quien va por encima pasa.
  choca(x, z, y, r = 0.33) {
    const p = [x, z]; if (!this.items) return p;
    const i0 = Math.floor(x / CELDA), j0 = Math.floor(z / CELDA);
    const saca = (cx, cz, lim, alto) => {
      const dx = p[0] - cx, dz = p[1] - cz, d = Math.hypot(dx, dz);
      if (d >= lim || d < 1e-4) return;
      const s = this.hf.height(cx, cz, true); if (y > s + alto || y < s - 1.5) return;
      p[0] += (dx / d) * (lim - d); p[1] += (dz / d) * (lim - d);
    };
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      const c = this.celdas.get(i * 65536 + j); if (!c) continue;
      for (const o of c.e) if (Math.abs(o.x - x) < 45 && Math.abs(o.z - z) < 45) for (const a of [o.i, o.d]) if (a !== null) saca(o.x - o.tz * a, o.z + o.tx * a, r + 0.3, 7);
      for (const q of c.p) {
        const ex = q.x1 - q.x0, ez = q.z1 - q.z0, u = Math.max(0, Math.min(1, ((p[0] - q.x0) * ex + (p[1] - q.z0) * ez) / (ex * ex + ez * ez || 1)));
        saca(q.x0 + ex * u, q.z0 + ez * u, r + 0.17, 4);
      }
    }
    return p;
  }
}
