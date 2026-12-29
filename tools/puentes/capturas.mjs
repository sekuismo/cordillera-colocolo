// Capturas de cruces en el juego real, con Chromium por software.
//   node tools/puentes/capturas.mjs sitios.jsonl carpeta [--sin]   (--sin: con ?puentes=0)
// Cada línea de sitios.jsonl: { nombre, x, z, ux, uz, hw } (punto del cruce y dirección de la calzada que pasa por abajo).
// Por sitio salen tres imágenes: desde la calzada mirando el puente, desde arriba del tablero y desde el aire.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [lista, salida, ...resto] = process.argv.slice(2), SIN = resto.includes('--sin'), PUERTO = +process.env.PUERTO || (SIN ? 8131 : 8132);
const sitios = fs.readFileSync(lista, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error') avisos.push(m.text()); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.goto(`http://localhost:${PUERTO}/?q=lo&sw=0${SIN ? '&puentes=0' : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });

for (const s of sitios) {
  await pag.evaluate((s) => { const J = window.__juego; J.player.teleport(s.x - s.ux * 12, s.z - s.uz * 12, Math.atan2(s.ux, s.uz)); J.env.setHour(15); }, s);
  let antes = '', iguales = 0;
  for (let i = 0; i < 120 && iguales < 6; i++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 4; k++) J.frame(); J.scene.visible = true;
      let n = 0, v = 0; J.scene.traverse((o) => { if (o.isMesh && o.geometry.attributes.position) { n++; v += o.geometry.attributes.position.count; } }); return n + '/' + v;
    });
    await pag.waitForTimeout(300);
    iguales = pendientes <= 0 && firma === antes ? iguales + 1 : 0; antes = firma;
  }
  for (const vista of ['abajo', 'arriba', 'aire']) {
    const png = await pag.evaluate(({ s, vista }) => {
      const J = window.__juego, c = J.camera, hf = J.hf;
      for (let k = 0; k < 2; k++) J.frame(); // deja todo armado; después la cámara se pone a mano
      let desde, hacia;
      if (vista === 'abajo') {
        // sobre la calzada, del lado derecho, mirando el puente
        const d = 38, lado = -Math.min(2.5, s.hw * 0.4), x = s.x - s.ux * d - s.uz * lado, z = s.z - s.uz * d + s.ux * lado;
        desde = [x, hf.height(x, z, true) + 2.2, z]; hacia = [s.x, hf.height(s.x, s.z, true) + 3.5, s.z];
      } else if (vista === 'aire') {
        // desde un costado y en altura, para ver el conjunto: pilares, rampas y empalmes
        const x = s.x - s.ux * 75 - s.uz * 60, z = s.z - s.uz * 75 + s.ux * 60;
        desde = [x, hf.height(s.x, s.z, true) + 55, z]; hacia = [s.x, hf.height(s.x, s.z, true) + 3, s.z];
      } else {
        const b = J.infra.bridges[s.i], st = J.infra._profile(b);
        let q = 0, m = 1e9; st.forEach((e, i) => { const d = Math.hypot(e.x - s.x, e.z - s.z); if (d < m) { m = d; q = i; } });
        // unos 20 m antes del cruce, parado en el tablero
        const en = (dist) => { let i = q, l = 0; while (i > 0 && l < dist) { l += st[i].s - st[i - 1].s; i--; } const a = st[i], n = st[i + 1] || a, f = l > dist && n !== a ? (l - dist) / (n.s - a.s) : 0; return [a.x + (n.x - a.x) * f, a.y + (n.y - a.y) * f, a.z + (n.z - a.z) * f]; };
        const p = en(24), o = st[q];
        desde = [p[0], p[1] + 1.7, p[2]]; hacia = [o.x, o.y + 0.7, o.z];
      }
      c.position.set(...desde); c.lookAt(...hacia); c.updateMatrixWorld();
      J.city.update(c, J.env.elevation); J.infra.update(c); J.env.update(c, 10, 0);
      for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
      J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c); J.props.update(c, 0);
      J.cat.group && (J.cat.group.visible = false);
      J.vida && (J.vida.group.visible = false); // el tráfico se dibuja relativo a la cámara del último cuadro: aquí saldría flotando
      J.renderer.render(J.scene, c);
      return J.renderer.domElement.toDataURL('image/png');
    }, { s, vista });
    fs.writeFileSync(`${salida}/${s.nombre}_${vista}.png`, Buffer.from(png.split(',')[1], 'base64'));
  }
  console.log(s.nombre, antes);
}
console.log('avisos:', [...new Set(avisos)].slice(0, 10));
await nav.close(); servidor.close();
