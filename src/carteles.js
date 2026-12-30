// Carteles y señales que faltaban: PARE y ceda el paso, zona de escuela, paso peatonal, no estacionar, la placa de las
// instituciones que no mostraban su nombre, lienzos, obras y camineros. ?carteles=0 lo apaga. Las posiciones vienen ya
// decididas en data/carteles/ (tools/carteles/arma.mjs); aquí solo se dibuja lo cercano, con dos mallas instanciadas
// (planchas y postes) y una lámina de casillas que se pintan de a poco.
import * as THREE from 'three';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { sube } from './sube.js';
import { turno } from './turno.js';
import { ZONA, leer, PARE, CEDA, PLACA_NO_EST, ROMBOS, DE_SENAL, PLACA, LIENZO, OBRA, CAMINERO } from './carteles_datos.js';
import { SECTOR } from './casas_fichas.js';
import { PINTA } from './carteles_pinta.js';

const AW = 2048, AH = 2048, CW = 256, CH = 128, UNA = 64, DOS = 32; // casillas sencillas arriba, dobles abajo
const MAXP = 260, MAXQ = 200, CELDA = 64, PASO = 12, LEJOS_POSTE = 90;
const ALCANCE = [130, 90], LARGO = [420, 260]; // señales y placas; camineros. Calidad alta y liviana

const VERT = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;  // posición relativa al ancla y giro en Y
attribute vec3 iST;  // ancho, alto (m) y si la casilla va de pie
attribute vec4 iUV;
uniform vec3 uCamRel;
varying vec2 vF;
varying vec3 vRel, vN;
void main() {
  float c = cos(iPR.w), s = sin(iPR.w), x = position.x * iST.x;
  vec3 wp = vec3(c * x, position.y * iST.y, -s * x) + iPR.xyz;
  vN = vec3(s, 0.0, c); vRel = wp - uCamRel;
  vec2 q = vec2(uv.x, 1.0 - uv.y); if (iST.z > 0.5) q = q.yx;
  vF = iUV.xy + q * iUV.zw;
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
varying vec2 vF;
varying vec3 vRel, vN;
void main() {
  HONDURA
  vec4 t = texture2D(tMap, vF);
  if (t.a < 0.5) discard;
  vec3 col = gl_FrontFacing ? t.rgb / t.a : vec3(0.30, 0.31, 0.32), N = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
  ${LUZ}
}`;
const VERT_P = /* glsl */ `
${COMMON_VERT}
attribute vec4 iPR;
attribute vec2 iHW;
uniform vec3 uCamRel;
varying vec3 vRel, vN;
void main() {
  float c = cos(iPR.w), s = sin(iPR.w); vec2 p = position.xz * iHW.y;
  vec3 wp = vec3(c * p.x + s * p.y, position.y * iHW.x, -s * p.x + c * p.y) + iPR.xyz;
  vN = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z); vRel = wp - uCamRel;
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(wp, 1.0));
}`;
const FRAG_P = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform float uCamY;
varying vec3 vRel, vN;
void main() {
  HONDURA
  vec3 col = vec3(0.30, 0.31, 0.32), N = normalize(vN);
  ${LUZ}
}`;

// Ancho y alto en metros, altura del centro sobre el suelo y casilla de cada cartel.
export function medidas(o) {
  // En las señales, y > 0 es la segunda plancha de un mismo poste (trae su altura y no lleva poste).
  if (DE_SENAL(o.t)) {
    if (o.t === PLACA_NO_EST) return { w: 0.6, h: 1.2, y: o.y || 2.3, k: 'p' };
    const lado = o.t === PARE ? 0.75 : o.t === CEDA ? 0.95 : ROMBOS.includes(o.t) ? 0.85 : 0.6;
    return { w: lado, h: lado, y: o.y || (o.t === PARE || o.t === CEDA ? 2.4 : ROMBOS.includes(o.t) ? 2.45 : 2.3), k: 'c' };
  }
  if (o.t === CAMINERO) return { w: o.w, h: o.w / 2, y: o.y, k: '1' };
  const doble = o.w > 1.6;
  return { w: o.w, h: o.w / (doble ? 4 : 2), y: o.y, k: doble ? '2' : '1' };
}

