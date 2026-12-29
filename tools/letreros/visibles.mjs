// ¿Cuántos letreros se ven desde la calle? Sin navegador: pone los letreros con signs.js sobre las posiciones finales de casas y
// cierros de la huella y prueba cada uno con src/letreros_vista.js.
//   node tools/huella/dorada.mjs <repo> h.json --datos <carpeta>      (una vez; unos 40 s)
//   node tools/letreros/visibles.mjs <repo> <carpeta> <salida.jsonl> [--capa c] [--antes] [--procesos 4]
// --antes: como antes de ?letreros4. Cada línea: un local, dónde quedó su letrero y por qué no se ve (causa null: se ve).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [repo, datos, salida, ...r] = process.argv.slice(2), op = (n, d = null) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const capa = op('capa'), antes = r.includes('--antes'), parte = op('parte'), ZONE = 4096;
const real = (f) => (capa && fs.existsSync(path.join(capa, f)) ? path.join(capa, f) : path.join(repo, f));
const dirPois = path.join(repo, 'data/zones/pois');
const keys = fs.readdirSync(dirPois).filter((f) => /^-?\d+_-?\d+\.json$/.test(f)).map((f) => f.slice(0, -5));

if (!parte) await (async () => {
  const t0 = Date.now(), P = +op('procesos', 4), lotes = Array.from({ length: P }, () => ({ n: 0, k: [] }));
  for (const [k, n] of keys.map((k) => [k, fs.statSync(path.join(dirPois, k + '.json')).size]).sort((a, b) => b[1] - a[1])) { const l = lotes.reduce((a, b) => (b.n < a.n ? b : a)); l.k.push(k); l.n += n; }
  await Promise.all(lotes.map((l, i) => new Promise((ok, mal) => {
    const h = spawn(process.execPath, ['--max-old-space-size=4000', fileURLToPath(import.meta.url), repo, datos, salida + '.' + i, ...r, '--parte', l.k.join(',')], { stdio: ['ignore', 'inherit', 'inherit'] });
    h.on('close', (c) => (c ? mal(new Error('proceso ' + i + ' salió con ' + c)) : ok()));
  })));
  fs.writeFileSync(salida, lotes.map((_, i) => { const t = fs.readFileSync(salida + '.' + i, 'utf8'); fs.rmSync(salida + '.' + i); return t; }).join(''));
  console.log('seg', (Date.now() - t0) / 1000);
})();
else {

const { montar } = await import(pathToFileURL(path.resolve(repo, 'tools/huella/arnes.mjs')).href);
const J = await montar({ repo, capa, busqueda: antes ? '?letreros4=0' : '' });
const g = new Proxy(function () {}, { get: (t, k) => (k === 'width' ? 60 : k === Symbol.toPrimitive ? () => 0 : g), apply: () => g, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => g }) };
const imp = (f) => import(pathToFileURL(path.resolve(repo, 'src', f)).href);
const { Signs } = await imp('signs.js'), { Veredas } = await imp('veredas.js'), V = await imp('letreros_vista.js');
const { props, hf, urban, city, conjuntos, manifest } = J;
props.urban = urban; props.jobs = [];
const signs = new Signs({ env: {}, hf, props });
if (conjuntos) signs.muro = (x, z) => conjuntos.muro(x, z);
signs.solidos = () => city.solidos;
signs.plazo = 1e9; // aquí no hay apuro
await new Promise((ok) => setTimeout(ok, 300));
const T = [], C5 = props.types[5].cell, C8 = props.types[8].cell;
const indiceV = JSON.parse(fs.readFileSync(real('data/veredas/indice.json'), 'utf8')), salidas = [];
const lee = (k, q) => { const f = path.join(datos, `${k}.${q}.f64`); if (!fs.existsSync(f)) return new Float64Array(0); const b = fs.readFileSync(f); return new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

for (const key of parte.split(',')) {
  const [ix, iz] = key.split('_').map(Number), x0 = ix * ZONE - 150, z0 = iz * ZONE - 150, x1 = x0 + ZONE + 300, z1 = z0 + ZONE + 300;
  // casas y cierros de la zona y el borde de las vecinas
  props.real[5] = new Map(); props.real[8] = new Map();
  for (let i = ix - 1; i <= ix + 1; i++) for (let j = iz - 1; j <= iz + 1; j++) for (const [q, t, C] of [['casas', 5, C5], ['cierros', 8, C8]]) {
    const a = lee(i + '_' + j, q), m = props.real[t];
    for (let n = 0; n < a.length; n += 5) {
      const x = a[n], z = a[n + 1]; if (x < x0 || x > x1 || z < z0 || z > z1) continue;
      const k = Math.floor(x / C) * 65536 + Math.floor(z / C); let l = m.get(k); if (!l) m.set(k, (l = [])); l.push(x, z, a[n + 2], a[n + 3], a[n + 4]);
    }
  }
  const veredas = new Veredas({ base: new URL('file:///x/'), indice: indiceV, hf, env: {}, manifest }), S = indiceV.zona;
  for (let i = Math.floor(x0 / S); i <= Math.floor(x1 / S); i++) for (let j = Math.floor(z0 / S); j <= Math.floor(z1 / S); j++) {
    const k = i + '_' + j, f = real(`data/veredas/${k}.bin`); if (!veredas.hay.has(k) || !fs.existsSync(f)) continue;
    const b = zlib.gunzipSync(fs.readFileSync(f)); await veredas._lee(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), k);
  }
  props.veredas = veredas; props.zoneVersion = (props.zoneVersion || 0) + 1;
  signs.zones.clear(); signs._load(key, ix, iz);
  for (let v = 0; !signs.zones.get(key); v++) { if (v > 500) throw new Error('no cargó pois ' + key); await new Promise((ok) => setTimeout(ok, 5)); }
  const todos = signs.zones.get(key), L = 120, celdas = new Map();
  for (const s of todos) { const k = Math.floor(s.x / L) + ',' + Math.floor(s.z / L); if (!celdas.has(k)) celdas.set(k, []); celdas.get(k).push(s); }
  for (const [k, propios] of celdas) {
    const [ci, cj] = k.split(',').map(Number), cx = (ci + 0.5) * L, cz = (cj + 0.5) * L;
    for (let d = 0; d < propios.length; d += 100) {
      const trozo = propios.slice(d, d + 100), set = new Set(trozo);
      const vecinos = todos.filter((s) => !set.has(s) && Math.abs(s.x - cx) < L / 2 + 20 && Math.abs(s.z - cz) < L / 2 + 20).slice(0, 128 - trozo.length);
      const t0 = performance.now(); signs._build([...trozo, ...vecinos], cx, cz); T.push([performance.now() - t0, trozo.length + vecinos.length]);
      const P = signs.iPR.array, Sz = signs.iSC.array, A = signs.mesh.position, pp = signs.pPR.array, np = signs.postes.geometry.instanceCount, donde = new Map(signs.quien.map((s, i) => [s, i]));
      for (const s of trozo) {
        if (s.k > 2) continue;
        const M = V.mirones(props.streets, hf, s.x, s.z), E = V.entorno({ props, hf, urban, solidos: city.solidos }, s.x, s.z), i = donde.get(s);
        let dentro = null;
        for (const b of E.casas) { const ox = s.x - b.x, oz = s.z - b.z; if (Math.abs(b.c * ox - b.s * oz) < b.hx && Math.abs(b.s * ox + b.c * oz) < b.hz) { dentro = b; break; } }
        const adentro = !M || M.d - M.hw > 25 || (!!dentro && Math.max(dentro.hx, dentro.hz) > 22.5 && M.d - M.hw > 10);
        const o = { z: key, n: s.n, k: s.k, x: +s.x.toFixed(2), y: +s.z.toFixed(2), adentro, torre: dentro?.tipo === 'torre', centro: !!(urban && urban.dentro(s.x, s.z)), foto: !!s.f };
        if (i === undefined) { o.causa = 'sin letrero'; o.p = null; }
        else {
          const x = P[i * 4] + A.x, z = P[i * 4 + 2] + A.z; let poste = false;
          for (let q = 0; q < np; q++) if (Math.abs(pp[q * 4] + A.x - x) < 0.01 && Math.abs(pp[q * 4 + 2] + A.z - z) < 0.01) poste = true;
          const p = { x, y: P[i * 4 + 1], z, yaw: P[i * 4 + 3], w: Sz[i * 3], h: Sz[i * 3 + 1], dos: poste || Sz[i * 3 + 1] <= 0.46 };
          o.causa = M ? V.porQueNo(E, M, p) : 'sin calle'; o.poste = poste; if (M) o.vio = M.vio; o.enfrente = o.causa ? V.deFrente(E, props.streets, hf, p) : true; // criterio aparte: desde la calle que el letrero tiene delante
          o.p = [x, p.y, z, p.yaw, p.w, p.h].map((v) => +v.toFixed(3));
        }
        const d = (signs.dobles || []).find((q) => q.s === s); // segundo letrero (esquina): el local se ve si se ve uno de los dos
        if (d && M) { o.p2 = [d.G.x, d.G.y, d.G.z, d.G.yaw, d.G.w, d.G.h].map((v) => +v.toFixed(3)); const q = V.porQueNo(E, M, d.G); if (!q) { o.causa = null; o.vio2 = M.vio; } }
        if (M) o.m = M.o.map((q) => q.map((v) => +v.toFixed(2)));
        salidas.push(JSON.stringify(o));
      }
    }
  }
}
fs.writeFileSync(salida, salidas.join('\n') + '\n');
if (r.includes('--tiempos')) { const n = T.reduce((a, t) => a + t[1], 0); console.error('armados', T.length, 'letreros', n, 'ms por letrero', (T.reduce((a, t) => a + t[0], 0) / n).toFixed(3), 'ms por 128 (p95 de armados de 40 o más)', T.filter((t) => t[1] >= 40).map((t) => t[0] / t[1] * 128).sort((a, b) => a - b).at(-Math.ceil(T.filter((t) => t[1] >= 40).length / 20))?.toFixed(1)); }
process.exit(0);
}
