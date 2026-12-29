// Carga común de las herramientas de suelo: el juego montado en Node (arnés de la huella) y la comuna aproximada.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const desde = (f) => pathToFileURL(path.join(REPO, f)).href;

// Comuna APROXIMADA: la de la feria libre más cercana (Catastro de Sercotec), más unos puntos a mano donde casi no hay ferias.
export function comunas() {
  const F = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(REPO, 'tools/ferias/ferias.json.gz')))).ferias.map((f) => [f.x, f.z, f.comuna]);
  F.push([19800, 37000, 'Vitacura'], [22500, 38500, 'Las Condes'], [24000, 39500, 'Las Condes'], [27000, 33500, 'Lo Barnechea'], [17500, 42800, 'Providencia'], [18800, 42500, 'Providencia'], [13800, 43500, 'Santiago'], [18500, 62800, 'Bajos de Mena'], [17800, 63300, 'Bajos de Mena'], [19000, 62200, 'Bajos de Mena']);
  return (x, z) => { let m = 1e12, c = '?'; for (const [a, b, n] of F) { const d = (a - x) ** 2 + (b - z) ** 2; if (d < m) { m = d; c = n; } } return m < 6000 ** 2 ? c : 'otra'; };
}
