// Tierra pelada a menos de 12 m de una calle urbana, calle por calle y en todas las zonas, con la causa de cada muestra.
//   node tools/suelo/medir.mjs <datos> <salida.json> [--nuevo] [--procesos 4]
// <datos>: carpeta que deja `node tools/huella/dorada.mjs . h.json --datos <datos>` (casas y cierros de cada zona).
// Se muestrea cada 16 m de calle, a los dos lados, cada 1 m desde el borde de la calzada: cada muestra vale 16 m².
// El terreno se calcula como lo hace el sombreador (cobertura, patio, pendiente). No sabe de plazas, canchas ni
// estacionamientos, que tapan su suelo: esas superficies cuentan como lo que haya debajo, antes y después.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { REPO, desde, comunas } from './comun.mjs';

const [datos, salida, ...r] = process.argv.slice(2), nuevo = r.includes('--nuevo'), hijo = r.indexOf('--hijo');
const P = +(r[r.indexOf('--procesos') + 1] || 4) || 4;
if (hijo < 0) {
  const partes = await Promise.all([...Array(P)].map((_, i) => new Promise((ok, mal) => {
    const h = spawn(process.execPath, ['--max-old-space-size=4000', fileURLToPath(import.meta.url), datos, salida + '.p' + i, ...(nuevo ? ['--nuevo'] : []), '--hijo', String(i), '--procesos', String(P)], { stdio: ['ignore', 'ignore', 'inherit'] });
    h.on('close', (c) => { if (c) return mal(new Error('proceso ' + i + ' salió con ' + c)); const j = JSON.parse(fs.readFileSync(salida + '.p' + i)); fs.rmSync(salida + '.p' + i); ok(j); });
  })));
  const T = {}, V = {};
  for (const p of partes) {
    for (const [c, v] of Object.entries(p.__vistas || {})) if (!V[c] || v[0] > V[c][0]) V[c] = v;
    delete p.__vistas;
    for (const [c, v] of Object.entries(p)) { const t = (T[c] ||= {}); for (const [k, n] of Object.entries(v)) t[k] = (t[k] || 0) + n; }
  }
  fs.writeFileSync(salida.replace(/\.json$/, '.vistas.json'), JSON.stringify(V));
  fs.writeFileSync(salida, JSON.stringify(T, null, 1));
  const causas = ['franja', 'bandejon', 'borde', 'pasaje', 'esquina', 'antejardin', 'sitio'];
  const suma = (v) => causas.reduce((a, k) => a + (v[k] || 0), 0);
  const filas = Object.entries(T).sort((a, b) => suma(b[1]) - suma(a[1]));
  console.log('| comuna | muestreado ha | tierra ha | % | ' + causas.join(' | ') + ' |\n|' + '---|'.repeat(4 + causas.length));
  const tot = {};
  for (const [c, v] of [...filas, ['TOTAL', tot]]) {
    if (c !== 'TOTAL') for (const [k, n] of Object.entries(v)) tot[k] = (tot[k] || 0) + n;
    console.log(`| ${c} | ${((v.total || 0) / 1e4).toFixed(0)} | ${(suma(v) / 1e4).toFixed(1)} | ${(100 * suma(v) / (v.total || 1)).toFixed(1)} | ` + causas.map((k) => ((v[k] || 0) / 1e4).toFixed(1)).join(' | ') + ' |');
  }
  process.exit(0);
}

const yo = +r[hijo + 1];
const { montar } = await import(desde('tools/huella/arnes.mjs'));
const J = await montar({ repo: REPO });
const { Veredas } = await import(desde('src/veredas.js'));
const S = J.zones.size, THREE = J.THREE, urbano = J.urban, data = J.data, core = J.manifest.core;
const comuna = comunas();
const politica = nuevo ? await import(desde('src/suelo_calle.js')) : null;

