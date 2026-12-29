// data/plazas/<zona>.bin: lo que va dentro de cada plaza y parque (los cementerios no: los hace otro módulo). Desde la raíz:
//   node tools/huella/dorada.mjs . antes.json --datos <carpeta>      (casas, cierros y árboles finales del juego)
//   node tools/plazas/arma.mjs . <carpeta> [--sin-supuestos]
// --sin-supuestos: a las plazas sin ningún sendero en el mapa NO se les inventa uno.
// Contornos, senderos y nombres son de OpenStreetMap; qué se pone, dónde, sus formas y cantidades son supuestos (INFORME.md).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { mundo, enPoli } from './mundo.mjs';
import { lineas } from '../lugares/obstaculos.mjs';
import * as F from '../../src/plazas_datos.js';
import { amuebla } from '../../src/plazas_armado.js';
import { decodeDem } from '../codec.mjs';

const t0 = Date.now();
const [repo, huella] = process.argv.slice(2, 4).map((p) => path.resolve(p)), SUPUESTOS = !process.argv.includes('--sin-supuestos');
const datos = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'tools/plazas/plazas.json.gz'))));
const CUENTA = {}, suma = (k, n = 1) => (CUENTA[k] = (CUENTA[k] || 0) + n);
const { azar } = F;

// ---------- geometría ----------
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2; };
const largoDe = (p) => p.reduce((s, q, i) => (i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0), 0);
const plano = (p) => p.flat();
const redondo = (v) => Math.round(v * F.Q) / F.Q, redondoA = (a) => (Math.round((a / (2 * Math.PI)) * 256) / 256) * 2 * Math.PI;
function simplifica(p, tol) { // Douglas-Peucker de una línea abierta
  if (p.length < 3) return p;
  const rec = (a, b) => {
    let m = 0, k = -1; const [ax, az] = p[a], [bx, bz] = p[b], l = Math.hypot(bx - ax, bz - az);
    for (let i = a + 1; i < b; i++) { const d = l < 0.01 ? Math.hypot(p[i][0] - ax, p[i][1] - az) : Math.abs((p[i][0] - ax) * (bz - az) - (p[i][1] - az) * (bx - ax)) / l; if (d > m) { m = d; k = i; } }
    return m > tol ? [...rec(a, k), ...rec(k, b)] : [a];
  };
  return [...rec(0, p.length - 1), p.length - 1].map((i) => p[i]);
}
const cerrado = (p, tol) => { const m = p.length >> 1; const a = simplifica(p.slice(0, m + 1), tol), b = simplifica([...p.slice(m), p[0]], tol); return [...a.slice(0, -1), ...b.slice(0, -1)]; };
// puntos cada ~paso a lo largo de una línea, con su dirección
function camina(p, paso, desde, f) {
  let s = desde, hecho = 0;
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], [bx, bz] = p[i], l = Math.hypot(bx - ax, bz - az); if (l < 0.01) continue;
    const ux = (bx - ax) / l, uz = (bz - az) / l;
    while (s <= hecho + l) { const t = s - hecho; f(ax + ux * t, az + uz * t, ux, uz, s); s += paso; }
    hecho += l;
  }
}
const distLinea = (p, x, z) => { let m = 1e9; for (let i = 1; i < p.length; i++) m = Math.min(m, aTramo(x, z, p[i - 1][0], p[i - 1][1], p[i][0], p[i][1])); return m; };
const aTramo = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
// rumbo tal que v = (−sin a, cos a) apunte a (dx, dz)
const mira = (dx, dz) => Math.atan2(-dx, dz);

