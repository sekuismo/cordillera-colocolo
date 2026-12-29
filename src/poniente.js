// El poniente: todo lo que queda al oeste de x = 0 (lon -70,8). No mueve ninguna coordenada ni toca los datos del oriente:
// es una segunda capa de relieve y suelo (data/poniente/capa.bin), sus calles (calles.bin) y zonas con índice negativo
// (data/poniente/zones/), que se bajan recién al acercarse. Antes de jugar solo se pide el índice. ?poniente=0 lo apaga.
import * as THREE from 'three';

const CERCA = 6500; // x bajo el cual se empieza a bajar la capa: el anillo de imágenes llega a i = -1 desde 6,1 km
let indice = null;

export async function cargaPoniente() {
  if (new URLSearchParams(location.search).get('poniente') === '0') return null;
  indice = await fetch(new URL('../data/poniente/indice.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  return indice && new Poniente(indice);
}
// Dirección de un archivo por zona: las de índice negativo viven en data/poniente/.
export const rutaZona = (carpeta, archivo) => (archivo[0] === '-' ? `../data/poniente/zones/${carpeta}/${archivo}` : `../data/zones/${carpeta}/${archivo}`);
// Suma al índice de un módulo (nombres, locales, letreros) las zonas del poniente.
export const sumaPoniente = (set, carpeta) => { for (const k of indice?.[carpeta] || []) set.add(k); return set; };

const gunzip = async (url) => {
  const r = await fetch(new URL(url, import.meta.url)); if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
};

// Lo mismo que worker.js para el DEM: normales empaquetadas y pirámide de cotas.
function normales(q, w, h, step, tx, tz) {
  const n = new Uint8Array(w * h * 2), kx = step / (2 * tx), kz = step / (2 * tz);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (q[j * w + Math.min(w - 1, i + 1)] - q[j * w + Math.max(0, i - 1)]) * kx, dz = (q[Math.min(h - 1, j + 1) * w + i] - q[Math.max(0, j - 1) * w + i]) * kz;
    const inv = 1 / Math.sqrt(dx * dx + dz * dz + 1), o = (j * w + i) * 2;
    n[o] = Math.round(-dx * inv * 127) + 128; n[o + 1] = Math.round(-dz * inv * 127) + 128;
  }
  return n;
}
function piramide(q, w, h) {
  const mins = [], maxs = [], dims = [];
  for (let pw = w, ph = h, pmin = q, pmax = q; pw > 1 || ph > 1;) {
    const nw = (pw + 1) >> 1, nh = (ph + 1) >> 1, mn = new Uint16Array(nw * nh), mx = new Uint16Array(nw * nh);
    for (let j = 0; j < nh; j++) for (let i = 0; i < nw; i++) {
      const a = j * 2 * pw + i * 2, b = j * 2 * pw + Math.min(pw - 1, i * 2 + 1), c = Math.min(ph - 1, j * 2 + 1) * pw + i * 2, d = Math.min(ph - 1, j * 2 + 1) * pw + Math.min(pw - 1, i * 2 + 1);
      mn[j * nw + i] = Math.min(pmin[a], pmin[b], pmin[c], pmin[d]); mx[j * nw + i] = Math.max(pmax[a], pmax[b], pmax[c], pmax[d]);
    }
    mins.push(mn); maxs.push(mx); dims.push(nw, nh); pw = nw; ph = nh; pmin = mn; pmax = mx;
  }
  return { mins, maxs, dims };
}

// data/poniente/capa.bin: 'PON1', u32 ancho y alto, f32 x0, z0, x1, z1; int16 residuo del predictor plano (alturas de 0,5 m);
// después la clase de suelo y el «patio» (255 construido, 185 a medias), un byte por texel cada uno.
export function leeCapa(b) {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), w = v.getUint32(4, true), h = v.getUint32(8, true);
  const [x0, z0, x1, z1] = [12, 16, 20, 24].map((o) => v.getFloat32(o, true)), res = new Int16Array(b.slice(28, 28 + w * h * 2).buffer);
  const q = new Uint16Array(w * h);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) q[k] = ((i ? q[k - 1] : 0) + (j ? q[k - w] : 0) - (i && j ? q[k - w - 1] : 0) + res[k]) * 1;
  for (let k = 0; k < q.length; k++) q[k] *= 4; // pasos de 12,5 cm, como el resto
  const o = 28 + w * h * 2;
  return { x0, z0, x1, z1, dem: { q, w, h, step: 0.125 }, clase: b.subarray(o, o + w * h), patio: b.subarray(o + w * h, o + 2 * w * h) };
}

