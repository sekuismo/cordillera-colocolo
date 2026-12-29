import { primeros } from './dist.js';
// Ajustes aditivos de huellas: solo cambian la caja con zona, centro y medidas exactas.
export function indiceRecortes(filas) {
  const zonas = new Map();
  for (const [zona, x, z, largo, ancho, xn, zn, ln, an] of filas) {
    if (!zonas.has(zona)) zonas.set(zona, new Map());
    const k = [x, z, largo, ancho].join(',');
    if (zonas.get(zona).has(k)) throw new Error('recorte duplicado: ' + zona + ' ' + k);
    zonas.get(zona).set(k, [xn, zn, ln, an]);
  }
  return zonas;
}
// La época se consulta con el centro de la huella original, no el centro movido.
export function origenesRecortes(zonas) {
  const origenes = new Map();
  for (const mapa of zonas.values()) for (const [original, q] of mapa) {
    const k = q.map(Math.fround).join(',');
    if (origenes.has(k)) throw new Error('origen de recorte ambiguo: ' + k);
    origenes.set(k, original.split(',').slice(0, 2).map(Number));
  }
  return origenes;
}
export function aplicarRecortes(zona, d, zonas) {
  const mapa = zonas.get(zona); if (!mapa) return d;
  const b = d.bld, xs = primeros(mapa.keys());
  for (let i = 0; i < b.length; i += 6) {
    if (!xs.has(b[i])) continue;
    const q = mapa.get([b[i], b[i + 1], b[i + 2], b[i + 3]].join(','));
    if (q) { b[i] = q[0]; b[i + 1] = q[1]; b[i + 2] = q[2]; b[i + 3] = q[3]; }
  }
  return d;
}
