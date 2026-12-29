import { primeros } from './dist.js';
// Sustituciones aditivas; conserva árboles y pisos y permite cargar la zona otra vez.
const APLICADO = Symbol('particiones');
export function indiceParticiones(filas) {
  const zonas = new Map();
  for (const [zona, x, z, L, W, numero, partes] of filas) {
    if (!zonas.has(zona)) zonas.set(zona, new Map());
    const key = [x, z, L, W].join(',');
    if (zonas.get(zona).has(key)) throw new Error('partición duplicada: ' + zona + ' ' + key);
    zonas.get(zona).set(key, { numero, partes, original: [x, z, L, W, partes.length] });
  }
  return zonas;
}
export function origenesParticiones(zonas, destino) {
  for (const mapa of zonas.values()) for (const { original, partes } of mapa.values()) {
    for (const p of partes) {
      const key = p.slice(0, 4).map(Math.fround).join(',');
      if (destino.has(key)) throw new Error('origen de partición ambiguo: ' + key);
      destino.set(key, original);
    }
  }
  return destino;
}
export function aplicarParticiones(zona, d, zonas) {
  if (d[APLICADO]) return d;
  const mapa = zonas.get(zona); if (!mapa) return d;
  const b = d.bld, out = [], xs = primeros(mapa.keys());
  for (let i = 0; i < b.length; i += 6) {
    const q = xs.has(b[i]) && mapa.get([b[i], b[i + 1], b[i + 2], b[i + 3]].join(','));
    if (!q) { for (let k = 0; k < 6; k++) out.push(b[i + k]); continue; }
    for (const p of q.partes) out.push(p[0], p[1], p[2], p[3], p[4], b[i + 5]);
  }
  d.bld = new Float32Array(out); d[APLICADO] = true;
  return d;
}
