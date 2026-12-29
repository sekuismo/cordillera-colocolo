// Arma postes y cables (src/postes.js) en Node en todas las zonas, cuenta triángulos y revisa choques.
//   node tools/tendido/arma.mjs salida.json [--sin] [--repo ruta] [--zonas 4_12,5_15] [--procesos 4]
// --sin: con ?tendido=0. --repo: otro árbol del juego (para comparar con lo de antes). Las zonas de tren, ferias, canchas y
// equipamiento no se cargan: su exclusión es la de los postes de siempre.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2), op = (n, d = null) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const SIN = args.includes('--sin'), REPO = path.resolve(op('repo', path.resolve(AQUI, '../..')));
const imp = (f) => import(pathToFileURL(path.join(REPO, f)).href);

async function hijo(lista) {
  const { montar, sha } = await imp('tools/huella/arnes.mjs'), J = await montar({ repo: REPO, busqueda: SIN ? '?tendido=0' : '' });
  const { Roadside } = await imp('src/roadside.js'), { Veredas } = await imp('src/veredas.js'), { CELL } = await imp('src/overlay.js'), { cargaPaso, enPaso } = await imp('src/paso.js');
  const P = J.props, S = P.zoneSize, THREE = J.THREE;
  const indice = JSON.parse(fs.readFileSync(path.join(REPO, 'data/veredas/indice.json'), 'utf8'));
  const W = new Veredas({ base: null, indice, hf: J.hf, env: {}, shadowTex: null, manifest: J.manifest });
  const calles = [...P.streets.cells.values()];
  const R = new Roadside({ hf: J.hf, env: { uSunDir: { value: new THREE.Vector3() } }, overlay: { cells: calles }, shadowTex: null, manifest: J.manifest, cls: (x, z) => P._cls(x, z) });
  R.calles(P.streets, P, JSON.parse(fs.readFileSync(path.join(REPO, 'data/skyline.json'), 'utf8')));
  R.veredas = W;
  await R.postes.cargando; await cargaPaso();
  const tpl = R.postes.tpl.position.count / 3, seg = R.postes.cinta.count / 6;
  const T = { tplTris: tpl, cintaTris: seg * 2, celdas: 0, postes: 0, cintas: 0, extras: 0, ms: 0, fallas: {}, porTipo: {}, zonas: {} };
  const falla = (k) => (T.fallas[k] = (T.fallas[k] || 0) + 1);
  const soltar = P.dropZone.bind(P);
  function revisaZona(key) {
    const [i, j] = key.split('_').map(Number), h = [];
    for (const t of P.types) t.cache.clear();
    R._galpones ? null : 0;
    for (const c of calles) {
      if (c.x0 >= (i + 1) * S || c.x0 + CELL <= i * S || c.z0 >= (j + 1) * S || c.z0 + CELL <= j * S) continue;
      const g = c.mesh.geometry, seg0 = g.attributes.iSeg.array, wc0 = g.attributes.iWC.array, pis0 = g.attributes.iPis.array, s = [], w = [], f = [];
      for (let k = 0; k < g.instanceCount; k++) {
        const mx = (seg0[4 * k] + seg0[4 * k + 2]) / 2, mz = (seg0[4 * k + 1] + seg0[4 * k + 3]) / 2;
        if (Math.floor(mx / S) !== i || Math.floor(mz / S) !== j) continue;
        s.push(seg0[4 * k], seg0[4 * k + 1], seg0[4 * k + 2], seg0[4 * k + 3]); w.push(wc0[2 * k], wc0[2 * k + 1]); f.push(pis0[k]);
      }
      if (!f.length) continue;
      const Jc = { key: c.x0 + ',' + c.z0, x0: c.x0, z0: c.z0, seg: s, wc: w, pis: f, n: f.length, i: 0, pos: [], nrm: [], col: [], rails: 0, poles: 0, casas: true };
      R.cells.clear();
      const t0 = performance.now(); while (!R._work(Jc, 1e9)); if (Jc.ps) R.postes.cierra(Jc); T.ms += performance.now() - t0; T.celdas++;
      const E = Jc.ps; if (!E) continue;
      T.postes += E.lista.length; T.cintas += E.cables.length / 10;
      for (const p of E.lista) {
        h.push(p.x, p.z, p.H, p.marcas);
        const m = p.marcas; for (const [n, b] of [['transformador', 1], ['rollo', 2], ['farol', 4], ['viejo_o_soporte', 16], ['inclinado', 32], ['doble', 128]]) if (m & b) T.porTipo[n] = (T.porTipo[n] || 0) + 1;
        if (p.extra) {
          T.extras++;
          if (P.streets.pisa(p.x, p.z, 0.25)) falla('poste_nuevo_en_calzada');
          if (P.buildingNear(p.x, p.z, 0.9, 30)) falla('poste_nuevo_a_menos_de_0,9_de_casa');
          if (enPaso(p.x, p.z)) falla('poste_nuevo_en_entrada');
        }
      }
      for (let k = 0; k < E.cables.length; k += 10) {
        const C = E.cables, r = C[k + 6], fl = C[k + 7], n = C[k + 8];
        h.push(...C.slice(k, k + 10));
        if (n < 0) T.porTipo[['manojo', 'mufa', 'caja', 'rollo_aire'][-n - 1]] = (T.porTipo[['manojo', 'mufa', 'caja', 'rollo_aire'][-n - 1]] || 0) + 1;
        if (n === 1 && Math.abs(r - 0.011) < 1e-6) { // acometidas nuevas: ninguna pasa por dentro de otra casa
          T.porTipo.acometida_nueva = (T.porTipo.acometida_nueva || 0) + 1;
          for (let t = 0.05; t < 0.66; t += 0.05) {
            const x = c.x0 + C[k] + (C[k + 3] - C[k]) * t, z = c.z0 + C[k + 2] + (C[k + 5] - C[k + 2]) * t, y = C[k + 1] + (C[k + 4] - C[k + 1]) * t - fl * 4 * t * (1 - t);
            const e = P.buildingNear(x, z, 0.001, 24);
            if (e && y - J.hf.height(x, z, true) < 2.7 * e.floors + 0.5 && t > 0.1) { falla('acometida_atraviesa_casa'); break; }
          }
        }
        if (n === 2) T.porTipo.acometida = (T.porTipo.acometida || 0) + 1;
      }
    }
    T.zonas[key] = sha(Float64Array.from(h));
  }
  for (const key of lista) {
    const [i, j] = key.split('_').map(Number);
    W.zonas.clear(); W.rejilla.clear(); W.baldosas.clear(); W.hay = new Set(indice.zonas);
    for (let a = Math.floor((i * S - 30) / indice.zona); a <= Math.floor(((i + 1) * S + 30) / indice.zona); a++) for (let b = Math.floor((j * S - 30) / indice.zona); b <= Math.floor(((j + 1) * S + 30) / indice.zona); b++) {
      const k = a + '_' + b; if (!W.hay.has(k)) continue;
      const z = zlib.gunzipSync(fs.readFileSync(path.join(REPO, 'data/veredas', k + '.bin')));
      await W._lee(z.buffer.slice(z.byteOffset, z.byteOffset + z.length), k); W.zonas.set(k, { lista: true });
    }
    P.dropZone = (k) => { revisaZona(k); for (const t of P.types) t.cache.clear(); soltar(k); };
    await J.zona(key, { cierros: false });
  }
  return T;
}