// Suelo del terreno, como llega al sombreador.
const tex = J.N.landTexture(data.land);
const conj = JSON.parse(fs.readFileSync(path.join(REPO, 'data/conjuntos/indice.json')));
J.N.pastoVillas(tex, J.manifest, conj.flatMap((m) => m.pasto || []));
const land = tex.image.data, LW = tex.image.width, LH = tex.image.height;
const celda = (x, z) => Math.min(LH - 1, Math.max(0, Math.floor(z / core.sizeZ * LH))) * LW + Math.min(LW - 1, Math.max(0, Math.floor(x / core.sizeX * LW)));
const nrm = data.core.normals, NW = data.core.w, NH = data.core.h;
const pendiente2 = (x, z) => { // bilineal de la normal del relieve
  const fx = Math.min(NW - 1.001, Math.max(0, x / core.sizeX * NW - 0.5)), fz = Math.min(NH - 1.001, Math.max(0, z / core.sizeZ * NH - 0.5)), i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
  const v = (k) => { const p = (q) => (nrm[2 * q + k] - 128) / 127, o = j * NW + i; return (p(o) * (1 - a) + p(o + 1) * a) * (1 - b) + (p(o + NW) * (1 - a) + p(o + NW + 1) * a) * b; };
  const u = v(0), w = v(1); return u * u + w * w;
};
const liso = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const hashLote = (i, j) => { let h = (Math.imul(i >>> 0, 374761393) ^ Math.imul(j >>> 0, 668265263)) >>> 0; h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0; return ((h ^ (h >>> 16)) & 0xffff) / 65536; };
// ¿Ahí actúa SUELO_TERRENO (suelo_calle.js)? Entonces lo que era tierra queda cubierto.
function cubierto(x, z) {
  if (!politica || politica.zona(x, z) === 'real') return false;
  const k = celda(x, z), cls = land[2 * k], g = land[2 * k + 1] / 255;
  return (g >= 0.71 || cls === 5) && cls !== 9 && cls !== 12 && 1 - liso(0.025, 0.06, pendiente2(x, z)) > 0.5;
}
// Qué se ve en el terreno: 'tierra', 'pasto' o 'duro'.
function terreno(x, z) {
  const k = celda(x, z), cls = land[2 * k], g = land[2 * k + 1] / 255, s2 = pendiente2(x, z), plano = 1 - liso(0.025, 0.06, s2);
  if (g >= 0.75 && plano > 0.5) {
    const i = Math.floor((x * 0.995 - z * 0.1) / 9), j = Math.floor((z * 0.995 + x * 0.1) / 13), h = hashLote(i, j);
    let verde = 0.46 + (0.32 - 0.46) * liso(47000, 50000, z); verde += (0.2 - verde) * liso(56000, 59000, z);
    verde = 0.07 + (verde - 0.07) * liso(1500, 3000, Math.hypot(x - 13900, z - 43300));
    const planta = (cls >= 1 && cls <= 3) || (g >= 0.88 && g <= 0.92), cesped = verde * (planta ? 1 : 0.5);
    const lote = h < cesped ? 'pasto' : h < verde ? 'duro' : h < verde + 0.13 ? 'duro' : h < verde + 0.21 ? 'tierra' : 'duro';
    return lote === 'tierra' && cubierto(x, z) ? 'pasto' : lote;
  }
  if (g >= 0.3 && g <= 0.7) return 'pasto';
  const t = cls === 5 || cls === 6 || cls === 0 || cls === 4 || (g >= 0.71 && g <= 0.74 && plano > 0.5) ? 'tierra' : 'pasto';
  return t === 'tierra' && cubierto(x, z) ? 'pasto' : t;
}

// Calles (todas, para saber dónde hay calzada) y pasajes dibujados aparte.
const vias = []; // [x0, z0, x1, z1, semiancho, esCalle]
for (const n of ['res', 'pav', 'ter']) {
  const c = data.lines[n];
  for (let k = 0; k < c.types.length; k++) for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) vias.push([c.coords[2 * i], c.coords[2 * i + 1], c.coords[2 * i + 2], c.coords[2 * i + 3], c.types[k] / 20, true]);
}
{
  const B = zlib.gunzipSync(fs.readFileSync(path.join(REPO, 'data/interiores.bin'))), n = B.readUInt32LE(4); let o = 8, X = 0, Y = 0;
  const u = () => { let v = 0, s = 0, b; do { b = B[o++]; v |= (b & 127) << s; s += 7; } while (b > 127); return v; }, zz = () => { const v = u(); return (v >>> 1) ^ -(v & 1); };
  for (let i = 0; i < n; i++) { const k = u(), hw = u() / 20, m = u(); for (let j = 0; j < m; j++) { const x0 = X, y0 = Y; X += zz(); Y += zz(); if (j && k <= 1) vias.push([x0 * 0.2, y0 * 0.2, X * 0.2, Y * 0.2, hw, false]); } }
}
const mete = (m, i, x, z) => { const h = i * 65536 + x; let l = m.get(h); if (!l) m.set(h, (l = [])); l.push(z); };
const G = 32, rej = new Map(), nodos = new Map();
for (const v of vias) {
  const m = v[4] + 1;
  for (let i = Math.floor((Math.min(v[0], v[2]) - m) / G); i <= Math.floor((Math.max(v[0], v[2]) + m) / G); i++) for (let j = Math.floor((Math.min(v[1], v[3]) - m) / G); j <= Math.floor((Math.max(v[1], v[3]) + m) / G); j++) mete(rej, i, j, v);
  if (v[5]) for (const [x, z] of [[v[0], v[1]], [v[2], v[3]]]) { const h = Math.round(x / 2) * 100000 + Math.round(z / 2); nodos.set(h, (nodos.get(h) || 0) + 1); }
}
const esquinas = new Map(); // nodos donde se juntan 3 o más tramos
for (const [h, c] of nodos) if (c >= 3) { const x = Math.round(h / 100000) * 2, z = (h - Math.round(h / 100000) * 100000) * 2; mete(esquinas, Math.floor(x / G), Math.floor(z / G), [x, z]); }
const cercaEsquina = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [u, w] of esquinas.get((Math.floor(x / G) + a) * 65536 + Math.floor(z / G) + b) || []) if ((u - x) ** 2 + (w - z) ** 2 < 18 * 18) return true; return false; };
// Calzada encima del punto (0 no; 1 calzada; 2 berma de las rutas de 6,8 m o más).
function calzada(x, z) {
  let berma = 0;
  for (const [a, b, c, d, hw] of rej.get(Math.floor(x / G) * 65536 + Math.floor(z / G)) || []) {
    const ex = c - a, ez = d - b, t = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1))), q = Math.hypot(x - a - ex * t, z - b - ez * t);
    if (q <= hw) return 1; if (hw >= 3.4 && q <= hw + 1.5) berma = 2;
  }
  return berma;
}

