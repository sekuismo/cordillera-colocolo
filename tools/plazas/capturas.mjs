// Capturas en el juego real, con Chromium por software.
//   node tools/plazas/capturas.mjs sitios.json carpeta [--sin] [--q lo|hi] [--puerto 8141]   (--sin: con ?plazas=0)
// sitios.json: [{ n, x, z, r, alto = 1.7, baja = 0, hora = 15 }]  r: rumbo en grados (0 = norte, crece hacia el este)
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [lista, salida, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const SIN = r.includes('--sin'), q = op('q', 'lo'), PUERTO = +op('puerto', SIN ? 8141 : 8142), W = +op('ancho', 800), H = Math.round(W * 9 / 16);
const sitios = JSON.parse(fs.readFileSync(lista, 'utf8'));
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || /plazas/.test(m.text())) avisos.push(m.text()); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=${q}&sw=0${SIN ? '&plazas=0' : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });

for (const s of sitios) {
  const t0 = Date.now();
  await pag.evaluate((s) => { const J = window.__juego, a = (s.r * Math.PI) / 180; J.player.teleport(s.x, s.z, Math.atan2(-Math.sin(a), Math.cos(a))); J.env.setHour(s.hora ?? 15); }, s);
  let antes = '', iguales = 0;
  for (let i = 0; i < 80 && iguales < 4; i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 8; k++) J.frame(); J.scene.visible = true;
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.visible && o.geometry.attributes.position) { n++; const d = o.geometry.drawRange.count; v += Number.isFinite(d) ? d : o.geometry.attributes.position.count; } }); return n + '/' + v;
    });
    await pag.waitForTimeout(200);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  const png = await pag.evaluate((s) => {
    const J = window.__juego, c = J.camera, hf = J.hf, a = (s.r * Math.PI) / 180;
    for (let k = 0; k < 2; k++) J.frame();
    const y = hf.height(s.x, s.z, true) + (s.alto ?? 1.7);
    c.position.set(s.x, y, s.z); c.lookAt(s.x + Math.sin(a) * 10, y - (s.baja ?? 0.6), s.z - Math.cos(a) * 10); c.updateMatrixWorld();
    J.city.update(c, J.env.elevation); J.infra?.update(c); J.env.update(c, 10, 0);
    for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c); J.props.update(c, 0); J.sombras?.update(J.renderer, c);
    if (J.cat.root) J.cat.root.visible = false;
    if (J.vida) J.vida.group.visible = false;
    J.renderer.setPixelRatio(1); J.renderer.setSize(innerWidth, innerHeight, false); // el juego baja la resolución si va lento
    J.renderer.render(J.scene, c);
    return J.renderer.domElement.toDataURL('image/png');
  }, s);
  fs.writeFileSync(`${salida}/${s.n}.png`, Buffer.from(png.split(',')[1], 'base64'));
  console.log(s.n, antes, ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
console.log('avisos:', [...new Set(avisos)].slice(0, 10));
await nav.close(); servidor.close();
