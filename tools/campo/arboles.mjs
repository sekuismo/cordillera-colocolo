// Cuántos árboles y palmas de la huella se dejan de dibujar por quedar bajo algo de data/campo/ (se quitan al dibujar, como en paso.js).
//   node tools/campo/arboles.mjs .
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import zlib from 'node:zlib';
import { montar } from '../huella/arnes.mjs';
const repo = path.resolve(process.argv[2]), J = await montar({ repo }), C = await import(pathToFileURL(path.join(repo, 'src/campo.js')).href);
const hf = { height: () => 0 }, campo = Object.create(C.Campo.prototype);
Object.assign(campo, { hf, celdas: new Map(), choques: new Map(), formas: new Map(), fuera: new Set(), radMax: 0 });
const lista = JSON.parse(fs.readFileSync(path.join(repo, 'data/campo/index.json')));
for (const k of lista) campo._suma(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data/campo', k + '.bin')))), k);
J.props.dropZone = () => {};
let fuera = 0, total = 0, zonas = 0;
for (const k of lista) {
  if (!fs.existsSync(path.join(repo, 'data/zones/bin', k + '.bin'))) continue;
  await J.zona(k, {});
  let n = 0;
  for (const t of [3, 6, 9]) for (const [, v] of J.props.real[t]) for (let i = 0; i < v.length; i += 5) { total++; if (campo.tapaArbol(v[i], v[i + 1])) n++; }
  fuera += n; if (n) zonas++;
}
console.log(`árboles que no se dibujan: ${fuera} de ${total} en las zonas con datos (${zonas} zonas)`);
process.exit(0);