// ---------- lugares ----------
const sinRepetir = (p) => (p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1] ? p.slice(0, -1) : p);
const L = [];
for (const [clave, lista] of [['parque', datos.parque]]) for (const c of lista) {
  const p = sinRepetir(c.p); if (p.length < 3) { suma(clave + ': sin contorno'); continue; }
  const A = Math.abs(area(p)); if (A < 30) { suma(clave + ': menos de 30 m²'); continue; }
  const t = c.t, n = t.name || '';
  if (t.building && t.building !== 'no') { suma(clave + ': es un edificio'); continue; }
  const xs = p.map((q) => q[0]), zs = p.map((q) => q[1]);
  const o = { id: c.id, t, p: p.map((q) => [q[0], q[1]]), A, nombre: n, x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  o.cx = xs.reduce((s, v) => s + v, 0) / xs.length; o.cz = zs.reduce((s, v) => s + v, 0) / zs.length;
  o.clase = A > 12000 ? F.PARQUE : F.PLAZA;
  L.push(o);
}
// quién está dentro de quién: lo de adentro se arma primero y lo de afuera lo respeta
L.sort((a, b) => a.A - b.A);
const G = 512, porGrilla = new Map();
const grilla = (o, f) => { for (let i = Math.floor(o.x0 / G); i <= Math.floor(o.x1 / G); i++) for (let j = Math.floor(o.z0 / G); j <= Math.floor(o.z1 / G); j++) f(i * 100000 + j); };
for (const o of L) grilla(o, (k) => { let l = porGrilla.get(k); if (!l) porGrilla.set(k, (l = [])); l.push(o); });
const cercaDe = (x, z) => (porGrilla.get(Math.floor(x / G) * 100000 + Math.floor(z / G)) || []).some((o) => x > o.x0 - 5 && x < o.x1 + 5 && z > o.z0 - 5 && z < o.z1 + 5);

const W = await mundo(repo, huella, cercaDe), { O, toca } = W;
console.log('obstáculos en', ((Date.now() - t0) / 1000).toFixed(0), 's');

// senderos que el juego ya pinta (data/interiores.bin y los de montaña de lines.bin)
const caminos = new W.Rejilla();
const anota = (cam) => { const xs = cam.p.map((q) => q[0]), zs = cam.p.map((q) => q[1]); caminos.pon(cam, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)); };
{
  const b = zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data/interiores.bin'))), n = b.readUInt32LE(4); let o = 8, X = 0, Y = 0;
  const u = () => { let r = 0, s = 0, q; do { q = b[o++]; r |= (q & 127) << s; s += 7; } while (q > 127); return r; }, z = () => { const v = u(); return (v >>> 1) ^ -(v & 1); };
  for (let i = 0; i < n; i++) { const clase = u(), ancho = u() / 10, m = u(), p = []; for (let j = 0; j < m; j++) { X += z(); Y += z(); p.push([X * 0.2, Y * 0.2]); } if (p.length > 1) anota({ clase, ancho, p }); }
  for (const l of lineas(path.join(repo, 'data/lines.bin'))) if (l.clase === 'path' && l.q.length >= 4) { const p = []; for (let i = 0; i < l.q.length; i += 2) p.push([l.q[i], l.q[i + 1]]); anota({ clase: 2, ancho: 1.4, p }); }
}
// la superficie de cada sendero, del mapa
const superficie = new W.Rejilla();
for (const s of datos.sendero) if (s.t.surface) for (const q of s.p) superficie.pon([q[0], q[1], s.t.surface], q[0] - 3, q[1] - 3, q[0] + 3, q[1] + 3);
const materialOSM = (p) => {
  for (const [x, z] of p) for (const q of superficie.en(x, z)) if (Math.hypot(x - q[0], z - q[1]) < 3) {
    if (/paving_stones|brick|sett|cobble|tiles/.test(q[2])) return F.PASTELON;
    if (/concrete/.test(q[2])) return F.ADOCRETO;
    if (/asphalt|paved/.test(q[2])) return F.ASFALTO;
    if (/gravel|compacted|ground|dirt|earth|unpaved|sand|mud|woodchips/.test(q[2])) return F.MAICILLO;
  }
  return null;
};
// lo de adentro
const porDentro = (lista) => { const g = new W.Rejilla(); for (const s of lista) { const xs = s.p.map((q) => q[0]), zs = s.p.map((q) => q[1]); g.pon(s, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)); } return g; };
const verdes = porDentro(datos.verde), muebles = porDentro(datos.mueble), aguas = porDentro(datos.agua);
const adentro = (g, o) => { const out = new Set(); for (let x = o.x0; x < o.x1 + 32; x += 32) for (let z = o.z0; z < o.z1 + 32; z += 32) for (const s of g.en(Math.min(x, o.x1), Math.min(z, o.z1))) { const q = s.p[s.p.length >> 1]; if (enPoli(o.pl, q[0], q[1])) out.add(s); } return [...out]; };

