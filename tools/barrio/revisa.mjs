// Arma la vida de barrio en TODOS los locales, paraderos, bocas de Metro y hospitales de todas las zonas, con los letreros y
// frentes que pone el juego (signs.js, comercios.js), y comprueba cada cosa: sin muro detrás, sobre la calzada, dentro de una
// casa o sin 1,2 m para pasar. No carga postes, objetos de calle, ferias, canchas, estacionamientos ni equipamiento.
//   node tools/huella/dorada.mjs . h.json --datos <datos>          (una vez)
//   node tools/barrio/revisa.mjs <datos> [salida.json] [--zonas 4_12,5_15] [--procesos 4]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'), ZONE = 4096;
const args = process.argv.slice(2), op = (n, d = null) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const datos = args[0], salida = args[1] && !args[1].startsWith('--') ? args[1] : path.join(os.tmpdir(), 'barrio_revisa.json');

if (op('parte')) {
  const imp = (f) => import(pathToFileURL(path.join(RAIZ, f)).href);
  const { montar } = await imp('tools/huella/arnes.mjs'), J = await montar({ repo: RAIZ });
  const g = new Proxy(function () {}, { get: (t, k) => (k === 'width' ? 60 : k === Symbol.toPrimitive ? () => 0 : g), apply: () => g, set: () => true });
  globalThis.document = { createElement: () => ({ getContext: () => g }) };
  const { Signs } = await imp('src/signs.js'), { Comercios } = await imp('src/comercios.js'), { Veredas } = await imp('src/veredas.js'), { Barrio } = await imp('src/barrio.js'), B = await imp('src/barrio_poner.js');
  const { props, hf, urban, city, conjuntos, manifest } = J;
  props.urban = urban; props.jobs = [];
  const signs = new Signs({ env: {}, hf, props });
  if (conjuntos) signs.muro = (x, z) => conjuntos.muro(x, z);
  signs.solidos = () => city.solidos;
  const comercios = new Comercios({ env: {}, hf, props, urban, manifest, skyline: J.data.skyline, signs });
  await new Promise((ok) => setTimeout(ok, 400));
  const barrio = new Barrio({ hf, env: { uniforms: {}, hour: 12 }, shadowTex: null, manifest, props, veredas: null, signs, comercios, letreros: null, objetos: null, roadside: null, liviano: false, dia: 2 });
  barrio.guarda = true; barrio.radio = 1e5; barrio.postes = new Map(); barrio.propias = new Map();
  const indiceV = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/veredas/indice.json'), 'utf8'));
  const lee = (k, q) => { const f = path.join(datos, `${k}.${q}.f64`); if (!fs.existsSync(f)) return new Float64Array(0); const b = fs.readFileSync(f); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
  const T = [3, 5, 8], C = Object.fromEntries(T.map((t) => [t, props.types[t].cell]));
  const R = { frentes: 0, locales: 0, conLetrero: 0, conMuro: 0, conCosas: 0, conCosasDeConMuro: 0, puntos: 0, cosas: {}, donde: {}, fallas: {}, ejemplos: {}, tris: 0, maxTris: 0, ms: 0, piezas: 0 };
  const falla = (t, c, zona) => { R.fallas[t] = (R.fallas[t] || 0) + 1; const l = (R.ejemplos[t] ||= []); if (l.length < 5) l.push({ zona, t: c.t, x: +c.x.toFixed(2), z: +c.z.toFixed(2) }); };

  const revisa = (G, E, key) => {
    const M = G.M; R.piezas++; R.tris += G.v.length / B.PASO_V / 3; R.maxTris = Math.max(R.maxTris, G.v.length / B.PASO_V / 3);
    for (const c of M.cosas) {
      R.cosas[c.t] = (R.cosas[c.t] || 0) + 1;
      if (R.cosas[c.t] % 37 === 1) { const l = (R.donde[c.t] ||= []); if (l.length < 40) l.push([+c.x.toFixed(1), +c.z.toFixed(1), +c.y.toFixed(1), +c.F.nx.toFixed(3), +c.F.nz.toFixed(3), c.a_]); }
      const F = c.F;
      if (c.a_ === 'muro') { if (![0.3, 0.55].some((d) => E.enCasa(...F.xz(c.a, c.o - d - 0.05), 0.08))) falla('sin_muro', c, key); continue; }
      // huella de lo parado: ni calzada ni casa, y 1,2 m libres por delante
      const lado = c.a_ === 'suelto' && c.t !== 'totem' ? 1 : 0;
      for (const i of [-0.5, 0, 0.5]) for (const k of [-0.5, 0, 0.5]) {
        const [x, z] = F.xz(c.a + i * c.w, c.o + k * c.d);
        if (E.pisa(x, z)) falla('en_calzada', c, key);
        if (E.enCasa(x, z, -0.02)) falla('en_casa', c, key);
      }
      if (c.t === 'totem') continue;
      for (const i of [-0.45, 0, 0.45]) for (let d = 0.2; d <= 1.19; d += 0.2) { const [x, z] = F.xz(c.a + i * c.w, c.o + c.d / 2 + d); if (E.pisa(x, z) || (lado && E.enCasa(x, z, -0.02))) { falla('sin_paso', c, key); d = 9; } }
    }
  };

  for (const key of op('parte').split(',')) {
    const [ix, iz] = key.split('_').map(Number), x0 = ix * ZONE - 150, z0 = iz * ZONE - 150, x1 = x0 + ZONE + 300, z1 = z0 + ZONE + 300;
    for (const t of T) { props.real[t] = new Map(); props.types[t].cache.clear(); }
    for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) for (const [q, t] of [['arboles', 3], ['casas', 5], ['cierros', 8]]) {
      const a = lee(i + '_' + j, q), m = props.real[t];
      for (let n = 0; n < a.length; n += 5) {
        const x = a[n], z = a[n + 1]; if (x < x0 || x > x1 || z < z0 || z > z1) continue;
        const k = Math.floor(x / C[t]) * 65536 + Math.floor(z / C[t]); let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(x, z, a[n + 2], a[n + 3], a[n + 4]);
      }
    }
    const veredas = new Veredas({ base: new URL('file:///x/'), indice: indiceV, hf, env: {}, manifest }), S = indiceV.zona;
    for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++) for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) {
      const k = i + '_' + j, f = path.join(RAIZ, `data/veredas/${k}.bin`); if (!veredas.hay.has(k) || !fs.existsSync(f)) continue;
      const b = zlib.gunzipSync(fs.readFileSync(f)); await veredas._lee(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), k);
    }
    props.veredas = veredas; barrio.veredas = veredas; props.zoneVersion = (props.zoneVersion || 0) + 1;
    signs.zones.clear(); signs._load(key, ix, iz);
    for (let v = 0; !signs.zones.get(key); v++) { if (v > 500) throw new Error('no cargó pois ' + key); await new Promise((ok) => setTimeout(ok, 5)); }
    const todos = signs.zones.get(key), L = 120, celdas = new Map();
    for (const s of todos) { const k = Math.floor(s.x / L) + ',' + Math.floor(s.z / L); if (!celdas.has(k)) celdas.set(k, []); celdas.get(k).push(s); }
    barrio.propias = new Map();
    for (const [k, propios] of celdas) {
      const [ci, cj] = k.split(',').map(Number), cx = (ci + 0.5) * L, cz = (cj + 0.5) * L;
      for (let d = 0; d < propios.length; d += 100) {
        const trozo = propios.slice(d, d + 100), set = new Set(trozo);
        const vecinos = todos.filter((s) => !set.has(s) && Math.abs(s.x - cx) < L / 2 + 25 && Math.abs(s.z - cz) < L / 2 + 25).slice(0, 128 - trozo.length);
        for (const _ of signs._build([...trozo, ...vecinos], cx, cz));
        comercios.nombres = signs.quien; // en el juego se lo avisa signs.alArmar
        comercios.cache.clear(); comercios._build([...comercios.locales.filter((s) => Math.abs(s.x - cx) < L / 2 && Math.abs(s.z - cz) < L / 2), ...comercios._osm(cx, cz).filter((s) => set.has(s.osm) || Math.hypot(s.x - cx, s.z - cz) < L)], cx, cz);
        const locs = barrio._locales(cx, cz), E = barrio._entorno(), conS = new Set(signs.quien), t0 = performance.now();
        for (const s of trozo) if (s.k <= 2) { R.locales++; if (conS.has(s)) R.conLetrero++; }
        for (const e of locs) {
          if (!set.has(e.s)) continue;
          if (e.vidrio) R.frentes++;
          const G = barrio._arma(E, e, locs, false), M = B.marco(e.x, e.z, e.nx, e.nz), muro = E.enCasa(...M.xz(0, -0.3), 0.05);
          if (muro) { R.conMuro++; if (G.cosas) R.conCosasDeConMuro++; }
          if (G.cosas) R.conCosas++;
          revisa(G, E, key);
        }
        R.ms += performance.now() - t0;
      }
    }
    // paraderos, Metro y hospitales de la zona
    const fl = path.join(RAIZ, `data/zones/letreros/${key}.json`), lz = [];
    if (fs.existsSync(fl)) { const j = JSON.parse(fs.readFileSync(fl)); for (const [kk, x, z, , d] of j.s) lz.push({ k: kk, x: x / 10 + ix * ZONE, z: z / 10 + iz * ZONE, d: kk === 2 ? d : kk < 2 ? 0 : j.n[d] }); }
    barrio.letreros = { zones: new Map([[key, lz]]), lista: [] };
    const E = barrio._entorno(), ya = [];
    for (const p of barrio._puntos((ix + 0.5) * ZONE, (iz + 0.5) * ZONE)) {
      if (Math.floor(p.x / ZONE) !== ix || Math.floor(p.z / ZONE) !== iz) continue;
      const M = new B.Malla(p.x, p.z); for (const _ of barrio._puestos(M, E, p, ya)); R.puntos++;
      if (M.cosas.length) revisa({ M, v: M.v }, E, key);
    }
  }
  fs.writeFileSync(salida, JSON.stringify(R));
  process.exit(0);
}

