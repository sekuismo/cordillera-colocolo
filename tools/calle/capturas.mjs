// Láminas a la altura de los ojos en el juego real (Chromium por software), con y sin la calle, y las mediciones: órdenes de
// dibujo y triángulos con y sin, tiempo de armado por cuadro, y que lo pegado a los postes toque su poste.
//   node tools/calle/capturas.mjs carpeta [--solo nombre,nombre] [--liviana] [--puerto 8140] [--antes] [--fijos puntos.json]
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { servir } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const [salida, ...r] = process.argv.slice(2), op = (n, d = null) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const solo = op('solo')?.split(','), detalle = op('detalle')?.split(','), deNoche = r.includes('--noche'), LIV = r.includes('--liviana'), PUERTO = +op('puerto', 8140);
// nombre, latitud, longitud, hora
const LUGARES = [
  ['puente_alto', -33.6005, -70.5785, 16], ['la_pintana', -33.5835, -70.6320, 20.3], ['maipu', -33.5105, -70.7560, 11], ['quinta_normal', -33.4330, -70.6950, 16],
  ['nunoa', -33.4590, -70.5960, 11], ['providencia', -33.4375, -70.6180, 16], ['las_condes', -33.4150, -70.5700, 11], ['la_florida', -33.5300, -70.5850, 16],
  ['yungay', -33.4400, -70.6725, 17], ['recoleta', -33.4060, -70.6420, 16], ['san_bernardo', -33.5950, -70.7020, 11], ['colina', -33.2030, -70.6750, 16],
  ['penalolen', -33.4850, -70.5450, 16], ['san_miguel', -33.4970, -70.6520, 20.3], ['cerro_navia', -33.4230, -70.7350, 16], ['vitacura', -33.3900, -70.5800, 11],
  ['independencia', -33.4150, -70.6620, 16], ['lo_espejo', -33.5230, -70.6900, 11],
  ['caseta', -33.38967, -70.54692, 16], // una entrada con caseta, para sus primeros planos
].filter((l) => !solo || solo.includes(l[0]));
fs.mkdirSync(salida, { recursive: true });
const fijos = op('fijos') ? JSON.parse(fs.readFileSync(op('fijos'), 'utf8')) : {};
const M = JSON.parse(fs.readFileSync(new URL('../../data/manifest.json', import.meta.url), 'utf8'));
const servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const pag = await nav.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1, serviceWorkers: 'block' });
const avisos = [], res = [];
pag.on('pageerror', (e) => avisos.push('PAGEERROR ' + e.message));
pag.on('console', (m) => { if (m.type() === 'error' || /\[calle\]/.test(m.text())) avisos.push(m.text()); });
await pag.goto(`http://localhost:${PUERTO}/?sw=0&q=${LIV ? 'lo' : 'hi'}&sombras=0`);
await pag.waitForFunction(() => window.__juego && !document.querySelector('#start').hidden, null, { timeout: 900000, polling: 1000 });
await pag.evaluate(() => {
  const J = window.__juego; J.start(); J.renderer.setAnimationLoop(null); J.ui.closeCard?.(); J.env.auto = false; J.env.forceStorm = false;
  if (J.calle) { J.calle.guarda = true; const u = J.calle.update.bind(J.calle); window.__t = []; J.calle.update = (c) => { const t = performance.now(), armando = !!J.calle.obra; u(c); if (armando) window.__t.push(performance.now() - t); }; }
});

