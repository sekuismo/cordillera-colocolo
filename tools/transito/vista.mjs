// Capturas y medidas del tránsito en el juego real, con Chromium por software.
//   node tools/transito/vista.mjs carpeta [--sin] [--solo 0,3] [--hora 8]
// Imprime por vista: órdenes de dibujo, triángulos y ms de tránsito por cuadro; al final, los errores de consola.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
import { CRUCES } from './simula.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2), salida = args[0], SIN = args.includes('--sin'), val = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const HORA = +val('--hora', 8), solo = val('--solo', null), PUERTO = +val('--puerto', SIN ? 8141 : 8142), SEG = +val('--seg', 25);
fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || /transito/.test(m.text())) avisos.push(m.text()); });
await pag.goto(`http://localhost:${PUERTO}/?q=${val("--q", "hi")}&sw=0${SIN ? '&transito=0' : ''}`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });

for (const [n, [nombre, lat, lon]] of CRUCES.entries()) {
  if (solo && !solo.split(',').includes(String(n))) continue;
  await pag.evaluate(({ lat, lon, HORA }) => { const J = window.__juego, m = J.hf.manifest || J.manifest, c = J.vida.hfm; window.__p = { lat, lon }; J.env.setHour(HORA); }, { lat, lon, HORA });
  const p = await pag.evaluate(async ({ lat, lon }) => { const J = window.__juego, m = await (await fetch('data/manifest.json')).json(), x = (lon - m.core.west) * m.mPerDegLon, z = (m.core.north - lat) * m.mPerDegLat; J.player.teleport(x, z, 0); return { x, z }; }, { lat, lon });
  // se deja cargar (calles, casas, red) y después se simulan SEG segundos de juego
  for (let i = 0; i < 25; i++) { await pag.evaluate(() => { for (let k = 0; k < 4; k++) window.__juego.frame(); }); await pag.waitForTimeout(350); }
  const r = await pag.evaluate(async ({ p, SEG }) => {
    const J = window.__juego, R = J.vida.autos, c = J.camera, hf = J.hf;
    // el cruce más grande cerca del punto
    let q = p, mejor = -1; for (const E of R.cruces?.values() || []) { const o = R.N[E[0].b]; if (E.length > 1 && Math.hypot(o.x - p.x, o.z - p.z) < 140) { const v = E.reduce((s, e) => s + e.n * e.v, 0); if (v > mejor) { mejor = v; q = { x: o.x, z: o.z, ux: E[0].fin[0], uz: E[0].fin[1] }; for (const e of E) if (e.n * e.v > q.v || !q.v) { q.v = e.n * e.v; q.ux = e.fin[0]; q.uz = e.fin[1]; } } } }
    const ux = q.ux ?? 0, uz = q.uz ?? -1, d = 24, x = q.x - ux * d + uz * 3.5, z = q.z - uz * d - ux * 3.5;
    const eje = () => { c.position.set(x, hf.height(x, z, true) + 2.3, z); c.lookAt(q.x, hf.height(q.x, q.z, true) + 1.8, q.z); c.updateMatrixWorld(); };
    J.player.teleport(x - ux * 8, z - uz * 8, Math.atan2(ux, uz));
    for (let i = 0; i < 40; i++) J.frame();
    eje(); J.cat && J.cat.group && (J.cat.group.visible = false);
    const lejos = { x: x - ux * 30, y: hf.height(x, z), z: z - uz * 30, size: 0.3 };
    let ms = 0, veces = 0;
    if (J.vida.transito) J.vida.transito.ux = 1e9; // como recién llegado: el cruce se puebla
    for (let i = 0; i < SEG * 30; i++) { const t0 = performance.now(); R.update(1 / 30, c, lejos, J.vida.uNoche.value); ms += performance.now() - t0; veces++; if (i % 3 === 0) J.vida.update(1 / 10, c, lejos, J.env.elevation); }
    J.objetos?.update(c); J.letreros?.update(1, x, z, c); J.env.update(c, 10, 0); J.city.update(c, J.env.elevation); J.props.update(c, 0);
    for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c); J.roadside.update(c); J.urban?.update(c, J.env.elevation);
    J.vida.update(1 / 30, c, lejos, J.env.elevation);
    J.renderer.info.autoReset = false; J.renderer.info.reset(); J.renderer.render(J.scene, c);
    const png = J.renderer.domElement.toDataURL('image/jpeg', 0.82), info = { ordenes: J.renderer.info.render.calls, tri: J.renderer.info.render.triangles };
    // lo nuevo, aislado: el mismo cuadro sin las mallas de transito.js
    const mallas = J.vida.transito?.formas?.meshes || [], estaban = mallas.map((m) => m.visible); mallas.forEach((m) => (m.visible = false));
    J.renderer.info.reset(); J.renderer.render(J.scene, c); info.nuevas = info.ordenes - J.renderer.info.render.calls; info.triNuevos = info.tri - J.renderer.info.render.triangles; mallas.forEach((m, i) => (m.visible = estaban[i]));
    J.renderer.info.autoReset = true;
    let cerca = null;
    const cabeza = J.vida.transito?.cabezas.filter((k) => !k.urbano && k.tipo === 0 && Math.hypot(k.x - q.x, k.z - q.z) < 40)[0];
    if (cabeza) { c.position.set(cabeza.x - Math.sin(cabeza.giro) * 9, hf.height(cabeza.x, cabeza.z, true) + 3.4, cabeza.z - Math.cos(cabeza.giro) * 9); c.lookAt(cabeza.x, hf.height(cabeza.x, cabeza.z, true) + 3.5, cabeza.z); c.updateMatrixWorld(); J.objetos.cx = 1e9; J.objetos.update(c); J.env.update(c, 10, 0); J.vida.update(1 / 30, c, lejos, J.env.elevation); J.renderer.render(J.scene, c); cerca = J.renderer.domElement.toDataURL('image/jpeg', 0.82); }
    return { png, cerca, ...info, ms: +(ms / veces).toFixed(3), autos: R.lista.filter((g) => !g.fijo).length, motos: R.lista.filter((g) => g.moto).length, x: Math.round(x), z: Math.round(z), rumbo: Math.round((Math.atan2(ux, -uz) * 180) / Math.PI + 360) % 360, t: J.vida.transito ? { ...J.vida.transito.stats, cabezas: J.vida.transito.cabezas.length, bicis: J.vida.transito.bicis.length, peatones: J.vida.transito.peatones.length } : null };
  }, { p, SEG });
  fs.writeFileSync(`${salida}/${String(n).padStart(2, '0')}.jpg`, Buffer.from(r.png.split(',')[1], 'base64'));
  if (r.cerca) fs.writeFileSync(`${salida}/${String(n).padStart(2, '0')}_luz.jpg`, Buffer.from(r.cerca.split(',')[1], 'base64'));
  delete r.png; delete r.cerca; console.log(n, nombre, JSON.stringify(r));
}
if (args.includes('--catalogo')) { // los tipos nuevos puestos en fila en la última calle cargada, para mirarlos de cerca
  const png = await pag.evaluate(async () => {
    const J = window.__juego, R = J.vida.autos, T = J.vida.transito, c = J.camera, hf = J.hf;
    const F = await import('./src/transito_formas.js'), A = await import('./src/autos2.js');
    const E = [...R.cruces.values()].filter((E) => E.length > 2)[0], o = R.N[E[0].b], ux = E[0].fin[0], uz = E[0].fin[1];
    const x = o.x - ux * 22, z = o.z - uz * 22, id = (n) => A.MODELOS.indexOf(n), blanco = 0xd8d8d8;
    const fila = [['moto', F.MOTO, null, -7.5], ['bici', F.BICI, null, -5.6], ['gas', F.GAS, 'camioneta', -2.6], ['basura', F.BASURA, 'camion', 1.6], ['escolar', F.ESCOLAR, 'furgon', 5.6]];
    const lista = R.lista.splice(0), bicis = T.bicis.splice(0); T.cabezas.length = 0;
    const y = hf.height(x, z, true), giro = Math.atan2(uz, -ux) - 0.55;
    for (const [n, extra, mod, d] of fila) {
      const px = x - uz * d, pz = z + ux * d, g = { x: px, z: pz, y: hf.height(px, pz, true), fx: Math.sin(giro), fz: Math.cos(giro), inc: 0, pres: 1, sol: 1, freno: 0, n: 2, moto: !mod, m: 0, extra, mod: mod ? id(mod) : undefined, largo: 1, alto: 1, c0: n === 'basura' ? 0xc0c0c0 : blanco, c1: n === 'basura' ? 0x20603a : blanco, andado: 0, v: 0, g: 0, d: 8, debe: 0, wx: 0, wz: 0, parada: -1, fl: 1 };
      if (n === 'bici') T.bicis.push({ x: px, z: pz, y: g.y, fx: g.fx, fz: g.fz, pres: 1, sol: 1, c: 1 }); else R.lista.push(g);
    }
    c.position.set(x - ux * 11, y + 2.4, z - uz * 11); c.lookAt(x, y + 1, z); c.updateMatrixWorld();
    J.vida.group.visible = true; const f = c.getWorldDirection(J.vida._ver); J.vida.flota.empieza(); J.vida.sombras.n = 0; R.dibuja(c, J.vida.sombras, f, 0); J.vida.flota.cierra(); J.vida.sombras.cierra(); J.env.update(c, 10, 0); J.city.update(c, J.env.elevation); J.props.update(c, 0); J.terrain.update(c); for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
    J.renderer.render(J.scene, c); const png = J.renderer.domElement.toDataURL('image/jpeg', 0.85); R.lista.length = 0; R.lista.push(...lista); T.bicis.push(...bicis); return png;
  });
  fs.writeFileSync(`${salida}/catalogo.jpg`, Buffer.from(png.split(',')[1], 'base64'));
}
console.log('avisos:', [...new Set(avisos)].slice(0, 10));
await nav.close(); servidor.close();
