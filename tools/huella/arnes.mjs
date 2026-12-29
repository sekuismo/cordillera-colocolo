// Arnés sin navegador: monta en Node los módulos REALES del juego (repo de solo lectura) y arma zonas igual que main.js.
// La cadena de filtros no se copia a mano: se toman las líneas de src/main.js y se ejecutan.
//   const J = await montar({ repo, capa });  const r = await J.zona('4_12', { cierros: false });
// capa: carpeta opcional con archivos que tapan a los del repo (src/... o data/...), para probar cambios sin tocarlo.
import { registerHooks } from 'node:module';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const sha = (...a) => { const h = createHash('sha256'); for (const x of a) h.update(ArrayBuffer.isView(x) ? new Uint8Array(x.buffer, x.byteOffset, x.byteLength) : typeof x === 'string' ? x : JSON.stringify(x)); return h.digest('hex').slice(0, 16); };

export async function montar({ repo, capa = null, busqueda = '', silencio = true, envuelve = null }) {
  repo = path.resolve(repo); capa = capa && path.resolve(capa);
  const enCapa = (f) => { if (!capa) return null; const r = path.relative(repo, f); if (r.startsWith('..')) return null; const c = path.join(capa, r); return fs.existsSync(c) ? c : null; };
  const real = (f) => enCapa(f) || f;
  registerHooks({
    resolve: (s, c, n) => (s.startsWith('file:') && enCapa(fileURLToPath(s.split('?')[0])) ? { url: s, shortCircuit: true } : s.startsWith('./') && c.parentURL && enCapa(fileURLToPath(new URL(s, c.parentURL))) ? { url: new URL(s, c.parentURL).href, shortCircuit: true } : s === 'three' ? { url: pathToFileURL(path.join(repo, 'vendor/three.module.min.js')).href, shortCircuit: true } : n(s, c)),
    load: (url, c, n) => { if (url.startsWith('file:')) { const f = fileURLToPath(url.split('?')[0]), k = enCapa(f); if (k) return { format: 'module', source: fs.readFileSync(k, 'utf8'), shortCircuit: true }; if (f.startsWith(path.join(repo, 'src'))) return { format: 'module', source: fs.readFileSync(f, 'utf8'), shortCircuit: true }; } return n(url, c); },
  });
  const avisos = [];
  globalThis.location = { search: busqueda, href: 'http://localhost/' };
  globalThis.devicePixelRatio = 1;
  const warn = console.warn; console.warn = (...a) => { avisos.push(a.map((e) => (e && e.message) || String(e)).join(' ').slice(0, 300)); if (!silencio) warn(...a); };
  globalThis.fetch = async (u) => { const f = real(fileURLToPath(String(u).split('?')[0])); if (!fs.existsSync(f)) return new Response(null, { status: 404 }); return new Response(fs.readFileSync(f)); };
  const imp = (f) => import(pathToFileURL(path.join(repo, 'src', f)).href), J = (f) => JSON.parse(fs.readFileSync(real(path.join(repo, 'data', f)), 'utf8'));
  const THREE = await import('three');
  const modulos = [...fs.readFileSync(real(path.join(repo, 'src/main.js')), 'utf8').matchAll(/^import \{([^}]+)\} from '\.\/([\w-]+\.js)'/gm)];
  const N = {}; // cada nombre que main.js importa, del módulo de donde main.js lo importa
  for (const [, nombres, f] of modulos) { let m; try { m = await imp(f); } catch (e) { avisos.push('no importa ' + f + ': ' + e.message); continue; } for (const n of nombres.split(',')) { const [de, como] = n.trim().split(/\s+as\s+/); if (de) N[como || de] = m[de]; } }
  const manifest = J('manifest.json');
  // data.js real: solo se simula el hilo aparte (worker.js se ejecuta aquí mismo) y la decodificación de imágenes
  globalThis.Worker = class {
    constructor(u, o) { if (o?.type === 'module') throw new Error('sin hilo'); // el de las zonas: se hace en este mismo hilo
      this.self = {}; new Function('self', 'postMessage', 'fetch', fs.readFileSync(real(path.join(repo, 'src/worker.js')), 'utf8'))(this.self, (data) => this.onmessage({ data }), globalThis.fetch); }
    postMessage(data) { this.self.onmessage({ data }); }
    terminate() {}
  };
  globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} });
  const quality = { tier: 'hi', xl: false, props: 1, overlayRes: 256, calles: true };
  // main.js se ejecuta por tramos, con su texto tal cual. Solo son de mentira las piezas que dibujan y no tocan las casas.
  const nada = class { constructor() { this.group = {}; this.mesh = {}; this.tex = null; } sumar() {} soltar() {} };
  const lineas = fs.readFileSync(real(path.join(repo, 'src/main.js')), 'utf8').split('\n').map((l) => l.replace(/\r$/, ''));
  const tramo = (a, b) => { const i = lineas.findIndex((l) => l.includes(a)), j = lineas.findIndex((l, k) => k >= i && l.includes(b)); if (i < 0 || j < 0) throw new Error('main.js cambió: falta ' + (i < 0 ? a : b)); return lineas.slice(i, j + 1); };
  const cuerpo = [...tramo('const extra = Promise.all([cargarEspecies', 'const extra = Promise.all([cargarEspecies'), ...tramo('const recortesP =', 'const [especies, materiales, verde'),
    ...tramo('if (borde) borde.suelo(', 'const hf = new Heightfield('), 'const qc = new URLSearchParams(location.search).get("cuadra"), aniso = 1;',
    ...tramo('const reemplaza =', 'aplicarParticiones(key, aplicarRecortes(key'), 'const scene = { add() {} }, signsB = signs, hitos = {};',
    ...tramo('const cerros = obras && new Cerros(', 'if (cuadra) { scene.add(cuadra.group)'), ...tramo('if (borde) { // pircas', 'props.omiteCierro = (x, z, visto)'), '}',
    'return { props, zones, conjuntos, cuadra, urban, epoca, city, infra, paisaje, hf, data, manifest, recortes, particiones };'].join('\n').replace(/import\.meta\.url/g, JSON.stringify(pathToFileURL(path.join(repo, 'src/main.js')).href));
  const falsas = { Terrain: nada, Signs: nada, Comercios: nada, ArbolesLejos: nada, Condor: nada, Cat: nada };
  const dado = { THREE, ...N, ...falsas, manifest, quality, tex: {}, shadows: { tex: null }, env: { uniforms: { uSunDir: { value: new THREE.Vector3(0.5, 0.6, 0.3).normalize() } } }, renderer: { initTexture() {} }, $: () => ({ style: {} }) };
  if (envuelve) envuelve(dado); // para medir: permite contar qué entra y qué sale de cada pieza
  const F = Object.getPrototypeOf(async function () {}).constructor;
  const { props, zones, conjuntos, cuadra, urban, epoca, city, infra, paisaje, hf, data } = await new F(...Object.keys(dado), cuerpo)(...Object.values(dado));
  await epoca;
  const S = zones.size; props.zoneSize = S;
  const attrs = (o) => { let t = ''; o && o.traverse && o.traverse((m) => { for (const [k, a] of Object.entries((m.geometry && m.geometry.attributes) || {})) t += k + (a.array ? sha(a.array) : ''); }); return sha(t); };
  const ciudad = { torres: attrs(city.mesh), choques: sha(JSON.stringify(city.solidos.b)), n: city.solidos.b.length };
  const CASA = 5, plano = (m) => { const o = []; for (const [, l] of m) for (const v of l) o.push(v); return Float64Array.from(o); };
  async function zona(key, { cierros = false, crudo: quiereDatos = false } = {}) {
    const [i, j] = key.split('_').map(Number); props.camX = (i + 0.5) * S; props.camZ = (j + 0.5) * S;
    for (const k of Object.keys(props.real)) props.real[k] = new Map(); props.jobs = []; props.zoneCells = new Map(); zones.bins.clear();
    let error = null, bruto = null; const quita = zones.bins.set.bind(zones.bins);
    zones.bins.set = (k, d) => { bruto = d.bld.length / 6; return quita(k, d); };
    try { await zones._loadBin({ key }); } catch (e) { error = e.message; }
    delete zones.bins.set;
    for (let v = 0; v < 60 && !props.jobs.length; v++) await new Promise((r) => setTimeout(r, Math.min(v, 30))); // la época llega con una promesa
    const casas = []; let vio = false;
    while (props.jobs.length) {
      const q = props.jobs.find((e) => e.lotes);
      if (q) { vio = true; casas.push(q.casas); if (!cierros) { props.jobs = props.jobs.filter((e) => e !== q); continue; } while (!q.locales) await new Promise((r) => setTimeout(r, 1)); }
      props._work(1e9);
    }
    const r = { key, bruto, error, casas: 0, sha: {}, n: {} };
    for (const [n, k] of [['arbol', 3], ['casa', 5], ['alto', 6], ['cierro', 8], ['palma', 9]]) { const p = plano(props.real[k]); r.n[n] = p.length / 5; r.sha[n] = sha(p); if (k === CASA) { r.casas = p.length / 5; if (quiereDatos) r.datos = p; } if (k === 8 && quiereDatos) r.rejas = p; if ((k === 3 || k === 6 || k === 9) && quiereDatos) (r.plantas ||= {})[n] = p; }
    if (quiereDatos) r.lotes = casas[0] || [];
    r.sha.lotes = sha(JSON.stringify(casas));
    const ed = conjuntos ? conjuntos.ed.map((e) => JSON.stringify([e.x, e.z, e.largo, e.ancho, e.rumbo, e.y0, e.alto, e.n, e.hp, e.fam, e.poly, e.villa])).sort() : []; r.n.conjunto = ed.length; r.sha.conjunto = sha(ed.join('\n'));
    const so = conjuntos ? conjuntos.bloques.map((e) => JSON.stringify(e)).sort() : []; r.n.choque = so.length; r.sha.choque = sha(so.join('\n'));
    props.dropZone(key); conjuntos && conjuntos.zonaFuera && conjuntos.zonaFuera(key); props.epoca && props.epoca.soltar(key);
    return r;
  }
  return { N, THREE, manifest, hf, props, zones, conjuntos, cuadra, urban, city, infra, paisaje, data, zona, avisos, cuerpo, ciudad };
}
