// Índice espacial de calles y caminos en CPU, para que las casas se ordenen a lo largo de la calle
// (paralelas a ella y retiradas de la calzada) y los árboles urbanos queden en la vereda.
// No duplica datos: lee los mismos búferes de segmentos que usa la capa vectorial (overlay.js) y arma,
// solo para las zonas que se visitan, una subgrilla de 64 m por cada celda de 2 km.
import { CELL } from './overlay.js';
import { menosDe } from './dist.js';

const SUB = 64, MAX_CACHE = 24;

export class StreetIndex {
  constructor(overlay) {
    this.cells = new Map();
    for (const c of overlay.cells) this.cells.set(Math.round(c.x0 / CELL) * 4096 + Math.round(c.z0 / CELL), c);
    this.cache = new Map(); this._out = { d: 0, nx: 0, nz: 0, tx: 0, tz: 0, hw: 0 };
  }
  // Vuelve a leer las celdas de la capa vectorial, cuando se le suman calles (poniente.js).
  recarga(overlay) {
    this.cells.clear(); this.cache.clear();
    for (const c of overlay.cells) this.cells.set(Math.round(c.x0 / CELL) * 4096 + Math.round(c.z0 / CELL), c);
  }
  _grid(bx, bz) {
    const key = bx * 4096 + bz;
    let g = this.cache.get(key);
    if (g !== undefined) return g;
    const cell = this.cells.get(key);
    if (!cell) g = null;
    else {
      const geo = cell.mesh.geometry, seg = geo.attributes.iSeg.array, wc = geo.attributes.iWC.array, map = new Map();
      for (let i = 0; i < geo.instanceCount; i++) {
        if (wc[i * 2 + 1] > 1.5 || wc[i * 2] < 1.5) continue; // solo vías con ancho de calle: fuera ríos, frontera y senderos
        const x0 = seg[i * 4], z0 = seg[i * 4 + 1], x1 = seg[i * 4 + 2], z1 = seg[i * 4 + 3];
        const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 32));
        let last = -1;
        for (let s = 0; s <= steps; s++) {
          const k = Math.floor((x0 + ((x1 - x0) * s) / steps) / SUB) * 65536 + Math.floor((z0 + ((z1 - z0) * s) / steps) / SUB);
          if (k === last) continue; last = k;
          const list = map.get(k); if (list) list.push(i); else map.set(k, [i]);
        }
      }
      g = { seg, wc, map };
    }
    if (this.cache.size >= MAX_CACHE) this.cache.delete(this.cache.keys().next().value);
    this.cache.set(key, g);
    return g;
  }
  // Los tramos de las nueve subceldas alrededor de (cx, cz), sin repetir y seguidos en un arreglo (x0, z0, ex, ez, largo², hw):
  // pisa se pregunta cientos de miles de veces al armar una zona. Se arma la primera vez que se pide.
  _junta(g, cx, cz) {
    const ids = new Set();
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const l = g.map.get((cx + dx) * 65536 + cz + dz); if (l) for (const i of l) ids.add(i); }
    const a = new Float64Array(ids.size * 6); let n = 0;
    for (const i of ids) {
      const x0 = g.seg[i * 4], z0 = g.seg[i * 4 + 1], ex = g.seg[i * 4 + 2] - x0, ez = g.seg[i * 4 + 3] - z0;
      a[n++] = x0; a[n++] = z0; a[n++] = ex; a[n++] = ez; a[n++] = ex * ex + ez * ez || 1e-6; a[n++] = g.wc[i * 2];
    }
    (g.junto ||= new Map()).set(cx * 65536 + cz, a);
    return a;
  }
  // ¿(x, z) cae sobre la calzada de alguna vía, o a menos de `margen` metros de su borde?
  pisa(x, z, margen = 0) {
    const cx = Math.floor(x / SUB), cz = Math.floor(z / SUB), k = cx * 65536 + cz;
    for (let bz = Math.floor((z - 270) / CELL); bz <= Math.floor((z + 270) / CELL); bz++) for (let bx = Math.floor((x - 270) / CELL); bx <= Math.floor((x + 270) / CELL); bx++) {
      const g = this._grid(bx, bz); if (!g) continue;
      const a = g.junto?.get(k) || this._junta(g, cx, cz);
      for (let i = 0; i < a.length; i += 6) {
        const px = x - a[i], pz = z - a[i + 1], ex = a[i + 2], ez = a[i + 3], len2 = a[i + 4], r = a[i + 5] + margen, c = px * ez - pz * ex;
        if (c * c > r * r * len2 * 1.001) continue; // más lejos que r hasta de la recta que lo contiene
        const t = Math.max(0, Math.min(1, (px * ex + pz * ez) / len2));
        if (menosDe(px - ex * t, pz - ez * t, r)) return true;
      }
    }
    return false;
  }
  // Calle más cercana a (x, z) dentro de `max` metros (max ≤ 64), o null. Devuelve distancia al eje,
  // la normal desde la calle hacia el punto, la tangente y el semiancho. El objeto devuelto se reutiliza.
  nearest(x, z, max) {
    let best = max * max, found = false; const o = this._out;
    const cx = Math.floor(x / SUB), cz = Math.floor(z / SUB);
    // Un tramo vive en la celda de 2 km de su punto medio y mide hasta 400 m: puede asomarse a la celda vecina.
    for (let bz = Math.floor((z - 270) / CELL); bz <= Math.floor((z + 270) / CELL); bz++) for (let bx = Math.floor((x - 270) / CELL); bx <= Math.floor((x + 270) / CELL); bx++) {
      const g = this._grid(bx, bz); if (!g) continue;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const list = g.map.get((cx + dx) * 65536 + cz + dz); if (!list) continue;
        for (const i of list) {
          const x0 = g.seg[i * 4], z0 = g.seg[i * 4 + 1], ex = g.seg[i * 4 + 2] - x0, ez = g.seg[i * 4 + 3] - z0, len2 = ex * ex + ez * ez || 1e-6;
          const t = Math.max(0, Math.min(1, ((x - x0) * ex + (z - z0) * ez) / len2)), px = x - x0 - ex * t, pz = z - z0 - ez * t, d2 = px * px + pz * pz;
          if (d2 >= best) continue;
          best = d2; found = true;
          const d = Math.sqrt(d2), len = Math.sqrt(len2);
          o.d = d; o.tx = ex / len; o.tz = ez / len; o.hw = g.wc[i * 2]; o.px = px; o.pz = pz; // (px, pz): del eje de la calle al punto consultado
          if (d > 1e-3) { o.nx = px / d; o.nz = pz / d; } else { o.nx = -o.tz; o.nz = o.tx; }
        }
      }
    }
    return found ? o : null;
  }
  // Tramos de calle a menos de `max` metros de (x, z), sumados a `lista`: clave, origen, tangente, largo y semiancho.
  // Cada tramo es un solo objeto que se arma una vez; `sello` evita repetirlo dentro de una misma búsqueda.
  tramos(x, z, max, lista = [], sello = (this.sello = (this.sello || 0) + 1)) {
    const i0 = Math.floor((x - max) / SUB), i1 = Math.floor((x + max) / SUB), j0 = Math.floor((z - max) / SUB), j1 = Math.floor((z + max) / SUB), m2 = max * max;
    for (let bz = Math.floor((z - 270) / CELL); bz <= Math.floor((z + 270) / CELL); bz++) for (let bx = Math.floor((x - 270) / CELL); bx <= Math.floor((x + 270) / CELL); bx++) {
      const g = this._grid(bx, bz); if (!g) continue;
      const todos = g.tramos || (g.tramos = []);
      for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
        const l = g.map.get(k * 65536 + j); if (!l) continue;
        for (const i of l) {
          let t = todos[i];
          if (!t) { const x0 = g.seg[i * 4], z0 = g.seg[i * 4 + 1], ex = g.seg[i * 4 + 2] - x0, ez = g.seg[i * 4 + 3] - z0, len = Math.hypot(ex, ez) || 1e-6; t = todos[i] = { k: ((bx * 4096 + bz) * 131072 + i) * 2, x0, z0, tx: ex / len, tz: ez / len, len, hw: g.wc[i * 2], sello: 0 }; }
          if (t.sello === sello || t.len < 0.5) continue;
          const dx = x - t.x0, dz = z - t.z0, u = Math.max(0, Math.min(t.len, dx * t.tx + dz * t.tz)), ex = dx - t.tx * u, ez = dz - t.tz * u;
          if (ex * ex + ez * ez > m2) continue;
          t.sello = sello; lista.push(t);
        }
      }
    }
    return lista;
  }
  // Otros tramos que pasan a menos de su semiancho + `margen` de la paralela a `t` puesta a `d` metros de su eje.
  cruces(t, d, margen) {
    const vistos = [], res = [], ax = t.x0 - t.tz * d, az = t.z0 + t.tx * d;
    const sello = (this.sello = (this.sello || 0) + 1);
    for (let u = 0; ; u += 60) { const w = Math.min(u, t.len); this.tramos(ax + t.tx * w, az + t.tz * w, 45, vistos, sello); if (w === t.len) break; }
    for (const q of vistos) {
      if (q.k === t.k) continue;
      // Descarte: si las dos puntas de q quedan del mismo lado de la paralela, más lejos que el margen (o más allá de sus extremos), no hay cruce.
      const lim = q.hw + margen + 0.81, rx = q.x0 - ax, rz = q.z0 - az, sx = rx + q.tx * q.len, sz = rz + q.tz * q.len;
      const p0 = rz * t.tx - rx * t.tz, p1 = sz * t.tx - sx * t.tz; if ((p0 > lim && p1 > lim) || (p0 < -lim && p1 < -lim)) continue;
      const u0 = rx * t.tx + rz * t.tz, u1 = sx * t.tx + sz * t.tz; if ((u0 < -lim && u1 < -lim) || (u0 > t.len + lim && u1 > t.len + lim)) continue;
      let cerca = false; // cada metro y medio alcanza: la calle más angosta mide tres
      for (let u = 0; !cerca; u += 1.5) {
        const w = Math.min(u, t.len), px = ax + t.tx * w - q.x0, pz = az + t.tz * w - q.z0, e = Math.max(0, Math.min(q.len, px * q.tx + pz * q.tz));
        cerca = menosDe(px - q.tx * e, pz - q.tz * e, q.hw + margen + 0.8); if (w === t.len) break;
      }
      if (cerca) res.push(q);
    }
    return res;
  }
}
