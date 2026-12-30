// Letreros de calle y señales de tránsito con cuerpo: la placa con el nombre y la numeración en la esquina, y las
// señales donde OpenStreetMap las ubica (data/zones/letreros/, armado por tools/build_letreros.py). Los letreros de
// locales comerciales son de signs.js y el rótulo flotante, de streetnames.js.
// Formas y medidas del Manual de Señalización de Tránsito: placa IV-3 de 72 × 36 cm, flecha RO-1 de 36 × 36, PARE de
// 75, ceda el paso de 100 y velocidad de 60. Colores y armado, los vistos en fotos de cada comuna; donde no se
// encontró foto manda el manual (estilo 0). Tamaño real: nada está agrandado.
// Todo va en dos mallas instanciadas (planchas y postes) y una lámina de casillas que se pintan de a poco.
import { rutaZona, sumaPoniente } from './poniente.js';
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { sube } from './sube.js';

const ZONE = 4096, COLS = 8, ROWS = 16, CW = 256, CH = 128, TILES = COLS * ROWS;
const REACH = 130, MAXP = 260, MAXQ = 130;
const LETRA = '"Arial Narrow", "Roboto Condensed", "Liberation Sans Narrow", Arial, sans-serif';
// Poste: texto a la izquierda en las placas vistas de Santiago, Providencia y Vitacura; al centro en las demás y en el manual.
const IZQ = new Set([1, 2, 3]);
// Placa de muro vista en cada comuna: [fondo, letra, forma]. f: flecha con cola de golondrina; r: rectángulo;
// d: rectángulo con flecha dibujada; n: nombre, números y una flecha al pie (La Reina); c: cápsula con puntas a los lados (Independencia).
const MURO = { 1: ['#d9a51c', '#17140f', 'f'], 2: ['#d8b13a', '#1b1810', 'r'], 4: ['#e8c766', '#2b2b33', 'n'], 5: ['#1d1d20', '#dcc67a', 'c'], 6: ['#f0dc55', '#2a2721', 'd'], 7: ['#cf9c33', '#1c1a18', 'r'], 8: ['#ecd733', '#1d1b14', 'r'], 9: ['#1a1a1a', '#e08a2a', 'r'], 10: ['#1a1a1a', '#f0f0ea', 'r'], 11: ['#1a1a1a', '#f0f0ea', 'r'] };
const NEGRO = [0.018, 0.018, 0.02], GALV = [0.36, 0.37, 0.38];

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;  // posición relativa al ancla y giro en Y
attribute vec4 iST;  // ancho, alto (m), casilla de adelante y de atrás (-1: plancha desnuda)
attribute float iM;  // cómo se lee la casilla: 0 entera, 1 media (cuadrada), 2 de pie
uniform vec3 uCamRel;
varying vec2 vF, vB;
varying vec3 vRel, vN;
varying float vAtras;
vec2 casilla(float t, vec2 q) {
  vec2 p = iM > 1.5 ? q.yx : iM > 0.5 ? vec2(q.x * 0.5, q.y) : q;
  return (vec2(mod(t, ${COLS}.0), floor(t / ${COLS}.0)) + mix(vec2(0.006, 0.012), vec2(0.994, 0.988), p)) / vec2(${COLS}.0, ${ROWS}.0);
}
void main() {
  float c = cos(iPR.w), s = sin(iPR.w), x = position.x * iST.x;
  vec3 wp = vec3(c * x, position.y * iST.y, -s * x) + iPR.xyz;
  vN = vec3(s, 0.0, c); vRel = wp - uCamRel; vAtras = iST.w;
  vF = casilla(iST.z, vec2(uv.x, 1.0 - uv.y));
  vB = casilla(max(iST.w, 0.0), vec2(1.0 - uv.x, 1.0 - uv.y));
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(wp, 1.0));
}`;
const LUZ = /* glsl */ `
  vec3 c = col * (uSunColor * max(dot(N, uSunDir), 0.0) * 0.7 + uAmbient * 1.2);
  c = applyFog(c, uCamY, vRel, length(vRel));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform sampler2D tMap;