const dem = decodeDem(fs.readFileSync(path.join(repo, 'data/core_hi.dem')));
const man = JSON.parse(fs.readFileSync(path.join(repo, 'data/manifest.json'), 'utf8'));
const alto = (x, z) => { const u = Math.min(dem.w - 1.001, Math.max(0, (x / man.core.sizeX) * dem.w - 0.5)), v = Math.min(dem.h - 1.001, Math.max(0, (z / man.core.sizeZ) * dem.h - 0.5)), i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, q = dem.q, w = dem.w; return ((q[j * w + i] * (1 - fu) + q[j * w + i + 1] * fu) * (1 - fv) + (q[(j + 1) * w + i] * (1 - fu) + q[(j + 1) * w + i + 1] * fu) * fv) * dem.step; };
function pendiente(o) { let s = 0, n = 0; const paso = Math.max(20, Math.sqrt(o.A) / 8); for (let x = o.x0; x <= o.x1; x += paso) for (let z = o.z0; z <= o.z1; z += paso) if (enPoli(o.pl, x, z)) { s += Math.hypot(alto(x + 20, z) - alto(x - 20, z), alto(x, z + 20) - alto(x, z - 20)) / 40; n++; } return n ? s / n : 0; }

const PUESTOS = []; // lugares ya armados (para no pisar lo de adentro)
const dentroDeOtro = new W.Rejilla();

// ---------- escritura de un lugar ----------
function codifica(s, ix, iz) {
  const b = [], u8 = (v) => b.push(v & 255), u = (v) => { while (v > 127) { b.push((v % 128) | 128); v = Math.floor(v / 128); } b.push(v); }, z = (v) => u(v >= 0 ? v * 2 : -v * 2 - 1);
  const qx = (x) => Math.round((x - ix * F.ZONA) * F.Q), qz = (v) => Math.round((v - iz * F.ZONA) * F.Q), trozo = {}, med = (k, f) => { const n = b.length; f(); trozo[k] = b.length - n; };
  const nombre = s.nombre ? Buffer.from(s.nombre, 'utf8') : null;
  u8(s.clase); u8(s.marcas | (nombre ? F.NOMBRE : 0)); if (nombre) { u(nombre.length); b.push(...nombre); }
  const ox = qx(s.p[0][0]), oz = qz(s.p[0][1]); z(ox); z(oz);
  const puntos = (p) => { u(p.length); let x = ox, y = oz; for (const q of p) { const X = qx(q[0]), Y = qz(q[1]); z(X - x); z(Y - y); x = X; y = Y; } };
  med('contornos', () => puntos(s.p));
  med('líneas', () => { u(s.lineas.length); for (const q of s.lineas) { u8(q.tipo); u8(Math.min(255, Math.round(q.ancho * 10))); puntos(q.p); } });
  med('cosas', () => { u(s.cosas.length); for (const c of s.cosas) { u8(c.t); z(qx(c.x) - ox); z(qz(c.z) - oz); u8(Math.round((((c.a / (2 * Math.PI)) % 1) + 1) * 256) % 256); u8(c.v); if (F.conMedidas(c.t)) { u(Math.round(c.L * 10)); u(Math.round(c.W * 10)); } } });
  med('respuestas', () => { const R = s.bits || []; u(R.length); for (let i = 0; i < R.length; i += 8) { let v = 0; for (let k = 0; k < 8; k++) v |= (R[i + k] || 0) << k; u8(v); } });
  return { b, trozo };
}
const leido = (s, ix, iz) => { const { b } = codifica(s, ix, iz), t = Buffer.concat([Buffer.from('PLZ2'), Buffer.from([1]), Buffer.from(b)]); return F.leer(t.buffer.slice(t.byteOffset, t.byteOffset + t.length), ix, iz)[0]; };

