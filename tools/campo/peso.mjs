// Cuántos vértices pediría campo.js parado en un punto, por clase y nivel.  node tools/campo/peso.mjs . x z [...]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';
const [repo0, ...xy] = process.argv.slice(2), repo = path.resolve(repo0);
registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: pathToFileURL(path.join(repo, 'vendor/three.module.min.js')).href, shortCircuit: true } : n(s, c)) });
globalThis.location = { search: '', href: 'http://localhost/' };
globalThis.fetch = async () => new Response(null, { status: 404 });
const F = await import(pathToFileURL(path.join(repo, 'src/campo_formas.js')).href), C = await import(pathToFileURL(path.join(repo, 'src/campo.js')).href);
const hf = { height: () => 0 }, R = { A: [160], M: [120, 650], P: [700], C: [65, 160, 340], S: [150, 650], F: [130, 800], N: [180, 1100], T: [220, 1800], B: [220, 1800], H: [300, 2500], O: [160, 1100], Y: [140, 420], W: [180, 1400], Z: [100, 260] };
const obj = [];
for (const k of JSON.parse(fs.readFileSync(path.join(repo, 'data/campo/index.json')))) { const [i, j] = k.split('_').map(Number); obj.push(...C.leerZona(JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data/campo', k + '.bin')))), i, j).obj); }
for (let p = 0; p < xy.length; p += 2) {
  const x = +xy[p], z = +xy[p + 1], T = {}; let total = 0;
  for (const o of obj) {
    let r = 0; for (const it of o.i || []) r = Math.max(r, Math.hypot((o.k === 'F' || o.k === 'N' ? it[0] : it[1]) - o.x, (o.k === 'F' || o.k === 'N' ? it[1] : it[2]) - o.z)); for (const a of [o.P, o.p, ...(o.s || [])]) for (let q = 0; a && q < a.length; q += 2) r = Math.max(r, Math.hypot(a[q] - o.x, a[q + 1] - o.z));
    const d = Math.max(0, Math.hypot(o.x - x, o.z - z) - r), n = R[o.k].findIndex((v) => d < v); if (n < 0) continue;
    const g = F.moldear(o, hf, null, n); let q; while (!(q = g.next()).done); const v = q.value.length / F.PASO_V;
    T[o.k + n] = (T[o.k + n] || 0) + v; total += v;
  }
  console.log(x, z, total, JSON.stringify(T));
}
