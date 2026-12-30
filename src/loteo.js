// Manzanas que venían fundidas en una sola huella, separadas sitio por sitio (data/loteo/, tools/loteo/loteo.py). Por ahora,
// alrededor de donde pasa el modo historia. ?loteo=0 lo apaga.
//   u32 huellas que salen, u32 casas que entran (gzip)
//   sale:  u16 x, u16 z (1/16 m dentro de la zona, igual que en data/zones/bin)
//   entra: u16 x, u16 z, u8 frente, u8 fondo (1/10 m), u16 rumbo (π/65536), u8 pisos, u8 clase + 32 × pisos del SII (como en epoca.js; 0 sin dato).
//          Clase 16 en adelante: local a la calle, 16 + la cara que da a ella (como en frentes_local.js)
const HECHO = Symbol('loteo');
export class Loteo {
  constructor(indice) { this.hay = new Set(indice); this.zonas = new Map(); }
  static async carga() {
    try { const r = await fetch(new URL('../data/loteo/indice.json', import.meta.url)); return r.ok ? new Loteo(await r.json()) : null; } catch { return null; }
  }
  trae(key) { // los bytes de la zona, o null
    if (!this.hay.has(key)) return Promise.resolve(null);
    let p = this.zonas.get(key);
    if (!p) this.zonas.set(key, (p = fetch(new URL(`../data/loteo/${key}.bin`, import.meta.url)).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }).catch((e) => { console.warn('loteo', key, e); this.zonas.delete(key); return null; })));
    return p;
  }
  suelta(key) { this.zonas.delete(key); }
  aplica(d, buf) {
    if (!buf || d[HECHO]) return d;
    const v = new DataView(buf), nf = v.getUint32(0, true), nc = v.getUint32(4, true), b = d.bld, fuera = new Set(), clases = (d.clasesLote = new Map()), locales = (d.localesLote = new Map()); let o = 8;
    for (let n = 0; n < nf; n++, o += 4) fuera.add(v.getUint16(o, true) * 65536 + v.getUint16(o + 2, true));
    const out = new Float32Array(b.length + nc * 6); let m = 0;
    for (let i = 0; i < b.length; i += 6) if (!fuera.has(Math.round((b[i] - d.x0) * 16) * 65536 + Math.round((b[i + 1] - d.z0) * 16))) { out.set(b.subarray(i, i + 6), m); m += 6; }
    for (let n = 0; n < nc; n++, o += 10, m += 6) {
      out[m] = d.x0 + v.getUint16(o, true) / 16; out[m + 1] = d.z0 + v.getUint16(o + 2, true) / 16; out[m + 2] = v.getUint8(o + 4) / 10; out[m + 3] = v.getUint8(o + 5) / 10;
      out[m + 4] = (v.getUint16(o + 6, true) / 65536) * Math.PI; out[m + 5] = v.getUint8(o + 8);
      const c = v.getUint8(o + 9), q = v.getUint16(o, true) * 65536 + v.getUint16(o + 2, true), local = (c & 31) > 15; if (local) locales.set(q, (c & 31) - 16); if (local ? c >> 5 : c) clases.set(q, local ? c & 224 : c);
    }
    d.bld = out.slice(0, m); d[HECHO] = true; return d;
  }
}
