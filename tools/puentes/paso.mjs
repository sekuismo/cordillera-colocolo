// El paso más largo del armado de infra (Infra._arma), en ms. Se toma la menor de 3 pasadas, cada una en un proceso nuevo.
//   node tools/puentes/paso.mjs
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { juego } from './juego.mjs';

const yo = fileURLToPath(import.meta.url);
if (!process.argv[2]) {
  const r = [0, 1, 2].map(() => JSON.parse(execFileSync(process.execPath, [yo, 'uno'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim().split('\n').pop()));
  r.sort((a, b) => a.peor - b.peor);
  console.log(JSON.stringify({ peor_ms: r[0].peor, las_tres: r.map((q) => q.peor), sobre_15: r[0].sobre, total_ms: r[0].total, donde: r[0].donde }));
} else {
  const { infra } = await juego(path.resolve(path.dirname(yo), '../..'));
  const pasos = []; let total = 0;
  for (const [k, f] of infra.features) { const it = infra._arma(k, f); for (let n = 0; ; n++) { const t = performance.now(), p = it.next(), d = performance.now() - t; total += d; pasos.push([d, k, n]); if (p.done) break; } }
  pasos.sort((a, b) => b[0] - a[0]);
  console.log(JSON.stringify({ peor: +pasos[0][0].toFixed(1), sobre: pasos.filter((p) => p[0] > 15).length, total: Math.round(total), donde: pasos.slice(0, 4).map((p) => `${p[0].toFixed(1)}@${p[1]}:${p[2]}`) }));
}