const dir = path.join(RAIZ, 'data/zones/pois'), quiero = op('zonas');
const todas = fs.readdirSync(dir).filter((f) => /^-?\d+_-?\d+\.json$/.test(f)).map((f) => [f.slice(0, -5), fs.statSync(path.join(dir, f)).size]).filter(([k]) => !quiero || quiero.split(',').includes(k)).sort((a, b) => b[1] - a[1]);
const N = Math.min(+op('procesos', 4), 4, todas.length), lotes = Array.from({ length: N }, () => ({ n: 0, k: [] }));
for (const [k, n] of todas) { const l = lotes.reduce((a, b) => (b.n < a.n ? b : a)); l.k.push(k); l.n += n; }
const t0 = performance.now();
const partes = await Promise.all(lotes.map((l, i) => new Promise((ok) => {
  const parte = salida + '.parte' + i; let err = '';
  const h = spawn(process.execPath, ['--max-old-space-size=3500', fileURLToPath(import.meta.url), datos, parte, '--parte', l.k.join(',')]);
  h.stderr.on('data', (d) => { err += d; }); h.stdout.resume();
  h.on('close', () => { let j = null; try { j = JSON.parse(fs.readFileSync(parte, 'utf8')); } catch { console.error(err.slice(-1500)); } fs.rmSync(parte, { force: true }); ok(j); });
})));
if (partes.some((p) => !p)) process.exit(1);
const S = { zonas: todas.length, seg: (performance.now() - t0) / 1000, cosas: {}, donde: {}, fallas: {}, ejemplos: {}, maxTris: 0 };
for (const p of partes) {
  for (const [k, v] of Object.entries(p)) if (typeof v === 'number') S[k] = k === 'maxTris' ? Math.max(S[k], v) : (S[k] || 0) + v;
  for (const m of ['cosas', 'fallas']) for (const [k, n] of Object.entries(p[m])) S[m][k] = (S[m][k] || 0) + n;
  for (const [k, l] of Object.entries(p.ejemplos)) (S.ejemplos[k] ||= []).push(...l.slice(0, 3));
  for (const [k, l] of Object.entries(p.donde)) (S.donde[k] ||= []).push(...l.slice(0, 6));
}
S.msPorPieza = +(S.ms / S.piezas).toFixed(3);
fs.writeFileSync(salida, JSON.stringify(S, null, 1));
console.log(JSON.stringify({ ...S, donde: undefined }, null, 1));
