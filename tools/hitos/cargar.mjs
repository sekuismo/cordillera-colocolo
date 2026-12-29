// Carga los módulos del juego en Node ('three' apunta a vendor/) y arma los lugares sin navegador, para las revisiones.
import { registerHooks } from 'node:module';
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..');
registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: pathToFileURL(path.join(REPO, 'vendor/three.module.min.js')).href, shortCircuit: true } : n(s, c)) });
export const modulo = (f) => import(pathToFileURL(path.join(REPO, 'src', f)).href);

export async function lugares({ alto = () => 0 } = {}) {
  const { Hitos } = await modulo('hitos.js'), { FICHAS } = await modulo('hitos_fichas.js'), { Obra } = await modulo('hitos_formas.js');
  const indice = JSON.parse(fs.readFileSync(path.join(REPO, 'data/hitos/indice.json'))), datos = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(REPO, 'data/hitos/datos.bin'))));
  const hf = { height: alto, base: alto }, E = new Hitos({ indice, hf, manifest: {}, env: {}, shadowTex: null, liviano: false }); E.Obra = Obra;
  const pares = (p) => { const q = []; for (let i = 0; i < p.length; i += 2) q.push([p[i] / 10, p[i + 1] / 10]); return q; };
  for (const l of E.lugares) {
    const d = datos[l.id]; l.ficha = FICHAS[l.id]; l.x0 = d.x; l.z0 = d.z;
    l.d = { x0: d.x, z0: d.z, o: pares(d.o), i: (d.i || []).map(pares), p: Object.fromEntries(Object.entries(d.p || {}).map(([k, p]) => [k, pares(p)])), j: (d.j || []).map((j) => ({ k: j.k, n: j.n, p: pares(j.p) })) };
  }
  return E;
}
// Arma un lugar de una vez y mide el trozo más largo entre pausas.
export function arma(E, l, simple) {
  const g = E._arma(l, simple); let r, peor = 0, total = 0;
  do { const t = performance.now(); r = g.next(); const d = performance.now() - t; peor = Math.max(peor, d); total += d; } while (!r.done);
  return { molde: r.value, peor, total };
}
