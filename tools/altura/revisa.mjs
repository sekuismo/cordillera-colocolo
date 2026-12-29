// Arma en Node lo que altura_viva.js pone en TODAS las zonas y revisa, pieza por pieza:
//   - piso: nada sobre calzada ni vereda, ni en el centro (urban), cancha, monumento, estacionamiento, feria, campo,
//     equipamiento, vía o dentro de otra construcción;
//   - techos: ningún vértice fuera de su planta (más 0,9 m de holgura) ni bajo su cota (flotando o colgando);
//   - fachadas: ningún vano se sale de su muro.
//   node tools/altura/revisa.mjs [--zonas 3_10,4_12] [--procesos 4] [--json salida.json]
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { montar } from '../huella/arnes.mjs';

const aqui = fileURLToPath(import.meta.url), repo = path.resolve(path.dirname(aqui), '../..');
const r = process.argv.slice(2), op = (n, d = null) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };

async function revisaZonas(zonas) {
  const J = await montar({ repo }), imp = (f) => import(pathToFileURL(path.join(repo, 'src', f)).href);
  const { AlturaViva } = await imp('altura_viva.js'), { Pluma, techo, primerPiso, fachadas } = await imp('altura_viva_piezas.js');
  const { THREE, hf, manifest, props, city, conjuntos, urban, cuadra, zones } = J;
  const env = { uSunDir: { value: new THREE.Vector3(0, 1, 0) } }, base = { hf, manifest, env, shadowTex: null, calles: props.streets, liviano: false };
  // lo demás que ocupa suelo, con sus propios datos
  const mod = async (f, n, extra = {}) => { const C = (await imp(f))[n]; const o = new C({ ...base, ...extra }); await (o._lista || o.indice || o.listo); await new Promise((ok) => setTimeout(ok, 20)); return o; };
  const canchas = await mod('canchas.js', 'Canchas'), monumentos = await mod('monumentos.js', 'Monumentos', { renderer: { compileAsync: async () => {}, initTexture() {} } });
  const estac = await mod('estacionamientos.js', 'Estacionamientos', { env: { uniforms: env } }), campo = await mod('campo.js', 'Campo');
  const ferias = await mod('ferias.js', 'Ferias', { env: { uniforms: env }, infra: J.infra, dia: null }), equip = await mod('equipamiento.js', 'Equipamiento');
  const falta = new Set();
  const carga = async (k) => {
    for (const [n, f] of [['canchas', () => canchas._pide(k)], ['monumentos', () => monumentos._pide(k)], ['estac', () => estac._pide(k)], ['campo', () => campo.zona(k)], ['equip', () => equip.zona(k)], ['ferias', () => ferias._pide(k)]]) {
      try { await f(); } catch (e) { falta.add(n + ': ' + e.message); }
    }
    await new Promise((ok) => setTimeout(ok, 30));
  };
  const feriaEn = (x, z) => { const d = ferias.dia; for (let i = 0; i < 7; i++) { ferias.dia = i; if (ferias.tapa(x, z)) { ferias.dia = d; return true; } } ferias.dia = d; return false; };
  const fuera = (x, z) => !!(canchas.ocupado(x, z) || monumentos.ocupado(x, z) || estac.ocupado(x, z) || feriaEn(x, z) || campo.ocupado(x, z));
  const A = new AlturaViva({ hf, manifest, env, props, city, conjuntos, urban, equip, cuadra, fuera });
  for (const _ of A._indexa()) { /* todo */ }
  // las fichas de las villas se arman en update(): aquí, todas las que se cargan de entrada
  const vacia = { position: new THREE.Vector3(), matrixWorld: new THREE.Matrix4() };
  const S = zones.size, out = { zonas: 0, edificios: 0, conPiso: 0, puntos: 0, piezasTecho: 0, vanos: 0, fallas: {}, ejemplos: [], clases: {} };
  const falla = (k, x, z) => { out.fallas[k] = (out.fallas[k] || 0) + 1; if (out.ejemplos.length < 12) out.ejemplos.push([k, +x.toFixed(1), +z.toFixed(1)]); };
  const enPoli = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  const aBorde = (x, z, P) => { let m = 1e9; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [ax, az] = P[j], dx = P[i][0] - ax, dz = P[i][1] - az, k = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - k * dx, z - az - k * dz)); } return m; };
  for (const key of zonas) {
    const [i, j] = key.split('_').map(Number);
    await carga(key);
    props.camX = (i + 0.5) * S; props.camZ = (j + 0.5) * S; for (const k of Object.keys(props.real)) props.real[k] = new Map(); props.jobs = []; props.zoneCells = new Map(); zones.bins.clear(); props.galpones = new Set();
    try { await zones._loadBin({ key }); } catch (e) { falta.add(key + ': ' + e.message); continue; }
    for (let v = 0; v < 60 && !props.jobs.length; v++) await new Promise((ok) => setTimeout(ok, Math.min(v, 30)));
    for (let v = 0; props.jobs.length && v < 1e5; v++) { const q = props.jobs.find((e) => e.lotes); if (q) { props.jobs = props.jobs.filter((e) => e !== q); continue; } props._work(1e9); if (props.jobs.length && !props.jobs.some((e) => !e.lotes)) continue; }
    try { for (let v = 0; v < 400; v++) { vacia.position.set((i + 0.5) * S, 600, (j + 0.5) * S); conjuntos?.update(vacia, 45); if (!conjuntos?._armando && v > 8) break; await new Promise((ok) => setTimeout(ok, 0)); } } catch (e) { falta.add('conjuntos: ' + e.message); }
    out.zonas++;
    const eds = A.edificiosEn(i * S, j * S, S);
    for (const e of eds) {
      out.edificios++; out.clases[e.clase] = (out.clases[e.clase] || 0) + 1;
      // techos
      for (const lejos of [true, false]) {
        const P = new Pluma(lejos, 0, 0); techo(P, e); out.piezasTecho += P.n / 6;
        for (let v = 0; v < P.pos.length; v += 3) {
          const x = P.pos[v], y = P.pos[v + 1], z = P.pos[v + 2];
          if (!enPoli(x, z, e.techo) && aBorde(x, z, e.techo) > 0.9) { falla('techo_fuera', x, z); break; }
          if (y < (e.alt ? e.alt(x, z) : e.y) - (e.clase === 'galpon' ? 0.75 : 0.3)) { falla('techo_bajo', x, z); break; }
        }
      }
      // fachadas
      for (const c of e.caras()) for (const v of c.vanos) { out.vanos++; if (v[0] < -0.3 || v[1] > c.L + 0.3 || v[3] <= v[2] || v[3] > e.y + 1.5) { falla('vano_fuera', c.ax, c.az); break; } }
      // primer piso
      const P = new Pluma(false, 0, 0);
      primerPiso(P, e, { hf, libre: (x, z, m, o) => A.libre(x, z, m, o), calle: (x, z) => A.calle(x, z) });
      if (P.suelo.length) out.conPiso++;
      for (let v = 0; v < P.suelo.length; v += 2) {
        const x = P.suelo[v], z = P.suelo[v + 1]; out.puntos++;
        if (A.calle(x, z) < 2) falla('calzada_o_vereda', x, z);
        else if (urban?.dentro(x, z)) falla('centro', x, z);
        else if (canchas.ocupado(x, z)) falla('cancha', x, z);
        else if (monumentos.ocupado(x, z)) falla('monumento', x, z);
        else if (estac.ocupado(x, z)) falla('estacionamiento', x, z);
        else if (feriaEn(x, z)) falla('feria', x, z);
        else if (campo.ocupado(x, z)) falla('campo', x, z);
        else if (equip.edificio(x, z, 0)) falla('equipamiento', x, z);
        else if (props.vias?.some((q) => q.casa(x, z, 0, 0.3, 0.3))) falla('via', x, z);
        else {
          let dentro = false; // dentro de una casa o block (también el propio)
          for (const [, l] of props.real[5]) { for (let k = 0; k < l.length; k += 5) { const q = -l[k + 3]; if (q <= 0) continue; const dx = x - l[k], dz = z - l[k + 1]; if (Math.abs(dx) > 90 || Math.abs(dz) > 90) continue; const L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1, co = Math.cos(l[k + 2]), si = Math.sin(l[k + 2]); if (Math.abs(co * dx - si * dz) < L / 2 - 0.05 && Math.abs(si * dx + co * dz) < W / 2 - 0.05) { dentro = true; break; } } if (dentro) break; }
          if (dentro) falla('dentro_de_casa', x, z);
        }
      }
    }
    props.dropZone(key); conjuntos?.zonaFuera?.(key);
  }
  out.falta = [...falta].slice(0, 8);
  return out;
}

