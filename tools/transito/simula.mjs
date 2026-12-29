// Simulación sin navegador del tránsito real del juego en 12 cruces.
//   node tools/transito/simula.mjs                  los 12, en procesos a la vez
//   node tools/transito/simula.mjs 3 [--min 10] [--hora 8] [--antes] [--ver]    uno solo (--antes: el tránsito de vida.js)
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFile } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(aqui, '../..');
export const CRUCES = [
  ['Alameda con Santa Rosa', -33.4440, -70.6466], ['Centro: Compañía con Morandé', -33.4385, -70.6530], ['Providencia con Pedro de Valdivia', -33.4262, -70.6110],
  ['Irarrázaval con Pedro de Valdivia', -33.4545, -70.6046], ['Ñuñoa: plaza', -33.4558, -70.5935], ['La Florida: Vicuña Mackenna', -33.5190, -70.5990],
  ['Puente Alto: Concha y Toro', -33.6096, -70.5756], ['San José de Maipo: plaza', -33.6418, -70.3535], ['Maipú: Pajaritos', -33.5095, -70.7570],
  ['San Miguel: Gran Avenida', -33.4975, -70.6515], ['Apoquindo con Tobalaba', -33.4180, -70.6010], ['Independencia', -33.4150, -70.6660],
];
const args = process.argv.slice(2), num = (k, d) => { const i = args.indexOf(k); return i >= 0 ? +args[i + 1] : d; };
globalThis.PARTE_CERCA = num('--parte', 0); const MIN = num('--min', 10), HORA = num('--hora', 8), ANTES = args.includes('--antes'), ANIMAL = args.includes('--animal'), VER = args.includes('--ver');

export async function monta(busqueda = '?gente=0') {
  delete globalThis.document;
  const { montar } = await import(pathToFileURL(path.join(repo, 'tools/huella/arnes.mjs')).href);
  const J = await montar({ repo, busqueda }), { hf, data, manifest, THREE } = J;
  const imp = (f) => import(pathToFileURL(path.join(repo, 'src', f)).href);
  const { Carve, makeBase, CLASSES } = await imp('carve.js');
  const lineas = {}; for (const k of CLASSES) if (data.lines[k]) lineas[k] = data.lines[k];
  hf.carve = Carve.build({ lines: lineas, bridges: data.infra.bridges, manifest, base: makeBase(manifest, data.core, data.ctx), flat: data.urban ? data.urban.map(({ rect: [x0, z0, x1, z1] }) => ({ x0, z0, x1, z1, drop: 0.35 })) : null });
  globalThis.document = { querySelector: () => null };
  return { ...J, imp };
}

// Los pasos, semáforos y PARE, leídos como los tienen el juego en memoria.
async function senas(J) {
  const b = fs.readFileSync(path.join(repo, 'data/cruces.bin')), N = b.length / 12, p = new Float32Array(N * 4), tipo = new Float32Array(N);
  for (let i = 0; i < N; i++) { const o = i * 12; p[i * 4] = b.readInt32LE(o) / 10; p[i * 4 + 1] = b.readInt32LE(o + 4) / 10; p[i * 4 + 2] = b.readInt16LE(o + 8) / 10000; p[i * 4 + 3] = b.readUInt8(o + 10) / 10; tipo[i] = b.readUInt8(o + 11); }
  const { leer } = await J.imp('objetos_calle.js'), celdas = new Map(), zones = new Map(), zonas = new Map(), ceden = JSON.parse(fs.readFileSync(path.join(repo, 'data/carteles/ceden.json'))), { leer: leeCarteles } = await J.imp('carteles_datos.js');
  return {
    overlay: { pasos: [{ x0: 0, z0: 0, p, tipo }] }, objetos: { celdas }, letreros: { zones, cede: (o) => o.k >= 0 && o.k <= 2 && ceden.some((c) => Math.abs(c[0] - o.x) < 0.3 && Math.abs(c[1] - o.z) < 0.3) }, carteles: { zonas },
    cerca(x, z) {
      this.overlay.pasos[0].x0 = x - 1024; this.overlay.pasos[0].z0 = z - 1024;
      for (let i = Math.floor((x - 600) / 4096); i <= Math.floor((x + 600) / 4096); i++) for (let j = Math.floor((z - 600) / 4096); j <= Math.floor((z + 600) / 4096); j++) {
        const f = path.join(repo, `data/objetos_calle/${i}_${j}.bin`); if (fs.existsSync(f)) { const u = zlib.gunzipSync(fs.readFileSync(f)); leer(u.buffer.slice(u.byteOffset, u.byteOffset + u.length), i, j, celdas); }
        const g = path.join(repo, `data/zones/letreros/${i}_${j}.json`); { const h = path.join(repo, `data/carteles/${i}_${j}.bin`); if (fs.existsSync(h)) { const u = zlib.gunzipSync(fs.readFileSync(h)), m = new Map(); for (const o of leeCarteles(u.buffer.slice(u.byteOffset, u.byteOffset + u.length), i, j)) { const q = Math.floor(o.x / 64) * 65536 + Math.floor(o.z / 64); if (!m.has(q)) m.set(q, []); m.get(q).push(o); } zonas.set(i + '_' + j, m); } }
        if (fs.existsSync(g)) zones.set(i + '_' + j, JSON.parse(fs.readFileSync(g)).s.map(([k, a, c, r]) => ({ k, x: a / 10 + i * 4096, z: c / 10 + j * 4096, r: (r * Math.PI) / 180 })));
      }
    },
  };
}