uniform float uCamY;
varying vec2 vF, vB;
varying vec3 vRel, vN;
varying float vAtras;
void main() {
  HONDURA
  bool cara = gl_FrontFacing, lisa = !cara && vAtras < 0.0;
  vec4 t = texture2D(tMap, cara || lisa ? vF : vB);
  if (lisa) t.a = texture2D(tMap, vF).a; // el dorso tiene la misma silueta
  if (t.a < 0.5) discard;
  vec3 col = lisa ? vec3(0.30, 0.31, 0.32) : t.rgb / t.a, N = normalize(vN) * (cara ? 1.0 : -1.0);
  ${LUZ}
}`;
const VERT_P = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;  // pie del poste relativo al ancla y giro
attribute vec2 iHW;  // alto y grosor
attribute vec3 iC;
uniform vec3 uCamRel;
varying vec3 vRel, vN, vC;
void main() {
  float c = cos(iPR.w), s = sin(iPR.w); vec2 p = position.xz * iHW.y;
  vec3 wp = vec3(c * p.x + s * p.y, position.y * iHW.x, -s * p.x + c * p.y) + iPR.xyz;
  vN = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z); vRel = wp - uCamRel; vC = iC;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(wp, 1.0));
}`;
const FRAG_P = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform float uCamY;
varying vec3 vRel, vN, vC;
void main() {
  HONDURA
  vec3 col = vC, N = normalize(vN);
  ${LUZ}
}`;

// ---------- pintura de cada casilla (256 × 128) ----------
const caja = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x, y, w, h, r); };
const letra = (g, px, peso = 700) => { g.font = `${peso} ${px}px ${LETRA}`; };
function entra(g, t, px, ancho, min = 11) { letra(g, px); while (px > min && g.measureText(t).width > ancho) letra(g, --px); return px; }
function lineas(g, t, px, ancho) { // una o dos líneas: la que deje la letra más grande
  letra(g, px); if (g.measureText(t).width <= ancho) return [t];
  const w = t.split(' '); let mejor = [t], m = Infinity;
  for (let i = 1; i < w.length; i++) { const l = [w.slice(0, i).join(' '), w.slice(i).join(' ')], a = Math.max(...l.map((s) => g.measureText(s).width)); if (a < m) { m = a; mejor = l; } }
  return mejor;
}
const fondoNegro = (g, w) => { g.fillStyle = '#e9e9e4'; caja(g, 0, 0, w, 128, 10); g.fill(); g.fillStyle = '#141416'; caja(g, 5, 5, w - 10, 118, 7); g.fill(); g.fillStyle = '#f1f1ec'; };
const flecha = (g, x0, x1, y, h, dos) => { // de x0 a x1, con punta en x1 (y en x0 si es doble)
  const s = Math.sign(x1 - x0), p = h * 0.95; g.beginPath(); g.moveTo(x1, y); g.lineTo(x1 - s * p, y - h); g.lineTo(x1 - s * p, y - h * 0.48);
  if (dos) { g.lineTo(x0 + s * p, y - h * 0.48); g.lineTo(x0 + s * p, y - h); g.lineTo(x0, y); g.lineTo(x0 + s * p, y + h); g.lineTo(x0 + s * p, y + h * 0.48); } else { g.lineTo(x0, y - h * 0.48); g.lineTo(x0, y + h * 0.48); }
  g.lineTo(x1 - s * p, y + h * 0.48); g.lineTo(x1 - s * p, y + h); g.closePath(); g.fill();
};
const PINTA = {
  placa(g, est, t, a, b) {
    fondoNegro(g, 256); g.textBaseline = 'middle'; const izq = IZQ.has(est), l = lineas(g, t, 27, 226), px = Math.min(...l.map((s) => entra(g, s, 27, 226))); letra(g, px);
    g.textAlign = izq ? 'left' : 'center'; l.forEach((s, i) => g.fillText(s, izq ? 15 : 128, l.length > 1 ? 27 + i * 30 : 36));
    letra(g, 25); g.textAlign = 'left'; if (a) g.fillText(a, 15, 105); g.textAlign = 'right'; if (b) g.fillText(b, 241, 105);
  },
  sentido(g, s) { // 1 a la derecha, -1 a la izquierda, 2 doble, 3 peatonal
    fondoNegro(g, 128);
    if (s === 3) { // peatón
      g.beginPath(); g.arc(66, 24, 9, 0, 7); g.fill(); g.strokeStyle = g.fillStyle; g.lineCap = g.lineJoin = 'round';
      const t = (w, ...p) => { g.lineWidth = w; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
      t(17, [65, 46], [63, 68]); t(9, [63, 72], [76, 90], [80, 108]); t(9, [61, 72], [56, 92], [43, 108]); t(7, [68, 44], [80, 58], [91, 63]); t(7, [60, 44], [48, 56], [44, 70]);
    } else if (s === 2) flecha(g, 14, 114, 64, 27, true); else flecha(g, s > 0 ? 18 : 110, s > 0 ? 110 : 18, 64, 31);
  },
  muro(g, est, t, a, b, s) {
    const [fo, le, forma] = MURO[est], n = a && b ? `${Math.min(a, b)} - ${Math.max(a, b)}` : '';
    const traza = () => { g.beginPath(); if (forma === 'f') { const p = s === 1 ? (x) => 256 - x : (x) => x; [[4, 64], [40, 24], [40, 40], [62, 14], [252, 14], [228, 64], [252, 114], [62, 114], [40, 88], [40, 104]].forEach(([x, y], i) => (i ? g.lineTo(p(x), y) : g.moveTo(p(x), y))); g.closePath(); } else g.roundRect(3, 3, 250, 122, 9); };
    if (forma === 'n') return PINTA.muroPie(g, fo, le, t, a && b ? `N° ${Math.min(a, b)} - N° ${Math.max(a, b)}` : '', s);
    if (forma === 'c') return PINTA.muroCapsula(g, fo, le, t, n, s);
    if (forma === 'f' && s !== 1 && s !== -1) return PINTA.muroRecto(g, fo, le, t, n);
    if (forma !== 'f') PINTA.muroRecto(g, fo, le, t, n, forma === 'd' ? s : 0);
    else { g.fillStyle = fo; traza(); g.fill(); g.strokeStyle = le; g.lineWidth = 5; g.stroke(); g.fillStyle = le; g.textAlign = 'center'; g.textBaseline = 'middle'; const x = s === 1 ? 112 : 144; g.save(); g.translate(x, 0); g.scale(1, 1.25); entra(g, t, 38, 152); g.fillText(t, 0, n ? 40 : 51); if (n) { letra(g, 25); g.fillText(n, 0, 72); } g.restore(); }
  },
  muroRecto(g, fo, le, t, n, s = 0) {
    g.fillStyle = fo; caja(g, 0, 0, 256, 128, 10); g.fill(); g.strokeStyle = le; g.lineWidth = 4; caja(g, 7, 7, 242, 114, 7); g.stroke(); g.fillStyle = le; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (s) { if (s === 2 || s === 3) flecha(g, 14, 242, 47, 38, true); else flecha(g, s > 0 ? 14 : 242, s > 0 ? 242 : 14, 47, 38); g.fillStyle = fo; }
    g.save(); g.translate(128, 0); g.scale(1, 1.25); entra(g, t, s ? 26 : 38, s ? 150 : 222); g.fillText(t, 0, n ? 38 : 51); g.fillStyle = le; if (n) { letra(g, 28); g.fillText(n, 0, 77); } g.restore();
  },
  muroPie(g, fo, le, t, n, s) {
    g.fillStyle = fo; caja(g, 0, 0, 256, 128, 6); g.fill(); g.strokeStyle = le; g.lineWidth = 3; caja(g, 4, 4, 248, 120, 5); g.stroke(); g.fillStyle = le; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(128, 0); g.scale(1, 1.3); entra(g, t, 38, 228); g.fillText(t, 0, n ? 25 : 36); if (n) { entra(g, n, 26, 210); g.fillText(n, 0, 55); } g.restore();
    if (s === 2 || s === 3) flecha(g, 44, 212, 106, 13, true); else if (s) flecha(g, s > 0 ? 44 : 212, s > 0 ? 212 : 44, 106, 13);
  },
  muroCapsula(g, fo, le, t, n, s) { // las puntas dicen el sentido: una, o las dos si es doble
    for (const l of s === 2 || s === 3 ? [1, -1] : s ? [s] : []) { const x = (v) => 128 + l * v; g.fillStyle = '#34363c'; g.beginPath(); g.moveTo(x(127), 64); g.lineTo(x(94), 26); g.lineTo(x(100), 54); g.lineTo(x(80), 54); g.lineTo(x(80), 74); g.lineTo(x(100), 74); g.lineTo(x(94), 102); g.closePath(); g.fill(); }
    g.fillStyle = fo; caja(g, 32, 8, 192, 112, 26); g.fill(); g.strokeStyle = le; g.lineWidth = 3; caja(g, 36, 12, 184, 104, 23); g.stroke(); g.fillStyle = le; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(128, 0); g.scale(1, 1.3); entra(g, t, 36, 164); g.fillText(t, 0, n ? 34 : 50); if (n) { entra(g, n, 26, 150); g.fillText(n, 0, 67); } g.restore();
  },
  pare(g) {
    const oct = (r) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + (i * Math.PI) / 4; g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } g.closePath(); g.fill(); };
    g.fillStyle = '#f4f2ee'; oct(68); g.fillStyle = '#c81f25'; oct(63); g.fillStyle = '#f4f2ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; letra(g, 44); g.save(); g.translate(64, 66); g.scale(1, 1.1); g.fillText('PARE', 0, 0, 104); g.restore();
  },
  ceda(g) { const tri = (m) => { g.beginPath(); g.moveTo(2 + m * 1.73, 2 + m); g.lineTo(126 - m * 1.73, 2 + m); g.lineTo(64, 126 - m * 2); g.closePath(); }; g.lineJoin = 'round'; g.fillStyle = '#c81f25'; tri(0); g.fill(); g.fillStyle = '#f4f2ee'; tri(14); g.fill(); },
  velocidad(g, v) { g.fillStyle = '#c81f25'; g.beginPath(); g.arc(64, 64, 63, 0, 7); g.fill(); g.fillStyle = '#f4f2ee'; g.beginPath(); g.arc(64, 64, 49, 0, 7); g.fill(); g.fillStyle = '#141414'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 ${v > 99 ? 44 : 58}px Arial, sans-serif`; g.fillText(v, 64, 67, 84); },
  paradero(g, dato) { // de pie, 128 × 256: tablero oscuro con el código, el nombre y los recorridos; sin el logo del operador
    const [cod, nom, rec] = dato.split('|'); g.setTransform(0, 1, 1, 0, 0, 0);
    g.fillStyle = '#2b2a2d'; caja(g, 0, 0, 128, 256, 8); g.fill(); g.save(); g.clip(); g.fillStyle = '#c8202f'; g.beginPath(); g.arc(128, 8, 38, 0, 7); g.fill(); g.fillRect(0, 238, 128, 18); g.restore();
    g.fillStyle = '#e8e6e0'; caja(g, 8, 10, 20, 24, 3); g.fill(); g.fillStyle = '#2b2a2d'; g.fillRect(11, 14, 14, 9); g.fillRect(11, 27, 4, 3); g.fillRect(21, 27, 4, 3);
    g.fillStyle = '#f3f1ec'; g.textBaseline = 'middle'; g.textAlign = 'right'; letra(g, 13); g.fillText(cod, 124, 22, 36);
    g.textAlign = 'left'; const n = nom.replace(/^Parada \d+ \/ /, ''), l = lineas(g, n, 14, 112), px = Math.min(...l.map((s) => entra(g, s, 14, 112, 8))); letra(g, px); l.forEach((s, i) => g.fillText(s, 8, 52 + i * 15));
    const r = rec.split(';').filter(Boolean).slice(0, 10); g.strokeStyle = '#8d8c8c'; g.lineWidth = 1; g.textAlign = 'center';
    r.forEach((s, i) => { const x = i % 2 ? 94 : 34, y = 90 + (i >> 1) * 28; letra(g, 20); g.fillText(s, x, y, 56); if (!(i % 2)) { g.beginPath(); g.moveTo(6, y - 14); g.lineTo(122, y - 14); g.stroke(); } });
  },
  aro(g) { g.strokeStyle = '#d9d8d4'; g.lineWidth = 13; g.beginPath(); g.arc(64, 64, 56, 0, 7); g.stroke(); g.fillStyle = '#7b1b2c'; g.beginPath(); g.arc(64, 64, 44, 0, 7); g.fill(); g.fillStyle = '#f4f2ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (const x of [40, 64, 88]) { g.beginPath(); g.moveTo(x, 42); g.lineTo(x + 13, 64); g.lineTo(x, 86); g.lineTo(x - 13, 64); g.fill(); } }, // los tres rombos de Metro, como en las fotos
  estacion(g, t) { g.fillStyle = '#29282b'; g.fillRect(0, 24, 256, 80); g.fillStyle = '#f3f1ec'; g.textAlign = 'center'; g.textBaseline = 'middle'; entra(g, t, 40, 236); g.fillText(t, 128, 66); },
  destino(g, azul, t) {
    const c = azul ? '#1c4c9c' : '#0f6b43'; g.fillStyle = '#eef0ee'; caja(g, 0, 0, 256, 128, 9); g.fill(); g.fillStyle = c; caja(g, 4, 4, 248, 120, 7); g.fill(); g.fillStyle = '#f2f4f2'; g.textAlign = 'left'; g.textBaseline = 'middle';
    const l = t.split(';').slice(0, 3); l.forEach((s, i) => { entra(g, s, 31, 176); g.fillText(s, 16, 64 + (i - (l.length - 1) / 2) * 35); });
    g.save(); g.translate(222, 64); g.rotate(-Math.PI / 4); flecha(g, -26, 26, 0, 17); g.restore();
  },
  parque(g, t) { g.fillStyle = '#157f86'; caja(g, 0, 0, 256, 128, 6); g.fill(); g.fillStyle = '#f4f4ee'; g.textAlign = 'center'; g.textBaseline = 'middle'; const l = lineas(g, t, 30, 230), px = Math.min(...l.map((s) => entra(g, s, 30, 230))); letra(g, px); l.forEach((s, i) => g.fillText(s, 128, 66 + (i - (l.length - 1) / 2) * 34)); },
};

