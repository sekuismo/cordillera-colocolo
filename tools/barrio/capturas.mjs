// Láminas de 18 calles comerciales en el juego real (Chromium por software), con y sin la vida de barrio desde el mismo punto.
//   node tools/barrio/capturas.mjs <carpeta> [--sitios Franklin,Meiggs] [--q hi|lo] [--puerto 8140]
// Deja <sitio>_dia.png, <sitio>_dia_antes.png (y _noche en seis) y medidas.json: órdenes, triángulos, armado y el punto usado.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { servir, RAIZ } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const args = process.argv.slice(2), op = (n, d = null) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const salida = args[0], Q = op('q', 'hi'), PUERTO = +op('puerto', 8140), solo = op('sitios');
export const SITIOS = [['Franklin', -33.4757, -70.6480, 1], ['San Diego', -33.4605, -70.6507], ['Diez de Julio', -33.4527, -70.6420], ['Bandera', -33.4368, -70.6524], ['Meiggs', -33.4548, -70.6748, 1],
  ['Patronato', -33.4305, -70.6428, 1], ['Irarrazaval', -33.4545, -70.6000, 1], ['Manuel Montt', -33.4385, -70.6200], ['Gran Avenida', -33.4985, -70.6565], ['Puente Alto', -33.6105, -70.5755, 1],
  ['San Bernardo', -33.5930, -70.7045], ['Maipu', -33.5105, -70.7570, 1], ['La Cisterna', -33.5320, -70.6640], ['Recoleta', -33.4120, -70.6425], ['Independencia', -33.4155, -70.6655], ['San Pablo', -33.4440, -70.7240], ['Quilin', -33.4885, -70.5920], ['Apoquindo', -33.4150, -70.5840]];

const M = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/manifest.json'), 'utf8'));
// el punto con más locales juntos a menos de 300 m del que se pide
function centro(lat, lon) {
  const X = (lon - M.core.west) * M.mPerDegLon, Z = (M.core.north - lat) * M.mPerDegLat, l = [];
  for (let i = Math.floor((X - 300) / 4096); i <= Math.floor((X + 300) / 4096); i++) for (let j = Math.floor((Z - 300) / 4096); j <= Math.floor((Z + 300) / 4096); j++) {
    const f = path.join(RAIZ, `data/zones/pois/${i}_${j}.json`); if (!fs.existsSync(f)) continue;
    for (const [, k, x, z] of JSON.parse(fs.readFileSync(f))) if (k <= 1) { const a = x + i * 4096, b = z + j * 4096; if (Math.hypot(a - X, b - Z) < 300) l.push([a, b]); }
  }
  let mejor = [X, Z], n = 0;
  for (const [a, b] of l) { const c = l.filter(([x, z]) => Math.hypot(x - a, z - b) < 35).length; if (c > n) { n = c; mejor = [a, b]; } }
  return mejor;
}

fs.mkdirSync(salida, { recursive: true });
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
pag.setDefaultTimeout(900000);
const avisos = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || /barrio/i.test(m.text())) avisos.push(m.text() + ' ' + (m.location()?.url || '').slice(0, 90)); });
let pendientes = 0;
pag.on('request', () => pendientes++); pag.on('requestfinished', () => pendientes--); pag.on('requestfailed', () => pendientes--);
await pag.route(/arcgisonline|arcgis\.com/, (r) => r.abort());
await pag.goto(`http://localhost:${PUERTO}/?q=${Q}&sw=0&dia=2`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => { const J = window.__juego; J.renderer.setAnimationLoop(null); J.start(); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false; });
await pag.waitForFunction(() => window.__juego.barrio, null, { polling: 500 }); // se baja al jugar

