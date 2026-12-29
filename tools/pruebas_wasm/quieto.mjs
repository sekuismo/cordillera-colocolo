// Lo dibujado al quedarse quieto: aparece en un lugar en Chromium sin tarjeta, espera a que deje de cambiar y saca la huella
// de postes, cables, halos y defensas (roadside), de lo que props.js tiene dibujado (instancias ordenadas) y de los autos
// estacionados. Correr con dos repos y comparar: node quieto.mjs <repo> <lugar>
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const LUGARES = { centro: [-70.6506, -33.4378], maipu: [-70.7580, -33.5110], puentealto: [-70.5756, -33.6117], sanbernardo: [-70.7000, -33.5923] };
const [repo, cual] = process.argv.slice(2), raiz = path.resolve(repo);
const TIPOS = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.webp': 'image/webp' };
const srv = http.createServer((q, s) => { const f = path.join(raiz, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TIPOS[path.extname(f)] || 'application/octet-stream' }); s.end(d); }); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await b.newPage({ viewport: { width: 800, height: 450 } });
const errores = []; page.on('pageerror', (e) => errores.push(e.message));
await page.goto(`http://127.0.0.1:${srv.address().port}/index.html?sw=0&q=hi`);
await page.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 300000 });
await page.evaluate(([lon, lat]) => {
  const J = window.__juego; J.renderer.render = () => {}; J.speedfx.post = () => {}; J.start();
  const m = J.props.m, p = J.player, x = (lon - m.core.west) * m.mPerDegLon, z = (m.core.north - lat) * m.mPerDegLat;
  p.update = (dt, now, input, io, camera) => { p.x = x; p.z = z; p.y = J.hf.height(x, z); p.speed = 0; camera.position.set(x - 6, p.y + 2.5, z); camera.lookAt(x + 4, p.y + 1, z); return false; };
}, LUGARES[cual]);
const huella = () => page.evaluate(async () => {
  const J = window.__juego, h = async (s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].slice(0, 8).map((v) => v.toString(16).padStart(2, '0')).join('');
  const lado = {}; let n = { poste: 0, halo: 0, cable: 0, defensa: 0 };
  for (const [k, c] of [...J.roadside.cells].sort()) lado[k] = c.objects.map((o) => { const g = o.geometry, cl = o.userData.clase || 'defensa'; n[cl] += g.instanceCount === Infinity || g.instanceCount === undefined ? g.attributes.position.count / 36 : g.instanceCount; return cl + Object.entries(g.attributes).map(([a, v]) => a + (v.data?.array || v.array).join()).join(); }).sort().join('|');
  const props = []; let np = 0;
  for (const t of J.props.types) for (const l of t.lods) {
    const g = l.mesh.geometry, f = [];
    for (let i = 0; i < l.n; i++) f.push([l.iPR.array.subarray(i * 4, i * 4 + 4).join(), l.iSV.array.subarray(i * 2, i * 2 + 2).join(), l.iPie ? l.iPie.array[i] : '', l.iTipo ? l.iTipo.array[i] : ''].join(';'));
    np += l.n; props.push(t.ax + ',' + t.az + ':' + f.sort().join('/'));
  }
  const autos = []; for (const c of J.vida.calle.cuadros.values()) if (c.autos && Math.hypot((c.i + 0.5) * 64 - J.player.x, (c.j + 0.5) * 64 - J.player.z) < 150) for (const a of c.autos) autos.push([a.x, a.z, a.y, a.giro, a.tipo, a.c, a.largo].join());
  return { postes: n.poste, cables: n.cable, defensas: n.defensa, lado: await h(JSON.stringify(lado)), instancias: np, props: await h(props.join('#')), autos: autos.length, huellaAutos: await h(autos.sort().join('/')), gente: J.vida.gente.length };
});
let antes = '', igual = 0, r;
for (let i = 0; i < 60 && igual < 4; i++) { await page.waitForTimeout(3000); r = await huella(); const s = JSON.stringify({ ...r, gente: 0 }); igual = s === antes && i > 6 ? igual + 1 : 0; antes = s; }
console.log(cual, JSON.stringify(r), errores.length ? errores.slice(0, 3) : '');
await b.close(); srv.close(); process.exit(0);
