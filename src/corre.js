// Las huellas sacadas de imágenes satelitales vienen corridas respecto de las calles, los árboles y el Censo: las de Microsoft, 1,3 m
// en promedio, casi siempre hacia el oeste; las de Google, unos 0,8 m. Se midió con ~520 mil casas que están en dos fuentes y con la
// distancia a ambos lados de cada calle. data/corre/<zona>.bin (gzip, ver tools/corre/escribe.py) trae:
//   9 × 9 nodos cada 512 m × [Google dx, dz, Microsoft dx, dz] en int8 (1/25 m: lo que hay que sumar),
//   la fuente de cada edificio en el orden de data/zones/bin, de a cuatro por byte (0 no se mueve, 1 Google, 2 Microsoft),
//   u32 con los árboles que quedarían dentro de una casa, y se sacan.
// La casa se mueve solo al dibujarla: época, pisos, materiales y fichas se siguen buscando por su centro original. ?corre=0 lo apaga.
import { enHilo } from './zones.js';
import { leeCorre } from './zona-formato.js';
const PASO = 512, N = 9;
// Los árboles de A sin los de índice en `fuera` (ordenado), copiando por tramos.
function sinEsos(A, fuera) {
  const n = A.length / 4; let m = 0; while (m < fuera.length && fuera[m] < n) m++;
  const o = new Float32Array(A.length - m * 4); let desde = 0, p = 0;
  for (let i = 0; i < m; i++) { o.set(A.subarray(desde * 4, fuera[i] * 4), p); p += (fuera[i] - desde) * 4; desde = fuera[i] + 1; }
  o.set(A.subarray(desde * 4), p); return o;
}
const clave = (d, x, z) => Math.round((x - d.x0) * 16) * 65536 + Math.round((z - d.z0) * 16);
export class Corre {
  constructor(zones) {
    this.zonas = new Map(); this._r = [0, 0];
    const antes = zones.preBin, suelta = zones.onDrop;
    zones.preBin = async (key, d) => { const p = this._trae(key, d); if (antes) await antes(key, d); await p; };
    zones.onDrop = (key, d) => { this.zonas.delete(key); if (suelta) suelta(key, d); };
  }
  async _trae(key, d) {
    const nb = d.bld.length / 6, id = new Float64Array(nb); if (!nb || key[0] === '-') return; // el poniente (claves negativas) no tiene data/corre
    for (let n = 0; n < nb; n++) id[n] = clave(d, d.bld[n * 6], d.bld[n * 6 + 1]); // antes de que otro módulo toque la lista
    try {
      const url = new URL(`../data/corre/${key}.bin`, import.meta.url), copia = id.slice(), h = await enHilo(url, { tipo: 'corre', ids: copia }, [copia.buffer]);
      let c;
      if (h) c = h.r;
      else {
        const res = await fetch(url); if (!res.ok) return;
        c = leeCorre(new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), id);
      }
      if (!c) return; // sin archivo, o de otra versión de la zona
      this.zonas.set(key, { x0: d.x0, z0: d.z0, nodos: c.nodos, claves: c.claves, fuentes: c.fuentes });
      if (c.fuera.length) d.trees = sinEsos(d.trees, c.fuera);
    } catch (e) { console.warn('[corre]', key, e); }
  }
  // Cuánto mover la casa de centro original (x, z): [dx, dz], el mismo arreglo cada vez.
  en(key, x, z) {
    const r = this._r, q = this.zonas.get(key); r[0] = r[1] = 0; if (!q) return r;
    const c = clave(q, x, z), C = q.claves; let a0 = 0, a1 = C.length; while (a0 < a1) { const m = (a0 + a1) >> 1; if (C[m] < c) a0 = m + 1; else a1 = m; }
    const f = C[a0] === c ? q.fuentes[a0] : 0; if (!f) return r;
    const u = (x - q.x0) / PASO, v = (z - q.z0) / PASO, i = Math.min(N - 2, Math.floor(u)), j = Math.min(N - 2, Math.floor(v)), a = u - i, b = v - j, n = q.nodos, o = (j * N + i) * 4 + (f - 1) * 2, F = N * 4;
    for (let e = 0; e < 2; e++) r[e] = ((n[o + e] * (1 - a) + n[o + 4 + e] * a) * (1 - b) + (n[o + F + e] * (1 - a) + n[o + F + 4 + e] * a) * b) / 25;
    return r;
  }
}
