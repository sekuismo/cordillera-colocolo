// Costo en CPU de la ciudad a nivel de calle (urban.js), sin navegador ni GPU, y huella de lo que arma y responde.
//   node tools/bench_urban.mjs [--src carpeta_de_src] [--out salida.json] [--ref salida_anterior.json]
// --src permite medir otra copia del código (la base); --ref compara geometrías y respuestas con una salida anterior.
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
// En el navegador 'three' lo resuelve el importmap de index.html; aquí, este gancho.
registerHooks({ resolve: (s, c, next) => (s === 'three' ? { url: pathToFileURL(ROOT + 'vendor/three.module.min.js').href, shortCircuit: true } : next(s, c)) });

export const json = (f) => JSON.parse(readFileSync(ROOT + 'data/' + f));

export async function cargar(src = ROOT + 'src') {
  const imp = (f) => import(pathToFileURL(resolve(src, f)).href);
  const [THREE, urban, hfm, city, carve] = await Promise.all([import('three'), imp('urban.js'), imp('heightfield.js'), imp('city.js'), imp('carve.js')]);
  // El decodificador de worker.js, el mismo del juego, con fetch leyendo del disco.
  const decodificar = (file, extra = {}) => new Promise((ok, mal) => {
    const self = {}, post = (m) => { if (m.progress === undefined) m.error ? mal(new Error(m.error)) : ok(m.result); };
    new Function('self', 'postMessage', 'fetch', readFileSync(resolve(src, 'worker.js'), 'utf8'))(self, post, async () => new Response(readFileSync(ROOT + 'data/' + file)));
    self.onmessage({ data: { id: 1, type: 'dem', url: file, ...extra } });
  });
  const manifest = json('manifest.json'), tier = manifest.tiers.hi;
  const dem = (suelo) => decodificar(tier.dem, { texelX: manifest.core.sizeX / tier.w, texelZ: manifest.core.sizeZ / tier.h, suelo });
  const ctx = await decodificar(manifest.ctx.dem, { texelX: manifest.ctx.sizeX / manifest.ctx.demSize.w, texelZ: manifest.ctx.sizeZ / manifest.ctx.demSize.h });
  const nuevoHf = (core) => new hfm.Heightfield(manifest, core, ctx, hfm.makeNoise());
  const env = { uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.3).normalize() } };
  const args = (hf) => ({ hf, manifest, env, noise: null, coreAlb: null });
  return { THREE, ...urban, City: city.City, Carve: carve.Carve, manifest, env, dem, nuevoHf, args };
}

export const sha = (...a) => { const h = createHash('sha256'); for (const x of a) h.update(ArrayBuffer.isView(x) ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : JSON.stringify(x)); return h.digest('hex').slice(0, 16); };
export const azar = (semilla) => () => ((semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0) / 4294967296);
export const huellaGeo = (mesh) => ['position', 'normal', 'aA', 'aB'].map((k) => sha(mesh.geometry.attributes[k].array)).join('.') + '@' + mesh.position.toArray().join(',');

// Respuestas de la interfaz en n puntos fijos (rectángulo y 80 m alrededor, mitad de las alturas entre los muros).
export function respuestas(M, u, [x0, z0, x1, z1], hf, n = 4000) {
  const r = azar(7), out = { dentro: [], via: [], suelo: [], techo: [], collide: [], vuela: [], fachada: [], tapa: [], libre: [], despeja: [] };
  const cam = { position: new M.THREE.Vector3(), updateMatrixWorld() {} };
  for (let i = 0; i < n; i++) {
    const x = x0 - 80 + r() * (x1 - x0 + 160), z = z0 - 80 + r() * (z1 - z0 + 160), y = hf.base(x, z) + (i % 2 ? r() * 12 : r() * 110);
    const a = r() * 6.283, L = 0.5 + r() * 30, qx = x + Math.cos(a) * L, qz = z + Math.sin(a) * L;
    out.dentro.push(u.dentro(x, z)); out.via.push(u.via(x, z)); out.suelo.push(u.dentro(x, z) ? u.suelo(x, z) : null); out.techo.push(String(u.techo(x, z)));
    out.collide.push(u.collide(x, z, y)); out.vuela.push(u.vuela(x, z, y, qx, qz)); out.libre.push(u.libre(x, z));
    out.fachada.push(i % 4 ? null : u.fachada(x, z, 3)); out.tapa.push(i % 8 ? null : u.tapa(x, y, z, x + Math.cos(a) * 900, y - 20 + r() * 40, z + Math.sin(a) * 900));
    cam.position.set(qx, y + 3, qz); u.despeja(cam, x, y, z); out.despeja.push(cam.position.toArray());
  }
  return out;
}

