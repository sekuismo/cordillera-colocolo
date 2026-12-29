// Láminas a la altura de los ojos en el juego real (Chromium por software) y cuánto ocupan los cables.
//   node tools/tendido/capturas.mjs carpeta [--sin] [--sitios 0,3]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2), salida = args[0], SIN = args.includes('--sin'), PUERTO = +process.env.PUERTO || (SIN ? 8141 : 8142);
const op = (n) => { const i = args.indexOf('--' + n); return i < 0 ? null : args[i + 1]; };
const todos = JSON.parse(fs.readFileSync(fileURLToPath(new URL('sitios.json', import.meta.url)), 'utf8'));
const cuales = op('sitios') ? op('sitios').split(',').map(Number) : todos.map((_, i) => i);
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error') avisos.push(m.text()); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=hi&sw=0${SIN ? '&tendido=0' : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });

const res = {};
for (const k of cuales) {
  const s = todos[k];
  await pag.evaluate((s) => { const J = window.__juego; J.player.teleport(s.x, s.z, (s.rumbo * Math.PI) / 180); J.env.setHour(15); }, s);
  let antes = '', iguales = 0;
  for (let i = 0; i < 200 && iguales < 6; i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let q = 0; q < 6; q++) J.frame(); for (let q = 0; q < 250; q++) J.roadside.update(J.camera); J.scene.visible = true;
      const C = 2048, p = J.camera.position; let falta = 0; // las celdas del camino a menos de 450 m, armadas y sin esperar casas
      for (const dx of [-450, 0, 450]) for (const dz of [-450, 0, 450]) { const q = J.roadside.cells.get(Math.floor((p.x + dx) / C) + ',' + Math.floor((p.z + dz) / C)); if (!q || q.espera) falta = 1; }
      falta += J.zones.loading.size + J.zones.queue.length;
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.instanceCount > 1 && o.geometry.instanceCount < 1e7 ? o.geometry.instanceCount : o.geometry.attributes.position.count; } });
      return n + '/' + v + '/' + !J.roadside.job + !J.roadside.cerrando + '/' + falta;
    });
    await pag.waitForTimeout(300);
    iguales = pendientes <= 0 && firma === antes && firma.endsWith('/0') ? iguales + 1 : 0; antes = firma;
  }
  const r = await pag.evaluate((s) => {
    const J = window.__juego, c = J.camera, a = (s.rumbo * Math.PI) / 180;
    for (let q = 0; q < 2; q++) J.frame();
    const y = J.hf.height(s.x, s.z, true) + 1.65;
    c.position.set(s.x, y, s.z); c.lookAt(s.x + Math.sin(a) * 20, y + 3, s.z - Math.cos(a) * 20); c.updateMatrixWorld();
    J.city.update(c, J.env.elevation); J.infra.update(c); J.env.update(c, 10, 0);
    for (let q = 0; q < 3; q++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c); for (let q = 0; q < 10; q++) J.roadside.update(c); J.objetos?.update(c); J.props.update(c, 0);
    J.cat.group && (J.cat.group.visible = false); J.vida && (J.vida.group.visible = false);
    const R = J.renderer, lienzo = document.createElement('canvas'), g = lienzo.getContext('2d', { willReadFrequently: true });
    R.setPixelRatio(1); R.setSize(960, 540, false); c.aspect = 16 / 9; c.updateProjectionMatrix();
    const foto = () => { R.info.reset(); R.render(J.scene, c); lienzo.width = R.domElement.width; lienzo.height = R.domElement.height; g.drawImage(R.domElement, 0, 0); return g.getImageData(0, 0, lienzo.width, lienzo.height).data; };
    const A = foto(), ordenes = R.info.render.calls, png = R.domElement.toDataURL('image/jpeg', 0.82);
    const mallas = []; let tris = 0, mias = 0;
    J.roadside.group.traverse((o) => { if (!o.userData.clase || !o.visible) return; const gm = o.geometry; mias++; tris += (gm.instanceCount * gm.attributes.position.count) / 3; if (o.userData.clase === 'cable') mallas.push(o); });
    for (const o of mallas) o.visible = false;
    const B = foto(); for (const o of mallas) o.visible = true;
    let n = 0; for (let q = 0; q < A.length; q += 4) if (Math.abs(A[q] - B[q]) + Math.abs(A[q + 1] - B[q + 1]) + Math.abs(A[q + 2] - B[q + 2]) > 18) n++;
    return { png, px: n, total: A.length / 4, ordenes, mias, tris };
  }, s);
  fs.writeFileSync(`${salida}/${s.nombre}.jpg`, Buffer.from(r.png.split(',')[1], 'base64'));
  delete r.png; res[s.nombre] = r;
  console.log(s.nombre, JSON.stringify(r), antes);
  fs.writeFileSync(`${salida}/medidas_${cuales[0]}.json`, JSON.stringify(res));
}
console.log('avisos:', [...new Set(avisos)].slice(0, 10));
await nav.close(); servidor.close();
