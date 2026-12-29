// En el navegador: 90 s de juego junto a dos cruces con paso, contando peatones que cruzan y probando la bocina.
//   node tools/transito/cruzan.mjs
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
import { CRUCES } from './simula.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const servidor = await servir(8199, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 480, height: 270 }, serviceWorkers: 'block' });
const avisos = []; pag.on('pageerror', (e) => avisos.push(e.message)); pag.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) avisos.push(m.text()); });
await pag.goto('http://localhost:8199/?q=hi&sw=0');
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.setHour(13); });
for (const n of [3, 5]) {
  const [nombre, lat, lon] = CRUCES[n];
  await pag.evaluate(async ({ lat, lon }) => { const J = window.__juego, m = await (await fetch('data/manifest.json')).json(); J.player.teleport((lon - m.core.west) * m.mPerDegLon, (m.core.north - lat) * m.mPerDegLat, 0); }, { lat, lon });
  for (let i = 0; i < 25; i++) { await pag.evaluate(() => { for (let k = 0; k < 4; k++) window.__juego.frame(); }); await pag.waitForTimeout(350); }
  const r = await pag.evaluate(() => {
    const J = window.__juego, c = J.camera, T = J.vida.transito, p = J.player;
    c.position.set(p.x, J.hf.height(p.x, p.z, true) + 8, p.z + 6); c.lookAt(p.x, J.hf.height(p.x, p.z, true), p.z - 10); c.updateMatrixWorld();
    const lejos = { x: p.x + 4000, y: 0, z: p.z, size: 0.3 }, antes = { ...T.stats };
    for (let i = 0; i < 900; i++) J.vida.update(0.1, c, lejos, J.env.elevation);
    let bocina = 'sin error'; try { J.audio.start(); J.audio.play('bocina', { gain: 0.5 }); if (J.audio.broken) bocina = 'audio roto'; } catch (e) { bocina = e.message; }
    return { cruzaron: T.stats.cruzaron - antes.cruzaron, detenciones: T.stats.detenciones - antes.detenciones, bocina };
  });
  console.log(nombre, JSON.stringify(r));
}
console.log('errores:', [...new Set(avisos)].slice(0, 5));
await nav.close(); servidor.close();
