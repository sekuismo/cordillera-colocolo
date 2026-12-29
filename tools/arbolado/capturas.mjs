// Capturas a la altura de los ojos en el juego real, con Chromium por software.
//   node tools/arbolado/capturas.mjs vistas.json carpeta [--sin] [--mide]
// vistas.json: [{ n, x, z, g }] con g = rumbo en grados (0 = norte, crece hacia el este); alto: metros sobre el suelo (1,7).
// --sin: con ?arbolado=0. --mide: además, qué parte de la foto tapan los árboles, triángulos y órdenes de dibujo (medidas.json).
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [lista, salida, ...resto] = process.argv.slice(2), SIN = resto.includes('--sin'), MIDE = resto.includes('--mide');
const PUERTO = +process.env.PUERTO || (SIN ? 8141 : 8142), W = +process.env.ANCHO || 960, H = +process.env.ALTO || 540;
const vistas = JSON.parse(fs.readFileSync(lista, 'utf8'));
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || /shader|THREE\./i.test(m.text())) avisos.push(m.text().slice(0, 600)); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.route(/^https?:\/\/(?!localhost|127\.)/, (r) => r.abort());
await pag.goto(`http://localhost:${PUERTO}/?q=${process.env.Q || 'lo'}&sw=0&sombras=1${SIN ? '&arbolado=0' : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });

const medidas = {};
for (const s of vistas) {
  const t0 = Date.now();
  await pag.evaluate((s) => { const J = window.__juego; J.player.teleport(s.x, s.z, Math.PI - (s.g * Math.PI) / 180); J.env.setHour(s.hora || 15.5); }, s);
  let antes = '', iguales = 0;
  for (let i = 0; i < 260 && (iguales < 16 || i < 60); i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true;
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.attributes.position.count + (o.geometry.instanceCount > 0 && o.geometry.instanceCount < 1e9 ? o.geometry.instanceCount : 0); } }); return n + '/' + v + (J.zones.loading.size || J.zones.queue.length || J.props.jobs.length ? ' cargando' + Math.random() : '');
    });
    await pag.waitForTimeout(250);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  const r = await pag.evaluate(({ s, MIDE }) => {
    const J = window.__juego, c = J.camera, hf = J.hf, g = (s.g * Math.PI) / 180;
    for (let k = 0; k < 3; k++) J.frame();
    const y = hf.height(s.x, s.z, true) + (s.alto || 1.7), d = s.lejos || 30;
    c.position.set(s.x, y, s.z); c.lookAt(s.x + Math.sin(g) * d, hf.height(s.x, s.z, true) + (s.mira ?? 3.2), s.z - Math.cos(g) * d); c.updateMatrixWorld();
    const pon = () => { J.city.update(c, J.env.elevation); J.infra?.update(c); J.env.update(c, 10, 0); for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position); J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c); for (let k = 0; k < 12; k++) J.props.update(c, 0); J.cat.group && (J.cat.group.visible = false); J.vida && (J.vida.group.visible = false); };
    pon();
    const R = J.renderer, out = {};
    R.render(J.scene, c); out.png = R.domElement.toDataURL('image/png');
    if (MIDE) {
      R.info.autoReset = false; R.info.reset(); R.render(J.scene, c); out.tri = R.info.render.triangles; out.ordenes = R.info.render.calls; R.info.autoReset = true;
      // píxeles que cambian al quitar los árboles (tipos 3, 6 y 9 de props.js y los de lejos)
      const gl = R.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, lee = () => { R.render(J.scene, c); const a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
      const a = lee(), mallas = [3, 6, 9].flatMap((i) => J.props.types[i].lods.map((l) => l.mesh)).concat(J.props.lejos ? [J.props.lejos.group] : []), antes = mallas.map((m) => m.visible);
      mallas.forEach((m) => (m.visible = false)); const b = lee(); mallas.forEach((m, i) => (m.visible = antes[i]));
      let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 9) n++;
      out.arboles = n / (w * h);
    }
    return out;
  }, { s, MIDE });
  fs.writeFileSync(`${salida}/${s.n}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
  if (MIDE) medidas[s.n] = { arboles: +(100 * r.arboles).toFixed(2), tri: r.tri, ordenes: r.ordenes };
  console.log(s.n, antes, MIDE ? JSON.stringify(medidas[s.n]) : '', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
}
if (MIDE) fs.writeFileSync(`${salida}/medidas.json`, JSON.stringify(medidas, null, 1));
console.log('avisos:', [...new Set(avisos)].filter((a) => !/ERR_FAILED|Failed to load resource/.test(a)).slice(0, 10));
await nav.close(); servidor.close();