// Veredas de todo el mundo (solo para preguntar qué hay en un punto).
const indice = JSON.parse(fs.readFileSync(path.join(REPO, 'data/veredas/indice.json')));
const vd = new Veredas({ base: null, indice, hf: J.hf, env: {}, shadowTex: null, manifest: J.manifest });
const leidas = new Set();
async function leeVeredas(k) { if (leidas.has(k) || !vd.hay.has(k)) return; leidas.add(k); const b = zlib.gunzipSync(fs.readFileSync(path.join(REPO, 'data/veredas', k + '.bin'))); await vd._lee(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), k); }

const bandejon = (x, z) => { // el mismo sorteo del sombreador de veredas.js
  const q = azarBandejon(x, z), t = q < 0.35 ? 1 : q < 0.75 ? 3 : 2;
  return t === 3 && politica && politica.zona(x, z) !== 'real' ? 6 : t;
};
const fr = (v) => v - Math.floor(v);
function azarBandejon(x, z) { const f = Math.fround, m = (v) => f(v - f(289 * Math.floor(v / 289))); let a = fr(f(m(Math.floor(x / 90) + 7) * 0.1031)), b = fr(f(m(Math.floor(z / 90) + 7) * 0.1031)), c = a; const d = a * (b + 33.33) + b * (c + 33.33) + c * (a + 33.33); a += d; b += d; c += d; return fr((a + b) * c); }
const zonas = new Map(); // zona -> estaciones
for (const v of vias) {
  const [x0, z0, x1, z1, hw, esCalle] = v, L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.5) continue;
  for (let s = (L % 16) / 2 || 8; s < L; s += 16) {
    const x = x0 + (x1 - x0) * s / L, z = z0 + (z1 - z0) * s / L; if (x < 0 || z < 0 || x >= core.sizeX || z >= core.sizeZ) continue;
    const k = celda(x, z); if (!(land[2 * k + 1] >= 191 || land[2 * k] === 5) || (urbano && urbano.dentro(x, z))) continue;
    const q = Math.floor(x / S) + '_' + Math.floor(z / S); let l = zonas.get(q); if (!l) zonas.set(q, (l = []));
    l.push([x, z, -(z1 - z0) / L, (x1 - x0) / L, hw, !esCalle || hw <= 2.6]);
  }
}
// Reparto parejo: la zona más cargada, al proceso con menos.
const carga = [...Array(P)].map(() => ({ n: 0, k: [] }));
for (const [k, l] of [...zonas].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1))) { const c = carga.reduce((a, b) => (b.n < a.n ? b : a)); c.n += l.length; c.k.push(k); }