if (op('hijo')) {
  const o = await revisaZonas(JSON.parse(fs.readFileSync(op('hijo'), 'utf8')));
  fs.writeFileSync(op('parte'), JSON.stringify(o)); process.exit(0);
}
const dir = path.join(repo, 'data/zones/bin'), quiero = op('zonas')?.split(',');
const todas = fs.readdirSync(dir).filter((f) => f.endsWith('.bin')).map((f) => [f.slice(0, -4), fs.statSync(path.join(dir, f)).size]).filter(([k]) => !quiero || quiero.includes(k)).sort((a, b) => b[1] - a[1]);
const n = Math.min(+op('procesos', 4), 4, todas.length), lotes = Array.from({ length: n }, () => ({ s: 0, k: [] }));
for (const [k, s] of todas) { const l = lotes.reduce((a, b) => (b.s < a.s ? b : a)); l.k.push(k); l.s += s; }
const t0 = Date.now(), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'altura-'));
const partes = await Promise.all(lotes.map((l, i) => new Promise((ok) => {
  const lista = path.join(tmp, i + '.lista'), parte = path.join(tmp, i + '.json'); fs.writeFileSync(lista, JSON.stringify(l.k)); let err = '';
  const h = spawn(process.execPath, ['--max-old-space-size=3000', aqui, '--hijo', lista, '--parte', parte]);
  h.stderr.on('data', (d) => { err = (err + d).slice(-2000); }); h.stdout.resume();
  h.on('close', () => { try { ok(JSON.parse(fs.readFileSync(parte, 'utf8'))); } catch { console.error('murió un proceso:', err); ok(null); } });
})));
const T = { zonas: 0, edificios: 0, conPiso: 0, puntos: 0, piezasTecho: 0, vanos: 0, fallas: {}, clases: {}, ejemplos: [], falta: [], muertos: 0 };
for (const p of partes) {
  if (!p) { T.muertos++; continue; }
  for (const k of ['zonas', 'edificios', 'conPiso', 'puntos', 'piezasTecho', 'vanos']) T[k] += p[k];
  for (const k of ['fallas', 'clases']) for (const [q, v] of Object.entries(p[k])) T[k][q] = (T[k][q] || 0) + v;
  T.ejemplos.push(...p.ejemplos.slice(0, 4)); T.falta.push(...p.falta);
}
fs.rmSync(tmp, { recursive: true, force: true });
T.seg = (Date.now() - t0) / 1000;
if (op('json')) fs.writeFileSync(op('json'), JSON.stringify(T, null, 1));
console.log(JSON.stringify(T, null, 1));
