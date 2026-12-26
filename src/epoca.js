// Época y material de cada casa según el SII (data/epoca/<i>_<j>.bin, uno por zona; ver investigacion/sectores/epoca_material).
// Cada archivo trae solo la clase de cada casa, nada más: 1 pareada de albañilería de 1980 a 1999, 2 albañilería de 2000 en
// adelante (ambas de calidad económica). La clase elige el tipo de casa y su paleta, siempre el mismo: no hay sorteo.
// Lo que no está en el archivo queda como antes.
const TIPO = [0, 2, 2]; // clase → tipo de casa: 2 pareada de población, con la paleta gastada de ladrillo (casas_tipos.js, ep). La clase 2 usa el mismo dibujo

export class Epoca {
  constructor(size, indice) { this.size = size; this.hay = new Set(indice); this.zonas = new Map(); }
  static async carga(manifest) {
    try {
      const r = await fetch(new URL('../data/epoca/indice.json', import.meta.url));
      return r.ok ? new Epoca(manifest.zones.size, await r.json()) : null;
    } catch { return null; }
  }
  // Promesa que se cumple cuando la zona está lista (o no tiene datos).
  zona(key) {
    if (!this.hay.has(key) || this.zonas.has(key)) return Promise.resolve();
    const p = fetch(new URL(`../data/epoca/${key}.bin`, import.meta.url))
      .then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); })
      .then((b) => { const n = new DataView(b).getUint32(0, true); this.zonas.set(key, { k: new Uint32Array(b, 4, n), c: new Uint8Array(b, 4 + n * 4, n) }); })
      .catch((e) => { console.warn('epoca', key, e); this.zonas.set(key, null); });
    this.zonas.set(key, p); return p;
  }
  soltar(key) { this.zonas.delete(key); }
  // Clase de la casa con centro en (x, z), tal como viene en la zona; 0 si no hay dato.
  clase(x, z) {
    const S = this.size, i = Math.floor(x / S), j = Math.floor(z / S), d = this.zonas.get(i + '_' + j);
    if (!d || d instanceof Promise) return 0;
    const q = ((Math.round((x - i * S) * 16) << 16) | Math.round((z - j * S) * 16)) >>> 0, k = d.k;
    let a = 0, b = k.length - 1;
    while (a <= b) { const m = (a + b) >> 1; if (k[m] < q) a = m + 1; else if (k[m] > q) b = m - 1; else return d.c[m]; }
    return 0;
  }
  tipo(x, z) { return TIPO[this.clase(x, z)] || 0; }
}
