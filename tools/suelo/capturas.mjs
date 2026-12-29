// Vistas a la altura de los ojos en el juego real (Chromium por software), con datos de cada cuadro.
//   python3 tools/serve.py 8123 &   node tools/suelo/capturas.mjs <carpeta> "<búsqueda>" [vistas]
// <búsqueda>: '' (como queda), '&suelo=0' (antes) y con '&marcatierra' para contar la tierra en pantalla.
// Deja <carpeta>/<nombre>.png y <carpeta>/datos.json: % de píxeles marcados, órdenes, triángulos y ms por cuadro (por software).
import fs from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const [salida, busqueda = '', cuales = ''] = process.argv.slice(2), PUERTO = +process.env.PUERTO || 8123;
const vistas = JSON.parse(fs.readFileSync(process.env.VISTAS || new URL('vistas.json', import.meta.url))).filter((v) => !cuales || cuales.split(',').includes(v[0]));
fs.mkdirSync(salida, { recursive: true });
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [], res = {};
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error') avisos.push(m.text().slice(0, 600)); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=lo&sw=0${busqueda}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; J.renderer.setPixelRatio(1); });

for (const [nombre, x, z, rumbo] of vistas) {
  const t0 = Date.now(), b = rumbo * Math.PI / 180;
  await pag.evaluate(({ x, z, b }) => { const J = window.__juego; J.player.teleport(x, z, Math.atan2(Math.sin(b), -Math.cos(b))); J.env.setHour(13); }, { x, z, b });
  let antes = '', iguales = 0;
  for (let i = 0; i < 120 && (i < 24 || iguales < 6); i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true;
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.attributes.position.count; } }); return n + '/' + v;
    });
    await pag.waitForTimeout(250);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  const r = await pag.evaluate(({ x, z, b }) => {
    const J = window.__juego, c = J.camera, hf = J.hf;
    for (let k = 0; k < 2; k++) J.frame();
    J.renderer.setPixelRatio(1); J.renderer.setSize(800, 450, false); c.aspect = 800 / 450; c.updateProjectionMatrix();
    const y = hf.height(x, z, true);
    c.position.set(x, y + 1.65, z); c.lookAt(x + Math.sin(b) * 10, hf.height(x + Math.sin(b) * 10, z - Math.cos(b) * 10, true) + 0.2, z - Math.cos(b) * 10); c.updateMatrixWorld();
    J.city.update(c, J.env.elevation); J.infra.update(c); J.env.update(c, 10, 0);
    for (let k = 0; k < 6; k++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c); J.props.update(c, 0);
    J.cat.group && (J.cat.group.visible = false); J.vida && (J.vida.group.visible = false); J.env.uniforms.uTime.value = 100;
    const gl = J.renderer.getContext(), px = new Uint8Array(4), ms = [];
    for (let k = 0; k < 21; k++) { const t = performance.now(); J.renderer.render(J.scene, c); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ms.push(performance.now() - t); }
    J.renderer.info.autoReset = false; J.renderer.info.reset(); J.renderer.render(J.scene, c);
    const ordenes = J.renderer.info.render.calls, triangulos = J.renderer.info.render.triangles; J.renderer.info.autoReset = true;
    const png = J.renderer.domElement.toDataURL('image/png');
    const can = document.createElement('canvas'); can.width = J.renderer.domElement.width; can.height = J.renderer.domElement.height;
    const g = can.getContext('2d'); g.drawImage(J.renderer.domElement, 0, 0);
    J.renderer.render(J.scene, c); g.drawImage(J.renderer.domElement, 0, 0);
    const d = g.getImageData(0, 0, can.width, can.height).data; let m = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] > 200 && d[i + 1] < 40 && d[i + 2] > 200) m++;
    return { png, tierra: +(100 * m / (d.length / 4)).toFixed(2), ordenes, triangulos, ms: +ms.sort((a, b) => a - b)[10].toFixed(1) };
  }, { x, z, b });
  fs.writeFileSync(`${salida}/${nombre}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
  delete r.png; res[nombre] = r;
  console.log(nombre, JSON.stringify(r), ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  fs.writeFileSync(`${salida}/datos.json`, JSON.stringify({ res, avisos: [...new Set(avisos)].slice(0, 10) }, null, 1));
}
console.log('avisos:', [...new Set(avisos)].slice(0, 6));
await nav.close();
