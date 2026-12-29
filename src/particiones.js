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
  const b = d.bld, xs = primeros(mapa.keys()); let extra = 0; for (const q of mapa.values()) extra += q.partes.length;
  const out = new Float32Array(b.length + extra * 6); let n = 0; // tipado: con una lista, la zona entera pasaba por el recolector
  for (let i = 0; i < b.length; i += 6) {
    const q = xs.has(b[i]) && mapa.get([b[i], b[i + 1], b[i + 2], b[i + 3]].join(','));
    if (!q) { for (let k = 0; k < 6; k++) out[n++] = b[i + k]; continue; }
    for (const p of q.partes) { for (let k = 0; k < 5; k++) out[n++] = p[k]; out[n++] = b[i + 5]; }
  }
  d.bld = out.slice(0, n); d[APLICADO] = true;
  return d;
}
