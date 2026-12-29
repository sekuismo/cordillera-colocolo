// Revisa TODOS los lugares: que nada a menos de 2,5 m de altura pise calzada, vereda, vía, cancha, piscina, estacionamiento,
// monumento, casa que se dibuja o edificio de equipamiento, y que nadie pueda quedar encerrado.
//   node tools/huella/dorada.mjs . despues.json --datos <carpeta>     (las casas y cierros que quedan)
//   node tools/hitos/revisa.mjs <carpeta> [salida.json]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { montar } from '../huella/arnes.mjs';
import { obstaculos } from '../lugares/obstaculos.mjs';

const REPO = path.resolve(import.meta.dirname, '../..'), [casasDir, salida] = process.argv.slice(2);
const mod = (f) => import(pathToFileURL(path.join(REPO, 'src', f)).href);
const J = await montar({ repo: REPO }), O = await obstaculos(REPO, path.resolve(casasDir));
const { cargaIndice, Hitos } = await mod('hitos.js'), { FICHAS } = await mod('hitos_fichas.js'), { Obra } = await mod('hitos_formas.js');
const E = new Hitos({ indice: await cargaIndice(), hf: { height: () => 0, base: () => 0 }, manifest: J.manifest, env: {}, shadowTex: null, liviano: false }); E.Obra = Obra;
await (async () => { // los datos, como los pide el juego
  const zlib = await import('node:zlib'), datos = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(REPO, 'data/hitos/datos.bin'))));
  const pares = (p) => { const q = []; for (let i = 0; i < p.length; i += 2) q.push([p[i] / 10, p[i + 1] / 10]); return q; };
  for (const l of E.lugares) { const d = datos[l.id]; l.ficha = FICHAS[l.id]; l.x0 = d.x; l.z0 = d.z; l.d = { x0: d.x, z0: d.z, o: pares(d.o), i: (d.i || []).map(pares), p: Object.fromEntries(Object.entries(d.p || {}).map(([k, p]) => [k, pares(p)])), j: (d.j || []).map((j) => ({ k: j.k, n: j.n, p: pares(j.p) })) }; }
})();

// lo de los otros módulos, cargado en las zonas de cada lugar
const nada = { uniforms: {} }, dummy = { hf: J.hf, manifest: J.manifest, env: nada.uniforms, shadowTex: null, liviano: false, calles: J.props.streets };
const { Canchas } = await mod('canchas.js'), { Estacionamientos } = await mod('estacionamientos.js'), { Monumentos } = await mod('monumentos.js'), { Rieles } = await mod('rieles.js'), { Aeropuerto } = await mod('aeropuerto.js'), { Equipamiento } = await mod('equipamiento.js');
const C = new Canchas(dummy), P = new Estacionamientos(dummy), M = new Monumentos(dummy), R = new Rieles(dummy), Q = new Equipamiento(dummy);
Q.omite = (o) => E.pisaContorno(o.P);
await C._lista; await P._lista; await R.indice; await Q.indice; while (!M.index) await new Promise((r) => setTimeout(r, 5));
const { Campo } = await mod('campo.js'), K = new Campo(dummy);
await (K.indice || K._lista || Promise.resolve());
const zonas = new Set();
for (const l of E.lugares) for (let i = Math.floor((l.x - l.r - 50) / 4096); i <= Math.floor((l.x + l.r + 50) / 4096); i++) for (let j = Math.floor((l.z - l.r - 50) / 4096); j <= Math.floor((l.z + l.r + 50) / 4096); j++) zonas.add(i + '_' + j);
const pide = (m, k) => (m.index?.has(k) || m.hay?.has(k) ? true : false);
let monumentosPendientes = 0;
for (const k of zonas) {
  if (pide(C, k)) await C._pide(k);
  if (pide(P, k)) await (P._pide ? P._pide(k) : P.zona(k));
  if (pide(R, k)) await R.zona(k);
  if (pide(Q, k)) await Q.zona(k);
  await K.zona(k);
  if (M.index.has(k)) { monumentosPendientes++; M.alLlegar = () => monumentosPendientes--; M._pide(k); }
}
for (let i = 0; monumentosPendientes > 0 && i < 2000; i++) await new Promise((r) => setTimeout(r, 5));

// el skyline que el juego ya no dibuja (hitos.sinTorres) no cuenta como casa
for (const l of O.casas.c.values()) for (let i = l.length - 1; i >= 0; i--) { const c = l[i]; if (!E.sinTorres([[c.cx, c.cz, c.hl * 2, c.ha * 2, Math.atan2(c.uz, c.ux) * 1000]]).length) l.splice(i, 1); }

const dentro = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
const PRUEBAS = {
  calzada: (x, z) => O.calzada(x, z, 0),
  vereda: (x, z) => O.vereda(x, z),
  via: (x, z) => !R.casa(x, z, 0, 0.6, 0.6) === false,
  cancha: (x, z) => C.ocupado(x, z, false),
  estacionamiento: (x, z) => P.ocupado(x, z),
  monumento: (x, z) => M.ocupado(x, z),
  casa: (x, z) => O.casa(x, z, -0.3),
  equipamiento: (x, z) => !!Q.edificio(x, z),
  campo: (x, z) => K.ocupado(x, z),
};

