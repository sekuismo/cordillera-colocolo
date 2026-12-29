// Capturas del juego real con Chromium por software.
//   node tools/monumentos/vistas.mjs vistas.json carpeta [--q "monumentos=0"] [--puerto 8141] [--ancho 640]
// Cada vista: { n, x, z (objetivo), d (distancia), a (desde qué rumbo: 0 = desde el norte, crece al este, en grados), h (altura del ojo), m (altura mirada) }
// o bien { n, cx, cz, x, z, h, m } con la cámara puesta a mano.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [lista, salida, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const PUERTO = +op('puerto', 8141), Q = op('q', ''), W = +op('ancho', 640), H = Math.round((W * 9) / 16);
const vistas = JSON.parse(fs.readFileSync(lista, 'utf8'));
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' && /monumentos/.test(m.text())) avisos.push(m.text()); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=${op('calidad', 'hi')}&sw=0${Q ? '&' + Q : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });

let antesXY = null;
const medidas = [];
for (const s of vistas) {
  const a = ((s.a ?? 180) * Math.PI) / 180, d = s.d ?? 8;
  const cx = s.cx ?? s.x + Math.sin(a) * d, cz = s.cz ?? s.z - Math.cos(a) * d;
  await pag.evaluate(({ cx, cz, x, z }) => { const J = window.__juego; J.player.teleport(cx, cz, Math.atan2(x - cx, z - cz)); J.env.setHour(14); }, { cx, cz, x: s.x, z: s.z });
  if (!antesXY || Math.hypot(antesXY[0] - cx, antesXY[1] - cz) > 25) {
    let antes = '', iguales = 0;
    for (let i = 0; i < 150 && iguales < 5; i++) {
      const firma = await pag.evaluate(() => {
        const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true;
        let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; const g = o.geometry; v += g.drawRange.count === Infinity ? g.attributes.position.count : g.drawRange.count; } }); return n + '/' + v;
      });
      await pag.waitForTimeout(250);
      iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
    }
    antesXY = [cx, cz];
  }
  const res = await pag.evaluate(({ s, cx, cz }) => {
    const J = window.__juego, c = J.camera, hf = J.hf, y = (x, z) => { const u = J.urban && J.urban.dentro(x, z) && J.urban.zonas.find((q) => q.dentro(x, z)); return Math.max(hf.height(x, z, true), u ? u.suelo(x, z) : -1e9, J.props.veredas ? J.props.veredas.cota(x, z) : -1e9); };
    for (let k = 0; k < 3; k++) J.frame();
    if (s.cx === undefined || s.libre) { // si el punto de vista o la línea de mira caen en un edificio, se gira alrededor
      const d = Math.hypot(cx - s.x, cz - s.z), a0 = Math.atan2(cx - s.x, cz - s.z);
      const tapado = (x, z) => (J.urban && J.urban.edificioEn(x, z)) || (J.props.buildingNear && J.props.buildingNear(x, z, 0.3)) || (J.cuadra && J.cuadra.techo(x, z, 0) > -1e9);
      for (const da of [0, 0.5, -0.5, 1.1, -1.1, 1.7, -1.7, 2.4, -2.4, 3.14]) {
        const x = s.x + Math.sin(a0 + da) * d, z = s.z + Math.cos(a0 + da) * d;
        if ([1, 0.75, 0.5, 0.3].every((k) => !tapado(s.x + (x - s.x) * k, s.z + (z - s.z) * k))) { cx = x; cz = z; break; }
      }
    }
    const g = y(s.x, s.z);
    c.position.set(cx, y(cx, cz) + (s.h ?? 1.7), cz); c.lookAt(s.x, g + (s.m ?? 1.4), s.z); c.updateMatrixWorld();
    J.city.update(c, J.env.elevation); J.infra?.update(c); J.env.update(c, 10, 0);
    for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c);
    if (J.monumentos) for (let k = 0; k < 200; k++) J.monumentos.update(c);
    J.canchas?.update(c); J.props.update(c, 0); J.urban?.update(c, J.env.elevation); J.armas.update(c, J.env.elevation); J.plazaNunoa.update(c, J.env.elevation);
    for (const id in J.models) J.models[id].root.visible = false;
    J.renderer.info.autoReset = false; J.renderer.info.reset();
    J.renderer.render(J.scene, c);
    const i = J.renderer.info.render, m = { calls: i.calls, tris: i.triangles };
    const img = J.renderer.domElement.toDataURL('image/jpeg', 0.86), mm = J.monumentos;
    if (mm) { // lo que suman los monumentos en esta misma vista: se dibuja otra vez sin ellos
      mm.group.visible = false; J.renderer.info.reset(); J.renderer.render(J.scene, c); mm.group.visible = true;
      m.sumaCalls = m.calls - i.calls; m.sumaTris = m.tris - i.triangles; m.peor = +mm.stats.peor.toFixed(1); m.vertices = mm.stats.vertices;
    }
    J.renderer.info.autoReset = true;
    return { img, m };
  }, { s, cx, cz });
  fs.writeFileSync(`${salida}/${s.n}.jpg`, Buffer.from(res.img.split(',')[1], 'base64'));
  medidas.push({ n: s.n, ...res.m });
  console.log(s.n, res.m.calls, res.m.tris, res.m.sumaCalls ?? '', res.m.sumaTris ?? '');
}
fs.writeFileSync(`${salida}/medidas.json`, JSON.stringify(medidas, null, 1));
console.log('avisos:', JSON.stringify([...new Set(avisos)].slice(0, 12)));
await nav.close(); servidor.close();
