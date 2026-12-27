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
export function aplicarRecortes(zona, d, zonas) {
  const mapa = zonas.get(zona); if (!mapa) return d;
  const b = d.bld;
  for (let i = 0; i < b.length; i += 6) {
    const q = mapa.get([b[i], b[i + 1], b[i + 2], b[i + 3]].join(','));
    if (q) { b[i] = q[0]; b[i + 1] = q[1]; b[i + 2] = q[2]; b[i + 3] = q[3]; }
  }
  return d;
}