const res = [];
for (const l of E.lugares) {
  const g = E._arma(l, false); let r; while (!(r = g.next()).done); const molde = r.value; l.obra = molde;
  // puntos del suelo que ocupa: cada triángulo que baja de 2,5 m y sube de 0,15 (lo plano del suelo no estorba)
  const A = molde.M, puntos = new Map();
  for (let i = 0; i < A.length; i += 42) {
    const V = [0, 14, 28].map((o) => [A[i + o], A[i + o + 1], A[i + o + 2]]), ys = V.map((v) => v[1]);
    if (Math.min(...ys) > 2.5 || Math.max(...ys) < 0.3) continue;
    const L = Math.max(Math.hypot(V[1][0] - V[0][0], V[1][2] - V[0][2]), Math.hypot(V[2][0] - V[0][0], V[2][2] - V[0][2]), Math.hypot(V[2][0] - V[1][0], V[2][2] - V[1][2])), n = Math.min(60, Math.max(1, Math.ceil(L / 0.6)));
    for (let a = 0; a <= n; a++) for (let b = 0; a + b <= n; b++) {
      const u = a / n, v = b / n, w = 1 - u - v, y = V[0][1] * w + V[1][1] * u + V[2][1] * v;
      if (y > 2.5) continue;
      const x = V[0][0] * w + V[1][0] * u + V[2][0] * v + l.x0, z = V[0][2] * w + V[1][2] * u + V[2][2] * v + l.z0;
      puntos.set(Math.round(x * 2) + ',' + Math.round(z * 2), [x, z]);
    }
  }
  const choques = {}, donde = {}, malos = [];
  for (const [x, z] of puntos.values()) for (const [n, f] of Object.entries(PRUEBAS)) if (f(x, z)) { if (n !== 'vereda') malos.push([x - l.x0, z - l.z0, n]); choques[n] = (choques[n] || 0) + 1; donde[n] ||= [Math.round(x), Math.round(z)]; }
  // casas que se dibujan dentro de la planta despejada
  let casasDentro = 0;
  for (const p of l.fuera) { const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]); for (let x = Math.min(...xs); x <= Math.max(...xs); x += 2) for (let z = Math.min(...zs); z <= Math.max(...zs); z += 2) if (dentro(p, x, z) && O.casa(x, z, -0.5) && !O.urbano(x, z)) casasDentro++; }
  // nadie encerrado: desde afuera se llega a todo lo libre
  const PASO = 0.6, m = l.r + 30, n = Math.ceil((2 * m) / PASO), libre = new Uint8Array(n * n), visto = new Uint8Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = l.x0 - m + i * PASO, z = l.z0 - m + j * PASO, p = E.choca(x, z, 0); libre[i * n + j] = Math.hypot(p[0] - x, p[1] - z) < 0.02 ? 1 : 0; }
  const inunda = (s) => { const cola = [s]; visto[s] = 1; let c = 0; while (cola.length) { const k = cola.pop(), i = (k / n) | 0, j = k % n; c++; for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) if (a >= 0 && b >= 0 && a < n && b < n && libre[a * n + b] && !visto[a * n + b]) { visto[a * n + b] = 1; cola.push(a * n + b); } } return c; };
  inunda(0);
  const desdeFuera = visto.slice();
  let encerrado = 0, sitio = null;
  for (let k = 0; k < n * n; k++) if (libre[k] && !visto[k]) { const a = inunda(k) * PASO * PASO; if (a > 40 && a > encerrado) { encerrado = a; sitio = [Math.round(l.x0 - m + ((k / n) | 0) * PASO), Math.round(l.z0 - m + (k % n) * PASO)]; } }
  if (process.env.PLANOS) fs.writeFileSync(`${process.env.PLANOS}/${l.id}.json`, JSON.stringify({ n, m, PASO, libre: Array.from(libre, (v, k) => (v ? (desdeFuera[k] ? 1 : 2) : 0)), malos, o: l.d.o }));
  l.obra = null;
  res.push({ id: l.id, puntos: puntos.size, choques, donde, casasDentro, encerrado: Math.round(encerrado), sitio });
}
for (const r of res) if (Object.keys(r.choques).length || r.casasDentro || r.encerrado) console.log(r.id.padEnd(20), JSON.stringify(r.choques), r.casasDentro ? 'casas dentro ' + r.casasDentro : '', r.encerrado ? `ENCERRADO ${r.encerrado} m2 en ${r.sitio}` : '', JSON.stringify(r.donde));
const suma = (k) => res.filter((r) => r.choques[k]).length;
console.log(JSON.stringify({ lugares: res.length, ...Object.fromEntries(Object.keys(PRUEBAS).map((k) => ['con_' + k, suma(k)])), conCasasDentro: res.filter((r) => r.casasDentro).length, conEncierro: res.filter((r) => r.encerrado).length }));
if (salida) fs.writeFileSync(salida, JSON.stringify(res));
process.exit(0);
