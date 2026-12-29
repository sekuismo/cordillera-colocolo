// Láminas en el juego real (Chromium por software) y, en las primeras 12 vistas, órdenes de dibujo y triángulos.
//   node tools/casas2/laminas.mjs carpeta [--sin] [--solo nombre,nombre]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [salida, ...r] = process.argv.slice(2), SIN = r.includes('--sin'), solo = r.includes('--solo') ? r[r.indexOf('--solo') + 1].split(',') : null;
let sitios = fs.readFileSync(new URL('sitios.jsonl', import.meta.url), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
if (solo) sitios = sitios.filter((s) => solo.includes(s.nombre));
fs.mkdirSync(salida, { recursive: true });
const PUERTO = SIN ? 8151 : 8152, servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 800, height: 450 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [], medidas = {};
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error') avisos.push(m.text().slice(0, 600)); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://127.0.0.1:${PUERTO}/?q=lo&sw=0${SIN ? '&casas2=0' : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });
for (const s of sitios) {
  const t0 = Date.now();
  await pag.evaluate((s) => { const J = window.__juego; J.player.teleport(s.x, s.z, Math.atan2(s.hx - s.x, s.hz - s.z)); J.env.setHour(14); }, s);
  let antes = '', iguales = 0;
  for (let i = 0; i < 200 && iguales < 5; i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true;
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.attributes.position.count + (o.geometry.instanceCount > 0 && o.geometry.instanceCount < 1e7 ? o.geometry.instanceCount : 0); } }); return n + '/' + v + '/' + J.props.jobs.length + '/' + J.props.types[5].lods.reduce((a, l) => a + l.mesh.geometry.instanceCount, 0);
    });
    await pag.waitForTimeout(250);
    const [, , trabajos, casas] = firma.split('/').map(Number);
    iguales = pendientes <= 0 && firma === antes && !trabajos && casas > 0 ? iguales + 1 : 0; antes = firma;
  }
  const res = await pag.evaluate((s) => {
    const J = window.__juego, c = J.camera, hf = J.hf;
    const pone = () => { c.position.set(s.x, hf.height(s.x, s.z, true) + 1.75, s.z); c.lookAt(s.hx, hf.height(s.hx, s.hz, true) + 1.9, s.hz); c.updateMatrixWorld(); };
    for (let k = 0; k < 2; k++) J.frame();
    J.renderer.setPixelRatio(1); J.renderer.setSize(800, 450, false); c.aspect = 16 / 9; c.updateProjectionMatrix();
    pone(); J.city.update(c, J.env.elevation); J.infra.update(c); J.env.update(c, 10, 0);
    for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c); J.props.update(c, 0);
    J.cat.group && (J.cat.group.visible = false); J.vida && (J.vida.group.visible = false);
    J.renderer.info.autoReset = false; J.renderer.info.reset(); J.renderer.render(J.scene, c);
    const t = J.props.types[5], casas = t.lods.map((l) => [l.mesh.geometry.instanceCount, l.mesh.geometry.index.count / 3]);
    const m = { ordenes: J.renderer.info.render.calls, triangulos: J.renderer.info.render.triangles, casas: casas.reduce((a, [n, k]) => a + n * k, 0), instancias: casas.map(([n]) => n) };
    // lo de props.js (casas, cierros, árboles) solo: así no cuenta lo que otros módulos alcanzaron a cargar
    const ver = J.scene.children.map((o) => o.visible); J.scene.children.forEach((o) => { o.visible = o === J.props.group && o.visible; });
    J.renderer.info.reset(); J.renderer.render(J.scene, c); m.ordenesProps = J.renderer.info.render.calls; m.mallasCasas = casas.filter(([n]) => n > 0).length;
    J.scene.children.forEach((o, i) => { o.visible = ver[i]; }); J.renderer.render(J.scene, c);
    J.renderer.info.autoReset = true;
    return { m, img: J.renderer.domElement.toDataURL('image/jpeg', 0.82) };
  }, s);
  medidas[s.nombre] = res.m;
  fs.writeFileSync(`${salida}/${s.nombre}.jpg`, Buffer.from(res.img.split(',')[1], 'base64'));
  console.log(s.nombre, JSON.stringify(res.m), Math.round((Date.now() - t0) / 1000) + 's');
}
console.log('avisos:', JSON.stringify([...new Set(avisos)].slice(0, 8)));
fs.writeFileSync(`${salida}/medidas.json`, JSON.stringify({ medidas, avisos: [...new Set(avisos)] }, null, 1));
await nav.close(); servidor.close();