export class Carteles {
  constructor({ env, hf, renderer, liviano }) {
    Object.assign(this, { hf, renderer }); this.q = liviano ? 1 : 0; this.zonas = new Map(); this.index = null;
    this.postesLuz = null; this.tapa = null; this.omite = null; this.sinPlacas = false;
    const k = (this.k = liviano ? 0.5 : 1);
    this.cv = document.createElement('canvas'); this.g = null;
    this.tiles = new Map(); this.libres = { 1: Array.from({ length: UNA }, (_, i) => UNA - 1 - i), 2: Array.from({ length: DOS }, (_, i) => DOS - 1 - i) }; this.cola = []; this.frescas = [];
    this.uniforms = { ...env, tMap: { value: null }, uCamRel: { value: new THREE.Vector3() }, uCamY: { value: 0 } };
    this.group = new THREE.Group(); this.group.name = 'carteles'; this.group.visible = false;
    const malla = (base, max, attrs, vertexShader, fragmentShader, side) => {
      const geo = new THREE.InstancedBufferGeometry(); for (const a of ['position', 'normal', 'uv']) geo.setAttribute(a, base.attributes[a]); geo.setIndex(base.index); geo.instanceCount = 0;
      for (const [n, s] of attrs) geo.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(max * s), s));
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ defines: { PROFUNDO: 1 }, uniforms: this.uniforms, vertexShader, fragmentShader, side })); m.frustumCulled = false; this.group.add(m); return m;
    };
    this.planchas = malla(new THREE.PlaneGeometry(1, 1), MAXP, [['iPR', 4], ['iST', 3], ['iUV', 4]], VERT, FRAG, THREE.DoubleSide);
    this.postes = malla(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), MAXQ, [['iPR', 4], ['iHW', 2]], VERT_P, FRAG_P, THREE.FrontSide);
    this.px = this.pz = Infinity; this.tick = 0; this.vuelta = 0; this.sucia = false; this.obra = null; this.stats = { peor: 0, planchas: 0, postes: 0, tiempos: [] };
    this.listo = fetch(new URL('../data/carteles/index.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).then((l) => { this.index = new Set(l); }).catch(() => { this.index = new Set(); });
    // señales que letreros.js ponía por OpenStreetMap y que la foto muestra distintas: ceden
    this.ceden = []; fetch(new URL('../data/carteles/ceden.json', import.meta.url)).then((r) => (r.ok ? r.json() : [])).then((l) => { this.ceden = l; }).catch(() => {});
  }
  cede(o) { return o.k >= 0 && o.k <= 2 && this.ceden.some((c) => Math.abs(c[0] - o.x) < 0.3 && Math.abs(c[1] - o.z) < 0.3); }
  _carga(key, ix, iz) {
    this.zonas.set(key, null);
    fetch(new URL(`../data/carteles/${key}.bin`, import.meta.url))
      .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })
      .then((b) => {
        if (!this.zonas.has(key)) return;
        const celdas = new Map();
        for (const o of leer(b, ix, iz)) { const h = Math.floor(o.x / CELDA) * 65536 + Math.floor(o.z / CELDA); let l = celdas.get(h); if (!l) celdas.set(h, (l = [])); l.push(o); }
        this.zonas.set(key, celdas); this.sucia = true;
      }).catch((e) => { console.warn('[carteles]', key, e); this.zonas.delete(key); });
  }
  _casilla(o, m) {
    const span = m.k === '2' ? 2 : 1, key = o.t + '|' + (o.e || 0) + '|' + (o.t === PLACA || o.t === LIENZO ? o.texto : '') + '|' + span;
    let t = this.tiles.get(key);
    if (!t) {
      const libres = this.libres[span];
      if (!libres.length) { // se recicla la que lleva más tiempo sin usarse
        let v = null; for (const [kk, q] of this.tiles) if (q.span === span && q.uso !== this.vuelta && (!v || q.uso < v[1].uso)) v = [kk, q];
        if (!v) return null; this.tiles.delete(v[0]); v[1].muerta = true; libres.push(v[1].i);
      }
      const i = libres.pop();
      const x = span === 2 ? (i % 4) * CW * 2 : (i % 8) * CW, y = span === 2 ? (8 + Math.floor(i / 4)) * CH : Math.floor(i / 8) * CH;
      const ancho = m.k === 'c' ? CH : CW * span; // lo que se usa de la casilla
      t = { i, span, x, y, lista: false, o, uv: [(x + 1) / AW, (y + 1.5) / AH, (ancho - 2) / AW, (CH - 3) / AH], clase: m.k };
      this.tiles.set(key, t); this.cola.push(t);
    }
    t.uso = this.vuelta; return t;
  }
  _lamina() {
    const { k } = this; this.cv.width = CW * 2 * k; this.cv.height = CH * k; this.g = this.cv.getContext('2d', { willReadFrequently: true });
    this.tex = new THREE.DataTexture(new Uint8Array(AW * k * AH * k * 4), AW * k, AH * k);
    Object.assign(this.tex, { colorSpace: THREE.SRGBColorSpace, flipY: false, premultiplyAlpha: true, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, anisotropy: 8, needsUpdate: true });
    this.uniforms.tMap.value = this.tex;
  }
  _pinta() {
    let t; do t = this.cola.shift(); while (t && t.muerta);
    if (!t) return;
    const { g, k } = this, o = t.o;
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, this.cv.width, this.cv.height); g.setTransform(k, 0, 0, k, 0, 0);
    if (t.clase === 'p') g.setTransform(0, k, k, 0, 0, 0); // de pie: se pinta en 128 × 256 y queda acostada en la casilla de 256 × 128
    PINTA[o.t](g, CW * t.span, o.e || 0, (o.texto || '').toUpperCase());
    this.frescas.push(t);
    const mip = !this.cola.length || this.frescas.length >= 8;
    // Se sube solo el ancho de la casilla: una sencilla no pisa a su vecina.
    let img = this.cv;
    if (t.span === 1) { if (!this.media) { this.media = document.createElement('canvas'); this.media.width = CW * k; this.media.height = CH * k; this.gm = this.media.getContext('2d', { willReadFrequently: true }); } this.gm.clearRect(0, 0, CW * k, CH * k); this.gm.drawImage(this.cv, 0, 0); img = this.media; }
    sube(this.renderer, img, this.tex, t.x * k, t.y * k, mip);
    if (mip) { for (const f of this.frescas) f.lista = true; this.frescas.length = 0; this.sucia = true; }
  }

  update(camera) {
    if (!this.index) return;
    const x = camera.position.x, z = camera.position.z, R = ALCANCE[this.q], RL = LARGO[this.q];
    if (!this.g) this._lamina();
    this.uniforms.uCamRel.value.copy(camera.position).sub(this.group.position); this.uniforms.uCamY.value = camera.position.y;
    if (this.cola.length) this._pinta();
    if (this.tick-- <= 0) {
      this.tick = 20;
      for (let i = Math.floor((x - RL) / ZONA); i <= Math.floor((x + RL) / ZONA); i++) for (let j = Math.floor((z - RL) / ZONA); j <= Math.floor((z + RL) / ZONA); j++) { const key = i + '_' + j; if (this.index.has(key) && !this.zonas.has(key)) this._carga(key, i, j); }
      for (const key of this.zonas.keys()) { const [i, j] = key.split('_').map(Number); if (Math.max(i * ZONA - x, x - (i + 1) * ZONA, j * ZONA - z, z - (j + 1) * ZONA) > 1500) this.zonas.delete(key); }
    }
    if (!this.obra) {
      if (!this.sucia && Math.hypot(x - this.px, z - this.pz) < PASO) return;
      this.px = x; this.pz = z; this.sucia = false; this.obra = this._arma(x, z, R, RL);
    }
    const t0 = performance.now(), fin = t0 + turno.pide('carteles', 1.5);
    let r; do r = this.obra.next(); while (!r.done && performance.now() < fin);
    if (r.done) { this.obra = null; this.uniforms.uCamRel.value.copy(camera.position).sub(this.group.position); }
    const ms = performance.now() - t0; if (ms > this.stats.peor) this.stats.peor = ms; const T = this.stats.tiempos; T.push(ms); if (T.length > 600) T.shift();
  }
  // Los postes de luz y teléfono se ponen al caminar: si uno quedó justo ahí, el cartel no va.
  _enPoste(o) {
    for (const q of this.postesLuz?.()?.values() || []) if (q.postes && o.x > q.x0 - 2 && o.z > q.z0 - 2 && o.x < q.x0 + 514 && o.z < q.z0 + 514) for (const l of q.postes.values()) for (const p of l) if (Math.abs(p.x - o.x) < 0.45 && Math.abs(p.z - o.z) < 0.45) return true;
    return false;
  }
  // Generador: se escribe aparte y pasa a las mallas al final, así lo puesto se sigue viendo mientras tanto.
  *_arma(px, pz, R, RL) {
    const cerca = []; this.vuelta++;
    let i = 0;
    for (const celdas of this.zonas.values()) if (celdas) {
      for (let a = Math.floor((px - RL) / CELDA); a <= Math.floor((px + RL) / CELDA); a++) {
        for (let b = Math.floor((pz - RL) / CELDA); b <= Math.floor((pz + RL) / CELDA); b++) for (const o of celdas.get(a * 65536 + b) || []) {
          const d = Math.hypot(o.x - px, o.z - pz); if (d < (o.t === CAMINERO ? RL : R)) cerca.push([d, o]);
        }
        if (++i % 3 === 0) yield;
      }
    }
    cerca.sort((p, q) => p[0] - q[0]);
    yield;
    const Q = this.planchas.geometry.attributes, T = this.postes.geometry.attributes;
    const A = (this.aparte ||= [Q.iPR, Q.iST, Q.iUV, T.iPR, T.iHW].map((a) => a.array.slice())), [pr, st, uvs, qr, qh] = A;
    const gx = Math.round(px), gz = Math.round(pz);
    let n = 0, q = 0, hechos = 0;
    const poste = (x, y, z, yaw, h, w) => { if (q >= MAXQ) return; qr.set([x - gx, y, z - gz, yaw], q * 4); qh.set([h, w], q++ * 2); };
    for (const [d, o] of cerca) {
      if (n >= MAXP || q >= MAXQ - 1) break;
      if (++hechos % 16 === 0) yield;
      if ((this.sinPlacas && (o.t === PLACA || o.t === LIENZO || o.t === OBRA)) || (this.omite && this.omite(o.x, o.z))) continue;
      if ((o.t === LIENZO || o.t === CAMINERO) && o.x > SECTOR[0] && o.z > SECTOR[1] && o.x < SECTOR[2] && o.z < SECTOR[3]) continue; // en el sector de la historia, nada de textos o dibujos supuestos
      const m = medidas(o), t = this._casilla(o, m); if (!t || !t.lista) continue;
      const dePoste = DE_SENAL(o.t) || o.t === CAMINERO, segunda = DE_SENAL(o.t) && o.y > 0;
      if (dePoste && this._enPoste(o)) continue;
      if (this.tapa && this.tapa(o.x, o.z, m.y + m.h)) continue;
      const y = this.hf.height(o.x, o.z, true), nx = Math.sin(o.yaw), nz = Math.cos(o.yaw), sale = dePoste ? 0.05 : 0;
      pr.set([o.x + nx * sale - gx, y + m.y, o.z + nz * sale - gz, o.yaw], n * 4); st.set([m.w, m.h, m.k === 'p' ? 1 : 0], n * 3); uvs.set(t.uv, n++ * 4);
      if (o.t === CAMINERO) for (const s of [-1, 1]) poste(o.x + nz * s * m.w * 0.35 - nx * 0.12, y - 0.3, o.z - nx * s * m.w * 0.35 - nz * 0.12, o.yaw, m.y - m.h / 2 + 0.6, 0.18);
      else if (dePoste && !segunda && d < LEJOS_POSTE) poste(o.x, y - 0.1, o.z, o.yaw, m.y + 0.1, 0.06);
    }
    [Q.iPR, Q.iST, Q.iUV, T.iPR, T.iHW].forEach((a, k) => { a.array.set(A[k]); a.needsUpdate = true; });
    this.group.position.set(gx, 0, gz); this.group.updateMatrixWorld();
    this.planchas.geometry.instanceCount = n; this.postes.geometry.instanceCount = q; this.group.visible = n > 0;
    this.stats.planchas = n; this.stats.postes = q;
  }
}