// ---------- un lugar ----------
function arma(o) {
  const parque = o.clase === F.PARQUE;
  if (O.urbano(o.cx, o.cz)) { suma('en el centro (urban.js)'); return null; }
  const giro = Math.sign(area(o.p)) || 1; // para que la normal mire adentro
  // ¿ya armado aquí adentro? (jardines dentro de un parque)
  const ajeno = (x, z) => dentroDeOtro.en(x, z).some((q) => q !== o && enPoli(q.pl, x, z));

  // 1. contorno: el del mapa, corrido hacia adentro donde pisa la calzada o la vereda
  let borde = [];
  for (let i = 0; i < o.p.length; i++) {
    const a = o.p[i], b = o.p[(i + 1) % o.p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 0.05) continue;
    const nx = (-(b[1] - a[1]) / l) * giro, nz = ((b[0] - a[0]) / l) * giro, n = Math.max(1, Math.ceil(l / 3));
    for (let k = 0; k < n; k++) {
      let x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n, d = 0;
      while (d <= 10 && (O.calzada(x + nx * d, z + nz * d, 0.1) || O.vereda(x + nx * d, z + nz * d))) d += 0.25;
      if (d > 10 || !enPoli(plano(o.p), x + nx * (d + 0.3), z + nz * (d + 0.3))) d = 0;
      borde.push([x + nx * d, z + nz * d]);
    }
  }
  borde = cerrado(borde, 0.6);
  if (borde.length < 3 || Math.abs(area(borde)) < 25) { suma('queda bajo la calle o la vereda'); return null; }
  o.pl = plano(borde);
  const s = { clase: o.clase, marcas: 0, nombre: o.nombre, p: borde, lineas: [], cosas: [] };
  const dentro = (x, z) => enPoli(o.pl, x, z);
  const distBorde = (x, z) => { let m = 1e9; for (let i = 0; i < borde.length; i++) { const a = borde[i], b = borde[(i + 1) % borde.length]; m = Math.min(m, aTramo(x, z, a[0], a[1], b[0], b[1])); } return m; };
  if (dentroDeOtro.en(o.cx, o.cz).length === 0 && L.some((q) => q !== o && q.A > o.A && o.cx > q.x0 && o.cx < q.x1 && o.cz > q.z0 && o.cz < q.z1 && enPoli(plano(q.p), o.cx, o.cz))) s.marcas |= F.ADENTRO;

  // 2. senderos: los que ya se ven, cortados donde hay algo
  const vistos = new Set(), tramos = [];
  for (let x = o.x0; x < o.x1 + 32; x += 32) for (let z = o.z0; z < o.z1 + 32; z += 32) for (const c of caminos.en(Math.min(x, o.x1), Math.min(z, o.z1))) vistos.add(c);
  const materialLugar = (([r]) => (r < 0.55 ? F.MAICILLO : r < 0.8 ? F.PASTELON : F.ADOCRETO))([azar(o.cx, o.cz, 1)]);
  const corta = (p, libre, paso = 0.5) => { // los trozos de la línea donde libre(x, z) es cierto
    const out = []; let t = [];
    for (let i = 1; i < p.length; i++) {
      const [ax, az] = p[i - 1], [bx, bz] = p[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / paso));
      for (let k = i === 1 ? 0 : 1; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; if (libre(x, z)) t.push([x, z]); else { if (t.length > 1) out.push(t); t = []; } }
    }
    if (t.length > 1) out.push(t);
    // simplificar mueve la línea hasta 25 cm: se vuelve a cortar, ya redondeada a cuartos de metro, contra lo mismo
    const final = [];
    for (const q of out.map((q) => simplifica(q, 0.25).map(([x, z]) => [redondo(x), redondo(z)]))) {
      let u = [];
      for (let i = 1; i < q.length; i++) {
        const [ax, az] = q[i - 1], [bx, bz] = q[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 0.4));
        let entero = true; for (let k = 0; k <= n && entero; k++) entero = libre(ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n);
        if (entero) { if (!u.length) u.push(q[i - 1]); u.push(q[i]); } else { if (u.length > 1) final.push(u); u = []; }
      }
      if (u.length > 1) final.push(u);
    }
    return final;
  };
  // una vía de servicio de adentro es calzada para las cosas, pero se dibuja como sendero: ahí solo cuentan las calles
  const enCalleReal = (x, z) => O.calles.en(x, z).some((c) => c.calle && aTramo(x, z, c.ax, c.az, c.bx, c.bz) < c.hw + 0.1);
  const libreSendero = (hw, via) => (x, z) => (dentro(x, z) || distBorde(x, z) < 0.6) && !O.casa(x, z, hw * 0.8) && !(via ? enCalleReal(x, z) : O.calzada(x, z, 0.1)) && !O.vereda(x, z) && !W.enCancha(x, z, hw * 0.6) && !W.enMonumento(x, z, 0.25) && !W.enVia(x, z) && !O.urbano(x, z) && !W.enEquipo(x, z, hw * 0.6) && !W.enEstac(x, z, hw * 0.6) && !W.enCementerio(x, z) && !ajeno(x, z);
  for (const c of vistos) {
    const ancho = Math.min(c.ancho, c.clase === 4 || c.clase === 2 ? 4 : 3.5), mat = c.clase === 3 || c.clase === 0 ? F.ASFALTO : materialOSM(c.p) ?? (c.clase === 2 ? F.MAICILLO : c.clase === 1 ? F.PASTELON : materialLugar);
    for (const q of corta(c.p, libreSendero(ancho / 2, c.clase <= 2 && c.ancho >= 3))) if (largoDe(q) >= 3) tramos.push({ tipo: mat, ancho, p: q });
  }
  const libre = (x, z, m) => (dentro(x, z) || distBorde(x, z) < 0.05) && !toca(x, z, m) && !ajeno(x, z);
  const hayCancha = (() => { for (let x = o.x0; x < o.x1; x += 4) for (let z = o.z0; z < o.z1; z += 4) if (dentro(x, z) && W.enCancha(x, z, 0, false)) return true; return false; })();
  if (!tramos.length && SUPUESTOS && o.clase === F.PLAZA && o.A >= 500 && o.A <= 3000 && !hayCancha) {
    // supuesto: dos diagonales entre esquinas, o un sendero al centro a lo largo
    const esq = cerrado(borde, 1.5), pares = [];
    for (let i = 0; i < esq.length; i++) for (let j = i + 1; j < esq.length; j++) pares.push([Math.hypot(esq[i][0] - esq[j][0], esq[i][1] - esq[j][1]), esq[i], esq[j]]);
    pares.sort((a, b) => b[0] - a[0]);
    const cruza = ([, a, b], [, c, d]) => { const den = (b[0] - a[0]) * (d[1] - c[1]) - (b[1] - a[1]) * (d[0] - c[0]); if (Math.abs(den) < 1) return false; const t = ((c[0] - a[0]) * (d[1] - c[1]) - (c[1] - a[1]) * (d[0] - c[0])) / den, u = ((c[0] - a[0]) * (b[1] - a[1]) - (c[1] - a[1]) * (b[0] - a[0])) / den; return t > 0.2 && t < 0.8 && u > 0.2 && u < 0.8; };
    let elegidos = pares.slice(0, 1);
    if (azar(o.cx, o.cz, 2) < 0.6) for (const q of pares.slice(1)) if (q[0] > pares[0][0] * 0.65 && cruza(pares[0], q)) { elegidos = [pares[0], q]; break; }
    const mat = azar(o.cx, o.cz, 1) < 0.65 ? F.MAICILLO : F.PASTELON;
    for (const [, a, b] of elegidos) for (const q of corta([a, b], libreSendero(0.9))) if (largoDe(q) >= 5) tramos.push({ tipo: mat, ancho: 1.8, p: q });
    if (tramos.length) s.marcas |= F.SUPUESTO;
  }
  s.lineas.push(...tramos);
  const enSendero = (x, z, m = 0) => tramos.some((t) => distLinea(t.p, x, z) < t.ancho / 2 + m);
  // donde este lugar no pinta suelo: cementerios y otros lugares ya armados adentro
  for (const c of datos.cementerio) { const q = sinRepetir(c.p); if (q.some(([x, z]) => x > o.x0 - 30 && x < o.x1 + 30 && z > o.z0 - 30 && z < o.z1 + 30) && q.some(([x, z]) => dentro(x, z) || distBorde(x, z) < 3)) s.lineas.push({ tipo: F.HOYO, ancho: 0, p: [...q, q[0]] }); }
  for (const q of PUESTOS) if (q.x0 < o.x1 && q.x1 > o.x0 && q.z0 < o.z1 && q.z1 > o.z0 && enPoli(o.pl, q.cx, q.cz)) s.lineas.push({ tipo: F.HOYO, ancho: 0, p: [...q.borde, q.borde[0]] });

  // lo puesto, para no encimarlo
  const puestos = new W.Rejilla();
  const ocupa = (x, z, r) => puestos.en(x, z).some((q) => Math.hypot(x - q[0], z - q[1]) < r + q[2]);
  const toma = (x, z, r, t = -1) => puestos.pon([x, z, r, t], x - r - 26, z - r - 26, x + r + 26, z + r + 26);
  const libreRect = (x, z, a, l, w, m = 0.1, paso = 0.6) => {
    const ux = Math.cos(a), uz = Math.sin(a), n = Math.max(1, Math.ceil(l / paso)), q = Math.max(1, Math.ceil(w / paso));
    for (let i = 0; i <= n; i++) for (let j = 0; j <= q; j++) { const d = (i / n - 0.5) * l, r = (j / q - 0.5) * w, X = x + d * ux - r * uz, Z = z + d * uz + r * ux; if (!libre(X, Z, m) || ocupa(X, Z, 0.05)) return false; }
    return true;
  };
  const tomaRect = (x, z, a, l, w) => { const ux = Math.cos(a), uz = Math.sin(a), r = w / 2 + 0.2, n = Math.max(0, Math.ceil((l - w) / Math.max(0.6, w * 0.6))); for (let i = 0; i <= n; i++) { const d = n ? (i / n - 0.5) * (l - w) : 0; toma(x + d * ux, z + d * uz, r); } };
  const calleCerca = (x, z) => { const k = O.calle(x, z); return k ? k[0] - k[5] : 1e9; };

  // 3. agua y cosas del mapa
  for (const a of adentro(aguas, o)) {
    if (a.t.amenity === 'fountain' || a.p.length < 4) continue; // las piletas las pone monumentos.js
    const p = sinRepetir(a.p); if (p.every(([x, z], i) => { const [bx, bz] = p[(i + 1) % p.length], n = Math.max(1, Math.ceil(Math.hypot(bx - x, bz - z) / 0.4)); for (let k = 0; k < n; k++) if (!libre(x + ((bx - x) * k) / n, z + ((bz - z) * k) / n, 0.45)) return false; return true; })) { s.lineas.push({ tipo: F.AGUA, ancho: 0.4, p: [...p, p[0]] }); for (const [x, z] of p) toma(x, z, 0.8); }
  }
  const caja = (p) => { // rectángulo del largo del lado mayor
    let m = 0, a = 0; for (let i = 1; i < p.length; i++) { const l = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); if (l > m) { m = l; a = Math.atan2(p[i][1] - p[i - 1][1], p[i][0] - p[i - 1][0]); } }
    const c = Math.cos(a), t = Math.sin(a), U = p.map(([x, z]) => x * c + z * t), V = p.map(([x, z]) => z * c - x * t), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.min(...V), v1 = Math.max(...V), u = (u0 + u1) / 2, v = (v0 + v1) / 2;
    return { x: u * c - v * t, z: u * t + v * c, a, L: u1 - u0, W: v1 - v0 };
  };
  const pon = (t, x, z, a = 0, v = 0, L2 = 0, W2 = 0) => s.cosas.push({ t, x, z, a, v, L: L2, W: W2 });
  const pieza = (t, x, z, r, a = 0, v = 0) => { x = redondo(x); z = redondo(z); a = redondoA(a); if (t === F.LETRERO && ![-0.75, -0.4, 0.4, 0.75].every((k) => libre(x + Math.cos(a) * k, z + Math.sin(a) * k, 0.15))) return false; if (!libre(x, z, r) || ocupa(x, z, r) || enSendero(x, z, r * 0.6)) return false; pon(t, x, z, a, v); toma(x, z, r); return true; };
  const rect = (t, q, v) => { q = { ...q, x: redondo(q.x), z: redondo(q.z), a: redondoA(q.a) }; for (let k = 1; k > 0.55; k -= 0.15) if (libreRect(q.x, q.z, q.a, q.L * k, q.W * k)) { pon(t, q.x, q.z, q.a, v, q.L * k, q.W * k); tomaRect(q.x, q.z, q.a, q.L * k, q.W * k); return true; } return false; };
  for (const q of adentro(muebles, o)) {
    const c = caja(q.p), t = q.t;
    if (t.amenity === 'toilets') { if (!rect(F.BANO, { ...c, L: Math.max(2.4, Math.min(12, c.L)), W: Math.max(2, Math.min(7, c.W)) }, 0)) suma('baño del mapa sin lugar'); }
    else if (t.amenity === 'drinking_water') { if (!pieza(F.BEBEDERO, c.x, c.z, 0.3)) suma('bebedero del mapa sin lugar'); }
    else if (t.leisure === 'picnic_table') { if (!pieza(F.MESA, c.x, c.z, 0.9)) suma('mesa del mapa sin lugar'); }
    else if (t.building === 'roof' || t.amenity === 'shelter') { if (!rect(F.TECHO, { ...c, L: Math.max(2.5, Math.min(25, c.L)), W: Math.max(2.5, Math.min(14, c.W)) }, t.shelter_type === 'pergola' ? 1 : 0)) suma('techo del mapa sin lugar'); }
  }
  for (const q of adentro(verdes, o)) {
    if (q.t.landuse === 'flowerbed' && q.p.length > 3) { const c = caja(q.p); if (c.W > 0.5 && c.L < 40) rect(F.CANTERO, { ...c, W: Math.min(6, c.W), L: Math.min(30, c.L) }, 1); }
    else if (q.t.barrier === 'hedge') for (const c of corta(q.p, (x, z) => libre(x, z, 0.3) && !enSendero(x, z, 0.3))) if (largoDe(c) >= 2) s.lineas.push({ tipo: F.SETO, ancho: 0.6, p: c });
  }

  // 4. portones, portada, letrero; muro o reja
  const rejaOSM = o.t.barrier === 'fence' || o.t.barrier === 'wall' || (!!o.nombre && (o.t.fence_type || /private|permit|^no$/.test(o.t.access || '')));
  if (rejaOSM && o.t.barrier === 'wall') s.marcas |= F.CON_MURO; else if (rejaOSM) s.marcas |= F.CON_REJA;
  const llegadas = []; // dónde llega un sendero o una calle al contorno: ahí hay portón
  for (let i = 0; i < borde.length; i++) {
    const a = borde[i], b = borde[(i + 1) % borde.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l));
    for (let k = 0; k < n; k++) {
      const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n, h = [(-(b[1] - a[1]) / l) * giro, ((b[0] - a[0]) / l) * giro], k2 = O.calle(x, z);
      const via = enSendero(x, z, 1.5) || enSendero(x + h[0] * 2, z + h[1] * 2, 0.3) || O.calzada(x, z, 0.3);
      if ((via || (k2 && k2[0] - k2[5] < 14)) && !O.casa(x + h[0] * 2, z + h[1] * 2, 0.3)) llegadas.push({ x, z, via, dentro: h, calle: k2 ? k2[0] - k2[5] + (1 - Math.min(8, k2[5]) / 8) * 8 : 60, t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] });
    }
  }
  const orden = llegadas.filter((q) => q.calle < 40).sort((a, b) => a.calle - (a.via ? 6 : 0) - (b.calle - (b.via ? 6 : 0)));
  let puerta = null;
  if (s.marcas & (F.CON_MURO | F.CON_REJA)) {
    for (const q of orden) {
      const x = q.x + q.dentro[0] * 0.3, z = q.z + q.dentro[1] * 0.3, ancho = 3.5;
      if ([-1, -0.5, 0, 0.5, 1].every((k) => libre(x + q.t[0] * k * (ancho / 2 + 0.9), z + q.t[1] * k * (ancho / 2 + 0.9), 0.25))) { puerta = { ...q, x, z, ancho }; break; }
    }
    if (puerta) toma(puerta.x, puerta.z, puerta.ancho / 2 + 1.2);
  }
  if (o.nombre && o.A > 600) { // letrero con el nombre del mapa, mirando a la calle
    let puesto = false;
    for (const l of orden) { for (const d of [2.5, -2.5, 4, -4]) if (pieza(F.LETRERO, l.x + l.t[0] * d + l.dentro[0] * 1.2, l.z + l.t[1] * d + l.dentro[1] * 1.2, 0.8, mira(-l.dentro[0], -l.dentro[1]))) { puesto = true; break; } if (puesto) break; }
    if (!puesto) suma('letrero sin lugar');
  }
  const huecos = llegadas.filter((q) => q.via);
  const puertaEn = (x, z) => (puerta && Math.hypot(x - puerta.x, z - puerta.z) < puerta.ancho / 2 + 0.4) || huecos.some((q) => Math.hypot(x - q.x, z - q.z) < 1.8);
  let abierto = null; // si no llega ningún camino ni hay portada, se deja un hueco al medio del lado más largo
  if (!puerta && !huecos.length) { let m = 0; for (let i = 0; i < borde.length; i++) { const a = borde[i], b = borde[(i + 1) % borde.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > m) { m = l; abierto = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; } } }

  // 5. suelo: no va en cerros ni en los parques enormes
  const pend = pendiente(o);
  const enorme = o.A > 800000 || (o.A > 400000 && o.t.landuse === 'recreation_ground');
  if (pend > 0.09 || enorme) { s.marcas |= F.SIN_SUELO; suma(pend > 0.09 ? 'sin suelo: en cerro' : 'sin suelo: enorme'); }

  // 6. lo demás lo propone plazas_armado.js a partir de lo ya redondeado; aquí se contesta si cabe
  const [ix, iz] = [Math.floor(o.cx / F.ZONA), Math.floor(o.cz / F.ZONA)];
  const d = leido(s, ix, iz);
  const env = {
    pieza(x, z, r, t) { if (!libre(x, z, r) || ocupa(x, z, r)) return false; if (t === F.FAROL && puestos.en(x, z).some((q) => q[3] === F.FAROL && Math.hypot(x - q[0], z - q[1]) < (parque ? 14 : 9.5))) return false; toma(x, z, r, t); return true; },
    banca(x, z, ux, uz) { for (const k of [-0.9, -0.45, 0, 0.45, 0.9]) { const X = x + ux * k, Z = z + uz * k; if (!libre(X, Z, 0.3) || ocupa(X, Z, 0.35)) return false; } if (W.enMueble(x, z, 2)) return false; toma(x - ux * 0.5, z - uz * 0.5, 0.45); toma(x + ux * 0.5, z + uz * 0.5, 0.45); return true; },
    disco(x, z, r) { if (!libre(x, z, r)) return false; for (let i = 0; i < 24; i++) if (!libre(x + Math.cos(i * 0.2618) * r, z + Math.sin(i * 0.2618) * r, 0.2)) return false; const m = r * 0.7; return libreRect(x, z, 0, m * 2, m * 2, 0.1, 1.2); },
    rect(x, z, a, l, w) { if (!libreRect(x, z, a, l, w, 0.2)) return false; tomaRect(x, z, a, l, w); return true; },
    calleCerca,
    muestra(x, z, r, tipo, enS) {
      if (tipo === F.MURO || tipo === F.REJA) return !toca(x, z, r) && !ajeno(x, z) && !puertaEn(x, z) && !(abierto && Math.hypot(x - abierto[0], z - abierto[1]) < 2.5);
      if (!libre(x, z, tipo === F.BOLARDOS ? 0.45 : r) || ocupa(x, z, r) || enS(x, z, 0.7) || (tipo === F.BOLARDOS && calleCerca(x, z) >= 6)) return false;
      toma(x, z, r); return true;
    },
  };
  const bits = [];
  const sale = amuebla(d, (f) => { const v = f() ? 1 : 0; bits.push(v); return v === 1; }, env);
  s.bits = bits; s.ix = ix; s.iz = iz; s.id = o.id; s.A = o.A;
  dentroDeOtro.pon(o, o.x0, o.z0, o.x1, o.z1); o.borde = borde; PUESTOS.push(o);
  return { s, sale };
}

