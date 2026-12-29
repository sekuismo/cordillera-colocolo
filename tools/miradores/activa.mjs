// Dónde se prende la vista de mirador: en los 10 sitios de cerro y en una grilla de puntos de calle de Santiago.
//   node tools/miradores/activa.mjs
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { juego } from '../puentes/juego.mjs';

const repo = path.resolve(fileURLToPath(new URL('../..', import.meta.url)));
const J = await juego(repo), { hf, props } = J;
const { activa } = await import(new URL('../../src/miradores.js', import.meta.url).href);
const sitios = JSON.parse(fs.readFileSync(new URL('sitios.json', import.meta.url), 'utf8'));
for (const s of sitios) console.log(s.id, activa(hf, s.x, hf.height(s.x, s.z, true) + s.alto, s.z).toFixed(2));
let n = 0, on = 0, medio = 0;
for (let x = 3000; x < 28000; x += 250) for (let z = 30000; z < 62000; z += 250) {
  if (!props.streets.pisa(x, z, 25)) continue;
  const v = activa(hf, x, hf.height(x, z, true) + 3, z); n++; if (v > 0) on++; if (v > 0.5) medio++;
}
console.log(`calles: ${n} puntos, prendida en ${on} (${(100 * on / n).toFixed(1)} %), a más de la mitad en ${medio} (${(100 * medio / n).toFixed(1)} %)`);
