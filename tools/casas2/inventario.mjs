// Cuántas casas usa cada tipo por comuna y cuántas veces se repite la misma casa más de 3 veces seguidas a lo largo de una calle.
//   node tools/casas2/inventario.mjs salida.json [--antes]     (--antes: con ?casas2=0)  [--zonas 4_12,5_15]
// "Misma casa": mismo tipo, color, variante y pisos. No cuentan los tramos de huellas iguales ±10 % (villas de casas iguales).
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { montar } from '../huella/arnes.mjs';

const repo = fileURLToPath(new URL('../..', import.meta.url)), yo = fileURLToPath(import.meta.url);
const [salida, ...r] = process.argv.slice(2), op = (n) => { const i = r.indexOf('--' + n); return i < 0 ? null : r[i + 1]; }, antes = r.includes('--antes');

// Lo que se veía antes: el tipo de casas_tipos.js (0: fachada genérica) y los tramos de color del sombreador.
const CORTES = { 0: null, 1: [0.2, 0.38, 0.54, 0.72, 0.86], 2: [0.24, 0.44, 0.6, 0.74, 0.88], 3: [0.35, 0.55, 0.7, 0.85], 4: [0.45, 0.7, 0.82, 0.92], 5: [0.35, 0.6, 0.8], 6: [0.25, 0.45, 0.62, 0.78] };
const fr = (v) => v - Math.floor(v), tramo = (l, s) => l.findIndex((c) => s < c) + 1 || l.length + 1;
function firmaAntes(giro, v) {
  const T = Math.floor(Math.max(0, 0.02 - giro / (2 * Math.PI))), kc = T >= 2000 ? Math.floor(T / 200) - 10 : -1, w = fr(v);
  const tipo = kc < 0 ? 0 : kc > 18.5 ? -1 : kc > 14.5 ? (v >= 2 ? 3 : 5) : kc > 13.5 ? 5 : kc > 12.5 ? 1 : kc > 11.5 ? 2 : (kc % 6) + 1;
  const color = tipo > 0 ? tramo(CORTES[tipo], fr(w * 17.31)) : Math.floor(w * 16);
  return { tipo, firma: `${tipo}|${color}|${Math.max(1, Math.floor(v))}|${tipo > 0 ? +(fr(w * 29.77) < 0.6) : tramo([0.45, 0.7, 0.88], w)}` };
}

