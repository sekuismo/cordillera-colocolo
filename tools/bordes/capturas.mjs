// Láminas a la altura de los ojos, antes y después, en el juego real con Chromium por software.
//   node tools/bordes/capturas.mjs carpeta [sitios.json] [--solo a,b] [--liviana]
// "Antes" es la misma vista con la malla de bordes escondida. Anota órdenes y triángulos de cada una en carpeta/medidas.json.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [salida, ...resto] = process.argv.slice(2), op = (n) => { const i = resto.indexOf('--' + n); return i < 0 ? null : resto[i + 1] ?? true; };
const lista = resto[0] && !resto[0].startsWith('--') ? resto[0] : path.join(import.meta.dirname, 'sitios.json');
const solo = op('solo')?.split(','), liviana = resto.includes('--liviana'), PUERTO = +process.env.PUERTO || 8141;
const sitios = JSON.parse(fs.readFileSync(lista, 'utf8')).filter((s) => !solo || solo.includes(s.nombre));
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || /\[bordes\]/.test(m.text())) avisos.push(m.text()); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=${liviana ? 'lo' : 'hi'}&sw=0`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });

const medidas = {};
for (const s of sitios) {
  const t0 = Date.now();
  await pag.evaluate((s) => { const J = window.__juego, a = (s.rumbo * Math.PI) / 180; J.player.teleport(s.x, s.z, Math.atan2(Math.sin(a), -Math.cos(a))); J.env.setHour(s.hora || 15); }, s);
  let antes = '', iguales = 0;
  for (let i = 0; i < 90 && iguales < 4; i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true;
      const b = J.bordes; let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.attributes.position.count; } });
      return [n, v, b ? b.stats.armadas : -1, b ? b.cola.length : -1, b?.obra ? 1 : 0].join('/');
    });
    await pag.waitForTimeout(250);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  for (const con of [false, true]) {
    const r = await pag.evaluate(({ s, con }) => {
      const J = window.__juego, c = J.camera, a = (s.rumbo * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a);
      const y = (J.bordes ? J.bordes.cota(s.x, s.z) : J.hf.height(s.x, s.z, true)) + (s.alto || 1.65);
      c.position.set(s.x, y, s.z); c.lookAt(s.x + fx * 20, y - (s.baja ?? 2.0), s.z + fz * 20); c.updateMatrixWorld();
      for (let k = 0; k < 400 && J.bordes && (J.bordes.cambio || J.bordes.cola.length || J.bordes.obra || k < 2); k++) J.bordes.update(c);
      J.city.update(c, J.env.elevation); J.infra?.update(c); J.env.update(c, 10, 0);
      for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
      J.terrain.update(c); J.roadside.update(c); for (let k = 0; k < (con ? 1 : 300); k++) J.props.update(c, 0); // las casas se arman de a poco: todas antes de la primera foto
      if (J.cat.group) J.cat.group.visible = false;
      if (J.vida) J.vida.group.visible = false; // el tráfico va relativo a la cámara del último cuadro
      const m = J.bordes?.malla?.trozos.malla; if (m) m.visible = con && J.bordes.malla.trozos.tope > 0;
      J.renderer.info.autoReset = false; J.renderer.info.reset();
      J.renderer.render(J.scene, c);
      const i = { ordenes: J.renderer.info.render.calls, tris: J.renderer.info.render.triangles };
      J.renderer.info.autoReset = true;
      return { png: J.renderer.domElement.toDataURL('image/jpeg', 0.86), ...i, piezas: J.bordes?.stats };
    }, { s, con });
    fs.writeFileSync(`${salida}/${s.nombre}_${con ? 'despues' : 'antes'}.jpg`, Buffer.from(r.png.split(',')[1], 'base64'));
    (medidas[s.nombre] ||= {})[con ? 'despues' : 'antes'] = { ordenes: r.ordenes, tris: r.tris };
    if (con) medidas[s.nombre].stats = r.piezas;
  }
  console.log(s.nombre, JSON.stringify(medidas[s.nombre]), ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  fs.writeFileSync(`${salida}/medidas.json`, JSON.stringify(medidas));
}
console.log('avisos:', [...new Set(avisos)].slice(0, 10));
await nav.close(); servidor.close();
