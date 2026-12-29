// Segunda visita con sw.js: qué se vuelve a bajar. La carpeta tiene que ser una copia como la que se publica (con
// precarga.mjs ya corrido, para que archivos.json calce).   node tools/arranque/segunda.mjs <carpeta> [calidad]
import path from 'node:path';
import { createRequire } from 'node:module';
import { servir } from './servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [raiz, q = 'hi'] = process.argv.slice(2);
const s = await servir(path.resolve(raiz), { plano: true }); // en localhost el service worker no pide TLS
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await nav.newContext({ viewport: { width: 640, height: 360 } });
const pag = await ctx.newPage(), errores = [];
pag.on('pageerror', (e) => errores.push(e.message));
await ctx.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
const visita = async (espera) => {
  const desde = s.log.length;
  await pag.goto(`${s.url}?q=${q}&sw=1&sinrevisar`, { waitUntil: 'commit' });
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 600000, polling: 200 });
  await pag.evaluate(() => { window.__juego.scene.visible = false; });
  await pag.waitForTimeout(espera);
  const p = s.log.slice(desde);
  console.log(`${p.length} pedidos, ${(p.reduce((a, e) => a + e.bytes, 0) / 1e6).toFixed(2)} MB, ${p.filter((e) => e.estado !== 200).length} perdidos`);
  return p;
};
await visita(80000);
const dos = await visita(15000);
console.log(dos.sort((a, b) => b.bytes - a.bytes).slice(0, 12).map((e) => `  ${e.p} ${(e.bytes / 1000).toFixed(1)} KB`).join('\n'));
console.log('errores', errores);
await nav.close(); s.cierra();
