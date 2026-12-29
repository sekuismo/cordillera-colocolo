// Vuelca, por zona, lo que el juego pone en el suelo (casas, cierros, árboles y bloques con cuerpo) para que arma.mjs y
// revisa.mjs puedan mirarlo sin navegador. Usa el arnés de tools/huella (los módulos reales del juego).
//   node tools/carteles/mundo.mjs <carpeta> [--procesos 3]
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const BASE = process.env.JUEGO ? path.resolve(process.env.JUEGO) : RAIZ, CAPA = BASE === RAIZ ? null : RAIZ;
const [destino, ...r] = process.argv.slice(2), op = (n, d = null) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
fs.mkdirSync(destino, { recursive: true });
const rect = (b) => [b.x, b.z, b.nt[0], b.nt[1], b.T[0][0], b.T[b.T.length - 1][0], b.S]; // bloque con cuerpo (torres y villas)

if (op('hijo')) {
  const { montar } = await import(pathToFileURL(path.join(BASE, 'tools/huella/arnes.mjs')).href), J = await montar({ repo: BASE, capa: CAPA });
  let bloques = [];
  if (J.conjuntos) { const f = J.conjuntos.zonaFuera.bind(J.conjuntos); J.conjuntos.zonaFuera = (k) => { bloques = J.conjuntos.bloques.map(rect); f(k); }; }
  for (const k of JSON.parse(fs.readFileSync(op('hijo'), 'utf8'))) {
    bloques = [];
    const z = await J.zona(k, { cierros: true, crudo: true });
    const arboles = ['arbol', 'alto', 'palma'].flatMap((n) => Array.from(z.plantas?.[n] || []));
    const guarda = (n, a) => { const f = Float64Array.from(a); fs.writeFileSync(path.join(destino, k + '.' + n), zlib.gzipSync(Buffer.from(f.buffer), { level: 1 })); };
    guarda('casas', z.datos); guarda('cierros', z.rejas); guarda('arboles', arboles); guarda('bloques', bloques.flat());
  }
  fs.writeFileSync(path.join(destino, '_ciudad.json'), JSON.stringify(J.city.solidos.b.map(rect)));
  process.exit(0);
}
const t0 = performance.now(), dir = path.join(BASE, 'data/zones/bin'), P = Math.min(4, +op('procesos', 3));
const lotes = Array.from({ length: P }, () => ({ n: 0, k: [] }));
for (const [k, n] of fs.readdirSync(dir).filter((f) => f.endsWith('.bin')).map((f) => [f.slice(0, -4), fs.statSync(path.join(dir, f)).size]).sort((a, b) => b[1] - a[1])) { const l = lotes.reduce((a, b) => (b.n < a.n ? b : a)); l.k.push(k); l.n += n; }
await Promise.all(lotes.map((l, i) => new Promise((ok, mal) => {
  const lista = path.join(destino, `_lista${i}.json`); fs.writeFileSync(lista, JSON.stringify(l.k));
  const h = spawn(process.execPath, ['--max-old-space-size=4000', fileURLToPath(import.meta.url), destino, '--hijo', lista], { stdio: ['ignore', 'ignore', 'inherit'] });
  h.on('close', (c) => (c ? mal(new Error('el proceso ' + i + ' salió con ' + c)) : ok()));
})));
console.log('mundo volcado en', ((performance.now() - t0) / 1000).toFixed(1), 's');
