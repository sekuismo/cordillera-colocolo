// Qué cambió en la huella de las 950 zonas, comparado con lo que declara data/campo/ (las casas que no se dibujan).
//   node tools/campo/huella.mjs . antes.json despues.json
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const [repo, fa, fb] = process.argv.slice(2), A = JSON.parse(fs.readFileSync(fa)), B = JSON.parse(fs.readFileSync(fb));
const q = {};
for (const k of JSON.parse(fs.readFileSync(path.join(repo, 'data/campo/index.json')))) q[k] = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data/campo', k + '.bin')))).q.length / 2;
const T = {}; let casas = 0, cierros = 0; const zonas = new Set(), raras = [];
for (const [k, z] of Object.entries(A.zonas)) {
  const w = B.zonas[k];
  for (const t of Object.keys(z.sha)) if (z.sha[t] !== w.sha[t]) { (T[t] ||= []).push(k); zonas.add(k); }
  casas += w.n.casa - z.n.casa; cierros += w.n.cierro - z.n.cierro;
  if (z.n.casa - w.n.casa !== (q[k] || 0)) raras.push(`${k}: casas ${z.n.casa - w.n.casa}, declaradas ${q[k] || 0}`);
  for (const t of Object.keys(z.n)) if (!['casa', 'cierro'].includes(t) && z.n[t] !== w.n[t]) raras.push(`${k} ${t}: ${z.n[t]} -> ${w.n[t]}`);
}
console.log('zonas que cambian:', zonas.size, 'de', Object.keys(A.zonas).length, '| por tipo:', Object.fromEntries(Object.entries(T).map(([t, l]) => [t, l.length])));
console.log('casas:', casas, '| cierros:', cierros, '| torres iguales:', JSON.stringify(A.ciudad) === JSON.stringify(B.ciudad), '| avisos nuevos:', B.avisos.filter((a) => !A.avisos.includes(a)));
console.log('fuera de lo declarado:', raras.length, raras.slice(0, 12));