async function uno(n) {
  // vida.js arma y puebla contra el reloj: aquí el reloj es de mentira para que la corrida se repita igual. Los tiempos se miden con el de verdad.
  const real = performance.now.bind(performance); let falso = 0; performance.now = () => (falso += 0.01);
  const J = await monta(), { THREE, manifest, hf, props, urban, infra, paisaje, data } = J;
  const [nombre, lat, lon] = CRUCES[n]; let cx = (lon - manifest.core.west) * manifest.mPerDegLon, cz = (manifest.core.north - lat) * manifest.mPerDegLat;
  const { Vida } = await J.imp('vida.js'); FICHA_ = (await J.imp('autos2.js')).FICHA;
  const env = { uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.3).normalize() } };
  const vida = new Vida({ hf, manifest, env, urban, props, shadows: { at: () => 1 }, skyline: data.skyline, urbanData: data.urban, infra, paisaje, liviano: false });
  const R = vida.autos, S = await senas(J); S.cerca(cx, cz);
  await R.carga;
  for (const q of vida.zonas) if (q.datos && cx > q.x0 - 900 && cx < q.x1 + 900 && cz > q.z0 - 900 && cz < q.z1 + 900) { vida._pide(q); for (let i = 0; i < 500 && !q.info; i++) await new Promise((r) => setTimeout(r, 2)); }
  for (let i = 0; i < 3000; i++) { vida.region.update(cx, cz); R.elige(cx, cz); if (i % 10 === 0) await new Promise((r) => setTimeout(r, 2)); const z = [...vida.region.zonas.values()]; if (z.length && z.every((q) => q.lista) && !vida.region.cola.length && !vida.region.obra && i > 100) break; }
  const bocinas = []; let T = null;
  { // la cámara, en el cruce más grande a menos de 90 m del punto pedido
    let m = null, p = -1; for (const E of R.cruces.values()) { const q = R.N[E[0].b]; if (E.length > 1 && Math.hypot(q.x - cx, q.z - cz) < 140) { const v = E.reduce((s, e) => s + e.n * e.v, 0); if (v > p) { p = v; m = q; } } }
    if (m) { cx = m.x; cz = m.z; }
  }
  if (!ANTES) { const { Transito } = await J.imp('transito.js'); T = new Transito({ vida, overlay: S.overlay, objetos: S.objetos, letreros: S.letreros, carteles: S.carteles, urban, env: null, uniforms: { ...env }, audio: { play: (q) => bocinas.push(q) }, bordes: () => null, hora: () => HORA }); }
  const camera = new THREE.PerspectiveCamera(60, 16 / 9, 0.5, 1e5); camera.position.set(cx, hf.height(cx, cz, true) + 12, cz); camera.lookAt(cx, hf.height(cx, cz, true) + 8, cz - 50); camera.updateMatrixWorld();
  camera.getWorldDirection(vida._ver);
  const lejos = { x: cx + 5000, y: 0, z: cz + 5000, size: 0.5 };

  const { luz } = await J.imp('transito.js');
  if (VER && T) { const ya = new Set(); T.alColarse = (g) => { if (ya.has(g.n) || ya.size > 5) return; ya.add(g.n); console.log('COLADO', g.n, g.m, 's', g.s.toFixed(1), g.a.L.toFixed(1), 'v', g.v.toFixed(1), 'mot', g.motivo, 'alto', g.a.alto, 'x', g.x_.L.toFixed(1), 'margen', g.margen, g.h_); }; }
  if (VER) console.log('red', R.red?.length, 'zonas', [...vida.region.zonas.keys()], 'redes', R.redes.map((q) => [!!q.puesta, q.rect]), 'cam', cx | 0, cz | 0, 'cuenta', R.lista.length, R.meta, R.maxa);
  const dt = 1 / 30, pasos = Math.round(MIN * 60 / dt), S_ = props.streets;
  const calzada = (x, z) => (urban && urban.dentro(x, z) && urban.via(x, z)) || S_.pisa(x, z, 0.3);
  const r = { n, nombre, choques: 0, rojos: 0, fuera: 0, trabados: 0, aparece: 0, desaparece: 0, pasan: 0, max: 0, media: 0, micros: 0, detenciones: 0, bocinas: 0, ms: 0, msmax: 0, mb: 0 };
  const mic = new Set(), est = new Map(), pares = new Set(), f = vida._ver, pasaron = new Set();
  const aLaVista = (g) => { const x = g.x - cx, z = g.z - cz, d = Math.hypot(x, z); return d < 80 && x * f.x + z * f.z > 0.35 * d; };
  let total = 0, mem0 = 0, suma = 0;
  // --animal: cada 20 s el animal se para 8 s en medio de la pista de uno que viene, a 20 m.
  const lejosX = lejos.x, lejosZ = lejos.z; let antesJ = new Map(); r.pisados = 0; r.plantado = 0;
  for (let i = 0; i < pasos; i++) {
    if (ANIMAL && i % 600 === 0) { const q = R.lista.find((g) => !g.fijo && !g.moto && g.v > 4 && Math.hypot(g.x - cx, g.z - cz) < 70 && g.s + 24 < g.a.L); if (q) { lejos.x = q.x + q.fx * 20; lejos.z = q.z + q.fz * 20; lejos.y = q.y; r.plantado++; antesJ = new Map(); for (const g of R.lista) if (!g.fijo && Math.hypot(g.x - lejos.x, g.z - lejos.z) < (g.l ?? 2) + 9 && g !== q) antesJ.set(g, 1); } }
    if (ANIMAL && i % 600 === 240) { lejos.x = lejosX; lejos.z = lejosZ; lejos.y = 0; }
    if (ANIMAL) for (const g of R.lista) if (!g.fijo) { const dx = lejos.x - g.x, dz = lejos.z - g.z, a = dx * g.fx + dz * g.fz, l = Math.abs(dx * g.fz - dz * g.fx), dentro = Math.abs(a) < (g.l ?? 2) && l < (g.a_ ?? 0.9) && Math.abs(lejos.y - g.y) < 2; if (dentro && g.v > 1 && !antesJ.get(g)) { antesJ.set(g, 1); r.pisados++; if (VER) console.log('pisa', g.n, g.v.toFixed(1), g.motivo, g.moto, g.m, g.giro, g.s.toFixed(0), g.a.L.toFixed(0), i % 600); } }
    if (i === 900 && global.gc) { global.gc(); mem0 = process.memoryUsage().heapUsed; }
    const frente = new Map();
    if (T) for (const g of R.lista) if (!g.fijo) frente.set(g, [g.a, g.s + g.l - (g.moto ? 0.66 : g.m ? 3.35 : 1.3), g.e]);
    const t0 = real(); R.update(dt, camera, lejos, 0); const ms = real() - t0;
    if (i > 90) { total += ms; if (ms > r.msmax) r.msmax = ms; }
    const G = R.lista.filter((g) => !g.fijo); suma += G.length; if (G.length > r.max) r.max = G.length;
    if (i === 0) for (const g of G) est.set(g, { x: g.x, z: g.z, t: R.t, malo: false });
    const vivos = new Set(G);
    for (const [g] of est) if (!vivos.has(g)) { if (i > 120 && g.pres > 0.05 && aLaVista(g)) r.desaparece++; est.delete(g); }
    for (const g of G) {
      let e = est.get(g); if (!e) { g.nac = R.t.toFixed(1); e = { x: g.x, z: g.z, t: R.t, malo: false }; est.set(g, e); if (i > 120 && aLaVista(g)) r.aparece++; }
      if (Math.hypot(g.x - e.x, g.z - e.z) > 1) { e.x = g.x; e.z = g.z; e.t = R.t; e.trab = false; } else if (R.t - e.t > 90 && !e.trab) { e.trab = true; r.trabados++; if (VER) { let o = g, v = [], k = 0; while (o && k++ < 8) { v.push([o.n, o.motivo, o.paso ? 'P' : '-', o.s.toFixed(0) + '/' + o.a.L.toFixed(0), o.b ? 'b' : 'nob', o.v.toFixed(1), o.x.toFixed(0), o.z.toFixed(0), o.fx.toFixed(1), o.fz.toFixed(1), 'topo', o.topo?.n, 'retro', o.retro.toFixed(1), o.n, 'e', o.esp, o.espera.toFixed(0), o.m, o.lat.toFixed(1)].join(' ')); o = o.topo || o.ojos; if (v.length > 1 && o && o.n === g.n) break; } console.log('CADENA', v.join(' > ')); }
      if (VER) console.log('trabado', g.n, g.motivo, g.x.toFixed(1), g.z.toFixed(1), g.s?.toFixed(1), g.a?.L.toFixed(1), !!g.b, g.paso); if (T && g.b && !g.paso) { const j = T.junta(g.e); const q = T.motor.find((o) => o !== g && o.paso && o.a !== g.a && T.cruzan(g, o)); console.log('  junta', j?.sem, j?.n, j?.pare, 'linea', T.linea(g.e, g.a).toFixed(1), 'libre', T.libre(g, true), T.libre(g, false), 'choca con', q && [q.n, q.v.toFixed(1), q.motivo, q.x.toFixed(0), q.z.toFixed(0), q.ojos?.n, q.quieto.toFixed(0)], 'b.L', g.b.L.toFixed(1), 'en salida', T.motor.filter((o) => o.e === g.be && o.c === g.bc).map((o) => [o.n, o.s.toFixed(1), o.v.toFixed(1), o.motivo])); } }
      if (Math.hypot(g.x - cx, g.z - cz) < 30) pasaron.add(g.n);
      if (g.m) mic.add(g.n);
      if (!g.moto) { const mal = !calzada(g.x, g.z); if (mal && !e.malo) { r.fuera++; if (VER) console.log('  pista', JSON.stringify(g.a?.P.slice(-3).map((p) => [p[0].toFixed(1), p[1].toFixed(1), S_.nearest(p[0], p[1], 20)?.d.toFixed(1), S_.nearest(p[0], p[1], 20)?.hw])), 'x_', JSON.stringify(g.x_?.P.map((p) => [(S_.nearest(p[0], p[1], 20)?.d - S_.nearest(p[0], p[1], 20)?.hw).toFixed(1)])), 'lat', g.lat.toFixed(2), 's', g.s.toFixed(1), g.a.L.toFixed(1));
      if (VER) console.log('fuera', g.moto ? 'moto' : g.mod, g.giro, g.x.toFixed(1), g.z.toFixed(1), g.m, g.s > g.a?.L ? 'en cruce' : 'en pista', S_.nearest(g.x, g.z, 20)?.d - S_.nearest(g.x, g.z, 20)?.hw); } e.malo = mal; }
      const q = frente.get(g);
      if (q && q[0] === g.a) { const j = T.junta(q[2]); if (j && j.sem && j.n > 1) { const alto = T.linea(q[2], g.a), ahora = g.s + g.l - (g.moto ? 0.66 : g.m ? 3.35 : 1.3); if (q[1] <= alto && ahora > alto + 0.05 && luz(j.desfase, T.grupo(j, q[2].fin[0], q[2].fin[1]), R.t) === 2) { r.rojos++; if (VER) console.log('rojo', g.n, g.v.toFixed(1), g.paso, 't', R.t.toFixed(1), 'alto', alto.toFixed(1), 'antes', q[1].toFixed(1), 'L', g.a.L.toFixed(1), g.moto, g.m, g.motivo, g.d.toFixed(0), 'prev', g.hist); } } }
    }
    if (i % 150 === 0 && i) { let n = 0, m = 0; for (const g of G) { const d = Math.hypot(g.x - cx, g.z - cz); if (d < 60) n++; if (d < 120) m++; } r.a60 = (r.a60 || 0) + n; r.a120 = (r.a120 || 0) + m; r.tomas = (r.tomas || 0) + 1; if (VER && i < 1600) console.log('CERCA t', (i / 30).toFixed(0), 'a60', n, 'a120', m, 'total', G.length); }
    if (i % 3 === 0) { // choques: rectángulo contra rectángulo
      const todos = R.lista;
      for (const g of G) for (const o of todos) {
        if (o === g || (!o.fijo && o.n <= g.n)) continue; const dx = o.x - g.x, dz = o.z - g.z; if (dx > 20 || dx < -20 || dz > 20 || dz < -20) continue;
        if (solapa(g, o)) { const k = g.n + '-' + (o.fijo ? 'q' + o.x.toFixed(0) : o.n); if (!pares.has(k)) { pares.add(k); r.choques++; if (VER && r.choques < 8) console.log('DET', [g, o].map((q) => [q.n, q.moto, q.m, 'd', Math.hypot(q.x - cx, q.z - cz).toFixed(0), 't', R.t.toFixed(1), 'v', q.v?.toFixed(2), 'l', q.l?.toFixed(2), 'a', q.a_, 'pos', q.x.toFixed(2), q.z.toFixed(2), 'f', q.fx?.toFixed(2), q.fz?.toFixed(2), 's', q.s?.toFixed(1), q.a?.L?.toFixed(1), 'lat', q.lat?.toFixed(2), 'mot', q.motivo, 'retro', q.retro?.toFixed(1), 'nac', q.nac].join(' ')).join(' || '));
          if (VER && r.choques < 8) console.log('choque', k, o.fijo ? 'estacionado' : '', g.x.toFixed(1), g.z.toFixed(1), g.v.toFixed(1), g.moto, o.moto); } }
      }
    }
  }
  if (global.gc) { global.gc(); r.mb = +((process.memoryUsage().heapUsed - mem0) / 1e6).toFixed(2); }
  if (VER) console.log('fin meta', R.meta, R.reserva, R.nfijos, R.orilla?.length, R.cuenta, R.red.length);
  if (r.tomas) { r.a60 = +(r.a60 / r.tomas).toFixed(1); r.a120 = +(r.a120 / r.tomas).toFixed(1); delete r.tomas; }
  Object.assign(r, { pasan: pasaron.size, micros: mic.size, media: +(suma / pasos).toFixed(1), ms: +(total / (pasos - 91)).toFixed(3), msmax: +r.msmax.toFixed(1), detenciones: T ? T.stats.detenciones : 0, bocinas: bocinas.length, sacados: T ? T.stats.sacados : 0, sem: T ? [...new Set(T.juntas.values())].filter((j) => j.sem && Math.hypot(j.x - cx, j.z - cz) < 230).length : 0, pare: T ? [...T.juntas].filter(([e, j]) => !T.junta(e)?.sem && j.n > 1 && Math.hypot(j.x - cx, j.z - cz) < 230 && R._via(e).carriles[0] && T.senal(e, R._via(e).carriles[0]) >= 0).length : 0 });
  return r;
}
const medidas = (g) => (g.fijo ? { l: (g.mod === undefined ? 2.14 : FICHA_[g.mod].l) * g.largo, a: g.mod === undefined ? 0.88 : FICHA_[g.mod].a } : { l: g.l ?? (g.m ? 6.08 : 2.14) * g.largo, a: g.a_ ?? (g.m ? 1.275 : 0.88) });
let FICHA_;
function solapa(g, o) {
  const A = medidas(g), B = medidas(o), dx = o.x - g.x, dz = o.z - g.z;
  for (const [ux, uz] of [[g.fx, g.fz], [g.fz, -g.fx], [o.fx, o.fz], [o.fz, -o.fx]]) {
    const ra = A.l * Math.abs(g.fx * ux + g.fz * uz) + A.a * Math.abs(g.fz * ux - g.fx * uz), rb = B.l * Math.abs(o.fx * ux + o.fz * uz) + B.a * Math.abs(o.fz * ux - o.fx * uz);
    if (Math.abs(dx * ux + dz * uz) > ra + rb - 0.05) return false;
  }
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (args.length && /^\d+$/.test(args[0])) {
    globalThis.location = { search: '?gente=0' };
    console.log('RES ' + JSON.stringify(await uno(+args[0]))); process.exit(0);
  }
  const res = []; let sig = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (sig < CRUCES.length) { const i = sig++; await new Promise((ok) => execFile(process.execPath, ['--expose-gc', fileURLToPath(import.meta.url), String(i), ...args], { maxBuffer: 1 << 26 }, (e, out, err) => { const l = out.split('\n').find((q) => q.startsWith('RES ')); if (l) res[i] = JSON.parse(l.slice(4)); else console.log(i, 'falló', err.slice(-2000)); ok(); })); } }));
  console.table(res.filter(Boolean).map(({ nombre, ...q }) => ({ nombre, ...q })));
  const s = (k) => res.reduce((m, q) => m + (q?.[k] || 0), 0);
  console.log(JSON.stringify({ choques: s('choques'), rojos: s('rojos'), fuera: s('fuera'), trabados: s('trabados'), aparece: s('aparece'), desaparece: s('desaparece'), cruces: res.filter((q) => q && q.pasan > 0).length }));
}