if (op('hijo')) {
  const T = await hijo(JSON.parse(fs.readFileSync(op('hijo'), 'utf8')));
  fs.writeFileSync(op('hijo') + '.res', JSON.stringify(T)); process.exit(0);
}
const salida = args[0], N = +op('procesos', 4);
const todas = op('zonas') ? op('zonas').split(',') : JSON.parse(fs.readFileSync(path.join(REPO, 'data/manifest.json'), 'utf8')).zones.bin;
const partes = Array.from({ length: Math.min(N, todas.length) }, () => []); todas.forEach((z, k) => partes[k % partes.length].push(z));
const res = await Promise.all(partes.map((p, k) => new Promise((ok, mal) => {
  const f = `${salida}.parte${k}`; fs.writeFileSync(f, JSON.stringify(p));
  const h = spawn(process.execPath, [fileURLToPath(import.meta.url), '--hijo', f, ...(SIN ? ['--sin'] : []), '--repo', REPO], { stdio: ['ignore', 'inherit', 'inherit'] });
  h.on('exit', (c) => { if (c) return mal(new Error('proceso ' + c)); ok(JSON.parse(fs.readFileSync(f + '.res', 'utf8'))); fs.rmSync(f); fs.rmSync(f + '.res'); });
})));
const T = res[0];
for (const r of res.slice(1)) {
  for (const k of ['celdas', 'postes', 'cintas', 'extras', 'ms']) T[k] += r[k];
  for (const k of ['fallas', 'porTipo']) for (const [a, b] of Object.entries(r[k])) T[k][a] = (T[k][a] || 0) + b;
  Object.assign(T.zonas, r.zonas);
}
T.triangulos = T.postes * (T.tplTris + 2) + T.cintas * T.cintaTris;
T.msPorCelda = +(T.ms / T.celdas).toFixed(2);
fs.writeFileSync(salida, JSON.stringify(T));
console.log(JSON.stringify({ ...T, zonas: Object.keys(T.zonas).length }));
