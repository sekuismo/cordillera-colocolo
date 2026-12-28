// Huellas del catastro que no son construcciones, según fotos libres de Mapillary (CC BY-SA). Se sacan del juego aquí; el
// catastro conserva sus números. [x, z, número, qué es, foto]
export const FALSAS = [
  [31076.0, 59234.6875, 1219150, 'bus estacionado', 1945359369480136],
  [31079.0625, 59235.5625, 1219187, 'bus estacionado', 2185748028670368],
  [20791.5, 62086.25, 1311435, 'acceso al metro', 825545163979817],
  [17955.25, 44797.0, 598695, 'vereda, sin casa', 1313586899839232],
  [23957.1875, 62160.75, 1313901, 'esquina sin construir', 1983725012195217],
  [22698.8125, 62095.5625, 1311752, 'patio de camiones', 1554941792209774],
];
const falsa = (x, z) => FALSAS.some((f) => Math.abs(f[0] - x) < 0.2 && Math.abs(f[1] - z) < 0.2);
export function sinFalsas(d) {
  const b = d.bld, B = []; for (let k = 0; k < b.length; k += 6) if (!falsa(b[k], b[k + 1])) for (let i = 0; i < 6; i++) B.push(b[k + i]);
  if (B.length !== b.length) d.bld = new Float32Array(B); // en el mismo objeto: main.js descarta la zona si le llega otro
  return d;
}
