// Láminas a la altura de los ojos, antes (?estac=0) y después, con Chromium por software.
//   node tools/estacionamientos/laminas.mjs sitios.json carpeta [--solo antes|despues] [--q hi|lo] [--nombres a,b]
// sitios.json: [{ nombre, x, z, h (rumbo en grados: 0 norte, creciendo al este), hora, alto?, baja? }]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [lista, salida, ...resto] = process.argv.slice(2), op = (n, d) => { const i = resto.indexOf('--' + n); return i < 0 ? d : resto[i + 1]; };
let sitios = JSON.parse(fs.readFileSync(lista, 'utf8'));
const nombres = op('nombres'); if (nombres) sitios = sitios.filter((s) => nombres.split(',').includes(s.nombre));
fs.mkdirSync(salida, { recursive: true });
const puerto = 8100 + (process.pid % 500), servidor = await servir(puerto, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const cuando of op('solo') ? [op('solo')] : ['antes', 'despues']) {
  const pag = await nav.newPage({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
  const avisos = [];
  pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
  pag.on('console', (m) => { if ((m.type() === 'error' && !/arcgis/.test(m.location().url || '')) || /\[estac/.test(m.text())) avisos.push(m.text() + ' ' + (m.location().url || '')); });
  let pendientes = 0;
  pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
  await pag.goto(`http://127.0.0.1:${puerto}/?q=${op('q', 'hi')}&sw=0${cuando === 'antes' ? '&estac=0' : ''}`);
  await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
  await pag.evaluate(() => {
    const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; J.env.storm = 0;
    window.__pose = { x: 0, z: 0, h: 0, alto: 1.7, baja: 0.08 };
    J.player.update = (dt, t, input, io, c) => { // cámara fija, a la altura de los ojos
      const P = window.__pose, hf = J.hf, y = hf.height(P.x, P.z, true) + P.alto, a = (P.h * Math.PI) / 180;
      J.player.x = P.x; J.player.z = P.z; J.player.y = y - 1.7;
      c.position.set(P.x, y, P.z); c.lookAt(P.x + Math.sin(a) * 10, y - P.baja * 10, P.z - Math.cos(a) * 10); c.updateMatrixWorld();
      return true;
    };
  });
  for (const s of sitios) {
    await pag.evaluate((s) => {
      const J = window.__juego, P = window.__pose; Object.assign(P, { alto: 1.7, baja: 0.08 }, s);
      J.player.teleport(s.x, s.z, 0); J.env.setHour(s.hora ?? 15); J.env.auto = false;
    }, s);
    let antes = '', iguales = 0;
    for (let i = 0; i < 150 && iguales < 5; i++) {
      const firma = await pag.evaluate(() => {
        const J = window.__juego; J.scene.visible = false; const r = J.renderer.render; J.renderer.render = () => {}; const o = J.overlay.update; J.overlay.update = () => {};
        for (let k = 0; k < 25; k++) J.frame();
        J.scene.visible = true; J.renderer.render = r; J.overlay.update = o;
        let n = 0, v = 0; J.scene.traverse((q) => { if (q.isMesh && q.geometry.attributes.position) { n++; v += q.geometry.attributes.position.count; } });
        return n + '/' + v + '/' + J.zones.loading.size + J.zones.queue.length + '/' + J.props.jobs.length + '/' + (J.estac ? J.estac.stats.suelo + '/' + J.estac.stats.autos + '/' + J.estac.visibles.filter((c) => !c.listo).length : '');
      });
      await pag.waitForTimeout(250);
      iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
    }
    const r = await pag.evaluate(() => {
      const J = window.__juego; J.env.update(J.camera, 10, 0); J.frame(); J.frame();
      return { png: J.renderer.domElement.toDataURL('image/jpeg', 0.82), e: J.estac && { autos: J.estac.stats.autos, cerca: J.estac.stats.cerca, suelo: J.estac.stats.suelo } };
    });
    fs.writeFileSync(`${salida}/${s.nombre}_${cuando}.jpg`, Buffer.from(r.png.split(',')[1], 'base64'));
    console.log(cuando, s.nombre, JSON.stringify(r.e || ''), antes);
  }
  console.log(cuando, 'avisos:', JSON.stringify([...new Set(avisos)].slice(0, 10)));
  await pag.close();
}
await nav.close(); servidor.close();
