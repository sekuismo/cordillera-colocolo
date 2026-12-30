// Época y material de cada casa según el SII (data/epoca/<i>_<j>.bin, uno por zona; ver investigacion/sectores/epoca_material).
// Cada archivo trae solo la clase de cada casa, nada más: 1 pareada de albañilería de 1980 a 1999, 2 albañilería de 2000 en
// adelante (ambas de calidad económica), 3 albañilería de 1960 a 1979 y 5 adobe anterior a 1960. La clase elige el tipo de casa y su paleta, siempre el mismo: no hay sorteo.
// El byte puede traer además los pisos del SII (clase + 32 * pisos; la clase puede ser 0): en toda casa vinculada menos en la
// albañilería de 2000+ calidad 3 (investigacion/sectores/epoca_3).
// Clases 6 y 7: albañilería de 1960 a 1979 (calidad 4 y 3); 9: de 1940 a 1959 (calidad 4). Van sobre el tipo 5 (un piso) o 3 (dos),
// con los colores vistos en fotos y ventanas propias.
// Clase 8: madera de 1940 en adelante; solo en las casas separadas por sitio (loteo.js).
// Lo que no está en el archivo queda como antes.
const TIPO = [0, 2, 2, 5, 0, 1]; // clase → tipo de casa (casas_tipos.js): 1 y 2 pareada con paleta de ladrillo, 3 casa de 1 piso de los 60-70, 5 adobe de fachada continua
const MARCA = [0, 12, 12, 14, 0, 13]; // cómo lo distingue el sombreador (props.js)
const VEREDA = 4.5; // el adobe va pegado a la vereda: frente a no más de esto del borde de la calzada (vereda y error de la huella)

export class Epoca {
  constructor(size, indice) { this.size = size; this.hay = new Set(indice); this.zonas = new Map(); this.lotes = new Map(); }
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
  soltar(key) { this.zonas.delete(key); this.lotes.delete(key); }
  // Clase de la casa con centro en (x, z), tal como viene en la zona; 0 si no hay dato.
  clase(x, z) {
    const S = this.size, i = Math.floor(x / S), j = Math.floor(z / S), d = this.zonas.get(i + '_' + j), l = this.lotes.get(i + '_' + j);
    if (l) { const c = l.get(Math.round((x - i * S) * 16) * 65536 + Math.round((z - j * S) * 16)); if (c) return c; } // casa separada por sitio (loteo.js): trae su propio dato
    if (!d || d instanceof Promise) return 0;
    const q = ((Math.round((x - i * S) * 16) << 16) | Math.round((z - j * S) * 16)) >>> 0, k = d.k;
    let a = 0, b = k.length - 1;
    while (a <= b) { const m = (a + b) >> 1; if (k[m] < q) a = m + 1; else if (k[m] > q) b = m - 1; else return d.c[m]; }
    return 0;
  }
  tipo(x, z) { return TIPO[this.clase(x, z) & 31] || 0; }
  // Pisos del SII de la casa (1 o 2); 0 si el archivo no los trae.
  pisos(x, z) { return this.clase(x, z) >> 5; }
  // [tipo, marca] de la casa, o null si no tiene clase o su huella no admite el tipo: 3 y 5 solo de 1 piso, 5 solo junto a la calle.
  tipoDe(x, z, pisos, calles, L, W, rumbo, origen) {
    const c = this.clase(...(origen || [x, z])) & 31;
    if (c === 8) return null; // madera: la dibuja casas_2.js
    if (c >= 6) return pisos > 2 ? null : [pisos > 1 ? 3 : 5, 9 + c];
    if (!TIPO[c] || pisos > (c >= 3 ? 1 : 2)) return null;
    if (c === 5 && !junto(calles, x, z, L, W, rumbo)) return null;
    return [TIPO[c], MARCA[c]];
  }
}
// ¿El frente de la huella (x, z, largo L, ancho W, rumbo como en zones.js) está a menos de VEREDA m del borde de la calzada?
export function junto(calles, x, z, L, W, rumbo) {
  const q = calles && calles.nearest(x, z, 40); if (!q) return false;
  const co = Math.cos(-rumbo), si = Math.sin(-rumbo), hd = Math.abs(q.nx * co - q.nz * si) * L / 2 + Math.abs(q.nx * si + q.nz * co) * W / 2;
  return q.d - q.hw - hd <= VEREDA;
}
