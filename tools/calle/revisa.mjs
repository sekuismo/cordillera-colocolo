// Arma la calle (src/calle_viva.js) en TODAS las celdas de todas las zonas y comprueba cada cosa contra lo que el juego
// dibuja: que esté apoyada en su paño, muro o vereda, que ningún vértice entre en una casa ni se meta a la calzada y que lo
// que ataja deje 1,2 m para pasar. Postes, casetas, canchas, ferias y equipamiento no se cargan aquí (ver capturas.mjs).
//   node tools/calle/revisa.mjs [salida.json] [--zonas 4_12,5_15] [--procesos 4]
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2), op = (n, d = null) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };

if (op('hijo')) {
  const imp = (f) => import(pathToFileURL(path.join(RAIZ, f)).href);
  const { montar } = await imp('tools/huella/arnes.mjs'), J = await montar({ repo: RAIZ });
  const { CalleViva } = await imp('src/calle_viva.js'), { Veredas } = await imp('src/veredas.js'), { alto } = await imp('src/cierros.js');
  const P = J.props, indice = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/veredas/indice.json'), 'utf8'));
  const W = new Veredas({ base: null, indice, hf: J.hf, env: {}, shadowTex: null, manifest: J.manifest });
  const calle = new CalleViva({ hf: J.hf, env: { uniforms: {}, hour: 21 }, shadowTex: null, manifest: J.manifest, props: P, veredas: W, roadside: { cells: new Map() }, objetos: null, liviano: false });
  calle.guarda = true;
  while (!calle.grupo) await new Promise((r) => setTimeout(r, 5));
  const R = { celdas: 0, cosas: {}, tris: 0, fallas: {}, ejemplos: {}, maxTrisCelda: 0, ms: 0 };
  const falla = (t, c, zona) => { R.fallas[t] = (R.fallas[t] || 0) + 1; const l = (R.ejemplos[t] ||= []); if (l.length < 6) l.push({ zona, t: c.t, x: +c.x.toFixed(2), z: +c.z.toFixed(2) }); };
  const S = P.zoneSize, C = P.types[8].cell, soltar = P.dropZone.bind(P);
  function revisaZona(key) {
    const [i, j] = key.split('_').map(Number), celdas = new Set();
    for (const t of P.types) t.cache.clear();
    calle.propias.clear(); P.veredas = W; P.zoneSize = S;
    for (const ti of [5, 8]) for (const [ck] of P.real[ti]) { const cx = Math.floor(ck / 65536 + 0.5), cz = ck - cx * 65536; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) celdas.add((cx + a) + ',' + (cz + b)); }
    for (const q of celdas) {
      const [ix, iz] = q.split(',').map(Number);
      if (Math.floor((ix + 0.5) * C / S) !== i || Math.floor((iz + 0.5) * C / S) !== j) continue;
      const t0 = performance.now(), g = calle._arma(ix, iz); let r; while (!(r = g.next()).done);
      R.ms += performance.now() - t0;
      const G = r.value; R.celdas++; const nt = G.v.length / 36; R.tris += nt; R.maxTrisCelda = Math.max(R.maxTrisCelda, nt);
      if (!G.M.cosas.length) continue;
      const casas = [], panos = [];
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) {
        const h = calle._celda(5, ix + a, iz + b);
        for (let k = 0; k < h.length; k += 6) { const sc = h[k + 4]; if (sc >= 0) continue; const m = -sc; casas.push([h[k], h[k + 2], Math.cos(h[k + 3]), Math.sin(h[k + 3]), Math.floor(m / 1000) * 0.05, (m % 1000) * 0.05]); }
        const c = calle._celda(8, ix + a, iz + b); for (let k = 0; k < c.length; k += 6) panos.push(c.subarray(k, k + 6));
      }
      const hondo = (x, z, [a, b, co, si, lx, lz]) => Math.min(lx - Math.abs(co * (x - a) - si * (z - b)), lz - Math.abs(si * (x - a) + co * (z - b))); // > 0: adentro
      for (const c of G.M.cosas) {
        R.cosas[c.t] = (R.cosas[c.t] || 0) + 1;
        if (c.a === 'cierro') {
          if (!panos.some((p) => { const co = Math.cos(p[3]), si = Math.sin(p[3]), ox = c.x - p[0], oz = c.z - p[2], lx = co * ox - si * oz, lz = si * ox + co * oz; return Math.abs(lz) <= 0.12 && Math.abs(lx) <= p[4] / 2 + 0.05 && c.y >= p[1] - 0.05 && c.y <= p[1] + 0.15 + alto(p[5]) + 0.45; })) falla('flota_cierro', c, key);
        } else if (c.a === 'casa') {
          if (!casas.some((h) => { const d = hondo(c.x, c.z, h); return d <= 0.02 && d >= -0.16; })) falla('flota_muro', c, key);
        } else if (c.a === 'vereda') {
          if (!W.en(c.x, c.z) || Math.abs(c.y - W.cota(c.x, c.z)) > 0.05) falla('flota_vereda', c, key);
          if (c.r && P.streets.pisa(c.x, c.z, 0)) falla('en_calzada', c, key);
          if (c.choca && c.total - c.d - c.r < 1.19) falla('sin_paso', c, key);
        }
      }
      // ningún vértice dentro de una casa ni metido en la calzada (la rejilla del sumidero asoma 33 cm a propósito)
      let dentro = null, calzada = null;
      for (let k = 0; k < G.v.length; k += 36) { // un punto por triángulo basta: el centro
        const x = G.x0 + (G.v[k] + G.v[k + 12] + G.v[k + 24]) / 3, z = G.z0 + (G.v[k + 2] + G.v[k + 14] + G.v[k + 26]) / 3;
        if (!dentro && casas.some((h) => hondo(x, z, h) > 0.06)) dentro = { x, z };
        if (!calzada && P.streets.pisa(x, z, -0.4)) calzada = { x, z };
      }
      const cerca = (p) => G.M.cosas.reduce((m, c) => (Math.hypot(c.x - p.x, c.z - p.z) < Math.hypot(m.x - p.x, m.z - p.z) ? c : m), G.M.cosas[0]).t;
      if (dentro) falla('atraviesa_muro', { ...dentro, t: cerca(dentro) }, key);
      if (calzada) falla('asoma_calzada', { ...calzada, t: cerca(calzada) }, key);
    }
  }
  for (const key of JSON.parse(fs.readFileSync(op('hijo'), 'utf8'))) {
    const [i, j] = key.split('_').map(Number);
    W.zonas.clear(); W.rejilla.clear(); W.baldosas.clear(); W.hay = new Set(indice.zonas);
    for (let a = Math.floor((i * S - 30) / indice.zona); a <= Math.floor(((i + 1) * S + 30) / indice.zona); a++) for (let b = Math.floor((j * S - 30) / indice.zona); b <= Math.floor(((j + 1) * S + 30) / indice.zona); b++) {
      const k = a + '_' + b; if (!W.hay.has(k)) continue;
      const z = zlib.gunzipSync(fs.readFileSync(path.join(RAIZ, 'data/veredas', k + '.bin')));
      await W._lee(z.buffer.slice(z.byteOffset, z.byteOffset + z.length), k); W.zonas.set(k, { lista: true });
    }
    P.veredas = null;
    P.dropZone = (k) => { revisaZona(k); P.veredas = null; for (const t of P.types) t.cache.clear(); soltar(k); };
    await J.zona(key, { cierros: true });
  }
  fs.writeFileSync(args[0], JSON.stringify(R));
  process.exit(0);
}