const SALE = [];
const NOMBRE_COSA = ['farol', 'banca', 'basurero', 'arbusto', 'macetero', 'medidor', 'letrero', '', 'bebedero', 'mesa', 'círculo'];
const NOMBRE_RECT = ['escaño', 'techo', 'baño', 'cantero'];
for (const o of L) {
  const r = arma(o);
  if (!r) continue;
  const { s, sale } = r; SALE.push(s);
  suma(['plazas', 'parques'][s.clase] + ' armados');
  for (const c of sale.cosas) suma('cosa ' + (c.t >= F.ESCANO ? NOMBRE_RECT[c.t - F.ESCANO] : NOMBRE_COSA[c.t]));
  if (sale.cosas.length || sale.lineas.length || s.lineas.length) suma('con algo');
  if (s.clase === F.PLAZA && s.A >= 500 && s.A <= 3000) { suma('plazas de 500 a 3000'); if (sale.cosas.some((c) => c.t === F.FAROL || c.t === F.BANCA)) suma('plazas de 500 a 3000 con farol o banca'); }
  if (s.marcas & F.SUPUESTO) suma('plazas con sendero supuesto');
}

// ---------- escribir ----------
const zonas = new Map();
for (const s of SALE) { const k = s.ix + '_' + s.iz; let l = zonas.get(k); if (!l) zonas.set(k, (l = [])); l.push(s); }
const dir = path.join(repo, 'data/plazas'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
let total = 0, mayor = 0; const peso = {};
for (const [key, l] of zonas) {
  const [ix, iz] = key.split('_').map(Number), b = [];
  for (let v = l.length; ; v = Math.floor(v / 128)) { if (v > 127) b.push((v % 128) | 128); else { b.push(v); break; } }
  for (const s of l) { const q = codifica(s, ix, iz); for (const x of q.b) b.push(x); for (const k in q.trozo) peso[k] = (peso[k] || 0) + q.trozo[k]; }
  const zz = zlib.gzipSync(Buffer.concat([Buffer.from('PLZ2'), Buffer.from(b)]), { level: 9 });
  fs.writeFileSync(path.join(dir, key + '.bin'), zz); total += zz.length; mayor = Math.max(mayor, zz.length);
}
const indice = JSON.stringify([...zonas.keys()].sort());
fs.writeFileSync(path.join(dir, 'index.json'), indice);
console.log(Object.fromEntries(Object.entries(CUENTA).sort()));
console.log(SALE.length, 'lugares en', zonas.size, 'zonas;', total, 'bytes, la mayor', mayor, '; índice', indice.length, '; sin comprimir', peso, '; en', ((Date.now() - t0) / 1000).toFixed(0), 's');