// Calles del poniente, en el formato de lines.bin (ver worker.js, decodeLines).
export function leeCalles(b) {
  const hl = new DataView(b.buffer, b.byteOffset).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + hl))), out = {};
  let o = 4 + hl;
  const u = () => { let v = 0, m = 1, c; do { c = b[o++]; v += (c & 127) * m; m *= 128; } while (c & 128); return v; };
  const s = () => { const z = u(); return z % 2 ? -(z + 1) / 2 : z / 2; };
  for (const c of cab.classes) {
    const types = new Uint16Array(c.count), offsets = new Uint32Array(c.count + 1), pts = [];
    for (let k = 0; k < c.count; k++) {
      types[k] = u();
      for (let i = 0, n = u(), x = 0, z = 0; i < n; i++) { x += s(); z += s(); pts.push(x * cab.unit, z * cab.unit); }
      offsets[k + 1] = pts.length / 2;
    }
    out[c.name] = { types, offsets, coords: Float32Array.from(pts) };
  }
  return out;
}

export class Poniente {
  constructor(ix) {
    this.ix = ix; this.p = null; this.capa = null;
    this.uniforms = { uPon: { value: vacia() }, uPonRect: { value: new THREE.Vector4(0, 0, 0, 0) } };
  }
  engancha({ hf, Layer, overlay, props, zones, terrain, manifest }) {
    Object.assign(this, { hf, Layer, overlay, props, zones, terrain, manifest });
    for (const k of this.ix.img) zones.hasImg.add(k);
    for (const k of this.ix.bin) zones.hasBin.add(k);
    // Las casas se ordenan por la calle y se apoyan en el relieve: ninguna zona del poniente se arma antes de tener los dos.
    const antes = zones.preBin;
    zones.preBin = async (key, d) => { if (key[0] === '-') await this.carga(); if (antes) await antes(key, d); };
    props.poniente = this;
  }
  acerca(x) { if (!this.p && x < CERCA) this.carga().catch((e) => console.warn('[poniente]', e)); }
  carga() {
    return (this.p ||= (async () => {
      const [b, c] = await Promise.all([gunzip(`../data/poniente/${this.ix.capa}`), gunzip(`../data/poniente/${this.ix.calles}`)]);
      const C = leeCapa(b), { w, h, q, step } = C.dem, sx = C.x1 - C.x0, sz = C.z1 - C.z0;
      const d = { q, w, h, step, normals: normales(q, w, h, step, sx / w, sz / h), ...piramide(q, w, h) };
      const capa = new this.Layer(d, C.x0, C.z0, sx, sz); capa.clase = C.clase; capa.patio = C.patio;
      // Una sola textura, para no gastar otra unidad: arriba altura (rg) y normal (ba); abajo suelo (r) y patio (g).
      const px = new Uint8Array(w * h * 8);
      for (let k = 0, o = w * h * 4; k < w * h; k++, o += 4) {
        px[k * 4] = q[k] & 255; px[k * 4 + 1] = q[k] >> 8; px[k * 4 + 2] = d.normals[k * 2]; px[k * 4 + 3] = d.normals[k * 2 + 1];
        px[o] = C.clase[k]; px[o + 1] = C.patio[k];
      }
      const t = new THREE.DataTexture(px, w, h * 2, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
      const calles = leeCalles(c);
      this.hf.pon = this.capa = capa;
      this.uniforms.uPon.value = t; this.uniforms.uPonRect.value.set(C.x0, C.z0, sx, sz);
      this.terrain.olvidaCotas();
      this.overlay.addLines(calles, (x, z) => this.patio(x, z) === 255, this.manifest.core);
      this.props.streets.recarga(this.overlay);
      this.stats = { kb: Math.round((b.length + c.length) / 1024) };
    })());
  }
  _k(x, z) {
    const L = this.capa; if (!L) return -1;
    const i = Math.floor((x - L.ox) / L.tx), j = Math.floor((z - L.oz) / L.tz);
    return i < 0 || j < 0 || i >= L.w || j >= L.h ? -1 : j * L.w + i;
  }
  clase(x, z) { const k = this._k(x, z); return k < 0 ? 0 : this.capa.clase[k]; }
  patio(x, z) { const k = this._k(x, z); return k < 0 ? 0 : this.capa.patio[k]; }
}
function vacia() { const t = new THREE.DataTexture(new Uint8Array(32), 2, 4); t.needsUpdate = true; return t; }
