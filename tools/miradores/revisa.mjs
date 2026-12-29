// Revisa data/miradores.json contra todos los datos (choques), mide el armado en Node y la densidad del esmog.
//   node tools/miradores/revisa.mjs
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';
import { cargar, repo } from './obstaculos.mjs';

const { J, choca } = await cargar();
const src = (f) => import(pathToFileURL(path.join(repo, 'src', f)).href);
const { Miradores, esmog } = await src('miradores.js'), { plantas } = await src('miradores_formas.js');
const d = JSON.parse(fs.readFileSync(path.join(repo, 'data/miradores.json'), 'utf8'));
let piezas = 0, choques = 0, barandas = 0;
for (const m of d.m) {
  if (m[3] & 15) barandas++;
  for (const p of plantas(m)) { piezas++; const q = await choca(p.slice(0, 6)); if (q) { choques++; console.log('CHOCA', q, m); } }
}
console.log(`miradores ${d.m.length} (con baranda ${barandas}), piezas ${piezas}, choques ${choques}`);

const env = { uniforms: { uSmog: {}, uMirador: {} } };
const t0 = performance.now();
const M = new Miradores({ hf: J.hf, env, shadowTex: null, manifest: J.manifest, skyline: J.data.skyline });
const crear = performance.now() - t0, trozos = [];
while (M.pend) { const a = performance.now(); M._torres(a + 1.2); trozos.push(performance.now() - a); }
await new Promise((r) => setTimeout(r, 200));
const armados = [];
for (const m of d.m) { M.clave = null; let a = performance.now(); M._miradores(m[0], m[1]); armados.push(performance.now() - a); while (M.obra) { a = performance.now(); M._arma(a + 1); armados.push(performance.now() - a); } }
const p95 = (l) => [...l].sort((a, b) => a - b)[Math.floor(l.length * 0.95)];
console.log(`torres ${M.stats.torres} (triángulos ${M.stats.torres * 4}); crear ${crear.toFixed(1)} ms; llenado en ${trozos.length} cuadros, p95 ${p95(trozos).toFixed(2)} ms, máximo ${Math.max(...trozos).toFixed(2)} ms`);
console.log(`malla de miradores (por cuadro): p95 ${p95(armados).toFixed(2)} ms, máximo ${Math.max(...armados).toFixed(2)} ms`);
const b = fs.readFileSync(path.join(repo, 'data/miradores.json'));
console.log(`datos ${b.length} bytes (${zlib.gzipSync(b).length} comprimidos)`);
const de = (nombre, y, w, h, limpio) => console.log(nombre, esmog(y, w, h, limpio)[0].toExponential(2), 'borde', Math.round(esmog(y, w, h, limpio)[1]));
const inv = (y) => 0.5 - 0.5 * Math.cos(2 * Math.PI * (y - 0.08));
de('verano 16 h', 0.04, inv(0.04), 16, 0); de('invierno 9 h', 0.53, inv(0.53), 9, 0); de('invierno 9 h tras lluvia', 0.53, inv(0.53), 9, 1);
process.exit(0);
