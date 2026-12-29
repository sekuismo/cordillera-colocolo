// Lo que ya hay en el juego junto a cada estacionamiento: casas, edificios, rejas, árboles, calles, pasillos, canchas, portones.
// Arma las zonas con el código real (tools/huella/arnes.mjs) y guarda solo lo que cae cerca de algún lote.
//   node obstaculos.mjs <repo> <lotes.json> <salida.json> [--parte i/n]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

const [repo, fLotes, salida, , parte = '0/1'] = process.argv.slice(2);
const [pi, pn] = parte.split('/').map(Number);
const { montar } = await import(pathToFileURL(path.join(repo, 'tools/huella/arnes.mjs')).href);
const { cajas, zonas } = JSON.parse(fs.readFileSync(fLotes, 'utf8'));
const G = 32, cerca = new Set();
for (const [x0, z0, x1, z1] of cajas) for (let i = Math.floor((x0 - 24) / G); i <= Math.floor((x1 + 24) / G); i++) for (let j = Math.floor((z0 - 24) / G); j <= Math.floor((z1 + 24) / G); j++) cerca.add(i + ',' + j);
const esta = (x, z) => cerca.has(Math.floor(x / G) + ',' + Math.floor(z / G));
const r2 = (v) => Math.round(v * 100) / 100;

const J = await montar({ repo });
const rects = [], segs = [], circs = [];
const caja = (x, z, a, hl, hw) => rects.push([r2(x), r2(z), r2(Math.cos(a) * 1000) / 1000, r2(Math.sin(a) * 1000) / 1000, r2(hl), r2(hw)]);
const suelta = J.props.dropZone.bind(J.props);
J.props.dropZone = (key, ...resto) => {
  const real = J.props.real;
  for (const [, l] of real[5]) for (let k = 0; k < l.length; k += 5) {
    if (!esta(l[k], l[k + 1])) continue;
    const q = -l[k + 3], L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1, rot = l[k + 2] % (2 * Math.PI);
    caja(l[k], l[k + 1], -rot, L / 2, W / 2); // eje largo: (cos rot, −sin rot)
  }
  for (const [t, radio] of [[3, 0.35], [6, 0.5], [9, 0.45]]) for (const [, l] of real[t]) for (let k = 0; k < l.length; k += 5) if (esta(l[k], l[k + 1])) circs.push([r2(l[k]), r2(l[k + 1]), radio, 'arbol']);
  for (const [, l] of real[8]) for (let k = 0; k < l.length; k += 5) {
    if (!esta(l[k], l[k + 1])) continue;
    const g = l[k + 2] % (2 * Math.PI), h = l[k + 3] / 2, ux = Math.cos(g), uz = -Math.sin(g);
    segs.push([r2(l[k] - ux * h), r2(l[k + 1] - uz * h), r2(l[k] + ux * h), r2(l[k + 1] + uz * h), 0.15, 'cierro']);
  }
  return suelta(key, ...resto);
};
for (let n = pi; n < zonas.length; n += pn) await J.zona(zonas[n], { cierros: true });
const bloques = new Set([...(J.city.solidos.b || []), ...((J.conjuntos && J.conjuntos.bloques) || [])]);
for (const b of bloques) {
  if (!b.nt || !esta(b.x, b.z)) continue;
  const t0 = b.T[0][0], t1 = b.T[b.T.length - 1][0], c = (t0 + t1) / 2;
  rects.push([r2(b.x + b.nt[0] * c), r2(b.z + b.nt[1] * c), b.nt[0], b.nt[1], r2((t1 - t0) / 2), r2(b.S)]);
}
const conj = ((J.conjuntos && J.conjuntos.ed) || []).map((e) => [r2(e.x), r2(e.z)]);
fs.writeFileSync(salida, zlib.gzipSync(JSON.stringify({ rects, segs, circs, conj, urbano: (J.data.urban || []).map((u) => u.rect) })));
process.exit(0);
