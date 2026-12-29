// Capturas de los edificios de uso público desde la calle, a la altura de los ojos, con Chromium por software.
//   node tools/lugares/capturas_equip.mjs sitios.jsonl carpeta [--sin] [--lo] [--solo colegio1,super1] [--mide salida.json]
// --sin: con ?equip=0. --lo: calidad liviana. --mide: órdenes de dibujo y triángulos de cada vista.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [lista, salida, ...resto] = process.argv.slice(2), op = (n) => { const i = resto.indexOf('--' + n); return i < 0 ? null : resto[i + 1] || true; };
const SIN = resto.includes('--sin'), LO = resto.includes('--lo'), PUERTO = 8140 + (SIN ? 1 : 0) + (LO ? 2 : 0), solo = op('solo'), mide = op('mide');
let sitios = fs.readFileSync(lista, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
if (solo) sitios = sitios.filter((s) => solo.split(',').includes(s.nombre));
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [], pedidos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || /\[equip\]/.test(m.text())) avisos.push(m.text()); });
let pendientes = 0;
pag.on('request', (r) => { pendientes++; if (r.url().includes('/data/equip/')) pedidos.push(r.url().split('/data/')[1]); }); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
pag.on('response', (r) => { if (r.status() >= 400) avisos.push(r.status() + ' ' + r.url()); });
await pag.goto(`http://localhost:${PUERTO}/?q=${LO ? 'lo' : 'hi'}&sw=0${SIN ? '&equip=0' : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
const antesDeJugar = [...pedidos];
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });

const medidas = {};
for (const s of sitios) {
  // la cámara: frente al lado principal, en la calle
  const a = s.p[s.f], b = s.p[(s.f + 1) % s.p.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  let g = 0; for (let i = 0, j = s.p.length - 1; i < s.p.length; j = i++) g += s.p[j][0] * s.p[i][1] - s.p[i][0] * s.p[j][1];
  const k = g > 0 ? 1 : -1, nx = ((b[1] - a[1]) / L) * k, nz = (-(b[0] - a[0]) / L) * k, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2;
  const d = s.d || Math.max(14, Math.min(34, s.dist + 5, 12 + L * 0.6)), lado = s.lado ?? (op('frente') ? 0 : d * 0.45);
  const desde = s.desde || [mx + nx * d - nz * lado, mz + nz * d + nx * lado], hacia = s.hacia || [mx, mz];
  await pag.evaluate(({ desde, hacia }) => { const J = window.__juego; J.player.teleport(desde[0], desde[1], Math.atan2(hacia[0] - desde[0], hacia[1] - desde[1])); J.env.setHour(15); }, { desde, hacia });
  let antes = '', iguales = 0;
  for (let i = 0; i < 200 && iguales < 8; i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true;
      // las casas y árboles son mallas instanciadas: hay que mirar cuántas instancias hay y que no quede armado pendiente
      let n = 0, v = 0, q = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.attributes.position.count; q += o.geometry.isInstancedBufferGeometry ? o.geometry.instanceCount : o.count || 0; } });
      return n + '/' + v + '/' + q + '/' + (J.props.jobs?.length || 0) + '/' + J.props.types[5].lods.reduce((a, l) => a + l.n, 0) + '/' + (J.equip?.stats.tris || 0);
    });
    await pag.waitForTimeout(350);
    iguales = pendientes <= 0 && firma === antes && firma.split('/')[3] === '0' ? iguales + 1 : 0; antes = firma;
  }
  const r = await pag.evaluate(({ desde, hacia }) => {
    const J = window.__juego, c = J.camera, hf = J.hf;
    for (let k = 0; k < 2; k++) J.frame();
    c.position.set(desde[0], hf.height(desde[0], desde[1], true) + 1.7, desde[1]); c.lookAt(hacia[0], hf.height(hacia[0], hacia[1], true) + 3, hacia[1]); c.updateMatrixWorld();
    J.city.update(c, J.env.elevation); J.infra?.update(c); J.env.update(c, 10, 0);
    for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c); J.props.update(c, 0);
    for (let k = 0; k < 2000; k++) { J.equip?.update(c); if (J.equip && !J.equip.obra && k > 3) break; }
    J.cat.group && (J.cat.group.visible = false);
    J.renderer.info.autoReset = false; J.renderer.info.reset();
    J.renderer.render(J.scene, c);
    const i = J.renderer.info.render; const out = { calls: i.calls, tris: i.triangles, equip: J.equip?.stats, png: J.renderer.domElement.toDataURL('image/png') };
    if (J.equip) { // lo propio: el mismo cuadro con la malla apagada
      J.equip.group.visible = false; J.renderer.info.reset(); J.renderer.render(J.scene, c); J.equip.group.visible = true;
      out.propias = out.calls - i.calls; out.trisPropios = out.tris - i.triangles;
    }
    J.renderer.info.autoReset = true;
    return out;
  }, { desde, hacia });
  fs.writeFileSync(`${salida}/${s.nombre}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
  medidas[s.nombre] = { calls: r.calls, tris: r.tris, equip: r.equip, propias: r.propias, trisPropios: r.trisPropios };
  console.log(s.nombre, s.n, '| órdenes', r.calls, 'tris', r.tris, r.equip ? 'equip ' + Math.round(r.equip.tris) + ' propias ' + r.propias + ' ' + r.trisPropios : '');
}
console.log('pedidos de data/equip antes de jugar:', antesDeJugar.join(' '), '| total:', pedidos.length);
console.log('avisos:', [...new Set(avisos)].slice(0, 12));
if (mide) fs.writeFileSync(mide, JSON.stringify({ medidas, antesDeJugar, pedidos: pedidos.length, avisos: [...new Set(avisos)] }));
await nav.close(); servidor.close();