const res = {};
for (const k of carga[yo].k) {
  const [i, j] = k.split('_').map(Number);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) await leeVeredas((i + a) + '_' + (j + b));
  const casas = new Map(), cierros = new Map();
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
    for (const [suf, m, pon] of [['.casas.f64', casas, true], ['.cierros.f64', cierros, false]]) {
      const f = path.join(datos, (i + a) + '_' + (j + b) + suf); if (!fs.existsSync(f)) continue;
      const B = fs.readFileSync(f), A = new Float64Array(B.buffer.slice(B.byteOffset, B.byteOffset + B.byteLength));
      for (let q = 0; q < A.length; q += 5) {
        const x = A[q], z = A[q + 1];
        if (x < i * S - 60 || x > (i + 1) * S + 60 || z < j * S - 60 || z > (j + 1) * S + 60) continue;
        if (pon) {
          const n = -A[q + 3], L = Math.floor(n / 1000) * 0.1, W = (n - Math.floor(n / 1000) * 1000) * 0.1, rot = A[q + 2], e = [x, z, Math.cos(rot), Math.sin(rot), L / 2, W / 2], R = Math.hypot(L, W) / 2;
          for (let u = Math.floor((x - R) / 16); u <= Math.floor((x + R) / 16); u++) for (let w = Math.floor((z - R) / 16); w <= Math.floor((z + R) / 16); w++) mete(m, u, w, e);
        } else {
          const ax = Math.cos(A[q + 2]) * A[q + 3] / 2, az = -Math.sin(A[q + 2]) * A[q + 3] / 2, e = [x - ax, z - az, x + ax, z + az], R = A[q + 3] / 2;
          for (let u = Math.floor((x - R) / 16); u <= Math.floor((x + R) / 16); u++) for (let w = Math.floor((z - R) / 16); w <= Math.floor((z + R) / 16); w++) mete(m, u, w, e);
        }
      }
    }
  }
  const enCasa = (x, z) => { for (const [a, b, co, si, L, W] of casas.get(Math.floor(x / 16) * 65536 + Math.floor(z / 16)) || []) { const ox = x - a, oz = z - b; if (Math.abs(co * ox - si * oz) < L && Math.abs(si * ox + co * oz) < W) return true; } return false; };
  const tapado = (x0, z0, x1, z1) => { // ¿hay un cierro entre el borde de la calzada y el punto?
    for (let u = Math.floor(Math.min(x0, x1) / 16); u <= Math.floor(Math.max(x0, x1) / 16); u++) for (let w = Math.floor(Math.min(z0, z1) / 16); w <= Math.floor(Math.max(z0, z1) / 16); w++)
      for (const [a, b, c, d] of cierros.get(u * 65536 + w) || []) {
        const ex = x1 - x0, ez = z1 - z0, fx = c - a, fz = d - b, D = ex * fz - ez * fx; if (!D) continue;
        const t = ((a - x0) * fz - (b - z0) * fx) / D, s = ((a - x0) * ez - (b - z0) * ex) / D;
        if (t >= 0 && t <= 1 && s >= 0 && s <= 1) return true;
      }
    return false;
  };
  for (const [x, z, nx, nz, hw, pasaje] of zonas.get(k)) {
    const c = comuna(x, z), R = (res[c] ||= {}), esq = cercaEsquina(x, z);
    let aqui = 0, frente = 0;
    const suma = (que) => { R[que] = (R[que] || 0) + 16; if (que !== 'total') aqui++; };
    for (const lado of [-1, 1]) for (let d = 0.5; d < 12; d++) {
      const px = x + nx * lado * (hw + d), pz = z + nz * lado * (hw + d);
      if (enCasa(px, pz)) { frente++; break; } // detrás de la fachada ya no se ve desde esta calle
      if (tapado(x + nx * lado * hw, z + nz * lado * hw, px, pz)) break;
      suma('total');
      const cz = calzada(px, pz); if (cz === 1) continue;
      const p = vd.en(px, pz);
      if (p) {
        if (p.s <= 0.16 || (p.s > p.franja && p.s <= p.franja + p.vereda)) continue; // solera y vereda
        const q = p.q, band = (q.band ??= vd._bandejon(q));
        const t = band ? bandejon(px, pz) : q.pav ? 1 : (q[0][7] & 1) ? 2 : politica ? politica.tipoFranja(q[0]) : 3;
        if (t === 3) suma(band ? 'bandejon' : 'franja');
        continue;
      }
      if (cz === 2) { if (!cubierto(px, pz)) suma('borde'); continue; }
      if (terreno(px, pz) !== 'tierra') continue;
      suma(pasaje ? 'pasaje' : d < 2.5 ? 'borde' : esq ? 'esquina' : enCasa(x + nx * lado * (hw + d + 6), z + nz * lado * (hw + d + 6)) ? 'antejardin' : 'sitio');
    }
    // para las vistas: en cada comuna, la calle de barrio con casas a los dos lados y más tierra
    if (!pasaje && hw >= 2.7 && hw <= 5 && frente === 2) { const L = (res.__vistas ||= {}), v = aqui + hashLote(Math.round(x), Math.round(z)); if (!L[c] || v > L[c][0]) L[c] = [v, x, z, Math.round((Math.atan2(nz, nx) * 180 / Math.PI + 360) % 360)]; }
  }
}
fs.writeFileSync(salida, JSON.stringify(res));