for (const [nombre, lat, lon, hora] of LUGARES) {
  const x = (lon - M.core.west) * M.mPerDegLon, z = (M.core.north - lat) * M.mPerDegLat, t0 = Date.now();
  await pag.evaluate(({ x, z, hora }) => { const J = window.__juego; J.env.setHour(hora); J.player.teleport(x, z, 0); }, { x, z, hora: deNoche ? 19.6 : hora });
  let antes = '', iguales = 0;
  for (let k = 0; k < 150 && iguales < 4; k++) {
    const firma = await pag.evaluate(() => {
      const J = window.__juego; J.scene.visible = false; for (let i = 0; i < 6; i++) J.frame(); J.scene.visible = true;
      return [J.props.jobs.length, J.props.zoneVersion, J.calle?.stats.tris, J.roadside.stats.poles, !!J.roadside.job, J.props.veredas?.mallas.size].join('/');
    });
    await pag.waitForTimeout(250);
    iguales = firma === antes && firma.startsWith('0/') ? iguales + 1 : 0; antes = firma;
  }
  const d = await pag.evaluate(({ x, z, fijo }) => {
    const J = window.__juego, c = J.camera, hf = J.hf, P = J.props;
    // un portón con vereda cerca del punto pedido, visto desde la calle a unos 4 m
    let m = null, md = 1e9;
    for (const [, p] of P.types[8].cache) for (let i = 0; i < p.length; i += 6) {
      const tipo = Math.floor(p[i + 5]); if (tipo < 3 || tipo > 5 || p[i + 4] < 2.3 || p[i + 3] > 50) continue;
      const s = P.streets.nearest(p[i], p[i + 2], 20); if (!s) continue;
      const g = p[i + 3], co = Math.cos(g), si = Math.sin(g), punta = si * -s.nx + co * -s.nz; if (Math.abs(punta) < 0.9) continue;
      const k = punta > 0 ? 1 : -1, nx = si * k, nz = co * k;
      const v = P.veredas?.en(p[i] + nx * 1.2, p[i + 2] + nz * 1.2), dist = Math.hypot(p[i] - x, p[i + 2] - z) + (v ? 0 : 150);
      if (dist < md) { md = dist; m = { x: p[i], y: p[i + 1] + 0.15, z: p[i + 2], nx, nz }; }
    }
    let desde, hacia;
    if (fijo) ({ desde, hacia } = fijo);
    else {
      if (!m) return null;
      const rx = m.nz, rz = -m.nx, D = 3.9;
      const ex = m.x + m.nx * D + rx * 2.8, ez = m.z + m.nz * D + rz * 2.8;
      desde = [ex, m.y + 1.65, ez]; hacia = [m.x - rx * 1.2 + m.nx * 0.4, m.y + 0.95, m.z - rz * 1.2 + m.nz * 0.4];
    }
    return { desde, hacia };
  }, { x, z, fijo: fijos[nombre] || null });
  if (detalle) { // primeros planos: la cosa más cercana de cada tipo, mirada desde la calle
    const vistas = await pag.evaluate(({ tipos, d }) => {
      const J = window.__juego, c = J.camera; c.position.set(...d.desde); c.updateMatrixWorld(); J.calle.cuando = -1e9; J.calle.cx = 1e9; do J.calle.update(c); while (J.calle.obra);
      const todo = J.calle.puestas.flatMap((G) => G.M?.cosas || []);
      return tipos.map((t) => {
        const l = todo.filter((q) => q.t === t); if (!l.length) return null;
        const q = l[0], s = J.props.streets.nearest(q.x, q.z, 40); if (!s) return null;
        let nx = -s.nx, nz = -s.nz; const D = q.a === 'casa' ? 4.5 : 2.4;
        if (q.a === 'poste') { nx = q.x - q.p.x; nz = q.z - q.p.z; const l2 = Math.hypot(nx, nz) || 1; nx /= l2; nz /= l2; }
        return { t, desde: [q.x + nx * D + nz * D * 0.3, q.y + (q.a === 'vereda' ? 1.4 : 0.5), q.z + nz * D - nx * D * 0.3], hacia: [q.x, q.y + 0.1, q.z] };
      }).filter(Boolean);
    }, { tipos: detalle, d });
    for (const v of vistas) {
      const png = await pag.evaluate(({ desde, hacia }) => {
        const J = window.__juego, c = J.camera; c.position.set(...desde); c.lookAt(...hacia); c.updateMatrixWorld(); J.cat.root.visible = false; if (J.vida) J.vida.group.visible = false;
        J.terrain.update(c); for (let k = 0; k < 80; k++) { J.props.update(c, 0); J.roadside.update(c); }
        J.calle.cuando = -1e9; J.calle.cx = 1e9; do J.calle.update(c); while (J.calle.obra); J.env.update(c, 10, 0); J.renderer.render(J.scene, c);
        return J.renderer.domElement.toDataURL('image/jpeg', 0.82);
      }, v);
      fs.writeFileSync(`${salida}/${nombre}_${v.t}.jpg`, Buffer.from(png.split(',')[1], 'base64'));
    }
    console.log(nombre, vistas.map((v) => v.t).join(' ')); continue;
  }
  if (!d) { console.log(nombre, 'sin portón cerca'); res.push({ nombre, sin: true }); continue; }
  const o = await pag.evaluate(({ desde, hacia }) => {
    const J = window.__juego, c = J.camera;
    c.position.set(...desde); c.lookAt(...hacia); c.updateMatrixWorld();
    J.cat.root.visible = false; if (J.vida) J.vida.group.visible = false;
    J.city.update(c, J.env.elevation); J.env.update(c, 10, 0);
    for (let k = 0; k < 3; k++) J.overlay.update(J.renderer, c.position);
    J.terrain.update(c);
    for (let k = 0; k < 600; k++) {
      J.roadside.update(c); J.props.update(c, 0); J.props.accesos?.update(); J.calle?.update(c);
      if (k > 60 && J.calle && !J.calle.obra && J.props.jobs.length === 0 && Math.hypot(c.position.x - J.calle.cx, c.position.z - J.calle.cz) < 1) break;
    }
    if (J.calle) { J.calle.cuando = -1e9; J.calle.cx = 1e9; do J.calle.update(c); while (J.calle.obra); }
    J.objetos && (J.objetos.cuando = -1e9, J.objetos.update(c)); // la malla de objetos va relativa a la cámara
    const pinta = () => { J.renderer.info.autoReset = false; J.renderer.info.reset(); J.renderer.render(J.scene, c); const i = J.renderer.info.render; return { ordenes: i.calls, tris: i.triangles, png: J.renderer.domElement.toDataURL('image/jpeg', 0.82) }; };
    const con = pinta(); let sin = null;
    if (J.calle) { J.calle.group.visible = false; sin = pinta(); J.calle.group.visible = true; }
    // lo pegado a los postes y brazos, contra su poste; y lo de las entradas
    let flota = 0, cosas = {};
    for (const G of J.calle?.puestas || []) for (const q of G.M?.cosas || []) {
      cosas[q.t] = (cosas[q.t] || 0) + 1;
      if (q.a === 'poste' && Math.hypot(q.x - q.p.x, q.z - q.p.z) > 0.32) flota++;
      if (q.a === 'brazo' && Math.hypot(q.x - q.p.x, q.z - q.p.z) > q.p.brazo) flota++;
    }
    return { con, sin, flota, cosas, stats: J.calle?.stats };
  }, d);
  const guarda = (f, u) => fs.writeFileSync(`${salida}/${f}.jpg`, Buffer.from(u.split(',')[1], 'base64'));
  guarda(nombre, o.con.png); if (o.sin && r.includes('--antes')) guarda(nombre + '_antes', o.sin.png);
  const [dx, , dz] = d.hacia.map((v, i) => v - d.desde[i]), rumbo = Math.round((Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360);
  const fila = { nombre, x: +d.desde[0].toFixed(1), z: +d.desde[2].toFixed(1), rumbo, ...d, ordenes: o.sin ? o.con.ordenes - o.sin.ordenes : 0, tris: o.sin ? o.con.tris - o.sin.tris : 0, deOrdenes: o.sin?.ordenes, deTris: o.sin?.tris, flota: o.flota, cosas: o.cosas, seg: (Date.now() - t0) / 1000 };
  res.push(fila); console.log(JSON.stringify({ nombre, rumbo, ordenes: fila.ordenes, tris: fila.tris, flota: o.flota, seg: fila.seg }));
}
const t = await pag.evaluate(() => (window.__t || []).sort((a, b) => a - b));
const tiempos = t.length ? { n: t.length, p50: +t[t.length >> 1].toFixed(2), p95: +t[Math.floor(t.length * 0.95)].toFixed(2), max: +t[t.length - 1].toFixed(2) } : null;
console.log('armado ms por cuadro:', JSON.stringify(tiempos));
console.log('avisos:', [...new Set(avisos)].slice(0, 10));
fs.writeFileSync(`${salida}/medidas.json`, JSON.stringify({ liviana: LIV, tiempos, avisos: [...new Set(avisos)], lugares: res }, null, 1));
await nav.close(); servidor.close();