const espera = async () => {
  let antes = '', iguales = 0;
  for (let i = 0; i < 240 && iguales < 6; i++) {
    const e = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let k = 0; k < 6; k++) J.frame(); J.scene.visible = true;
      return { firma: [J.signs.mesh.geometry.instanceCount, J.comercios.mesh.geometry.instanceCount, J.barrio.malla.geometry.drawRange.count, !!J.signs.obra, !!J.barrio.obra, J.props.zoneVersion].join('/'), falta: J.zones.loading.size + J.zones.queue.length + J.props.jobs.length, casas: J.props.buildingNear(J.player.x, J.player.z, 60) ? 1 : 0 };
    });
    await pag.waitForTimeout(400);
    iguales = pendientes <= 0 && !e.falta && e.casas && e.firma === antes ? iguales + 1 : 0; antes = e.firma;
  }
};
const dibuja = (cam, hora, con) => pag.evaluate(({ cam, hora, con }) => {
  const J = window.__juego, c = J.camera, B = J.barrio;
  J.env.setHour(hora); J.renderer.setPixelRatio(1); J.renderer.setSize(960, 540, false); c.aspect = 16 / 9;
  c.position.set(...cam.desde); c.lookAt(...cam.hacia); c.fov = 60; c.updateProjectionMatrix(); c.updateMatrixWorld();
  J.env.update(c, 10, 0); J.city.update(c, J.env.elevation); J.infra?.update(c);
  for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
  J.terrain.update(c); J.roadside.update(c); J.objetos?.update(c); J.props.update(c, 0); J.urban?.update(c, J.env.elevation);
  B.cuando = 0; B.cx = 1e9; for (let k = 0; k < 4000; k++) { B.update(c); if (!B.obra && k > 1) break; }
  J.signs.uniforms.uCamRel.value.copy(c.position).sub(J.signs.mesh.position); J.signs.uniforms.uCamY.value = c.position.y;
  J.comercios.uniforms.uCamRel.value.copy(c.position).sub(J.comercios.mesh.position); J.comercios.uniforms.uCamY.value = c.position.y;
  J.letreros.uniforms.uCamRel.value.copy(c.position).sub(J.letreros.group.position);
  J.cat.group && (J.cat.group.visible = false); if (J.cat.root) J.cat.root.visible = false;
  J.vida && (J.vida.group.visible = false); J.npcs.group.visible = false;
  B.group.visible = con; J.renderer.info.autoReset = false; J.renderer.info.reset();
  J.renderer.render(J.scene, c);
  const r = { calls: J.renderer.info.render.calls, tris: J.renderer.info.render.triangles };
  J.renderer.info.autoReset = true; B.group.visible = true;
  return { png: J.renderer.domElement.toDataURL('image/png'), r };
}, { cam, hora, con });

// armado en frío: cada update() como un cuadro, con su presupuesto
const arma = () => pag.evaluate(() => {
  const J = window.__juego, B = J.barrio, t = [];
  B.obra = null; B.cache.clear(); B.sello = ''; B.juego = ''; B.cx = 1e9; B.cuando = 0;
  for (let k = 0; k < 4000; k++) { const a = performance.now(); B.update(J.camera); t.push(performance.now() - a); if (!B.obra && k > 1) break; }
  t.sort((a, b) => a - b);
  return { todos: t.map((v) => +v.toFixed(2)), cuadros: t.length, p95: +t[Math.floor(t.length * 0.95)].toFixed(2), peor: +t[t.length - 1].toFixed(1) };
});