const salida = args[0] && !args[0].startsWith('--') ? args[0] : path.join(os.tmpdir(), 'calle_revisa.json');
const dir = path.join(RAIZ, 'data/zones/bin'), quiero = op('zonas');
const todas = fs.readdirSync(dir).filter((f) => f.endsWith('.bin')).map((f) => [f.slice(0, -4), fs.statSync(path.join(dir, f)).size]).filter(([k]) => !quiero || quiero.split(',').includes(k)).sort((a, b) => b[1] - a[1]);
const N = Math.min(+op('procesos', 4), 4, todas.length), lotes = Array.from({ length: N }, () => ({ n: 0, k: [] }));
for (const [k, n] of todas) { const l = lotes.reduce((a, b) => (b.n < a.n ? b : a)); l.k.push(k); l.n += n; }
const t0 = performance.now();
const partes = await Promise.all(lotes.map((l, i) => new Promise((ok) => {
  const lista = salida + '.lista' + i, parte = salida + '.parte' + i; fs.writeFileSync(lista, JSON.stringify(l.k)); let err = '';
  const h = spawn(process.execPath, ['--max-old-space-size=4000', fileURLToPath(import.meta.url), parte, '--hijo', lista]);
  h.stderr.on('data', (d) => { err += d; }); h.stdout.resume();
  h.on('close', () => { let j = null; try { j = JSON.parse(fs.readFileSync(parte, 'utf8')); } catch { console.error(err.slice(-1500)); } for (const f of [lista, parte]) fs.rmSync(f, { force: true }); ok(j); });
})));
if (partes.some((p) => !p)) process.exit(1);
const T = { zonas: todas.length, celdas: 0, tris: 0, maxTrisCelda: 0, ms: 0, cosas: {}, fallas: {}, ejemplos: {}, seg: (performance.now() - t0) / 1000 };
for (const p of partes) {
  T.celdas += p.celdas; T.tris += p.tris; T.ms += p.ms; T.maxTrisCelda = Math.max(T.maxTrisCelda, p.maxTrisCelda);
  for (const m of ['cosas', 'fallas']) for (const [k, n] of Object.entries(p[m])) T[m][k] = (T[m][k] || 0) + n;
  for (const [k, l] of Object.entries(p.ejemplos)) (T.ejemplos[k] ||= []).push(...l.slice(0, 3));
}
T.msPorCelda = +(T.ms / T.celdas).toFixed(3);
fs.writeFileSync(salida, JSON.stringify(T, null, 1));
console.log(JSON.stringify(T, null, 1));
