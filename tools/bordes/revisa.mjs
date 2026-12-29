// Revisa TODO data/bordes/ contra el mapa: choques, pasos y vereda libre; y mide cuántos candidatos quedaron puestos.
//   node tools/huella/dorada.mjs . antes.json --datos <carpeta>
//   node tools/bordes/revisa.mjs . <carpeta> [--procesos 4] [--salida revision.json] [--zonas 4_12]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as K from './comun.mjs';

const [rep, hue, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const repo = path.resolve(rep), huella = path.resolve(hue), F = await import(pathToFileURL(path.join(repo, 'src/bordes_datos.js')).href);
const hijo = op('hijo'), D = path.join(repo, 'data/bordes');

if (!hijo) {
  const todas = op('zonas')?.split(',') || fs.readdirSync(huella).filter((f) => f.endsWith('.casas.f64')).map((f) => f.split('.')[0]);
  const P = Math.min(+op('procesos', 4), todas.length), tam = (k) => fs.statSync(path.join(huella, k + '.casas.f64')).size;
  const lotes = Array.from({ length: P }, () => ({ n: 0, k: [] }));
  for (const k of todas.sort((a, b) => tam(b) - tam(a))) { const l = lotes.reduce((a, b) => (b.n < a.n ? b : a)); l.k.push(k); l.n += tam(k) + 20000; }
  const t0 = Date.now();
  const partes = await Promise.all(lotes.map((l, i) => new Promise((ok, mal) => {
    const sal = path.join(huella, `revisa.parte${i}.json`);
    const h = spawn(process.execPath, ['--max-old-space-size=3600', fileURLToPath(import.meta.url), repo, huella, '--hijo', sal, '--zonas', l.k.join(',')], { stdio: 'inherit' });
    h.on('close', (c) => { if (c) return mal(new Error('proceso ' + i + ' salió con ' + c)); ok(JSON.parse(fs.readFileSync(sal))); fs.rmSync(sal); });
  })));
  const R = { piezas: 0, fallas: {}, ejemplos: [], candidatos: {} };
  for (const p of partes) {
    R.piezas += p.piezas; R.ejemplos.push(...p.ejemplos);
    for (const [k, v] of Object.entries(p.fallas)) R.fallas[k] = (R.fallas[k] || 0) + v;
    for (const [k, [a, b]] of Object.entries(p.candidatos)) { const c = (R.candidatos[k] ||= [0, 0]); c[0] += a; c[1] += b; }
  }
  R.ejemplos = R.ejemplos.slice(0, 20);
  const fs_ = fs.readdirSync(D), bytes = fs_.reduce((s, f) => s + fs.statSync(path.join(D, f)).size, 0);
  R.KB = Math.round(bytes / 1000); R.indiceKB = +(fs.statSync(path.join(D, 'index.json')).size / 1000).toFixed(1); R.seg = (Date.now() - t0) / 1000;
  const pct = Object.fromEntries(Object.entries(R.candidatos).map(([k, [a, b]]) => [k, `${k.includes('km') ? (a / 1000).toFixed(0) + '/' + (b / 1000).toFixed(0) : a + '/' + b} = ${((100 * a) / (b || 1)).toFixed(1)} %`]));
  console.log({ piezas: R.piezas, fallas: R.fallas, candidatos: pct, KB: R.KB, indiceKB: R.indiceKB, seg: R.seg });
  if (R.ejemplos.length) console.log(R.ejemplos);
  if (op('salida')) fs.writeFileSync(op('salida'), JSON.stringify(R, null, 1));
  process.exit(Object.keys(R.fallas).length ? 1 : 0);
}

const C = await K.carga(repo, huella);
const leeZona = (i, j) => { const f = path.join(D, `${i}_${j}.bin`); if (!fs.existsSync(f)) return []; const b = zlib.gunzipSync(fs.readFileSync(f)); return F.leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), i, j); };
const R = { piezas: 0, fallas: {}, ejemplos: [], candidatos: {} };
const cand = (k, si, peso = 1) => { const c = (R.candidatos[k] ||= [0, 0]); if (si) c[0] += peso; c[1] += peso; };
const PLANAS = new Set([F.SUELO, F.SOLERA, F.LINEA]);
for (const clave of op('zonas').split(',')) {
  const [i, j] = clave.split('_').map(Number), Z = K.zona(C, i, j), items = leeZona(i, j);
  // lo puesto en esta zona y en las vecinas, para preguntar qué hay cerca
  const hay = new K.Rejilla(32);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const it of a || b ? leeZona(i + a, j + b) : items) {
    const s = F.SUELTAS(it.t), n = s ? 0 : Math.ceil(Math.hypot(it.dx, it.dz) / 2);
    for (let k = 0; k <= n; k++) { const x = it.x + (n ? (it.dx * k) / n : 0), z = it.z + (n ? (it.dz * k) / n : 0); hay.pon([x, z, it.t], x, z, x, z); }
  }
  const cerca = (x, z, d, tipos) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const p of hay.en(x + a * 32, z + b * 32)) if ((!tipos || tipos.includes(p[2])) && Math.hypot(p[0] - x, p[1] - z) < d) return true; return false; };
  // ---------- choques ----------
  for (const it of items) {
    R.piezas++;
    if (it.t === F.MALLA_PUENTE) continue; // va sobre el tablero
    const s = F.SUELTAS(it.t), L = s ? 0 : Math.hypot(it.dx, it.dz), n = Math.ceil(L / 0.5), tx = s ? 1 : it.dx / (L || 1), tz = s ? 0 : it.dz / (L || 1);
    const alto = F.ALTO[it.t] > 0.4, vistas = new Set();
    const falla = (k, x, z) => { if (vistas.has(k)) return; vistas.add(k); R.fallas[k] = (R.fallas[k] || 0) + 1; if (R.ejemplos.length < 20) R.ejemplos.push([k, F.NOMBRES[it.t], +x.toFixed(1), +z.toFixed(1)]); };
    for (let k = 0; k <= n; k++) {
      const x = it.x + (s ? 0 : (it.dx * k) / (n || 1)), z = it.z + (s ? 0 : (it.dz * k) / (n || 1));
      const lados = it.t === F.SUELO ? [-((it.p >> 2) / 4 - 0.1), 0, (it.p >> 2) / 4 - 0.1] : [0];
      for (const e of lados) {
        const X = x - tz * e, Zz = z + tx * e;
        for (const q of C.calles.en(X, Zz)) if (K.aTramo(X, Zz, q) < q.hw - 0.05) { falla('calzada', X, Zz); break; }
        if (K.casaEn(C, Z, X, Zz, -0.05)) falla('casa', X, Zz);
        for (const q of C.cajas.en(X, Zz)) if (q.que !== 'casa' && K.enCaja(q, X, Zz, 0)) falla(q.que, X, Zz);
        for (const f of C.formas.en(X, Zz)) {
          if (f.cancha) { if (C.M.canchas.dentro(f.cancha, X, Zz, 0)) falla('cancha', X, Zz); }
          else if (f.que !== 'plaza' && K.enPoligono(f.P, X, Zz) && K.aBorde(f.P, X, Zz) > 0.1) falla(f.que, X, Zz);
        }
        if (C.rieles.cerca(X, Zz, 2)) falla('vía', X, Zz);
        if (C.ferias.cerca(X, Zz, 5)) falla('feria', X, Zz);
      }
      if (C.rejas.cerca(x, z, 2)) falla('reja de OSM a menos de 2 m', x, z);
      if (!alto) continue;
      if (C.defensas.cerca(x, z, 1)) falla('pegado a una guardavía', x, z);
      // no corta un paso: pasillos, senderos y cruces
      for (const q of C.pasos.en(x, z)) if (K.aTramo(x, z, q) < q.hw) { falla('corta un pasillo o sendero', x, z); break; }
      for (const p of C.puntos.en(x, z)) if (p[3] === 'cruce' && Math.hypot(x - p[0], z - p[1]) < 2.5) falla('corta un cruce', x, z);
      // 1,2 m libres en la vereda: a un lado o al otro, sin casa ni cierro
      const v = K.enVereda(Z, x, z);
      if (v && v.s > 0.05 && v.s < v.total - 0.05 && !(it.t === F.BOLARDOS || it.t === F.HITO)) {
        const libre = (g) => [0.35, 0.8, 1.25].every((d) => !K.casaEn(C, Z, x - tz * d * g, z + tx * d * g, 0) && !Z.cierros.cerca(x - tz * d * g, z + tx * d * g, 0.05));
        if (!libre(1) && !libre(-1)) falla('sin 1,2 m libres', x, z);
      }
    }
  }
  // ---------- candidatos ----------
  for (const e of K.esquinas(C, i, j)) {
    if (C.excluye.some((q) => e.x > q[0] && e.x < q[2] && e.z > q[1] && e.z < q[3])) continue;
    cand('1 esquinas con semáforo', cerca(e.x, e.z, e.cruza + 24, [F.BARANDA, F.BOLARDOS, F.CADENA]));
  }
  const aqui = (x, z) => Math.floor(x / K.ZONA) === i && Math.floor(z / K.ZONA) === j;
  const giro = (P) => { let a = 0; for (let k = 0, m = P.length - 1; k < P.length; m = k++) a += P[m][0] * P[k][1] - P[k][0] * P[m][1]; return Math.sign(a); };
  const fuera = (x, z) => C.excluye.some((q) => x > q[0] && x < q[2] && z > q[1] && z < q[3]);
  for (const o of C.colegios) if (aqui(o.x, o.z) && !fuera(o.x, o.z)) {
    const fr = K.frentes(C, o.P, giro(o.P), 14, 3); if (!fr.length) continue;
    cand('2 colegios con calle al frente', fr.some((f) => cerca(f.x + f.nx * 6, f.z + f.nz * 6, 12, [F.BARANDA])));
  }
  for (const q of C.recintos) {
    const [x, z] = q.P[0]; if (q.clase === 'estacionamiento' || !aqui(x, z) || fuera(x, z)) continue;
    const fr = K.frentes(C, q.P, q.giro, 16, 3); if (!fr.length) continue;
    const cercado = fr.filter((f) => cerca(f.x, f.z, 4, [F.REJA, F.MALLA, F.PANDERETA, F.LATAS, F.MURO]) || C.rejas.cerca(f.x, f.z, 3) || Z.cierros.cerca(f.x, f.z, 3)).length;
    cand('3 recintos cercados', cercado >= fr.length * 0.4);
  }
  // bandejones: cada muestra canónica vale sus metros
  for (const m of K.muestras(C, i, j, 4)) {
    const b = K.bandejon(C, m.s, m.x, m.z); if (!b || !b.canon || b.gap < 1) continue;
    const x = m.x + b.nx * (m.s.hw + b.gap / 2), z = m.z + b.nz * (m.s.hw + b.gap / 2);
    if (fuera(x, z)) continue;
    cand('4 km de bandejón', cerca(x, z, b.gap / 2 + 1.5), m.d);
  }
  // ciclovía junto a la calzada
  for (const c of C.ciclo) for (let k = 0; k + 1 < c.P.length; k++) {
    const [ax, az] = c.P[k], [bx, bz] = c.P[k + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.1) continue;
    for (let u = 2; u < l; u += 4) {
      const x = ax + ((bx - ax) * u) / l, z = az + ((bz - az) * u) / l; if (!aqui(x, z) || fuera(x, z)) continue;
      if (!C.calles.en(x, z).some((q) => Math.abs(q.ux * (bx - ax) + q.uz * (bz - az)) / l > 0.85 && K.aTramo(x, z, q) - q.hw > 0.15 && K.aTramo(x, z, q) - q.hw < c.hw + 3.2)) continue;
      cand('5 km de ciclovía junto a calzada', cerca(x, z, c.hw + 1.5, [F.TACHONES, F.HITO, F.TOPELLANTAS, F.SEGREGADOR]), 4);
    }
  }
}
fs.writeFileSync(hijo, JSON.stringify(R));
process.exit(0);
