// Vuelca casas, cierros y árboles FINALES de las zonas donde hay ferias (mismo arnés de tools/huella), para que
// arma.mjs y revisa.mjs sepan qué hay en la calle. node tools/ferias/huella.mjs <carpeta> [procesos]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(aqui, '../..');
const [sal, procesos = '4', hijo] = process.argv.slice(2);
fs.mkdirSync(sal, { recursive: true });
if (hijo !== undefined) {
  const { montar } = await import('../huella/arnes.mjs'), J = await montar({ repo });
  for (const k of JSON.parse(fs.readFileSync(path.join(sal, `lista${hijo}.json`), 'utf8'))) {
    const z = await J.zona(k, { cierros: true, crudo: true });
    const pon = (n, a) => fs.writeFileSync(path.join(sal, `${k}.${n}.f64`), Buffer.from(a.buffer, a.byteOffset, a.byteLength));
    const p = z.plantas || {}, arb = [...(p.arbol || []), ...(p.alto || []), ...(p.palma || [])];
    pon('casas', z.datos); pon('cierros', z.rejas); pon('arboles', Float64Array.from(arb));
  }
  process.exit(0);
}
const M = JSON.parse(fs.readFileSync(path.join(repo, 'data/manifest.json'), 'utf8')), S = M.zones.size;
const F = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(aqui, 'ferias.json.gz')))).ferias.filter((f) => f.x >= 0);
const hay = new Set(fs.readdirSync(path.join(repo, 'data/zones/bin')).map((f) => f.slice(0, -4))), quiero = new Set();
for (const f of F) for (let i = Math.floor((f.x - 1400) / S); i <= Math.floor((f.x + 1400) / S); i++) for (let j = Math.floor((f.z - 1400) / S); j <= Math.floor((f.z + 1400) / S); j++) if (hay.has(i + '_' + j)) quiero.add(i + '_' + j);
const falta = [...quiero].filter((k) => !fs.existsSync(path.join(sal, k + '.arboles.f64'))), P = Math.min(+procesos, falta.length);
console.log(`zonas: ${quiero.size}, faltan ${falta.length}`);
await Promise.all(Array.from({ length: P }, (_, i) => {
  fs.writeFileSync(path.join(sal, `lista${i}.json`), JSON.stringify(falta.filter((_, n) => n % P === i)));
  return new Promise((ok) => spawn(process.execPath, ['--max-old-space-size=3500', fileURLToPath(import.meta.url), sal, procesos, String(i)], { stdio: ['ignore', 'ignore', 'inherit'] }).on('close', ok));
}));
console.log('quedan sin volcar:', falta.filter((k) => !fs.existsSync(path.join(sal, k + '.arboles.f64'))).length);
