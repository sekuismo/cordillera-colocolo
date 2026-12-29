// Huella dorada: arma TODAS las zonas con el código y los datos reales y guarda, por zona, conteos y hash de lo que se dibuja.
//   node dorada.mjs <repo> <salida.json> [--capa carpeta] [--busqueda '?rieles=0'] [--zonas 4_12,5_15] [--procesos 4] [--datos carpeta] [--sin-cierros]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const [repo, salida, ...r] = process.argv.slice(2), op = (n, d = null) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const capa = op('capa'), busqueda = op('busqueda', ''), datos = op('datos'), cierros = !r.includes('--sin-cierros'), hijo = op('hijo');
if (hijo) {
  const { montar } = await import('./arnes.mjs'), t0 = performance.now(), J = await montar({ repo, capa, busqueda }), out = {};
  const VU = 2 * Math.PI; let giro = 0, sx = 0; const grupos = {};
  for (const k of JSON.parse(fs.readFileSync(hijo, 'utf8'))) {
    const z = await J.zona(k, { cierros, crudo: true });
    for (let i = 0; i < z.datos.length; i += 5) { const g = -z.datos[i + 2] / VU; if (g > giro) giro = g; const G = Math.floor(g / 200); grupos[G] = (grupos[G] || 0) + 1; if (-z.datos[i + 3] > sx) sx = -z.datos[i + 3]; }
    if (datos) { fs.mkdirSync(datos, { recursive: true }); fs.writeFileSync(path.join(datos, k + '.casas.f64'), Buffer.from(z.datos.buffer, z.datos.byteOffset, z.datos.byteLength)); fs.writeFileSync(path.join(datos, k + '.cierros.f64'), Buffer.from(z.rejas.buffer, z.rejas.byteOffset, z.rejas.byteLength)); fs.writeFileSync(path.join(datos, k + '.arboles.f64'), Buffer.from(Float64Array.from(['arbol', 'alto', 'palma'].flatMap((n) => Array.from(z.plantas?.[n] || []))).buffer)); }
    delete z.datos; delete z.rejas; delete z.lotes; delete z.plantas; out[k] = z;
  }
  fs.writeFileSync(salida, JSON.stringify({ ciudad: J.ciudad, out, giro, sx, grupos, avisos: J.avisos, seg: (performance.now() - t0) / 1000, mem: process.memoryUsage().rss }));
  process.exit(0);
}
const t0 = performance.now(), M = JSON.parse(fs.readFileSync(path.join(repo, 'data/manifest.json'), 'utf8'));
const dir = path.join(repo, 'data/zones/bin'), quiero = op('zonas'), todas = fs.readdirSync(dir).filter((f) => f.endsWith('.bin')).map((f) => [f.slice(0, -4), fs.statSync(path.join(dir, f)).size]).filter(([k]) => !quiero || quiero.split(',').includes(k)).sort((a, b) => b[1] - a[1]);
// Equipo compartido: nunca más de 4 procesos (unos 0,65 a 1,2 GB cada uno) y solo con más de 4 GB libres.
for (let v = 0; os.freemem() < 4e9; v++) { if (v === 60) { console.error('no hay 4 GB de RAM libres: no se midió'); process.exit(2); } await new Promise((ok) => setTimeout(ok, 5000)); }
const P = Math.min(+op('procesos', 4), 4, todas.length), lotes = Array.from({ length: P }, () => ({ n: 0, k: [] }));
for (const [k, n] of todas) { const l = lotes.reduce((a, b) => (b.n < a.n ? b : a)); l.k.push(k); l.n += n; }
const partes = await Promise.all(lotes.map((l, i) => new Promise((ok) => {
  const lista = salida + '.lista' + i, parte = salida + '.parte' + i; fs.writeFileSync(lista, JSON.stringify(l.k)); let err = '';
  const h = spawn(process.execPath, ['--max-old-space-size=4000', fileURLToPath(import.meta.url), repo, parte, '--hijo', lista, ...(capa ? ['--capa', capa] : []), ...(busqueda ? ['--busqueda', busqueda] : []), ...(datos ? ['--datos', datos] : []), ...(cierros ? [] : ['--sin-cierros'])]);
  h.stderr.on('data', (d) => { err += d; }); h.stdout.resume();
  h.on('close', (c) => { let j = null; try { j = JSON.parse(fs.readFileSync(parte, 'utf8')); } catch { /* murió */ } for (const f of [lista, parte]) fs.rmSync(f, { force: true }); ok({ c, err, j, k: l.k }); });
})));
const res = { zonas: {}, avisos: [], giroMax: 0, sxMax: 0, grupos: {}, muertas: [], memMax: 0 };
for (const p of partes) {
  if (!p.j) { if (!/^\w*Error: /m.test(p.err) || /heap out of memory|allocation failed/i.test(p.err)) { (res.sin_medir ||= []).push(...p.k); continue; }
    res.muertas.push(...p.k); res.avisos.push('NO ARRANCA: ' + (p.err.match(/^\w*Error: .*$/m) || [p.err.slice(0, 300)])[0]); continue; }
  Object.assign(res.zonas, p.j.out); res.ciudad = p.j.ciudad; res.avisos.push(...p.j.avisos); res.giroMax = Math.max(res.giroMax, p.j.giro); res.sxMax = Math.max(res.sxMax, p.j.sx); res.memMax = Math.max(res.memMax, p.j.mem);
  for (const [g, n] of Object.entries(p.j.grupos)) res.grupos[g] = (res.grupos[g] || 0) + n;
}
res.avisos = [...new Set(res.avisos)]; res.seg = (performance.now() - t0) / 1000;
fs.writeFileSync(salida, JSON.stringify(res));
const Z = Object.values(res.zonas), s = (f) => Z.reduce((a, z) => a + f(z), 0);
console.log(JSON.stringify({ zonas: Z.length, muertas: res.muertas.length, sin_medir: (res.sin_medir || []).length, huellas: s((z) => z.bruto || 0), casas: s((z) => z.casas), conjunto: s((z) => z.n.conjunto), ciudad: res.ciudad, arboles: s((z) => z.n.arbol + z.n.alto + z.n.palma), cierros: s((z) => z.n.cierro), vacias: Z.filter((z) => z.bruto && !z.casas).map((z) => z.key).slice(0, 12), errores: Z.filter((z) => z.error).length, giroMax: res.giroMax, sxMax: res.sxMax, grupos: Object.keys(res.grupos).length, avisos: res.avisos.slice(0, 6), seg: +res.seg.toFixed(1), memMB: Math.round(res.memMax / 1e6) }, null, 1));