if (r.includes('--hijo')) {
  const J = await montar({ repo, busqueda: antes ? '?casas2=0' : '' }), C = await import(pathToFileURL(path.join(repo, 'src/casas_2.js')).href), { CASAS2 } = await import(pathToFileURL(path.join(repo, 'src/casas_fichas.js')).href);
  const out = { comunas: {}, casas: 0, tramos: 0, tramosIgual: 0, ejemplos: [], enVilla: 0, sinCalle: 0 };
  let mapa = null; const suelta = J.props.dropZone.bind(J.props); J.props.dropZone = (k) => { mapa = new Map([...(J.props.casas2 || [])].map(([z, m]) => [z, new Map(m)])); suelta(k); };
  for (const k of JSON.parse(fs.readFileSync(op('hijo'), 'utf8'))) {
    const z = await J.zona(k, { crudo: true }); const d = z.datos, S = J.props.streets, calles = new Map();
    for (let i = 0; i < d.length; i += 5) {
      const x = d[i], zz = d[i + 1], giro = d[i + 2], sc = d[i + 3], v = d[i + 4]; if (sc >= 0 || v >= 3) continue;
      const q = -sc, L = Math.floor(q / 1000) / 10, W = (q % 1000) / 10;
      let f = firmaAntes(giro, v);
      const cod = mapa?.get(Math.floor(x / J.manifest.zones.size) * 1024 + Math.floor(zz / J.manifest.zones.size))?.get(C.clave(x, zz));
      if (cod) { const p = C.partes(cod); f = { tipo: CASAS2[p.ficha].id, firma: `${p.ficha}|${p.color}|${p.dueno}|${Math.max(1, Math.floor(v))}` }; }
      const com = C.comuna(x, zz) || '(fuera)', t = (out.comunas[com] ||= {}); t[f.tipo] = (t[f.tipo] || 0) + 1; out.casas++;
      const n = S?.nearest(x, zz, 40); if (!n) { out.sinCalle++; continue; }
      let a = Math.atan2(n.tz, n.tx); if (a < 0) a += Math.PI; if (a >= Math.PI - 0.07) a -= Math.PI;
      const co = Math.cos(a), si = Math.sin(a), lado = -si * n.px + co * n.pz > 0 ? 1 : 0, linea = `${Math.round(a / 0.14)}|${Math.round((-si * (x - n.px) + co * (zz - n.pz)) / 8)}|${lado}`;
      let l = calles.get(linea); if (!l) calles.set(linea, (l = [])); l.push({ u: co * x + si * zz, x, z: zz, L, W, f: f.firma, c2: !!cod });
    }
    for (const l of calles.values()) {
      l.sort((a, b) => a.u - b.u);
      for (let i = 0, j; i < l.length; i = j) {
        for (j = i + 1; j < l.length && l[j].f === l[i].f && l[j].u - l[j - 1].u <= 14; j++);
        if (j - i < 4) continue;
        const t = l.slice(i, j), igual = t.every((c) => Math.abs(c.L - t[0].L) <= 0.1 * t[0].L && Math.abs(c.W - t[0].W) <= 0.1 * t[0].W);
        if (igual) out.enVilla++; else { out.tramos++; if (/^-?\d\|\d+\|\d\|/.test(t[0].f) && t[0].f.split('|').length === 4 && !t[0].c2) out.tramosIgual++; if (out.ejemplos.length < 8) out.ejemplos.push([Math.round(t[0].x), Math.round(t[0].z), t.length, t[0].f]); }
      }
    }
  }
  fs.writeFileSync(salida, JSON.stringify(out)); process.exit(0);
}
const dir = path.join(repo, 'data/zones/bin'), quiero = op('zonas'), todas = fs.readdirSync(dir).filter((f) => f.endsWith('.bin')).map((f) => [f.slice(0, -4), fs.statSync(path.join(dir, f)).size]).filter(([k]) => !quiero || quiero.split(',').includes(k)).sort((a, b) => b[1] - a[1]);
const P = Math.min(4, todas.length), lotes = Array.from({ length: P }, () => []); todas.forEach(([k], i) => lotes[i % P].push(k));
const partes = await Promise.all(lotes.map((l, i) => new Promise((ok, mal) => {
  const lista = `${salida}.lista${i}`, parte = `${salida}.parte${i}`; fs.writeFileSync(lista, JSON.stringify(l));
  const h = spawn(process.execPath, ['--max-old-space-size=4000', yo, parte, ...(antes ? ['--antes'] : []), '--hijo', lista], { stdio: ['ignore', 'ignore', 'inherit'] });
  h.on('close', (c) => { if (c) return mal(new Error('proceso ' + i)); ok(JSON.parse(fs.readFileSync(parte, 'utf8'))); fs.rmSync(lista); fs.rmSync(parte); });
})));
const res = { comunas: {}, casas: 0, tramos: 0, tramosIgual: 0, enVilla: 0, sinCalle: 0, ejemplos: [] };
for (const p of partes) {
  for (const k of ['casas', 'tramos', 'tramosIgual', 'enVilla', 'sinCalle']) res[k] += p[k]; res.ejemplos.push(...p.ejemplos);
  for (const [c, t] of Object.entries(p.comunas)) for (const [k, n] of Object.entries(t)) { const o = (res.comunas[c] ||= {}); o[k] = (o[k] || 0) + n; }
}
fs.writeFileSync(salida, JSON.stringify(res, null, 1));
const tipos = {}; for (const t of Object.values(res.comunas)) for (const [k, n] of Object.entries(t)) tipos[k] = (tipos[k] || 0) + n;
console.log(JSON.stringify({ casas: res.casas, tramosRepetidos: res.tramos, enCasasQueNoCambian: res.tramosIgual, tramosDeVilla: res.enVilla, sinCalle: res.sinCalle, tipos, ejemplos: res.ejemplos.slice(0, 6) }));
