// Color de muro de un edificio. Si se ve en una foto libre (muros_vistos.js), su tono; si no hay dato, uno discreto: blanco, crema, ocre
// claro, café claro, gris o piedra. No se inventan colores fuertes. Lo usan las casas (materiales.js) y las teselas, de cerca y de lejos.
import { VISTOS as DE_FOTO } from './muros_vistos.js';
import { MUROS } from './fachadas_sector.js';
// Blocks de Departamental pintados de rojo colonial, con murales en los testeros (Museo a Cielo Abierto de San Miguel): fotos de Mapillary de 2024.
const BLOCKS = [12710.4, 50018.4, 10, 12767.2, 50022.7, 10, 12735.6, 50026.0, 10, 12793.2, 50030.4, 10, 12812.6, 50052.6, 10, 12869.9, 50059.7, 10, 12840.7, 50060.9, 10, 12896.2, 50067.8, 10, 12917.4, 50086.2, 10, 12939.1, 50092.6, 10, 12687.8, 49996.6, 10];
const VISTOS = [...DE_FOTO, ...MUROS, ...BLOCKS];
export const conMural = (x, z) => { for (let i = 0; i < BLOCKS.length; i += 3) if (Math.hypot(BLOCKS[i] - x, BLOCKS[i + 1] - z) < 3) return true; return false; };
// Cuánto aparece cada uno de esos seis tonos (los primeros de PAREDES) entre sí, en 351 fachadas anotadas en fotos de Mapillary.
const NEUTROS = [0.488, 0.204, 0.108, 0.055, 0.086, 0.059];
export const tonoNeutro = (u) => { let i = 0; while (i < 5 && u >= NEUTROS[i]) u -= NEUTROS[i++]; return i; };
const C = 16, celdas = new Map(), clave = (i, j) => i * 65536 + j;
for (let n = 0; n < VISTOS.length; n += 3) { const k = clave(Math.floor(VISTOS[n] / C), Math.floor(VISTOS[n + 1] / C)), l = celdas.get(k); if (l) l.push(n); else celdas.set(k, [n]); }
// Tono visto en foto del edificio con centro en (x, z), o −1. Las huellas del juego y las de la planilla son las mismas: calzan a menos de 3 m.
export function tonoVisto(x, z) {
  let t = -1, m = 3;
  for (let j = Math.floor((z - 3) / C); j <= Math.floor((z + 3) / C); j++) for (let i = Math.floor((x - 3) / C); i <= Math.floor((x + 3) / C); i++) for (const n of celdas.get(clave(i, j)) || []) { const d = Math.hypot(VISTOS[n] - x, VISTOS[n + 1] - z); if (d < m) { m = d; t = VISTOS[n + 2]; } }
  return t;
}