export class Letreros {
  constructor({ env, hf, props, renderer, liviano }) {
    Object.assign(this, { hf, props, renderer }); this.index = null; this.zones = new Map(); this.on = true;
    const k = (this.k = liviano ? 0.5 : 1);
    this.cv = document.createElement('canvas'); this.cv.width = CW * k; this.cv.height = CH * k; this.g = this.cv.getContext('2d', { willReadFrequently: true });
    this.tex = new THREE.DataTexture(new Uint8Array(COLS * CW * k * ROWS * CH * k * 4), COLS * CW * k, ROWS * CH * k); // lámina vacía: se llena por casillas
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.flipY = false; this.tex.premultiplyAlpha = true; this.tex.generateMipmaps = true; this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.magFilter = THREE.LinearFilter; this.tex.anisotropy = 8; this.tex.needsUpdate = true;
    this.tiles = new Map(); this.libres = Array.from({ length: TILES }, (_, i) => TILES - 1 - i); this.cola = []; this.frescas = []; // frescas: pintadas que esperan sus mipmaps
    this.uniforms = { ...env, tMap: { value: this.tex }, uCamRel: { value: new THREE.Vector3() }, uCamY: { value: 0 } };
    const malla = (base, max, attrs, vertexShader, fragmentShader, side) => {
      const geo = new THREE.InstancedBufferGeometry(); for (const a of ['position', 'normal', 'uv']) geo.setAttribute(a, base.attributes[a]); geo.setIndex(base.index); geo.instanceCount = 0;
      for (const [n, s] of attrs) geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(max * s), s));
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms: this.uniforms, vertexShader, fragmentShader, side })); m.frustumCulled = false; this.group.add(m); return m;
    };
    this.group = new THREE.Group(); this.group.visible = false;
    this.planchas = malla(new THREE.PlaneGeometry(1, 1), MAXP, [['iPR', 4], ['iST', 4], ['iM', 1]], VERT, FRAG, THREE.DoubleSide);
    this.postes = malla(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), MAXQ, [['iPR', 4], ['iHW', 2], ['iC', 3]], VERT_P, FRAG_P, THREE.FrontSide);
    this.tick = 0; this.px = this.pz = Infinity; this.sello = ''; this.lista = [];
    fetch(new URL('../data/zones/letreros/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).then((l) => { this.index = sumaPoniente(new Set(l), 'letreros'); }).catch(() => { this.index = new Set(); });
  }
  _load(key, ix, iz) {
    this.zones.set(key, null);
    fetch(new URL(rutaZona('letreros', `${key}.json`), import.meta.url)).then((r) => r.json()).then(({ n, e, s }) => {
      if (!this.zones.has(key)) return;
      const X = (v) => v / 10 + ix * ZONE, Z = (v) => v / 10 + iz * ZONE, dir = (a, b) => { const l = Math.hypot(a, b); return [a / l, b / l]; }, pl = ([t, i, j, f]) => ({ t: n[t], i, j, f });
      this.zones.set(key, [
        ...e.map((q) => ({ k: -1, x: X(q[0]), z: Z(q[1]), a: dir(q[2], q[3]), b: dir(q[4], q[5]), est: q[6], A: pl(q[7]), B: pl(q[8]) })),
        ...s.map(([k, x, z, r, d]) => ({ k, x: X(x), z: Z(z), r: (r * Math.PI) / 180, d: k === 2 ? d : k < 2 ? 0 : n[d] })),
      ]); this.px = Infinity;
    }).catch(() => { this.zones.delete(key); });
  }

  // ---------- dónde va cada uno: siempre fuera de la calzada y de los edificios ----------
  _vale(x, z, r = 0.3) {
    const U = this.props.urban; if (U && U.dentro(x, z)) return U.libre(x, z, r);
    const s = this.props.streets.nearest(x, z, 30); if (s && s.d < s.hw + 0.25) return false;
    const cn = this.props.canal && this.props.canal.near(x, z); if (cn && cn.d < cn.hw + 3) return false; // ni dentro de un cauce entre muros
    if (U && U.edificioEn(x, z)) return false;
    const c = this.props.collide(x, z); if (Math.hypot(c[0] - x, c[1] - z) >= 0.05) return false;
    return !(this.props.buildingNear && this.props.buildingNear(x, z, r)); // la huella completa de la casa
  }
  // Distancia del eje a la línea del poste, hacia el lado (lx, lz), en una calle que sale del cruce hacia (ax, az).
  _borde(x, z, ax, az, lx, lz, peatonal) {
    const U = this.props.urban;
    for (const l of [14, 24]) {
      const cx = x + ax * l, cz = z + az * l;
      if (U && U.dentro(cx, cz)) {
        for (let t = 0; t < 18; t += 0.4) { const qx = cx + lx * t, qz = cz + lz * t; if (peatonal) { if (U.edificioEn(qx, qz)) { if (t > 2) return t - 1; break; } } else if (!U.via(qx, qz)) { if (t > 0.5) return t + 0.45; break; } }
      } else { const s = this.props.streets.nearest(cx, cz, 14); if (s && Math.abs(s.tx * ax + s.tz * az) > 0.9) return s.hw + 0.5; }
    }
    return 4;
  }
  _esquina(o) {
    const { a, b, x, z } = o, sen = Math.abs(a[0] * b[1] - a[1] * b[0]), lado = (u, v) => { const d = u[0] * v[0] + u[1] * v[1], w = [v[0] - u[0] * d, v[1] - u[1] * d], l = Math.hypot(...w); return [w[0] / l, w[1] / l]; };
    const la = lado(a, b), lb = lado(b, a), pa = this._borde(x, z, a[0], a[1], la[0], la[1], o.A.f === 3), pb = this._borde(x, z, b[0], b[1], lb[0], lb[1], o.B.f === 3);
    const px = x + (a[0] * pb + b[0] * pa) / sen, pz = z + (a[1] * pb + b[1] * pa) / sen, m = Math.hypot(a[0] + b[0], a[1] + b[1]), dx = (a[0] + b[0]) / m, dz = (a[1] + b[1]) / m;
    for (let t = 0; t <= 6; t += 0.5) for (const s of t ? [t, -t] : [0]) if (s > -3 && this._vale(px + dx * s, pz + dz * s)) return { x: px + dx * s, z: pz + dz * s };
    // En cruces anchos la vereda no cae sobre la diagonal: el punto libre más cercano que siga en la misma esquina.
    for (let r = 1; r <= 14; r += 1) for (let i = 0; i < 16; i++) { const qx = px + Math.cos(i * 0.3927) * r, qz = pz + Math.sin(i * 0.3927) * r; if ((qx - x) * la[0] + (qz - z) * la[1] > 1 && (qx - x) * lb[0] + (qz - z) * lb[1] > 1 && this._vale(qx, qz)) return { x: qx, z: qz }; }
    return null;
  }
  _muro(o) { // placa pegada al edificio de la esquina, si la fachada de verdad corre a lo largo de la calle que nombra
    const U = this.props.urban, out = []; if (!MURO[o.est] || !U || !U.dentro(o.x, o.z)) return out;
    for (const [p, a, b] of [[o.A, o.a, o.b], [o.B, o.b, o.a]]) for (const [m, n] of [[9, 7], [13, 9], [17, 10]]) {
      const f = U.fachada(o.x + a[0] * m + b[0] * n, o.z + a[1] * m + b[1] * n, 0.9); if (!f) continue;
      const nx = Math.sin(f.yaw), nz = Math.cos(f.yaw); if (Math.abs(nx * a[0] + nz * a[1]) > 0.25 || nx * b[0] + nz * b[1] > -0.8 || Math.hypot(f.x - o.x, f.z - o.z) > 30) continue;
      out.push({ x: f.x - nx * 0.07, z: f.z - nz * 0.07, y: f.y - 3.35 + 2.3, yaw: f.yaw, p, der: Math.cos(f.yaw) * a[0] - Math.sin(f.yaw) * a[1] > 0 }); break;
    }
    return out;
  }
  _senal(o) {
    const S = this.props.streets, U = this.props.urban; let dx = Math.sin(o.r), dz = Math.cos(o.r), s = S.nearest(o.x, o.z, 30), ex = o.x, ez = o.z, lx, lz, hw = s ? s.hw : 3.5;
    if (o.k === 3 || o.k === 4 || o.k === 6) { // no traen rumbo: van donde están, mirando a lo largo de la calle más cercana
      if (s) { dx = s.tx; dz = s.tz; lx = s.nx; lz = s.nz; ex = o.x - s.px; ez = o.z - s.pz; } else { dx = 0; dz = 1; lx = 1; lz = 0; }
      if (this._vale(o.x, o.z)) return { x: o.x, z: o.z, dx, dz };
    } else { lx = -dz; lz = dx; if (s && s.d < s.hw + 3) { ex = o.x - s.px; ez = o.z - s.pz; } } // a la derecha de quien llega
    if (U && U.dentro(ex, ez)) { let t = 0; while (t < 16 && U.via(ex + lx * t, ez + lz * t)) t += 0.4; if (t < 16) hw = t; }
    for (let t = hw + (o.k === 5 || o.k === 7 ? 1.6 : 0.5); t < hw + 7; t += 0.5) if (this._vale(ex + lx * t, ez + lz * t)) return { x: ex + lx * t, z: ez + lz * t, dx, dz };
    return null;
  }

  // ---------- casillas ----------
  _casilla(tipo, ...arg) {
    const key = tipo + '|' + arg.join('|'); let t = this.tiles.get(key);
    if (!t) {
      if (!this.libres.length) { // se recicla la que lleva más tiempo sin usarse
        let v = null; for (const [k, q] of this.tiles) if (q.uso !== this.vuelta && (!v || q.uso < v[1].uso)) v = [k, q];
        if (!v) return null; this.tiles.delete(v[0]); v[1].muerta = true; this.libres.push(v[1].i);
      }
      t = { i: this.libres.pop(), lista: false, tipo, arg }; this.tiles.set(key, t); this.cola.push(t);
    }
    t.uso = this.vuelta; return t;
  }
  _pinta(n) {
    const { g, k } = this; let hechas = 0;
    while (this.cola.length && hechas < n) {
      const t = this.cola.shift(); if (t.muerta) continue;
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height);
      const S = g.setTransform; if (k !== 1) g.setTransform = (a, b, c, d, e, f) => S.call(g, a * k, b * k, c * k, d * k, e * k, f * k); // la calidad liviana pinta a la mitad
      g.setTransform(1, 0, 0, 1, 0, 0); PINTA[t.tipo](g, ...t.arg); if (k !== 1) delete g.setTransform;
      hechas++; this.frescas.push(t); const mip = !this.cola.length || this.frescas.length >= 8; // los mipmaps de la lámina, cada ocho casillas
      sube(this.renderer, this.cv, this.tex, (t.i % COLS) * CW * k, Math.floor(t.i / COLS) * CH * k, mip);
      if (mip) { for (const f of this.frescas) f.lista = true; this.frescas.length = 0; this.sucia = true; }
    }
  }

  update(dt, px, pz, camera) {
    if (!this.index || !this.on) { this.group.visible = false; return; }
    this.uniforms.uCamRel.value.copy(camera.position).sub(this.group.position); this.uniforms.uCamY.value = camera.position.y;
    if (this.cola.length) this._pinta(1);
    if ((this.tick -= dt) > 0) return;
    this.tick = 0.3;
    const cx = Math.floor(px / ZONE), cz = Math.floor(pz / ZONE);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ix = cx + dx, iz = cz + dz, key = ix + '_' + iz;
      if (Math.max(ix * ZONE - px, px - (ix + 1) * ZONE, iz * ZONE - pz, pz - (iz + 1) * ZONE) < REACH + 200 && this.index.has(key) && !this.zones.has(key)) this._load(key, ix, iz);
    }
    for (const key of this.zones.keys()) { const [ix, iz] = key.split('_').map(Number); if (Math.abs(ix - cx) > 1 || Math.abs(iz - cz) > 1) this.zones.delete(key); }
    const w = this.hf.cwin, sello = (this.props.zoneVersion || 0) + '|' + (w ? w.ox + ',' + w.oz : ''); // casas nuevas o relieve recién tallado
    if (Math.hypot(px - this.px, pz - this.pz) < 10 && sello === this.sello && !this.sucia) return;
    if (sello.split('|')[0] !== this.sello.split('|')[0]) for (const z of this.zones.values()) if (z) for (const o of z) o.p = undefined;
    this.px = px; this.pz = pz; this.sello = sello; this.sucia = false; this._arma(px, pz);
  }
  _arma(px, pz) {
    const cerca = []; this.vuelta = (this.vuelta || 0) + 1;
    for (const z of this.zones.values()) if (z) for (const o of z) { const d = Math.hypot(o.x - px, o.z - pz); if (d < REACH || (d < 260 && (o.k === 5 || o.k === 7))) cerca.push([d, o]); }
    cerca.sort((a, b) => a[0] - b[0]);
    const G = this.group.position.set(Math.round(px), 0, Math.round(pz)), Q = this.planchas.geometry, T = this.postes.geometry, pr = Q.attributes.iPR.array, st = Q.attributes.iST.array, mm = Q.attributes.iM.array, qr = T.attributes.iPR.array, qh = T.attributes.iHW.array, qc = T.attributes.iC.array;
    let n = 0, q = 0; const puestos = []; this.lista = [];
    const plancha = (x, y, z, yaw, w, h, m, f, b) => { if (n >= MAXP || !f || !f.lista || (b && !b.lista)) return; pr.set([x - G.x, y, z - G.z, yaw], n * 4); st.set([w, h, f.i, b ? b.i : -1], n * 4); mm[n++] = m; };
    const poste = (x, y, z, yaw, h, w, c) => { if (q >= MAXQ) return; qr.set([x - G.x, y, z - G.z, yaw], q * 4); qh.set([h, w], q * 2); qc.set(c, q++ * 3); };
    for (const [, o] of cerca) {
      if (n > MAXP - 10 || q > MAXQ - 3) break;
      if (this.cede?.(o)) continue; // lo corrige carteles.js con lo que se ve en las fotos
      if (o.p === undefined) { o.p = o.k < 0 ? this._esquina(o) : this._senal(o); o.m = o.k < 0 ? this._muro(o) : []; }
      for (const m of o.m) plancha(m.x, m.y, m.z, m.yaw, 0.9, 0.32, 0, this._casilla('muro', o.est, m.p.t, m.p.i, m.p.j, Math.abs(m.p.f) === 1 ? (m.der ? m.p.f : -m.p.f) : m.p.f));
      const p = o.p; if (!p || puestos.some((r) => Math.hypot(r.x - p.x, r.z - p.z) < 1.3)) continue;
      if (this.tapa && this.tapa(p.x, p.z, 4)) continue; // bajo una rampa o un tablero bajo
      puestos.push(p); this.lista.push(o); const y = this.hf.height(p.x, p.z, true);
      if (o.k < 0) {
        poste(p.x, y, p.z, Math.atan2(-o.a[1], o.a[0]), 3, 0.07, NEGRO);
        for (const [r, a, h] of [[o.A, o.a, 2.33], [o.B, o.b, 2.71]]) { // cada placa corre a lo largo de la calle que nombra; la flecha, al otro lado del poste
          const yaw = Math.atan2(-a[1], a[0]), i = r.i || '', j = r.j || '';
          plancha(p.x + a[0] * 0.4, y + h, p.z + a[1] * 0.4, yaw, 0.72, 0.36, 0, this._casilla('placa', o.est, r.t, i, j), this._casilla('placa', o.est, r.t, j, i));
          if (r.f) plancha(p.x - a[0] * 0.22, y + h, p.z - a[1] * 0.22, yaw, 0.36, 0.36, 1, this._casilla('sentido', r.f), this._casilla('sentido', Math.abs(r.f) === 1 ? -r.f : r.f));
        }
        continue;
      }
      const yaw = Math.atan2(-p.dx, -p.dz), fx = p.x - p.dx * 0.05, fz = p.z - p.dz * 0.05;
      if (o.k === 0) { poste(p.x, y, p.z, yaw, 2.75, 0.06, GALV); plancha(fx, y + 2.4, fz, yaw, 0.75, 0.75, 1, this._casilla('pare')); }
      else if (o.k === 1) { poste(p.x, y, p.z, yaw, 2.85, 0.06, GALV); plancha(fx, y + 2.45, fz, yaw, 1, 0.88, 1, this._casilla('ceda')); }
      else if (o.k === 2) { poste(p.x, y, p.z, yaw, 2.6, 0.06, GALV); plancha(fx, y + 2.35, fz, yaw, 0.6, 0.6, 1, this._casilla('velocidad', o.d)); }
      else if (o.k === 3) { poste(p.x, y, p.z, yaw, 2.0, 0.07, NEGRO); const t = this._casilla('paradero', o.d); plancha(p.x, y + 2.55, p.z, yaw, 0.6, 1.2, 2, t, t); }
      else if (o.k === 4) { poste(p.x, y, p.z, yaw, 3.0, 0.1, NEGRO); const t = this._casilla('estacion', o.d.toUpperCase().normalize('NFD').replace(/[\u0300-\u0302\u0304-\u036f]/g, '').normalize('NFC')), r = this._casilla('aro'); plancha(p.x - p.dx * 0.06, y + 2.8, p.z - p.dz * 0.06, yaw, 1.3, 0.65, 0, t); plancha(p.x + p.dx * 0.06, y + 2.8, p.z + p.dz * 0.06, yaw + Math.PI, 1.3, 0.65, 0, t); plancha(p.x, y + 3.55, p.z, yaw, 1.0, 1.0, 1, r, r); }
      else if (o.k === 6) { poste(p.x, y, p.z, yaw, 1.4, 0.08, NEGRO); const t = this._casilla('parque', o.d); plancha(fx, y + 1.45, fz, yaw, 0.9, 0.45, 0, t); }
      else { for (const s of [-1, 1]) poste(p.x - p.dz * (1.3 + s), y, p.z + p.dx * (1.3 + s), yaw, 3.6, 0.11, GALV); plancha(p.x - p.dz * 1.3 - p.dx * 0.08, y + 2.9, p.z + p.dx * 1.3 - p.dz * 0.08, yaw, 2.8, 1.4, 0, this._casilla('destino', o.k === 5, o.d)); }
    }
    Q.instanceCount = n; T.instanceCount = q; this.group.visible = q > 0;
    for (const a of [...Object.values(Q.attributes), ...Object.values(T.attributes)]) if (a.isInstancedBufferAttribute) a.needsUpdate = true;
  }
}
