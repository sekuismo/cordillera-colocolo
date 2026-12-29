// Decide dónde va cada cartel y lo guarda en data/carteles/. Todo lo del juego se consulta con consultas.mjs, así que un
// cartel solo queda si ahí no hay calzada, casa, edificio, cancha, estacionamiento, monumento, vía, puente ni árbol.
//   node tools/carteles/mundo.mjs <carpeta>  &&  node tools/carteles/arma.mjs <carpeta> [resumen.json]
// Posiciones y nombres: OpenStreetMap (ODbL). Qué cruce lleva PARE, los textos de los lienzos y las formas son supuestos.
import fs from 'node:fs';
import path from 'node:path';
import { abre, gz, zonasDe, aTramo, dentro, Rejilla, RAIZ, ZONA } from './consultas.mjs';
import * as F from './formato.mjs';
import { universo, norma } from './instituciones.mjs';
import { comunaDe } from './comunas.mjs';

const mundo = process.argv[2], salida = process.argv[3];
const M = await abre(mundo), J = M.J, S = M.streets, hf = J.hf;
const azar = (x, z, k = 0) => { let h = Math.imul(Math.round(x * 2), 374761393) ^ Math.imul(Math.round(z * 2), 668265263) ^ Math.imul(k + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const puestos = [], ocupados = new Rejilla(16), R = { rechazos: {}, cruces: {}, escuela: {}, inst: {} };
const libreDeCartel = (x, z, r) => { for (const o of ocupados.cerca(x, z, r)) if (Math.hypot(o.x - x, o.z - z) < r) return false; return true; };
const anota = (o) => ocupados.pon(o, o.x, o.z);
const pone = (c) => { puestos.push(c); anota(c); };
const rechaza = (p) => (R.rechazos[p] = (R.rechazos[p] || 0) + 1);

// ---------- lo que ya hay: señales y postes de letreros.js y semáforos ----------
const senales = new Rejilla(32), semaforos = new Rejilla(64), esquinas = [];
for (const dir of ['data/zones/letreros', 'data/poniente/zones/letreros']) for (const [f, i, k] of zonasDe(dir, '.json')) {
  const j = JSON.parse(fs.readFileSync(path.join(RAIZ, f))), X = (v) => v / 10 + i * ZONA, Z = (v) => v / 10 + k * ZONA;
  for (const [t, x, z] of j.s) { const o = { x: X(x), z: Z(z), t }; senales.pon(o, o.x, o.z); if (t > 1) anota(o); }
  for (const q of j.e) esquinas.push({ x: X(q[0]), z: Z(q[1]), a: [q[2] / 100, q[3] / 100], b: [q[4] / 100, q[5] / 100], A: { n: j.n[q[7][0]], f: q[7][3] }, B: { n: j.n[q[8][0]], f: q[8][3] }, fuera: dir.includes('poniente') });
}
{ const O = await import('../../src/objetos_calle.js'); const celdas = new Map();
  for (const d of ['data/objetos_calle']) for (const [f, i, k] of zonasDe(d)) { const b = gz_o_crudo(f); O.leer(b, i, k, celdas); }
  for (const l of celdas.values()) for (let n = 0; n < l.length; n += 5) if (l[n + 2] <= 1) { semaforos.pon([l[n], l[n + 1]], l[n], l[n + 1]); anota({ x: l[n], z: l[n + 1] }); } }
function gz_o_crudo(f) { let b = fs.readFileSync(path.join(RAIZ, f)); if (b[0] === 0x1f && b[1] === 0x8b) b = gz(f); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); }
const cebras = [];
{ const b = fs.readFileSync(path.join(RAIZ, 'data/cruces.bin'));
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
      const qx = px + rx * l, qz = pz + rz * l;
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

// ---------- 1. PARE y ceda el paso ----------
const AVENIDA = /\b(av|avenida|alameda|autopista|camino|gran avenida|costanera)\b/i;
const anchoBrazo = (e, a) => { for (const l of [18, 30, 10]) { const s = S.nearest(e.x + a[0] * l, e.z + a[1] * l, 12); if (s && Math.abs(s.tx * a[0] + s.tz * a[1]) > 0.8) return { hw: s.hw, x: e.x + a[0] * l - s.px, z: e.z + a[1] * l - s.pz, tx: s.tx, tz: s.tz }; } return null; };
const cruces = new Rejilla(64);
esquinas.sort((p, q) => p.x - q.x || p.z - q.z);
for (const e of esquinas) {
  if (e.fuera) continue; // en las zonas del poniente no se puede revisar contra las casas: no se pone nada
  let c = null; for (const o of cruces.cerca(e.x, e.z, 30)) if (Math.hypot(o.x - e.x, o.z - e.z) < 30) c = o;
  if (!c) { c = { x: e.x, z: e.z, sem: haySemaforo(e.x, e.z, 28), antes: [...senales.cerca(e.x, e.z, 30)].some((s) => s.t < 2 && Math.hypot(s.x - e.x, s.z - e.z) < 30), pone: false, esquinas: [] }; cruces.pon(c, c.x, c.z); }
  c.esquinas.push(e);
}
const todosCruces = new Set(); for (const l of cruces.m.values()) for (const c of l) todosCruces.add(c);
for (const c of todosCruces) {
  if (c.sem) continue;
  for (const e of c.esquinas) {
    if (c.pone) break;
    if (e.A.f === 3 && e.B.f === 3) continue;
    const wa = anchoBrazo(e, e.a), wb = anchoBrazo(e, e.b); if (!wa || !wb) continue;
    const va = wa.hw * 2 + (AVENIDA.test(e.A.n) ? 6 : 0), vb = wb.hw * 2 + (AVENIDA.test(e.B.n) ? 6 : 0);
    const menorA = va !== vb ? va < vb : azar(e.x, e.z) < 0.5;
    for (const usaA of [menorA, !menorA]) {
      const [p, a, w, mayor] = usaA ? [e.A, e.a, wa, wb] : [e.B, e.b, wb, wa];
      if (p.f === 3) continue;
      // por el brazo de la esquina llega quien avanza hacia −a, salvo que sea de salida; entonces llega por el otro lado
      const lados = p.f === 1 ? [-1] : p.f === -1 ? [1] : [1, -1];
      for (const s of lados) {
        const bx = a[0] * s, bz = a[1] * s, d = mayor.hw + 2.5, t = S.nearest(e.x + bx * (d + 4), e.z + bz * (d + 4), 9);
        if (!t || Math.abs(t.tx * bx + t.tz * bz) < 0.85) continue;
        const o = poste(e.x + bx * (d + 4) - t.px, e.z + bz * (d + 4) - t.pz, -bx, -bz, t.hw, [4, 2.5, 1, 5.5, -1, -3]);
        if (!o) continue;
        const ceda = (va === vb && azar(e.x, e.z, 3) < 0.25) || (va !== vb && AVENIDA.test((usaA ? e.B : e.A).n) && azar(e.x, e.z, 4) < 0.15);
        pone({ ...o, t: ceda ? F.CEDA : F.PARE, yaw: rumboDe(-bx, -bz) }); c.pone = true; break;
      }
      if (c.pone) break;
    }
  }
}
for (const c of todosCruces) {
  if (c.sem) continue;
  const k = comunaDe(c.x, c.z), r = (R.cruces[k] ||= { cruces: 0, antes: 0, despues: 0 });
  r.cruces++; if (c.antes) r.antes++; if (c.antes || c.pone) r.despues++;
}

// ---------- 2. zona de escuela: a unos 35 m de cada colegio, para quien viene llegando ----------
const colegios = M.equip.filter((o) => o.cls === 0 && o.main);
for (const o of colegios) {
  const p = o.puerta, s = S.nearest(p.x + p.nx * 6, p.z + p.nz * 6, 40); if (!s) continue;
  const fx = p.x + p.nx * 6 - s.px, fz = p.z + p.nz * 6 - s.pz, tx = s.tx, tz = s.tz, k = comunaDe(o.x, o.z), r = (R.escuela[k] ||= { colegios: 0, con: 0 });
  r.colegios++;
  let con = [...ocupados.cerca(fx, fz, 60)].some((q) => q.t === F.ESCUELA && Math.hypot(q.x - fx, q.z - fz) < 60); // el colegio de al lado ya la puso
  if (!con) for (const g of [1, -1]) {
    for (const d of [35, 25, 45, 18]) {
      const ex = fx - tx * g * d, ez = fz - tz * g * d, t = S.nearest(ex, ez, 14); if (!t || Math.abs(t.tx * tx + t.tz * tz) < 0.85) continue;
      const q = poste(ex - t.px, ez - t.pz, tx * g, tz * g, t.hw); if (!q) continue;
      pone({ ...q, t: F.ESCUELA, yaw: rumboDe(tx * g, tz * g) }); con = true; break;
    }
  }
  if (con) r.con++;
}

// ---------- 3. paso de cebra ----------
let k3 = 0;
for (const c of cebras.sort((a, b) => a.x - b.x || a.z - b.z)) {
  const tx = Math.cos(c.a), tz = Math.sin(c.a);
  if (haySemaforo(c.x, c.z, 15)) continue;
  for (const g of c.t & 2 ? [1] : c.t & 4 ? [-1] : [1, -1]) {
    if (c.hw < 3.6 && azar(c.x, c.z, g + 7) < 0.85) continue; // en los pasajes casi nunca se ven
    const q = poste(c.x - tx * g * 2.6, c.z - tz * g * 2.6, tx * g, tz * g, c.hw, [0, 1.2]); if (q) { pone({ ...q, t: F.CEBRA, yaw: rumboDe(tx * g, tz * g) }); k3++; }
  }
}

// ---------- 4. no estacionar: donde la solera del juego es amarilla ----------
{
  const { Veredas } = await import('../../src/veredas.js'), indice = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/veredas/indice.json')));
  const W = new Veredas({ base: null, indice, hf, env: {}, shadowTex: null, manifest: J.manifest }), hechos = new Set(), suelta = new Rejilla(128);
  for (const k of [...indice.zonas].sort()) {
    W.rejilla.clear(); W.baldosas.clear(); const b = gz('data/veredas/' + k + '.bin'); await W._lee(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), k);
    for (const l of W.baldosas.values()) for (const q of l) {
      if (!q.am) continue;
      const [a, c] = q, x = (a[0] + c[0]) / 2, z = (a[1] + c[1]) / 2, nx = (a[2] + c[2]) / 2, nz = (a[3] + c[3]) / 2, cel = Math.floor(x / 130) + ',' + Math.floor(z / 130);
      if (hechos.has(cel)) continue;
      const qx = x + nx * 0.35, qz = z + nz * 0.35, t = S.nearest(qx, qz, 16); if (!t || t.hw < 4.3) continue;
      if (M.estorba(qx, qz, 0.2) || M.arbol(qx, qz, 1.1) || M.cierro(qx, qz, 1.2) || M.casa(qx, qz, 1.2) || !libreDeCartel(qx, qz, 6) || haySemaforo(qx, qz, 6)) continue;
      pone({ x: qx, z: qz, t: F.NO_ESTACIONAR, yaw: rumboDe(nz, -nx) }); hechos.add(cel);
    }
  }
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
  const { leerZona } = await import('../../src/campo.js');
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
        if ([-2.3, -1.1, 0, 1.1, 2.3].some((t) => M.estorba(x - dz * t, z + dx * t, 0.8) || M.arbol(x - dz * t, z + dx * t, 3) || M.cierro(x - dz * t, z + dx * t, 0.6)) || !libreDeCartel(x, z, 12)) continue;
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
R.porTipo = {}; for (const c of puestos) R.porTipo[F.NOMBRES[c.t]] = (R.porTipo[F.NOMBRES[c.t]] || 0) + 1;
R.bytes = bytes; R.zonas = zonas.size; R.puestos = puestos.length;
if (salida) fs.writeFileSync(salida, JSON.stringify(R, null, 1));
console.log(R.porTipo, 'KB', Math.round(bytes / 1024), 'zonas', zonas.size);
console.log('instituciones', { total: R.inst.total, ya: R.inst.ya, puestas: R.inst.puestas, sin: R.inst.sin }, R.inst.porTipo);
const suma = (o, k) => Object.values(o).reduce((a, v) => a + v[k], 0);
console.log('cruces', suma(R.cruces, 'cruces'), suma(R.cruces, 'antes'), suma(R.cruces, 'despues'), 'escuela', suma(R.escuela, 'con'), '/', suma(R.escuela, 'colegios'));
process.exit(0);
