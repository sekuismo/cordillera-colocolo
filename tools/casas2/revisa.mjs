// Las piezas de cerca (aleros, cornisas, corredores y pilares) de TODAS las casas: ¿pisan calzada, vereda u otra casa?
//   node tools/casas2/revisa.mjs [--zonas 4_12,5_15]      (las chimeneas van sobre el techo de su casa: no salen de ella)
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { montar } from '../huella/arnes.mjs';

const repo = fileURLToPath(new URL('../..', import.meta.url)), yo = fileURLToPath(import.meta.url), r = process.argv.slice(2), op = (n) => { const i = r.indexOf('--' + n); return i < 0 ? null : r[i + 1]; };
if (op('hijo')) {
  const J = await montar({ repo }), imp = (f) => import(pathToFileURL(path.join(repo, 'src', f)).href);
  const C = await imp('casas_2.js'), { Veredas } = await imp('veredas.js');
  const indice = JSON.parse(fs.readFileSync(path.join(repo, 'data/veredas/indice.json'), 'utf8'));
  const V = new Veredas({ base: pathToFileURL(path.join(repo, 'data/veredas/')), indice, hf: J.hf, env: {}, shadowTex: null, manifest: J.manifest, alCargar: () => {} });
  const out = { casas: 0, conPiezas: 0, calzada: 0, vereda: 0, casa: 0, sinVeredas: 0, ejemplos: [] };
  let mapa = null; const suelta = J.props.dropZone.bind(J.props); J.props.dropZone = (k) => { mapa = new Map([...(J.props.casas2 || [])].map(([z, m]) => [z, new Map(m)])); suelta(k); };
  for (const k of JSON.parse(fs.readFileSync(op('hijo'), 'utf8'))) {
    const d = (await J.zona(k, { crudo: true })).datos, [zi, zj] = k.split('_').map(Number), S = J.manifest.zones.size, G = new Map(), casas = [], suyas = [], celdas = new Map(), grandes = [];
    V.zonas.clear(); for (let x = zi * S; x <= (zi + 1) * S; x += V.lado) for (let z = zj * S; z <= (zj + 1) * S; z += V.lado) V._pide(x, z);
    for (let v = 0; v < 2000 && V.faltan(zi * S, zj * S, S - 1); v++) await new Promise((ok) => setTimeout(ok, 5));
    if (V.faltan(zi * S, zj * S, S - 1)) out.sinVeredas++;
    for (let i = 0; i < d.length; i += 5) {
      const sc = d[i + 3]; if (sc >= 0) continue;
      const q = -sc, c = { x: d[i], z: d[i + 1], g: d[i + 2], L: Math.floor(q / 1000) / 10, W: (q % 1000) / 10, v: d[i + 4], cod: mapa.get(Math.floor(d[i] / S) * 1024 + Math.floor(d[i + 1] / S))?.get(C.clave(d[i], d[i + 1])) };
      if (c.cod) suyas.push(c);
      c.co = Math.cos(c.g); c.si = Math.sin(c.g); casas.push(c);
      const n5 = Math.floor(c.x / 15) * 65536 + Math.floor(c.z / 15); if (!celdas.has(n5)) celdas.set(n5, []); celdas.get(n5).push(c.x, c.z, c.g, sc, c.v);
      if (Math.max(c.L, c.W) > 60) grandes.push(c.x, c.z, c.g, sc, c.v);
      const R = Math.hypot(c.L, c.W) / 2; for (let a = Math.floor((c.x - R) / 16); a <= Math.floor((c.x + R) / 16); a++) for (let b = Math.floor((c.z - R) / 16); b <= Math.floor((c.z + R) / 16); b++) { const n = a * 1e6 + b; if (!G.has(n)) G.set(n, []); G.get(n).push(c); }
    }
    for (const c of suyas) c.cod = C.completa(c.cod, c.x, c.z, c.g, -(Math.round(c.L * 10) * 1000 + Math.round(c.W * 10)), J.props.streets, celdas, 15, V, [grandes]); // como props.js al armar la celda
    for (const c of casas) {
      if (!c.cod || c.v >= 3) continue; out.casas++;
      const pts = C.huellaPiezas(c.cod, c.L, c.W, 0.25); if (!pts.length) continue; out.conPiezas++;
      let mal = null;
      for (const [px, pz] of pts) {
        const x = c.x + c.co * px + c.si * pz, z = c.z - c.si * px + c.co * pz;
        if (J.props.streets.pisa(x, z, 0)) mal = 'calzada'; else if (V.en(x, z)) mal = 'vereda';
        else for (const o of G.get(Math.floor(x / 16) * 1e6 + Math.floor(z / 16)) || []) { if (o === c) continue; const dx = x - o.x, dz = z - o.z; if (Math.abs(o.co * dx - o.si * dz) < o.L / 2 - 0.05 && Math.abs(o.si * dx + o.co * dz) < o.W / 2 - 0.05) { mal = 'casa'; break; } }
        if (mal) break;
      }
      if (mal) { out[mal]++; if (out.ejemplos.length < 4) out.ejemplos.push([mal, Math.round(c.x), Math.round(c.z)]); }
    }
  }
  fs.writeFileSync(op('salida'), JSON.stringify(out)); process.exit(0);
}
const dir = path.join(repo, 'data/zones/bin'), quiero = op('zonas'), todas = fs.readdirSync(dir).filter((f) => f.endsWith('.bin')).map((f) => [f.slice(0, -4), fs.statSync(path.join(dir, f)).size]).filter(([k]) => !quiero || quiero.split(',').includes(k)).sort((a, b) => b[1] - a[1]);
const P = Math.min(4, todas.length), lotes = Array.from({ length: P }, () => []); todas.forEach(([k], i) => lotes[i % P].push(k));
const tmp = fs.mkdtempSync(path.join((await import('node:os')).tmpdir(), 'casas2-'));
const partes = await Promise.all(lotes.map((l, i) => new Promise((ok, mal) => {
  const lista = path.join(tmp, 'l' + i), parte = path.join(tmp, 'p' + i); fs.writeFileSync(lista, JSON.stringify(l));
  const h = spawn(process.execPath, ['--max-old-space-size=4000', yo, '--hijo', lista, '--salida', parte], { stdio: ['ignore', 'ignore', 'inherit'] });
  h.on('close', (c) => (c ? mal(new Error('proceso ' + i)) : ok(JSON.parse(fs.readFileSync(parte, 'utf8')))));
})));
fs.rmSync(tmp, { recursive: true, force: true });
const res = {}; for (const p of partes) for (const [k, v] of Object.entries(p)) res[k] = Array.isArray(v) ? [...(res[k] || []), ...v].slice(0, 9) : (res[k] || 0) + v;
console.log(JSON.stringify(res));