export function zonaDePrueba([x0, z0, x1, z1], n = 20000) { // una zona del mapa (Zones) con casas y árboles al azar sobre la ciudad
  const r = azar(11), bx = Math.floor(x0 / 4096) * 4096, bz = Math.floor(z0 / 4096) * 4096;
  const bld = new Float32Array(n * 6), trees = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    bld.set([x0 - 500 + r() * (x1 - x0 + 1000), z0 - 500 + r() * (z1 - z0 + 1000), 10, 8, 0, 1], i * 6);
    trees.set([x0 - 500 + r() * (x1 - x0 + 1000), z0 - 500 + r() * (z1 - z0 + 1000), 7, 3], i * 4);
  }
  return { x0: bx, z0: bz, bld, trees };
}

const mediana = (f, veces = 7) => { const t = []; f(); for (let i = 0; i < veces; i++) { const t0 = performance.now(); f(); t.push(performance.now() - t0); } t.sort((a, b) => a - b); return +t[veces >> 1].toFixed(2); };

async function main() {
  const arg = (k) => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]; };
  const M = await cargar(arg('src') || undefined), data = json(M.manifest.urban instanceof Array ? M.manifest.urban[0] : M.manifest.urban), rect = data.rect;
  const set = !!M.UrbanSet, suelo = set ? [data.suelo] : data.suelo, core = await M.dem(suelo), hf = M.nuevoHf(core);
  const armar = () => (set ? new M.UrbanSet({ data: [data], ...M.args(hf) }) : new M.Urban({ data, ...M.args(hf) }));
  const ms = {}, huellas = {};
  ms.armado = mediana(armar, 5);
  const u = armar(), zona = set ? u.zonas[0] : u;
  hf.urban = u;
  huellas.dem = sha(core.q, core.normals);
  huellas.trozos = zona.trozos.map(huellaGeo);
  huellas.rejillas = sha(zona.capa, zona.edif, zona.arboles);
  const cam = { position: new M.THREE.Vector3((rect[0] + rect[2]) / 2, 700, (rect[1] + rect[3]) / 2) };
  u.update(cam, 30);
  huellas.sombras = sha(zona.sdat);
  ms.sombras = mediana(() => zona._sombras(M.env.uSunDir.value));
  ms.update = mediana(() => { for (let i = 0; i < 1000; i++) u.update(cam, 30); });
  ms.respuestas4000 = mediana(() => respuestas(M, u, rect, hf), 5);
  const R = respuestas(M, u, rect, hf);
  huellas.respuestas = Object.fromEntries(Object.entries(R).map(([k, v]) => [k, sha(v)]));
  const z = zonaDePrueba(rect);
  ms.filtraZona = mediana(() => u.filtraZona(z));
  const f = u.filtraZona(z); huellas.filtraZona = sha(f.bld, f.trees);
  // Suelo plano (carve.js) alrededor del rectángulo, con un tallado de mentira: se prueba solo la mezcla.
  const flat = { x0: rect[0], z0: rect[1], x1: rect[2], z1: rect[3], drop: M.DROP }, c = Object.create(M.Carve.prototype);
  c.flat = set ? [flat] : flat; c._query = (x, z, o) => { o.w = (Math.sin(x) + 1) / 2; o.D = Math.cos(z) * 3; return o; };
  const plano = () => { const r = azar(3), o = { D: 0, w: 0 }, v = new Float64Array(40000); for (let i = 0; i < 20000; i++) { c.query(rect[0] - 30 + r() * (rect[2] - rect[0] + 60), rect[1] - 30 + r() * (rect[3] - rect[1] + 60), o); v[i * 2] = o.D; v[i * 2 + 1] = o.w; } return v; };
  ms.plano20000 = mediana(plano); huellas.plano = sha(plano());
  // Torres a la vista desde los cerros (city.js).
  const city = new M.City({ hf, manifest: M.manifest, env: M.env, skyline: json(M.manifest.skyline), urban: u });
  huellas.city = sha(...['position', 'normal', 'color', 'aInfo'].map((k) => city.mesh.geometry.attributes[k].array));
  ms.cityUpdate = mediana(() => { for (let i = 0; i < 1000; i++) city.update(cam, 30); });

  const out = { src: arg('src') || 'src', interfaz: set ? 'UrbanSet' : 'Urban', node: process.version, puntos: R.dentro.length, triangulos: zona.tris,
    trozos: zona.trozos.length, puntosSobreHuella: R.techo.filter((t) => t !== '-Infinity').length, ms, huellas };
  if (arg('out')) writeFileSync(arg('out'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify({ ...out, huellas: { ...huellas, trozos: sha(huellas.trozos) } }, null, 1));
  if (arg('ref')) {
    const ref = JSON.parse(readFileSync(arg('ref')));
    const distintas = Object.keys(huellas).filter((k) => JSON.stringify(huellas[k]) !== JSON.stringify(ref.huellas[k]));
    console.log('ms (referencia -> ahora):', Object.fromEntries(Object.keys(ms).map((k) => [k, `${ref.ms[k]} -> ${ms[k]}`])));
    console.log(distintas.length ? 'DISTINTO: ' + distintas.join(', ') : `IGUAL: ${Object.keys(huellas).join(', ')}`);
    if (distintas.length) process.exitCode = 1;
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