const medidas = [];
// --cerca rev.json: primeros planos de cada tipo de cosa, en un lugar que anotó revisa.mjs
if (op('cerca')) {
  const R = JSON.parse(fs.readFileSync(op('cerca'))), HORA = { completos: 21, sopaipillas: 17.5, giga: 15 };
  for (const tipo of (op('tipos') || 'sopaipillas,mote,completos,kiosco,flores,lustrabotas,pano,totem,medianero,giga,reja,frutas').split(',')) {
    const l = R.donde[tipo]; if (!l) continue;
    const [x, z, y, nx, nz] = l[Math.floor(l.length / 2 + +op('i', 0)) % l.length], hora = HORA[tipo] || 15;
    await pag.evaluate(({ x, z }) => { const J = window.__juego; J.player.teleport(x, z, 0); J.env.setHour(15); }, { x, z });
    await espera();
    const alto = tipo === 'medianero' || tipo === 'giga', D = alto ? 11 : tipo === 'totem' ? 7 : 3.8, lat = alto ? 3 : tipo === 'totem' ? 4 : 1.6;
    let cam = { desde: [x + nx * D + nz * lat, (alto ? y - 2 : y + 1.65), z + nz * D - nx * lat], hacia: [x, alto ? y : y + (tipo === 'totem' ? 2.4 : 0.95), z] };
    if (alto || tipo === 'totem') { // desde la calle, para no quedar dentro de la casa del lado
      const p = await pag.evaluate(({ x, z, nx, nz, alto }) => { const J = window.__juego; J.barrio.propias ||= new Map(); const E = J.barrio._entorno();
        for (const D of [6, 9, 4, 12]) for (const L of [9, -9, 6, -6, 13, -13]) { const a = x + nx * D + nz * L, b = z + nz * D - nx * L; if (J.props.streets.pisa(a, b) && [0.2, 0.4, 0.6, 0.8, 1].every((k) => !E.enCasa(x + nx * 0.3 + (a - x) * k, z + nz * 0.3 + (b - z) * k, 0.3))) return [a, E.suelo(a, b) + 1.65, b]; }
        return null; }, { x, z, nx, nz, alto });
      if (p) cam = { desde: p, hacia: cam.hacia };
    }
    const b = await dibuja(cam, hora, true); fs.writeFileSync(`${salida}/cerca_${tipo}.png`, Buffer.from(b.png.split(',')[1], 'base64'));
    console.log('cerca', tipo, x, z);
  }
  console.log('avisos:', [...new Set(avisos)].slice(0, 15)); await nav.close(); servidor.close(); process.exit(0);
}
for (const [nombre, lat, lon, noche] of SITIOS) {
  if (solo && !solo.split(',').includes(nombre)) continue;
  const [x, z] = centro(lat, lon), t0 = Date.now();
  await pag.evaluate(({ x, z }) => { const J = window.__juego; J.player.teleport(x, z, 0); J.env.setHour(17); J.barrio.stats.cuadros.length = 0; J.barrio.stats.peor = 0; }, { x, z });
  await espera();
  // el local con más cosas distintas a la vista, mirado desde la calle en escorzo
  const cam = await pag.evaluate(({ x, z }) => {
    const J = window.__juego, B = J.barrio, E = (B.propias ||= new Map(), B._entorno()), hora = 17;
    B.obra = null; B.guarda = true; B.cache.clear(); B.cx = 1e9; B.cuando = 0; J.camera.position.set(x, J.hf.height(x, z, true) + 2, z);
    for (let k = 0; k < 6000; k++) { B.update(J.camera); if (!B.obra && k > 1) break; }
    let mejor = null, mp = -1;
    const piezas = B.puestas.filter((G) => G.M && G.f);
    for (const holgado of [false, true]) for (const G of piezas) {
      if ((holgado && mp > -1) || Math.hypot(G.f.x - x, G.f.z - z) > 70) continue;
      const f = G.f, tx = f.nz, tz = -f.nx;
      const vecinos = piezas.filter((o) => Math.abs((o.f.x - f.x) * tx + (o.f.z - f.z) * tz) < 12 && Math.abs((o.f.x - f.x) * f.nx + (o.f.z - f.z) * f.nz) < 3);
      const tipos = vecinos.flatMap((o) => o.M.cosas.filter((c) => c.a_ !== 'muro' || ['pintado', 'cajaluz', 'toldo', 'reja', 'cortina'].includes(c.t)));
      const st = J.props.streets.nearest(f.x, f.z, 30); if (!st) continue;
      const vereda = tipos.filter((c) => c.a_ === 'vereda').length;
      const p = vereda * 4 + new Set(tipos.map((c) => c.t)).size * 2 + tipos.length * 0.3 - Math.max(0, st.d - 14);
      const nx = f.nx, nz = f.nz; if (st.d - st.hw > (holgado ? 22 : 9)) continue; const D = Math.min(12, Math.max(5.5, st.d - st.hw + 3));
      for (const [lado, L] of [[1, 7], [-1, 7], [1, 4], [-1, 4]]) {
        const cx = f.x + nx * D + tx * lado * L, cz = f.z + nz * D + tz * lado * L;
        const libre = [0.08, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.9, 1].every((k) => { const qx = f.x + (cx - f.x) * k, qz = f.z + (cz - f.z) * k; return !E.enCasa(qx, qz, 0.2) && !E.cruzaCierro(f.x + nx * 0.3, f.z + nz * 0.3, cx, cz) && (holgado || !E.estorba(qx, qz, k > 0.8 ? 1.6 : 0.4)); });
        if (libre && p + L * 0.1 > mp) { mp = p + L * 0.1; mejor = { desde: [cx, E.suelo(cx, cz) + 1.65, cz], hacia: [f.x + tx * lado * -0.5, f.g + 1.45, f.z + tz * lado * -0.5], n: G.q.n, r: G.q.r, cosas: tipos.map((c) => c.t) }; }
      }
    }
    B.guarda = false; return mejor;
  }, { x, z });
  if (!cam) { console.log(nombre, 'sin local a la vista'); medidas.push({ nombre, x, z, sin: true }); continue; }
  await pag.evaluate(({ c }) => { const J = window.__juego; J.player.teleport(c.desde[0], c.desde[2], 0); }, { c: cam });
  await espera();
  const m = { nombre, x: +cam.desde[0].toFixed(1), z: +cam.desde[2].toFixed(1), rumbo: Math.round((Math.atan2(cam.hacia[0] - cam.desde[0], -(cam.hacia[2] - cam.desde[2])) * 180 / Math.PI + 360) % 360), cam, horas: {} };
  for (const [sufijo, hora] of noche ? [['dia', 17], ['noche', 22.5]] : [['dia', 17]]) {
    const a = await dibuja(cam, hora, false), b = await dibuja(cam, hora, true), id = nombre.toLowerCase().replace(/ /g, '_');
    fs.writeFileSync(`${salida}/${id}_${sufijo}_antes.png`, Buffer.from(a.png.split(',')[1], 'base64'));
    fs.writeFileSync(`${salida}/${id}_${sufijo}.png`, Buffer.from(b.png.split(',')[1], 'base64'));
    m.horas[sufijo] = { antes: a.r, despues: b.r };
  }
  Object.assign(m, await arma(), await pag.evaluate(() => { const s = window.__juego.barrio.stats; return { tris: s.tris, locales: s.locales }; }));
  medidas.push(m);
  console.log(nombre, cam.n, cam.r, m.locales, m.tris, JSON.stringify(m.horas.dia), 'p95', m.p95, ((Date.now() - t0) / 1000).toFixed(0) + 's', cam.cosas.join(' '));
  fs.writeFileSync(`${salida}/medidas.json`, JSON.stringify({ medidas, avisos: [...new Set(avisos)] }, null, 1));
}
console.log('avisos:', [...new Set(avisos)].slice(0, 15));
await nav.close(); servidor.close();
