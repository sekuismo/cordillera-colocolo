// Tiempo de armar una zona y memoria que queda, con y sin casas2, en Node.  node tools/casas2/mide.mjs
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { montar } from '../huella/arnes.mjs';

const repo = fileURLToPath(new URL('../..', import.meta.url)), ZONAS = ['4_10', '3_12', '5_14'];
if (process.argv[2] === 'hijo') {
  const J = await montar({ repo, busqueda: process.argv[3] }), P = J.props, t = {}, memoria = {};
  const celdas = (z) => { // lo que hace el juego al armar las celdas de casas (incluye _tipos)
    const t0 = performance.now(), [zi, zj] = z.split('_').map(Number), S = J.manifest.zones.size; let n = 0;
    for (const k of P.real[5].keys()) { const i = Math.floor(k / 65536 + 0.5), j = k - i * 65536; if (Math.hypot((i + 0.5) * 15 - (zi + 0.5) * S, (j + 0.5) * 15 - (zj + 0.5) * S) > 560) continue; const c = P._realCell(5, i, j); if (c.length) { P._tipos(c); n += c.length / 6; } }
    return [performance.now() - t0, n];
  };
  let tc = [], mem = 0; const suelta = P.dropZone.bind(P);
  P.dropZone = (k) => { tc.push(celdas(k)[0]); global.gc(); global.gc(); mem = process.memoryUsage().heapUsed; suelta(k); };
  for (const z of ZONAS) {
    const v = [], c = [];
    for (let i = 0; i < 7; i++) { tc = []; let t0 = performance.now(); await J.zona(z, { cierros: false }); v.push(performance.now() - t0 - tc[0]); c.push(tc[0]); if (i === 6) memoria[z] = mem; }
    const med = (l) => l.slice(2).sort((a, b) => a - b)[2];
    t[z] = { zona: med(v), celdas: med(c) };
  }
  console.log("@" + JSON.stringify({ t, memoria })); process.exit(0);
}
const corre = (q) => JSON.parse(spawnSync(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), 'hijo', q], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout.match(/^@(.*)$/m)[1]);
const a = corre('?casas2=0'), b = corre('');
for (const z of ZONAS) console.log(z, `zona ${a.t[z].zona.toFixed(0)} → ${b.t[z].zona.toFixed(0)} ms`, `celdas de casas ${a.t[z].celdas.toFixed(0)} → ${b.t[z].celdas.toFixed(0)} ms`, `total ${(a.t[z].zona + a.t[z].celdas).toFixed(0)} → ${(b.t[z].zona + b.t[z].celdas).toFixed(0)} (${(((b.t[z].zona + b.t[z].celdas) / (a.t[z].zona + a.t[z].celdas) - 1) * 100).toFixed(1)} %)`, `memoria ${(a.memoria[z] / 1e6).toFixed(0)} → ${(b.memoria[z] / 1e6).toFixed(0)} MB (${((b.memoria[z] / a.memoria[z] - 1) * 100).toFixed(1)} %)`);
