// Decide dónde va cada cartel y lo guarda en data/carteles/. Todo lo del juego se consulta con consultas.mjs, así que un
// cartel solo queda si ahí no hay calzada, casa, edificio, cancha, estacionamiento, monumento, vía, puente ni árbol.
//   node tools/carteles/mundo.mjs <carpeta>  &&  node tools/carteles/arma.mjs <carpeta> [resumen.json]
// Posiciones y nombres: OpenStreetMap (ODbL). Las señales de tránsito salen de senales/arma.py (Mapillary, CC BY-SA 4.0); los textos de los lienzos y las formas de las placas son supuestos.
import fs from 'node:fs';
import path from 'node:path';
import { abre, gz, zonasDe, ruta, imp, aTramo, dentro, Rejilla, RAIZ, ZONA } from './consultas.mjs';
import * as F from './formato.mjs';
import { universo, norma } from './instituciones.mjs';
import { comunaDe } from './comunas.mjs';

const mundo = process.argv[2], salida = process.argv[3];
const M = await abre(mundo), J = M.J, S = M.streets, hf = J.hf;
const azar = (x, z, k = 0) => { let h = Math.imul(Math.round(x * 2), 374761393) ^ Math.imul(Math.round(z * 2), 668265263) ^ Math.imul(k + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const puestos = [], ocupados = new Rejilla(16), R = { rechazos: {}, inst: {} };
const libreDeCartel = (x, z, r) => { for (const o of ocupados.cerca(x, z, r)) if (Math.hypot(o.x - x, o.z - z) < r) return false; return true; };
const anota = (o) => ocupados.pon(o, o.x, o.z);
const pone = (c) => { puestos.push(c); anota(c); };
const rechaza = (p) => (R.rechazos[p] = (R.rechazos[p] || 0) + 1);

// ---------- lo que ya hay: señales y postes de letreros.js y semáforos ----------
const finas = new Rejilla(32), senales = finas, semaforos = new Rejilla(64), esquinas = [];
for (const dir of ['data/zones/letreros', 'data/poniente/zones/letreros']) for (const [f, i, k] of zonasDe(dir, '.json')) {
  const j = JSON.parse(fs.readFileSync(ruta(f))), X = (v) => v / 10 + i * ZONA, Z = (v) => v / 10 + k * ZONA;
  for (const [t, x, z] of j.s) if (t > 1) anota({ x: X(x), z: Z(z), t });
  for (const [t, x, z, r, d] of j.s) if (t <= 2) { const o = { x: X(x), z: Z(z), t, r: (r * Math.PI) / 180, d }; finas.pon(o, o.x, o.z); }
  for (const q of j.e) esquinas.push({ x: X(q[0]), z: Z(q[1]), a: [q[2] / 100, q[3] / 100], b: [q[4] / 100, q[5] / 100], A: { n: j.n[q[7][0]], f: q[7][3] }, B: { n: j.n[q[8][0]], f: q[8][3] }, fuera: dir.includes('poniente') });
}
{ const O = await imp('src/objetos_calle.js'); const celdas = new Map();
  for (const d of ['data/objetos_calle']) for (const [f, i, k] of zonasDe(d)) { const b = gz_o_crudo(f); O.leer(b, i, k, celdas); }
  for (const l of celdas.values()) for (let n = 0; n < l.length; n += 5) if (l[n + 2] <= 1) { semaforos.pon([l[n], l[n + 1]], l[n], l[n + 1]); anota({ x: l[n], z: l[n + 1] }); } }
function gz_o_crudo(f) { let b = fs.readFileSync(ruta(f)); if (b[0] === 0x1f && b[1] === 0x8b) b = gz(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }
const cebras = [];
{ const b = fs.readFileSync(ruta('data/cruces.bin'));
  for (let o = 0; o < b.length; o += 12) { const c = { x: b.readInt32LE(o) / 10, z: b.readInt32LE(o + 4) / 10, a: b.readInt16LE(o + 8) / 10000, hw: b.readUInt8(o + 10) / 10, t: b.readUInt8(o + 11) }; if (c.t & 1) semaforos.pon([c.x, c.z], c.x, c.z); else cebras.push(c); } }
const haySemaforo = (x, z, r) => [...semaforos.cerca(x, z, r)].some(([a, b]) => Math.hypot(a - x, b - z) < r);
console.log('esquinas', esquinas.length, 'cebras', cebras.length);

// ---------- poste al borde: a la derecha de quien avanza hacia (dx, dz), desde (x, z) sobre el eje ----------
// Devuelve el punto libre más pegado a la calzada, o null.
function poste(x, z, dx, dz, hw, corre = [0, 1.5, -1.5, 3, 5]) {
  const rx = -dz, rz = dx;
  for (const t of corre) {
    const px = x - dx * t, pz = z - dz * t;
    for (let l = Math.max(1.5, hw - 1.5); l < hw + 6; l += 0.35) {
      const qx = Math.round((px + rx * l) * 16) / 16, qz = Math.round((pz + rz * l) * 16) / 16; // como queda en el archivo
      if (S.pisa(qx, qz, 0.2)) continue;
      const q = M.estorba(qx, qz, 0.2);
      if (q) { rechaza(q); break; } // no se salta por encima de una casa o de una cancha
      if (M.arbol(qx, qz, 1.1) || M.cierro(qx, qz, 1.2) || M.casa(qx, qz, 1.2)) break; // 1,2 m de paso por detrás
      if (!libreDeCartel(qx, qz, 2.2)) break;
      return { x: qx, z: qz };
    }
  }
  return null;
}
const rumboDe = (dx, dz) => Math.atan2(-dx, -dz); // la cara mira a quien viene avanzando hacia (dx, dz)

// ---------- 1 a 4. señales de tránsito: las detectadas por Mapillary y, en los cruces sin foto, PARE y ceda por la proporción medida ----------
// cand.json (tools/carteles/senales/arma.py): {t, e, x, z, tx, tz (sentido del tránsito), acc (1: acceso a un cruce), real, d, lado, sx, sz (donde se vio)}
const CAND = JSON.parse(fs.readFileSync(process.env.CAND, 'utf8'));
const hayZona = new Set(zonasDe('data/zones/bin').map(([, i, k]) => i + '_' + k));
const ceden = [], vistos = new Rejilla(16), ALTO = (t) => (t === F.CEDA ? 0.95 : t === F.PARE ? 0.75 : F.ROMBOS.includes(t) ? 0.85 : t === F.PLACA_NO_EST ? 0.9 : 0.6), ALTURA = (t) => (t === F.PARE || t === F.CEDA ? 2.4 : F.ROMBOS.includes(t) ? 2.45 : t === F.PLACA_NO_EST ? 2.3 : 2.3);
const cuenta = (o, c) => { const k = (c.real ? 'real ' : 'proporción ') + o; R.senales[k] = (R.senales[k] || 0) + 1; };
R.senales = {}; R.reales = [];
const paralela = (x, z, tx, tz, r = 16) => { const s = S.nearest(x, z, r); return s && Math.abs(s.tx * tx + s.tz * tz) > 0.8 ? s : null; };
const otroAncho = (x, z, tx, tz) => { let h = 0; for (const a of [9, -9, 14, -14]) { const s = S.nearest(x - tz * a, z + tx * a, 6); if (s && Math.abs(s.tx * tx + s.tz * tz) < 0.7) h = Math.max(h, s.hw); if (h) break; } return h || 4; };
const repetida = (t, x, z, yaw) => [...ocupados.cerca(x, z, 10)].some((q) => q.t === t && Math.hypot(q.x - x, q.z - z) < 10 && Math.cos(q.yaw - yaw) > 0.65);
const orden = (c) => (c.real ? (c.t <= 1 ? 0 : F.ROMBOS.includes(c.t) ? 1 : 2) : 3);
CAND.sort((a, b) => orden(a) - orden(b) || a.x - b.x || a.z - b.z);
for (const c of CAND) {
  const { tx, tz } = c, lado = c.lado || 1, yaw = rumboDe(tx, tz);
  if (!hayZona.has(Math.floor(c.x / ZONA) + '_' + Math.floor(c.z / ZONA))) { cuenta('fuera de las zonas revisables', c); continue; }
  // lo que letreros.js ya pone por OpenStreetMap: igual, no se repite; distinto y con foto, cede el de letreros
  const clase = c.t <= 1 ? [0, 1] : c.t === F.VELOCIDAD ? [2] : null;
  if (clase) {
    const ya = [...senales.cerca(c.x, c.z, 32)].filter((s) => clase.includes(s.t) && Math.hypot(s.x - c.x, s.z - c.z) < 32 && Math.sin(s.r) * tx + Math.cos(s.r) * tz > 0.5);
    if (ya.length) {
      const igual = !c.real || ya.some((s) => (c.t <= 1 ? s.t === c.t : +s.d === c.e));
      if (igual) { cuenta('ya estaba en letreros (OSM)', c); continue; }
      for (const s of ya) if (!s.cede) { s.cede = true; ceden.push([+s.x.toFixed(1), +s.z.toFixed(1)]); }
    }
  }
  // ¿va en el mismo poste que otra ya puesta?
  if (c.real) {
    let p = null; for (const q of vistos.cerca(c.sx ?? c.x, c.sz ?? c.z, 4)) if (!q.doble && q.t !== c.t && Math.hypot(q.sx - c.sx, q.sz - c.sz) < 3.5 && q.tx * tx + q.tz * tz > 0.75) p = q;
    if (p && !repetida(c.t, p.o.x, p.o.z, p.yaw) && (c.t === F.VELOCIDAD || c.t === F.NO_ESTACIONAR || c.t === F.NO_DETENER)) {
      p.doble = true; pone({ x: p.o.x, z: p.o.z, t: c.t, e: c.e, yaw: p.yaw, y: ALTURA(p.t) - (ALTO(p.t) + ALTO(c.t)) / 2 - 0.02 }); cuenta(F.NOMBRES[c.t], c); R.reales.push([c.t, c.e, c.sx, c.sz, p.o.x, p.o.z, p.yaw]); continue;
    }
  }
  let o = null;
  if ([F.POR_DER, F.POR_IZQ, F.AMBOS].includes(c.t) && !S.pisa(c.sx, c.sz, 0.25) && !M.estorba(c.sx, c.sz, 0.2) && !M.arbol(c.sx, c.sz, 1.1) && paralela(c.sx, c.sz, tx, tz, 9) && libreDeCartel(c.sx, c.sz, 2.2) && !M.cierro(c.sx, c.sz, 1.2) && !M.casa(c.sx, c.sz, 1.2)) o = { x: Math.round(c.sx * 16) / 16, z: Math.round(c.sz * 16) / 16 }; // en la isla, donde se vio
  if (!o) {
    let atras = 0;
    if (c.acc) { const h = otroAncho(c.x, c.z, tx, tz); atras = c.real ? Math.max(h + 1.5, Math.min(c.d, h + 14)) : h + 3; }
    for (const mas of [0, 3, -2]) {
      const px = c.x - tx * (atras + mas), pz = c.z - tz * (atras + mas), t = paralela(px, pz, tx, tz); if (!t) continue;
      o = poste(px - t.px, pz - t.pz, tx * lado, tz * lado, t.hw, c.acc ? [0, 1.5, -1, 3] : [0, 1.5, -1.5, 3, -3, 5, -5]);
      if (o) break;
    }
  }
  if (!o) { cuenta('sin sitio libre', c); continue; }
  if (repetida(c.t, o.x, o.z, yaw)) { cuenta('quedaba repetida', c); continue; }
  const s = { ...o, t: c.t, e: c.e, yaw };
  pone(s); cuenta(F.NOMBRES[c.t], c);
  if (c.real) { const sx = c.sx ?? o.x, sz = c.sz ?? o.z; vistos.pon({ o, t: c.t, yaw, tx, tz, sx, sz }, sx, sz); R.reales.push([c.t, c.e, sx, sz, o.x, o.z, yaw]); }
}

// ---------- 5. instituciones: la placa con su nombre en la reja o junto a la puerta ----------
const U = universo(M);
R.inst = { total: U.length, ya: 0, puestas: 0, sin: 0, porTipo: {} };
const enMuro = (x, z, nx, nz, w) => { // ¿cabe una placa de ancho w en este plano, sin nada delante?
  for (const f of [-0.45, 0, 0.45]) { const qx = x + nz * w * f + nx * 0.35, qz = z - nx * w * f + nz * 0.35; if (S.pisa(qx, qz, 0) || M.arbol(qx, qz, 0.7) || M.bloque(qx, qz, 0) || M.casa(qx, qz, 0) || M.edificio(qx, qz, 0)) return false; }
  for (const f of [-0.4, 0, 0.4]) for (let d = 0.35; d < 6; d += 0.5) if (M.cierro(x + nz * w * f + nx * d, z - nx * w * f + nz * d, 0.3)) return false; // ni detrás de otro cierro
  for (const f of [-0.4, 0, 0.4]) for (let d = 0.5; d <= 4; d += 0.5) { const qx = x + nz * w * f + nx * d, qz = z - nx * w * f + nz * d; if (M.casa(qx, qz, 0) || M.bloque(qx, qz, 0) || M.edificio(qx, qz, 0)) return false; } // con el frente despejado, para que se vea
  return libreDeCartel(x, z, w / 2 + 1);
};
function porton(o) { // como equipamiento_formas.js: el punto de la reja más cercano a la línea que sale de la puerta
  const p = o.puerta, tx = -p.nz, tz = p.nx; let mejor = null, md = 1e9;
  for (const s of o.reja) {
    const l = Math.hypot(s[2] - s[0], s[3] - s[1]), dx = (s[2] - s[0]) / l, dz = (s[3] - s[1]) / l;
    for (let t = 1.7; t <= l - 1.7; t += 0.5) { const x = s[0] + dx * t, z = s[1] + dz * t, u = (x - p.x) * tx + (z - p.z) * tz, v = (x - p.x) * p.nx + (z - p.z) * p.nz, d = Math.abs(u) + (v < 0 ? 40 : v * 0.2); if (d < md) { md = d; mejor = { x, z }; } }
  }
  return mejor;
}
// Lugares posibles en la reja de o, del más cercano al portón en adelante.
function* enReja(o, w) {
  if (!o.reja) return;
  const g = porton(o), p = o.puerta, lista = [];
  for (const s of o.reja) {
    const l = Math.hypot(s[2] - s[0], s[3] - s[1]); if (l < w + 0.2) continue;
    const dx = (s[2] - s[0]) / l, dz = (s[3] - s[1]) / l; let nx = dz, nz = -dx; if (nx * p.nx + nz * p.nz < 0) { nx = -nx; nz = -nz; }
    if (nx * p.nx + nz * p.nz < 0.6) continue; // solo el frente
    for (let t = w / 2 + 0.15; t <= l - w / 2 - 0.15; t += 0.5) { const x = s[0] + dx * t, z = s[1] + dz * t, d = g ? Math.hypot(x - g.x, z - g.z) : 0; if (g && d < w / 2 + 1.9) continue; lista.push({ x: x + nx * 0.15, z: z + nz * 0.15, nx, nz, d, reja: true }); }
  }
  lista.sort((a, b) => a.d - b.d); yield* lista;
}
// Lugares en la fachada: sobre la puerta (si equipamiento no escribe ahí) o a un lado.
function* enFachada(o, w, encima) {
  const P = M.lados(o.P), e = P[Math.min(o.f, P.length - 1)], [ax, az, bx, bz, nx, nz, L] = e, mx = (ax + bx) / 2, mz = (az + bz) / 2, tx = (bx - ax) / L, tz = (bz - az) / L;
  const h = w / (w > 1.6 ? 4 : 2);
  // sobre la puerta: con alero (colegios, municipales, universidades) va en su borde de afuera, para que no lo tape
  const vuelo = o.cls === 0 ? 1.2 : o.cls === 7 || (o.cls === 6 && o.tp !== 1) ? 1.5 : 0, pie = vuelo ? 3.13 : o.cls === 1 ? 2.8 : 3.1;
  if (encima && L > w + 0.3 && o.H >= pie + h - (vuelo ? 0.6 : 0.1)) yield { x: mx + nx * (vuelo + 0.14), z: mz + nz * (vuelo + 0.14), nx, nz, y: pie + h / 2 };
  const puerta = Math.min(o.cls === 0 ? Math.min(3, L - 0.6) : 2.6, L * 0.55) / 2 + 0.3;
  for (const s of [-1, 1]) for (let t = puerta + w / 2; t <= L / 2 - w / 2 - 0.1; t += 0.6) yield { x: mx + tx * s * t + nx * 0.13, z: mz + tz * s * t + nz * 0.13, nx, nz, y: 1.55 };
  for (const [ax2, az2, bx2, bz2, nx2, nz2, L2] of P) if (L2 > w + 0.3 && nx2 * nx + nz2 * nz > -0.3) for (const f of [0.5, 0.25, 0.75]) { const x = ax2 + (bx2 - ax2) * f, z = az2 + (bz2 - az2) * f; if (Math.min(f, 1 - f) * L2 > w / 2) yield { x: x + nx2 * 0.13, z: z + nz2 * 0.13, nx: nx2, nz: nz2, y: 1.9 }; }
}
for (const u of U.sort((a, b) => a.x - b.x || a.z - b.z)) {
  const t = (R.inst.porTipo[u.tipo] ||= { total: 0, ya: 0, puestas: 0, sin: 0 }); t.total++;
  if (u.ya) { R.inst.ya++; t.ya++; continue; }
  const o = u.o, texto = u.nombre || u.palabra;
  let hecho = false;
  if (o && texto) {
    for (const w of [Math.max(1.4, Math.min(3.6, 0.6 + texto.length * 0.13)), 1.4]) {
      if (hecho) break;
      const sitios = function* () { yield* enReja(o, w); yield* enFachada(o, w, !u.nombre || !u.equipEscribe); };
      for (const s of sitios()) {
        if (!enMuro(s.x, s.z, s.nx, s.nz, w)) continue;
        if (M.streets.pisa(s.x, s.z, 0.05)) continue;
        if (J.urban && J.urban.dentro(s.x, s.z) && J.urban.via(s.x, s.z)) continue;
        if (!s.reja && s.y < 3 && (M.cierro(s.x, s.z, 0.1))) continue;
        pone({ x: s.x, z: s.z, t: F.PLACA, e: u.estilo, w, y: s.reja ? 1.55 : s.y, yaw: Math.atan2(s.nx, s.nz), texto }); hecho = true; break;
      }
    }
  }
  if (hecho) { R.inst.puestas++; t.puestas++; } else { R.inst.sin++; t.sin++; }
}

// ---------- 6. lienzos en rejas de colegios y sedes (textos genéricos, supuestos) ----------
const LIENZOS = { 0: ['MATRÍCULAS ABIERTAS', 'BINGO SOLIDARIO', 'FERIA DE LAS PULGAS', 'ANIVERSARIO DEL COLEGIO'], 6: ['TALLERES PARA LA COMUNIDAD', 'BINGO SOLIDARIO', 'OPERATIVO DE VACUNACIÓN', 'FERIA DE EMPRENDEDORES'] };
for (const o of M.equip) {
  if (!o.main || !(o.cls === 0 || (o.cls === 6 && o.tp === 1)) || azar(o.x, o.z, 21) > (o.cls === 0 ? 0.3 : 0.5)) continue;
  for (const s of enReja(o, 2.8)) { if (s.d < 6 || !enMuro(s.x, s.z, s.nx, s.nz, 2.8)) continue; const l = LIENZOS[o.cls]; pone({ x: s.x, z: s.z, t: F.LIENZO, e: Math.floor(azar(o.x, o.z, 23) * 3), w: 2.8, y: 1.55, yaw: Math.atan2(s.nx, s.nz), texto: l[Math.floor(azar(o.x, o.z, 22) * l.length)] }); break; }
}

// ---------- 7. carteles de obra, en el cierro de las obras que ya dibuja campo.js ----------
{
  const { leerZona } = await imp('src/campo.js');
  for (const [f, i, k] of zonasDe('data/campo')) {
    let obj; try { obj = leerZona(JSON.parse(gz(f)), i, k).obj; } catch { continue; }
    const obras = obj.filter((o) => o.k === 'O' && o.i.some((q) => q[0] === 1)), muros = obj.filter((o) => o.k === 'M' && o.e === 4);
    for (const o of obras) {
      let mejor = null, md = 90;
      for (const m of muros) for (const l of m.s) for (let n = 0; n + 3 < l.length; n += 2) {
        const [ax, az, bx, bz] = [l[n], l[n + 1], l[n + 2], l[n + 3]], x = (ax + bx) / 2, z = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az); if (L < 2.2) continue;
        const s = S.nearest(x, z, 20); if (!s) continue;
        let nx = (bz - az) / L, nz = -(bx - ax) / L; if (nx * s.px + nz * s.pz > 0) { nx = -nx; nz = -nz; }
        const d = Math.hypot(x - o.x, z - o.z) * 0.2 + s.d, qx = x + nx * 0.2, qz = z + nz * 0.2;
        if (Math.hypot(x - o.x, z - o.z) < md && d < md && enMuro(qx, qz, nx, nz, 2) && !S.pisa(qx, qz, 0.1)) { md = d; mejor = { x: qx, z: qz, nx, nz }; }
      }
      if (mejor) pone({ x: mejor.x, z: mejor.z, t: F.OBRA, w: 2, y: 1.45, yaw: Math.atan2(mejor.nx, mejor.nz) });
    }
  }
}

const anchoBrazo = (e, a) => { for (const l of [18, 30, 10]) { const s = S.nearest(e.x + a[0] * l, e.z + a[1] * l, 12); if (s && Math.abs(s.tx * a[0] + s.tz * a[1]) > 0.8) return { hw: s.hw, x: e.x + a[0] * l - s.px, z: e.z + a[1] * l - s.pz, tx: s.tx, tz: s.tz }; } return null; };

// ---------- 8. camineros en avenidas anchas, donde hay sitio libre (supuesto: ni el lugar ni el dibujo son datos) ----------
{
  const hechos = new Set();
  for (const e of esquinas) {
    if (e.fuera || azar(e.x, e.z, 31) > 0.35) continue;
    const cel = Math.floor(e.x / 450) + ',' + Math.floor(e.z / 450); if (hechos.has(cel)) continue;
    for (const a of [e.a, e.b]) {
      const w = anchoBrazo(e, a); if (!w || w.hw < 6) continue;
      const g = azar(e.x, e.z, 32) < 0.5 ? 1 : -1, dx = w.tx * g, dz = w.tz * g;
      let listo = false;
      for (let l = w.hw + 2.5; l < w.hw + 14 && !listo; l += 1) {
        const x = w.x - dz * l, z = w.z + dx * l;
        // el panel va atravesado, de 4 m: tiene que caber entero
        if ([-2.3, -1.1, 0, 1.1, 2.3].some((t) => M.estorba(x - dz * t, z + dx * t, 0.8) || M.arbol(x - dz * t, z + dx * t, 3) || M.cierro(x - dz * t, z + dx * t, 0.6)) || M.cierro(x, z, 1.2) || M.casa(x, z, 1.2) || !libreDeCartel(x, z, 12)) continue;
        let vereda = false; for (const t of [-2.2, -1.4, 0, 1.4, 2.2]) vereda ||= await M.enVereda(x - dz * t, z + dx * t);
        if (vereda) continue; // nunca sobre la vereda
        pone({ x, z, t: F.CAMINERO, e: Math.floor(azar(e.x, e.z, 33) * 6), w: 4, y: 4.2, yaw: rumboDe(dx, dz) }); hechos.add(cel); listo = true;
      }
      if (listo) break;
    }
  }
}

// ---------- salida ----------
const dir = path.join(RAIZ, 'data/carteles'); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const zonas = new Map(); for (const c of puestos) { const k = Math.floor(c.x / ZONA) + '_' + Math.floor(c.z / ZONA); if (!zonas.has(k)) zonas.set(k, []); zonas.get(k).push(c); }
let bytes = 0;
for (const [k, l] of [...zonas].sort()) { const [i, j] = k.split('_').map(Number), b = F.escribe(l, i * ZONA, j * ZONA); fs.writeFileSync(path.join(dir, k + '.bin'), b); bytes += b.length; }
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify([...zonas.keys()].sort()) + '\n');
fs.writeFileSync(path.join(dir, 'ceden.json'), JSON.stringify(ceden) + '\n');
R.ceden = ceden.length; R.porTipo = {}; for (const c of puestos) R.porTipo[F.NOMBRES[c.t]] = (R.porTipo[F.NOMBRES[c.t]] || 0) + 1;
R.bytes = bytes; R.zonas = zonas.size; R.puestos = puestos.length;
if (salida) fs.writeFileSync(salida, JSON.stringify(R));
console.log(R.porTipo, 'KB', Math.round(bytes / 1024), 'zonas', zonas.size, 'ceden', ceden.length);
console.log(Object.entries(R.senales).sort());
console.log('instituciones', { total: R.inst.total, ya: R.inst.ya, puestas: R.inst.puestas, sin: R.inst.sin });
process.exit(0);
