// Puntaje de parecido:  node tools/parecido/puntaje.mjs carpeta [--antes resultados.json] [--lugares lugares.json]
// carpeta: lo que dejó vista.mjs. Escribe carpeta/resultados.json y carpeta/lamina.jpg con los 10 peores lugares (y, con --antes, los 10 que más cambiaron).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { CLASES, NX, NY, deTexto, puntaje } from './comun.mjs';

const carpeta = process.argv[2], op = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
if (!carpeta) { console.error('uso: node tools/parecido/puntaje.mjs carpeta [--antes resultados.json]'); process.exit(2); }
const lugares = JSON.parse(fs.readFileSync(op('lugares', path.join(import.meta.dirname, 'lugares.json')), 'utf8')), antes = op('antes') ? new Map(JSON.parse(fs.readFileSync(op('antes'), 'utf8')).lugares.map((l) => [l.id, l])) : null;
const L = [], sin = [];
for (const l of lugares) {
  const f = path.join(carpeta, l.id + '.json'); if (!fs.existsSync(f)) { sin.push(l.id); continue; }
  const v = JSON.parse(fs.readFileSync(f, 'utf8')), p = puntaje(deTexto(l.foto), v.celdas); if (!p || !v.armado) { sin.push(l.id); continue; }
  L.push({ id: l.id, comuna: l.comuna, x: l.x, z: l.z, rumbo: l.rumbo, fecha: l.fecha, autor: l.autor, ...p, cambio: antes?.has(l.id) ? p.total - antes.get(l.id).total : null });
}
if (!L.length) { console.error('ningún lugar comparado'); process.exit(1); }
const prom = (A, f) => A.reduce((s, a) => s + f(a), 0) / A.length, r1 = (v) => Math.round(v * 10) / 10;
const comunas = Object.entries(Object.groupBy(L, (l) => l.comuna)).map(([comuna, A]) => ({ comuna, lugares: A.length, total: r1(prom(A, (a) => a.total)) })).sort((a, b) => a.total - b.total);
const clases = CLASES.map((clase, i) => ({ clase, foto: r1(100 * prom(L, (l) => l.foto[i])), juego: r1(100 * prom(L, (l) => l.juego[i])) }));
const res = { total: r1(prom(L, (l) => l.total)), comparados: L.length, sinComparar: sin, clases, comunas, lugares: L.sort((a, b) => a.total - b.total) };
fs.writeFileSync(path.join(carpeta, 'resultados.json'), JSON.stringify(res));
console.log(`Parecido: ${res.total} de 100 en ${L.length} lugares${sin.length ? ` (${sin.length} sin comparar)` : ''}`);
console.table(clases); console.table(comunas);
const movidos = antes ? L.filter((l) => l.cambio !== null) : [];
if (movidos.length) console.log(`Cambio promedio: ${r1(prom(movidos, (l) => l.cambio))} en ${movidos.length} lugares`);

const COLOR = ['#8fc1ff', '#c8503c', '#f0c828', '#289632', '#5a5a64', '#beaac8', '#966e46'], porId = new Map(lugares.map((l) => [l.id, l]));
const mapa = (c) => { const F = []; for (let j = 0; j < NY; j++) for (let i = 0; i < NX;) { const v = c[j * NX + i]; let n = 1; while (i + n < NX && c[j * NX + i + n] === v) n++; F.push(`<rect x="${i}" y="${j}" width="${n}" height="1.02" fill="${COLOR[v] || '#111'}"/>`); i += n; } return `<svg viewBox="0 0 ${NX} ${NY}" shape-rendering="crispEdges">${F.join('')}</svg>`; };
const escapa = (t) => String(t).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const ficha = (l) => { // las tres clases que más se alejan de la foto
  const peor = CLASES.map((n, i) => [n, 100 * (l.juego[i] - l.foto[i])]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1])).filter(([, d]) => Math.abs(d) >= 1).slice(0, 3).map(([n, d]) => `${d > 0 ? 'sobra' : 'falta'} ${n} (${Math.abs(d).toFixed(0)})`).join(', ') || 'cantidades parecidas';
  return `<div class="f"><p><b>${escapa(l.comuna)}</b> · ${l.total.toFixed(0)} de 100${l.cambio !== null ? ` (${l.cambio > 0 ? '+' : ''}${l.cambio.toFixed(1)})` : ''} · ${peor}<br><small>foto ${l.id}, ${escapa(l.autor)}, ${l.fecha}, CC BY-SA</small></p><div class="t">${mapa(deTexto(porId.get(l.id).foto))}${mapa(JSON.parse(fs.readFileSync(path.join(carpeta, l.id + '.json'), 'utf8')).celdas)}<img src="data:image/jpeg;base64,${fs.readFileSync(path.join(carpeta, l.id + '.jpg')).toString('base64')}"></div></div>`;
};
const grupo = (t, A) => (A.length ? `<h2>${t}</h2><div class="g">${A.map(ficha).join('')}</div>` : '');
const html = `<!doctype html><meta charset="utf8"><style>body{font:15px sans-serif;margin:16px;width:1500px;background:#fff;color:#111}h1,h2{margin:8px 0}.g{display:grid;grid-template-columns:1fr 1fr;gap:12px}.f{border:1px solid #ccc;padding:8px}.f p{margin:0 0 6px}.t{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px}svg,img{width:100%;display:block}.k span{display:inline-block;margin-right:14px}.k i{display:inline-block;width:12px;height:12px;margin-right:4px}</style>
<h1>Parecido con las fotos: ${res.total} de 100 en ${L.length} lugares</h1><p>Cada fila: foto clasificada, juego clasificado y vista del juego.</p><p class="k">${CLASES.map((c, i) => `<span><i style="background:${COLOR[i]}"></i>${c}</span>`).join('')}<span><i style="background:#111"></i>no se compara</span></p>
${grupo('Los 10 lugares menos parecidos', L.slice(0, 10))}${grupo('Los 10 que más cambiaron', movidos.filter((l) => Math.abs(l.cambio) >= 0.5).sort((a, b) => Math.abs(b.cambio) - Math.abs(a.cambio)).slice(0, 10))}`;
const req = createRequire(import.meta.url), { chromium } = (() => { try { return req('playwright'); } catch { return req('@playwright/test'); } })();
const nav = await chromium.launch(), pag = await nav.newPage({ viewport: { width: 1532, height: 900 }, deviceScaleFactor: 1 });
await pag.setContent(html); await pag.screenshot({ path: path.join(carpeta, 'lamina.jpg'), fullPage: true, type: 'jpeg', quality: 85 }); await nav.close();
