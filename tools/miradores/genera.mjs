// data/miradores.json: los miradores de OpenStreetMap (data/labels.json) que quedan en un cerro, con la vista hacia lo más
// bajo y las piezas que caben sin tocar nada.   node tools/miradores/genera.mjs
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { cargar, repo } from './obstaculos.mjs';

const { J, choca, aMano } = await cargar(), { hf } = J;
const src = (f) => import(pathToFileURL(path.join(repo, 'src', f)).href);
const { activa } = await src('miradores.js'), { plantas } = await src('miradores_formas.js');
const L = JSON.parse(fs.readFileSync(path.join(repo, 'data/labels.json'), 'utf8')), k = L.kinds.indexOf('mirador');
const todos = L.items.filter((i) => i[1] === k), m = [], cuenta = { osm: todos.length, mano: 0, plano: 0, sinPieza: 0, puestos: 0 }, fuera = {};
for (const [nombre, , x, z] of todos) {
  if (aMano(x, z)) { cuenta.mano++; continue; }
  const y = (px, pz) => hf.height(px, pz, true), y0 = y(x, z);
  let rumbo = 0, bajo = Infinity;
  for (let a = 0; a < 360; a += 15) { const s = Math.sin((a * Math.PI) / 180), c = -Math.cos((a * Math.PI) / 180), v = y(x + s * 40, z + c * 40) + y(x + s * 150, z + c * 150) + y(x + s * 400, z + c * 400); if (v < bajo) { bajo = v; rumbo = a; } }
  if (y0 - bajo / 3 < 12 && activa(hf, x, y0 + 2, z) < 0.5) { cuenta.plano++; continue; } // ni ladera ni cumbre
  // se prueba la vista más baja y, si ahí no cabe nada, los rumbos vecinos
  let bits = 0, usado = rumbo;
  for (const giro of [0, 30, -30, 60, -60]) {
    let b = 0;
    for (const [px, pz, ux, uz, l, w, pieza] of plantas([x, z, rumbo + giro, 63])) {
      if (Math.abs(y(px - ux * l, pz - uz * l) - y(px + ux * l, pz + uz * l)) > 0.55 || Math.abs(y(px, pz) - y0) > 1.6) { fuera.pendiente = (fuera.pendiente || 0) + 1; continue; }
      const q = await choca([px, pz, ux, uz, l + 0.1, w + 0.1]);
      if (q) { fuera[q] = (fuera[q] || 0) + 1; continue; }
      b |= pieza;
    }
    if (((b & 15) && !(bits & 15)) || (!bits && b)) { bits = b; usado = rumbo + giro; }
    if (bits & 15) break;
  }
  if (!bits) { cuenta.sinPieza++; console.log('sin lugar:', nombre, x, z); continue; }
  m.push([x, z, (usado + 360) % 360, bits]); cuenta.puestos++;
}
fs.writeFileSync(path.join(repo, 'data/miradores.json'), JSON.stringify({ fuente: '(c) OpenStreetMap contributors, ODbL 1.0 (posiciones)', m }));
console.log(cuenta, 'piezas descartadas:', fuera);
process.exit(0);
