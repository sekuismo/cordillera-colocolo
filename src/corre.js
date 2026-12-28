// Las huellas sacadas de imágenes satelitales vienen corridas respecto de las calles, los árboles y el Censo: las de Microsoft, 1,3 m
// en promedio, casi siempre hacia el oeste; las de Google, unos 0,8 m. Se midió con ~520 mil casas que están en dos fuentes y con la
// distancia a ambos lados de cada calle. data/corre/<zona>.bin (gzip, ver tools/corre/escribe.py) trae:
//   9 × 9 nodos cada 512 m × [Google dx, dz, Microsoft dx, dz] en int8 (1/25 m: lo que hay que sumar),
//   la fuente de cada edificio en el orden de data/zones/bin, de a cuatro por byte (0 no se mueve, 1 Google, 2 Microsoft),
//   u32 con los árboles que quedarían dentro de una casa, y se sacan.
// La casa se mueve solo al dibujarla: época, pisos, materiales y fichas se siguen buscando por su centro original. ?corre=0 lo apaga.
const PASO = 512, N = 9, CAB = N * N * 4;
const clave = (d, x, z) => Math.round((x - d.x0) * 16) * 65536 + Math.round((z - d.z0) * 16);
export class Corre {
  constructor(zones) {
    this.zonas = new Map(); this._r = [0, 0];
    const antes = zones.preBin, suelta = zones.onDrop;
    zones.preBin = async (key, d) => { const p = this._trae(key, d); if (antes) await antes(key, d); await p; };
    zones.onDrop = (key, d) => { this.zonas.delete(key); if (suelta) suelta(key, d); };
  }
  async _trae(key, d) {
    const nb = d.bld.length / 6, id = new Float64Array(nb); if (!nb) return;
    for (let n = 0; n < nb; n++) id[n] = clave(d, d.bld[n * 6], d.bld[n * 6 + 1]); // antes de que otro módulo toque la lista
    try {
      const res = await fetch(new URL(`../data/corre/${key}.bin`, import.meta.url)); if (!res.ok) return;
      const b = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), fin = CAB + Math.ceil(nb / 4);
      if (b.length < fin || (b.length - fin) % 4) return; // de otra versión de la zona
      const de = new Map(); for (let n = 0; n < nb; n++) { const f = (b[CAB + (n >> 2)] >> ((n & 3) * 2)) & 3; if (f) de.set(id[n], f); }
      this.zonas.set(key, { x0: d.x0, z0: d.z0, nodos: new Int8Array(b.buffer, 0, CAB), de });
      if (b.length > fin) { const v = new DataView(b.buffer, fin), fuera = new Set(); for (let o = 0; o < b.length - fin; o += 4) fuera.add(v.getUint32(o, true)); d.trees = d.trees.filter((_, i) => !fuera.has(i >> 2)); }
    } catch (e) { console.warn('[corre]', key, e); }
  }
  // Cuánto mover la casa de centro original (x, z): [dx, dz], el mismo arreglo cada vez.
  en(key, x, z) {
    const r = this._r, q = this.zonas.get(key), f = q ? q.de.get(clave(q, x, z)) : 0; r[0] = r[1] = 0; if (!f) return r;
    const u = (x - q.x0) / PASO, v = (z - q.z0) / PASO, i = Math.min(N - 2, Math.floor(u)), j = Math.min(N - 2, Math.floor(v)), a = u - i, b = v - j, n = q.nodos, o = (j * N + i) * 4 + (f - 1) * 2, F = N * 4;
    for (let e = 0; e < 2; e++) r[e] = ((n[o + e] * (1 - a) + n[o + 4 + e] * a) * (1 - b) + (n[o + F + e] * (1 - a) + n[o + F + 4 + e] * a) * b) / 25;
    return r;
  }
}
