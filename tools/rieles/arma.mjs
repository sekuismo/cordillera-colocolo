// data/rieles/ y data/aeropuerto/ desde tools/rieles/osm.json.gz (OpenStreetMap, ODbL). Desde la raíz:
//   node tools/huella/dorada.mjs . antes.json --datos <carpeta>     (casas y cierros del juego, sin rieles)
//   node tools/rieles/arma.mjs . <carpeta>
// La posición es siempre la de OSM. Lo que se supone (postes, cierros de la faja, carros detenidos, aviones): ver INFORME.md.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

const [repo, huella, capa = repo] = process.argv.slice(2).map((p) => path.resolve(p)); // capa: de dónde se lee osm.json.gz y dónde se escribe
const { obstaculos } = await import(pathToFileURL(path.join(repo, 'tools/lugares/obstaculos.mjs'))), O = await obstaculos(repo, huella);
const D = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(capa, 'tools/rieles/osm.json.gz'))));
const ZONA = 4096;
// Solo lo que está en el mundo caminable del juego o se alcanza a ver desde su borde (la pista poniente de Santiago).
const enMundo = (p) => p.some(([x, z]) => x > -3000 && z > -3000 && x < 114000 && z < 141000);
for (const k of Object.keys(D)) D[k] = D[k].filter((o) => enMundo(o.p));

// ---------- geometría ----------
const azar = (x, z, k) => { let h = Math.imul(Math.round(x * 2), 374761393) ^ Math.imul(Math.round(z * 2), 668265263) ^ Math.imul(k + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const largo = (p) => { let l = 0; for (let i = 1; i < p.length; i++) l += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return l; };
const en = (p, s) => { // punto y tangente a s metros del comienzo
  for (let i = 1; i < p.length; i++) {
    const [ax, az] = p[i - 1], [bx, bz] = p[i], l = Math.hypot(bx - ax, bz - az);
    if (l > 0 && (s <= l || i === p.length - 1)) { const t = Math.min(1, s / l); return [ax + (bx - ax) * t, az + (bz - az) * t, (bx - ax) / l, (bz - az) / l]; }
    s -= l;
  }
  return [p[0][0], p[0][1], 1, 0];
};
const aTramo = (x, z, a, b) => { const ex = b[0] - a[0], ez = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez || 1))); return [Math.hypot(x - a[0] - ex * t, z - a[1] - ez * t), a[0] + ex * t, a[1] + ez * t]; };
const dentro = (p, x, z) => { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > z) !== (p[j][1] > z) && x < ((p[j][0] - p[i][0]) * (z - p[i][1])) / (p[j][1] - p[i][1]) + p[i][0]) d = !d; return d; };
const centro = (p) => { const q = p.length > 1 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1] ? p.slice(0, -1) : p; return [q.reduce((a, b) => a + b[0], 0) / q.length, q.reduce((a, b) => a + b[1], 0) / q.length]; };
const cerrado = (p) => p.length > 3 && p[0][0] === p[p.length - 1][0] && p[0][1] === p[p.length - 1][1];
function simplifica(p, tol) {
  if (p.length < 3) return p;
  let m = 0, k = 0;
  for (let i = 1; i < p.length - 1; i++) { const d = aTramo(p[i][0], p[i][1], p[0], p[p.length - 1])[0]; if (d > m) { m = d; k = i; } }
  return m <= tol ? [p[0], p[p.length - 1]] : [...simplifica(p.slice(0, k + 1), tol).slice(0, -1), ...simplifica(p.slice(k), tol)];
}
const parte = (p, max) => { const q = [p[0]]; for (let i = 1; i < p.length; i++) { const [ax, az] = p[i - 1], [bx, bz] = p[i], n = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / max)); for (let k = 1; k <= n; k++) q.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]); } return q; };
class Indice { // segmentos en celdas de 64 m
  constructor() { this.c = new Map(); }
  pon(a, b, o) { const s = { a, b, o }; for (let i = Math.floor(Math.min(a[0], b[0]) / 64); i <= Math.floor(Math.max(a[0], b[0]) / 64); i++) for (let j = Math.floor(Math.min(a[1], b[1]) / 64); j <= Math.floor(Math.max(a[1], b[1]) / 64); j++) { const k = i * 100000 + j; let l = this.c.get(k); if (!l) this.c.set(k, (l = [])); l.push(s); } }
  *cerca(x, z, R) { const vistos = new Set(); for (let i = Math.floor((x - R) / 64); i <= Math.floor((x + R) / 64); i++) for (let j = Math.floor((z - R) / 64); j <= Math.floor((z + R) / 64); j++) for (const s of this.c.get(i * 100000 + j) || []) if (!vistos.has(s)) { vistos.add(s); const [d, px, pz] = aTramo(x, z, s.a, s.b); if (d <= R) yield { d, px, pz, s }; } }
  d(x, z, R, filtro) { let m = R; for (const q of this.cerca(x, z, R)) if (q.d < m && (!filtro || filtro(q.s.o))) m = q.d; return m; }
}

// ---------- salida por zona ----------
const zonas = new Map();
const zona = (k) => { let z = zonas.get(k); if (!z) zonas.set(k, (z = { v: [], m: [], f: [], c: [], e: [], g: [], w: [], b: [], n: [] })); return z; };
const clave = (x, z) => Math.floor(x / ZONA) + '_' + Math.floor(z / ZONA);
const dm = (v, o) => Math.round((v - o) * 10);
const origen = (k) => k.split('_').map((n) => n * ZONA);
const deltas = (p, ox, oz) => { const o = []; let a = 0, b = 0; for (const [x, z] of p) { const u = dm(x, ox), v = dm(z, oz); o.push(u - a, v - b); a = u; b = v; } return o; };

// ---------- vías ----------
const ELEC = 1, MADERA = 2, PATIO = 4, PUENTE = 8;
const vias = D.rail.filter((o) => o.t.tunnel !== 'yes').map((o) => {
  const t = o.t, elec = t.electrified === 'contact_line' || t.electrified === 'yes', patio = !!t.service && t.service !== 'crossover';
  return { id: o.id, p: o.p, t, f: (elec ? ELEC : 0) | (!elec || patio ? MADERA : 0) | (patio ? PATIO : 0) | (t.bridge && t.bridge !== 'no' ? PUENTE : 0), L: largo(o.p) };
});
const IV = new Indice();
for (const v of vias) { const q = parte(v.p, 32); for (let i = 1; i < q.length; i++) IV.pon(q[i - 1], q[i], v); }
for (const v of vias) {
  const p = parte(v.p, 96), trozos = new Map(); // zona -> lista de [propio, puntos, s inicial]
  let s = 0;
  for (let i = 1; i < p.length; i++) {
    const a = p[i - 1], b = p[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), mia = clave((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    const tocan = new Set([mia]);
    for (const q of [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]]) for (const dx of [-40, 40]) for (const dz of [-40, 40]) tocan.add(clave(q[0] + dx, q[1] + dz));
    for (const k of tocan) {
      let T = trozos.get(k); if (!T) trozos.set(k, (T = []));
      const u = T[T.length - 1], propio = k === mia ? 1 : 0;
      if (u && u.fin === i - 1 && u.propio === propio) { u.p.push(b); u.fin = i; } else T.push({ propio, p: [a, b], fin: i, s });
    }
    s += l;
  }
  for (const [k, T] of trozos) for (const t of T) { const [ox, oz] = origen(k); zona(k).v.push([v.f | (t.propio ? 0 : 16), Math.round(t.s), deltas(t.p, ox, oz)]); }
}

// ---------- andenes y estaciones ----------
const andenes = [];
for (const o of D.platform) {
  const t = o.t;
  if (t.subway === 'yes' || t.bus === 'yes' || +t.layer < 0 || t.tunnel === 'yes' || t.location === 'underground') continue;
  const [cx, cz] = centro(o.p);
  if (IV.d(cx, cz, 30) >= 30) continue;
  let p;
  if (cerrado(o.p)) p = simplifica(o.p, 0.4).slice(0, -1);
  else { // una línea: 4 m hacia el lado sin vía
    const l = largo(o.p), [x, z, tx, tz] = en(o.p, l / 2), lado = IV.d(x - tz * 2.5, z + tx * 2.5, 20) > IV.d(x + tz * 2.5, z - tx * 2.5, 20) ? 1 : -1;
    const q = simplifica(o.p, 0.3), norm = q.map((_, i) => { const a = q[Math.max(0, i - 1)], b = q[Math.min(q.length - 1, i + 1)], m = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(-(b[1] - a[1]) / m) * lado, ((b[0] - a[0]) / m) * lado]; });
    p = [...q.map((c, i) => [c[0], c[1]]), ...q.map((c, i) => [c[0] + norm[i][0] * 4, c[1] + norm[i][1] * 4]).reverse()];
  }
  if (p.length < 3) continue;
  p = p.map(([x, z]) => { for (let it = 0; it < 3; it++) { let m = null; for (const q of IV.cerca(x, z, 1.75)) if (!m || q.d < m.d) m = q; if (!m) break; let ux = x - m.px, uz = z - m.pz, l = Math.hypot(ux, uz); if (l < 0.05) { ux = cx - m.px; uz = cz - m.pz; l = Math.hypot(ux, uz) || 1; } x = m.px + (ux / l) * 1.8; z = m.pz + (uz / l) * 1.8; } return [x, z]; });
  andenes.push({ p, c: centro(p), nombre: t.name || '' });
}
for (const a of andenes) { const k = clave(...a.c), [ox, oz] = origen(k); zona(k).e.push(deltas(a.p, ox, oz)); }
const estaciones = [...D.station, ...(D.halt || [])].filter((o) => o.t.name && o.t.station !== 'subway' && o.t.station !== 'light_rail' && o.t.station !== 'funicular' && !/^Ascensor/.test(o.t.name) && o.t.funicular !== 'yes' && IV.d(...centro(o.p), 80) < 80);
let letreros = 0;
for (const e of estaciones) {
  const [x, z] = centro(e.p), cerca = andenes.filter((a) => Math.hypot(a.c[0] - x, a.c[1] - z) < 260), donde = [];
  for (const a of cerca.slice(0, 4)) {
    let m = null; const q = [...a.p, a.p[0]];
    for (let i = 1; i < q.length; i++) { const l = Math.hypot(q[i][0] - q[i - 1][0], q[i][1] - q[i - 1][1]); if (!m || l > m[0]) m = [l, q[i - 1], q[i]]; }
    donde.push([a.c[0], a.c[1], Math.atan2(m[2][1] - m[1][1], m[2][0] - m[1][0]), 1]);
  }
  if (!donde.length) { let m = null; for (const q of IV.cerca(x, z, 80)) if (!m || q.d < m.d) m = q; const g = Math.atan2(m.s.b[1] - m.s.a[1], m.s.b[0] - m.s.a[0]); const lado = Math.sign((x - m.px) * -Math.sin(g) + (z - m.pz) * Math.cos(g)) || 1; donde.push([m.px - Math.sin(g) * 4.5 * lado, m.pz + Math.cos(g) * 4.5 * lado, g, 0]); }
  for (const [sx, sz, g, alto] of donde) { const k = clave(sx, sz), [ox, oz] = origen(k); zona(k).g.push([dm(sx, ox), dm(sz, oz), Math.round(g * 1000), alto, e.t.name]); letreros++; }
}

// naves abiertas de estación (la de la Alameda): techo sin muros
for (const o of D.edificio_train_station) if (o.t.wall === 'no' && cerrado(o.p)) { const [x, z] = centro(o.p), k = clave(x, z), [ox, oz] = origen(k); zona(k).n.push(deltas(simplifica(o.p, 0.5).slice(0, -1), ox, oz)); }

// ---------- cruces a nivel ----------
const cruces = [];
for (const [clase, peaton] of [['level_crossing', 0], ['crossing', 1]]) for (const o of D[clase]) {
  const [x, z] = o.p[0]; let m = null; for (const q of IV.cerca(x, z, 3)) if (!m || q.d < m.d) m = q;
  if (!m || m.s.o.t.tunnel === 'yes') continue;
  const rl = Math.hypot(m.s.b[0] - m.s.a[0], m.s.b[1] - m.s.a[1]) || 1, rx = (m.s.b[0] - m.s.a[0]) / rl, rz = (m.s.b[1] - m.s.a[1]) / rl;
  let calle = O.calle(x, z); if (calle && calle[0] > 8) calle = null;
  let ux, uz, hw;
  if (calle) { [, ux, uz] = calle; hw = Math.max(peaton ? 1.2 : 2.5, calle[5]); if (Math.abs(ux * rx + uz * rz) > 0.9) { ux = -rz; uz = rx; hw = peaton ? 1.2 : 3; } }
  else { ux = -rz; uz = rx; hw = peaton ? 1.2 : 3; }
  if (ux * -rz + uz * rx < 0) { ux = -ux; uz = -uz; } // u apunta al mismo lado de la vía
  const previo = cruces.find((c) => c.peaton === peaton && Math.hypot(c.x - x, c.z - z) < 30 && Math.abs(c.ux * ux + c.uz * uz) > 0.85 && Math.abs((x - c.x) * -c.uz + (z - c.z) * c.ux) < hw + 3);
  if (previo) { const t = (x - previo.x) * previo.ux + (z - previo.z) * previo.uz; previo.a = Math.min(previo.a, t); previo.b = Math.max(previo.b, t); previo.ids.push(o.id); previo.pts.push([x, z]); continue; }
  cruces.push({ peaton, x, z, ux, uz, rx, rz, hw, a: 0, b: 0, ids: [o.id], pts: [[x, z]], barrera: o.t['crossing:barrier'] === 'no' ? 0 : 1 });
}
cruces.forEach((c) => { const k = clave(c.x, c.z), [ox, oz] = origen(k); zona(k).c.push([dm(c.x, ox), dm(c.z, oz), Math.round(Math.atan2(c.uz, c.ux) * 1000), Math.round(Math.atan2(c.rz, c.rx) * 1000), Math.round(c.hw * 10), Math.round(c.a * 10), Math.round(c.b * 10), c.peaton, c.barrera]); });
const cercaCruce = (x, z, R) => cruces.some((c) => Math.hypot(c.x - x, c.z - z) < R + c.b - c.a);

// ---------- catenaria: postes o pórticos cada 55 m ----------
const puestos = new Indice();
let postes = 0;
for (const v of [...vias].sort((a, b) => (a.f & PATIO) - (b.f & PATIO) || b.L - a.L)) {
  if (!(v.f & ELEC) || v.t.tunnel) continue;
  for (let s = 27.5; s < v.L; s += 55) {
    const [x, z, tx, tz] = en(v.p, s), nx = -tz, nz = tx;
    if (puestos.d(x, z, 24) < 24 || cercaCruce(x, z, 5) || O.calzada(x, z)) continue;
    let a = 0, b = 0;
    for (let ancho = 0; ancho < 4; ancho++) for (const q of [...IV.cerca(x + nx * (a - 3), z + nz * (a - 3), 9), ...IV.cerca(x + nx * (b + 3), z + nz * (b + 3), 9)]) {
      if (!(q.s.o.f & ELEC)) continue;
      const t = (q.px - x) * nx + (q.pz - z) * nz, u = (q.px - x) * tx + (q.pz - z) * tz;
      if (Math.abs(u) < 3 && Math.abs(t) < 30) { a = Math.min(a, t); b = Math.max(b, t); }
    }
    puestos.pon([x + nx * a, z + nz * a], [x + nx * b, z + nz * b], 1);
    const k = clave(x, z), [ox, oz] = origen(k);
    zona(k).m.push([dm(x, ox), dm(z, oz), Math.round(Math.atan2(tz, tx) * 1000), Math.round(a * 10), Math.round(b * 10)]); postes++;
  }
}

// ---------- cierros de la faja: con barrio o calle de barrio al lado y sin cierro ya puesto ----------
// Hacia la calle va más pegado a la vía (en 3 de 4 fotos la vía está cerrada hacia la calle). Tipos: 0 pandereta, 1 reja verde, 2 murete con reja encima.
const saca = (s) => { // la misma regla de Rieles.cierro(): el juego saca el paño que pasa a menos de 2,6 m del eje de una vía
  if (s.fuera === undefined) { const n = Math.max(1, Math.ceil(Math.hypot(s.bx - s.ax, s.bz - s.az) / 1.5)); s.fuera = false; for (let k = 0; k <= n && !s.fuera; k++) s.fuera = IV.d(s.ax + ((s.bx - s.ax) * k) / n, s.az + ((s.bz - s.az) * k) / n, 2.6) < 2.6; }
  return s.fuera;
};
const quedaCierro = (x, z, R) => [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([i, j]) => O.cierros.en(x + i, z + j).some((s) => !saca(s) && aTramo(x, z, [s.ax, s.az], [s.bx, s.bz])[0] < R));
const LADOS = [6.5, 5.2, 4.2, 3.5];
const hechos = new Indice();
let mCierro = 0, mCalle = 0;
for (const v of [...vias].sort((a, b) => b.L - a.L)) {
  if (v.f & (PATIO | PUENTE)) continue;
  for (const lado of [1, -1]) {
    let tramo = [], conCalle = 0, dAnt = 0;
    const cierra = () => {
      if (tramo.length > 2) {
        const p = simplifica(tramo, 0.8), h = azar(p[0][0], p[0][1], 3), calle = conCalle > tramo.length / 2, tipo = calle ? (h < 0.6 ? 2 : h < 0.8 ? 1 : 0) : h < 0.72 ? 0 : 1, k = clave(...p[0]), [ox, oz] = origen(k);
        zona(k).f.push([tipo, deltas(p, ox, oz)]); mCierro += largo(p); if (calle) mCalle += largo(p);
        for (let i = 1; i < p.length; i++) hechos.pon(p[i - 1], p[i], v);
      }
      tramo = []; conCalle = 0;
    };
    for (let s = 0; s <= v.L; s += 8) {
      const [x, z, tx, tz] = en(v.p, s), nx = -tz * lado, nz = tx * lado;
      let fuera = 0;
      for (let w = 0; w <= 40; w += 3.5) if (IV.d(x + nx * w, z + nz * w, 3, (o) => o !== v && !(o.f & PUENTE)) < 3) fuera = w;
      let qx, qz, libre = false, calle = false, d = 0;
      for (const o of dAnt ? [dAnt, ...LADOS] : LADOS) { // sigue por donde venía si se puede
        d = o; qx = x + nx * (fuera + d); qz = z + nz * (fuera + d);
        const barrio = [3, 9, 16].some((w) => O.casa(qx + nx * w, qz + nz * w, 3));
        calle = !barrio && [2, 5, 8, 12, 17, 23].some((w) => O.calzada(qx + nx * w, qz + nz * w, 1)) && [12, 20, 28, 36, 45, 55].some((w) => O.casa(qx + nx * w, qz + nz * w, 5));
        libre = (barrio || calle) && !O.calzada(qx, qz, d < 6 ? 1.6 : 2.5) && !quedaCierro(qx, qz, 4) && !quedaCierro(qx - nx * 3, qz - nz * 3, 2) && !O.casa(qx, qz, 0.3) && !cercaCruce(qx, qz, 11) && IV.d(qx, qz, d - 0.4) >= d - 0.4
          && !andenes.some((a) => Math.hypot(a.c[0] - qx, a.c[1] - qz) < 90 && (dentro(a.p, qx, qz) || a.p.some((c) => Math.hypot(c[0] - qx, c[1] - qz) < 9)))
          && hechos.d(qx, qz, 4, (q) => q !== v) >= 4;
        if (libre) break;
      }
      dAnt = libre ? d : 0;
      const u = tramo[tramo.length - 1];
      if (!libre || (u && Math.hypot(u[0] - qx, u[1] - qz) > 14)) cierra();
      if (libre) { if (tramo.length && O.calzada((tramo[tramo.length - 1][0] + qx) / 2, (tramo[tramo.length - 1][1] + qz) / 2, 1)) cierra(); tramo.push([qx, qz]); if (calle) conCalle++; }
    }
    cierra();
  }
}

// ---------- carros detenidos en los patios y topes ----------
let carros = 0;
const libres = new Indice();
for (const v of vias) {
  if (v.t.service !== 'yard' && v.t.service !== 'siding') continue;
  const h = azar(v.p[0][0], v.p[0][1], 11);
  if (v.L < 70 || h > (v.t.service === 'yard' ? 0.4 : 0.22)) continue;
  const n = 2 + Math.floor(azar(v.p[0][0], v.p[0][1], 12) * 7), tipo = Math.floor(azar(v.p[0][0], v.p[0][1], 13) * 4);
  for (let i = 0, s = 18 + h * 40; i < n && s + 16 < v.L; i++, s += 15.2) {
    const [x, z, tx, tz] = en(v.p, s);
    if (cercaCruce(x, z, 20) || O.calzada(x, z, 3) || IV.d(x, z, 3.2, (o) => o !== v) < 3.2 || libres.d(x, z, 12, (o) => o !== v) < 3.3 || andenes.some((a) => a.p.some((c) => Math.hypot(c[0] - x, c[1] - z) < 8))) continue;
    libres.pon([x - tx * 7, z - tz * 7], [x + tx * 7, z + tz * 7], v);
    const k = clave(x, z), [ox, oz] = origen(k), loco = i === 0 && azar(x, z, 14) < 0.12;
    zona(k).w.push([dm(x, ox), dm(z, oz), Math.round(Math.atan2(tz, tx) * 1000), loco ? 4 : tipo === 3 ? Math.floor(azar(x, z, 15) * 3) : tipo, Math.floor(azar(x, z, 16) * 6)]); carros++;
  }
}
for (const o of D.buffer_stop) {
  const [x, z] = o.p[0]; let m = null; for (const q of IV.cerca(x, z, 3)) if (!m || q.d < m.d) m = q; if (!m) continue;
  const k = clave(x, z), [ox, oz] = origen(k);
  zona(k).b.push([dm(x, ox), dm(z, oz), Math.round(Math.atan2(m.s.b[1] - m.s.a[1], m.s.b[0] - m.s.a[0]) * 1000)]);
}

// ---------- recorridos de los trenes: cadenas largas de vía principal ----------
const princ = vias.filter((v) => !v.t.service && (v.t.usage === 'main' || v.t.usage === 'branch') && v.t.gauge !== '1000');
const nk = (p) => Math.round(p[0]) + ',' + Math.round(p[1]);
const nodos = new Map();
for (const v of princ) for (const fin of [0, 1]) { const k = nk(fin ? v.p[v.p.length - 1] : v.p[0]); let l = nodos.get(k); if (!l) nodos.set(k, (l = [])); l.push([v, fin]); }
const usadas = new Set(), rutas = [];
const sigue = (cad) => {
  for (;;) {
    const fin = cad[cad.length - 1], a = cad[cad.length - 2], hx = fin[0] - a[0], hz = fin[1] - a[1], hl = Math.hypot(hx, hz) || 1;
    let m = null;
    for (const [v, f] of nodos.get(nk(fin)) || []) {
      if (usadas.has(v)) continue;
      const q = f ? [...v.p].reverse() : v.p, bx = q[1][0] - q[0][0], bz = q[1][1] - q[0][1], c = (hx * bx + hz * bz) / (hl * (Math.hypot(bx, bz) || 1));
      if (c > 0.85 && (!m || c > m[0])) m = [c, v, q];
    }
    if (!m) return cad;
    usadas.add(m[1]); cad.push(...m[2].slice(1));
  }
};
for (const v of [...princ].sort((a, b) => b.L - a.L)) {
  if (usadas.has(v)) continue; usadas.add(v);
  let cad = sigue([...v.p]); cad = sigue(cad.reverse());
  if (largo(cad) < 2500) continue;
  const elec = v.f & ELEC;
  if (cad[0][1] > cad[cad.length - 1][1]) cad.reverse(); // de norte a sur
  rutas.push([elec ? 1 : 0, deltas(simplifica(cad, 0.6), 0, 0)]);
}

// ======================= aeropuerto y aeródromos =======================
const A = { pistas: [], rodajes: [], losas: [], terminales: [], hangares: [], mangas: [], aviones: [], helipuertos: [], vientos: [], torres: [] };
const SCEL = [-1200, 34800, 2400, 40600];
const enSCEL = (x, z) => x > SCEL[0] && x < SCEL[2] && z > SCEL[1] && z < SCEL[3];
const tierra = (t) => /grass|dirt|ground|unpaved|gravel|earth|sand/.test(t || '') ? 1 : 0;
const R = (p) => p.map(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]).flat();
const IP = new Indice(); // pistas y rodajes
for (const o of D.aero_runway) {
  const [x, z] = centro(o.p), w = +o.t.width || (enSCEL(x, z) ? 45 : tierra(o.t.surface) ? 18 : largo(o.p) > 900 ? 30 : 15);
  A.pistas.push({ id: o.id, p: o.p, w, tierra: tierra(o.t.surface), ref: o.t.ref || '' });
  for (let i = 1; i < o.p.length; i++) IP.pon(o.p[i - 1], o.p[i], w / 2);
}
// la pista 17L/35R viene en dos pedazos: se unen
for (let i = 0; i < A.pistas.length; i++) for (let j = 0; j < A.pistas.length; j++) {
  const a = A.pistas[i], b = A.pistas[j];
  if (i !== j && a.ref && a.ref === b.ref && nk(a.p[a.p.length - 1]) === nk(b.p[0])) { a.p = [...a.p, ...b.p.slice(1)]; A.pistas.splice(j, 1); if (j < i) i--; j--; }
}
for (const o of [...D.aero_taxiway, ...(D.aero_taxilane || [])]) {
  const [x, z] = centro(o.p), w = +o.t.width || (enSCEL(x, z) ? 23 : 9);
  A.rodajes.push({ p: simplifica(o.p, 0.5), w, tierra: tierra(o.t.surface) });
}
for (const o of D.aero_apron) if (cerrado(o.p)) A.losas.push({ p: simplifica(o.p, 0.6).slice(0, -1), tierra: tierra(o.t.surface) });
for (const o of D.aero_terminal) if (cerrado(o.p)) { const n = o.t.name || ''; A.terminales.push({ p: simplifica(o.p, 0.5).slice(0, -1), h: /Terminal 2/.test(n) ? 22 : /Terminal 1/.test(n) ? 17 : /Espigón/.test(n) ? 12 : /Conexión/.test(n) ? 10 : 6, n }); }
const aerodromos = [...D.aero_aerodrome.map((o) => centro(o.p)), ...A.pistas.map((p) => centro(p.p))];
for (const o of [...D.aero_hangar, ...D.edificio_hangar]) {
  if (!cerrado(o.p)) continue; const [x, z] = centro(o.p);
  if (o.t.aeroway !== 'hangar' && !aerodromos.some((a) => Math.hypot(a[0] - x, a[1] - z) < 900)) continue;
  if (A.hangares.some((h) => Math.hypot(h.c[0] - x, h.c[1] - z) < 8)) continue;
  A.hangares.push({ p: o.p.slice(0, -1), c: [x, z] });
}
for (const o of D.aero_jet_bridge) A.mangas.push(o.p);
const aTerm = (x, z) => { let m = 1e9; for (const t of A.terminales) for (let i = 0; i < t.p.length; i++) m = Math.min(m, aTramo(x, z, t.p[i], t.p[(i + 1) % t.p.length])[0]); return m; };
const enTerm = (x, z, m = 0) => A.terminales.some((t) => dentro(t.p, x, z)) || (m > 0 && aTerm(x, z) < m);
const pon = (x, z, g, tipo) => { // tipo: 0 pasillo único, 1 fuselaje ancho, 2 avioneta
  const r = [17, 29, 5.5][tipo];
  if (A.aviones.some((a) => Math.hypot(a[0] - x, a[1] - z) < r + [17, 29, 5.5][a[3]] - 1)) return false;
  if ([0, 0.75, -0.75].some((u) => enTerm(x + Math.cos(g) * r * u, z + Math.sin(g) * r * u))) return false;
  A.aviones.push([x, z, g, tipo, Math.floor(azar(x, z, 31) * 4)]); return true;
};
for (const o of D.aero_parking_position) {
  if (o.p.length < 2) continue;
  const a = o.p[0], b = o.p[o.p.length - 1], [x, z] = centro(o.p);
  if (!enSCEL(x, z) || azar(x, z, 32) > 0.66) continue;
  const [nariz, antes] = aTerm(...a) < aTerm(...b) ? [a, o.p[1]] : [b, o.p[o.p.length - 2]];
  const g = Math.atan2(nariz[1] - antes[1], nariz[0] - antes[0]);
  const ancho = aTerm(...nariz) < 80 && nariz[1] > 38700 && nariz[0] < 700 && azar(x, z, 33) < 0.55;
  for (const [tipo, l] of ancho ? [[1, 30], [0, 19]] : [[0, 19]]) if (pon(nariz[0] - Math.cos(g) * l, nariz[1] - Math.sin(g) * l, g, tipo)) break;
}
// avionetas: delante de los hangares de cada aeródromo chico
for (const h of A.hangares) {
  const [x, z] = h.c; if (enSCEL(x, z) || azar(x, z, 34) > 0.55) continue;
  let m = null; for (const q of IP.cerca(x, z, 400)) if (!m || q.d < m.d) m = q; if (!m) continue;
  let r = 0; for (const [a, b] of h.p) r = Math.max(r, Math.hypot(a - x, b - z));
  const g = Math.atan2(m.pz - z, m.px - x), px = x + Math.cos(g) * (r + 7), pz = z + Math.sin(g) * (r + 7);
  if (IP.d(px, pz, 30) < 12 || A.hangares.some((k) => dentro(k.p, px, pz)) || O.calzada(px, pz, 4) || A.aviones.filter((a) => Math.hypot(a[0] - px, a[1] - pz) < 500).length > 7) continue;
  pon(px, pz, g, 2);
}
for (const p of A.pistas) { // aeródromos con pista y sin hangar mapeado: dos avionetas a un lado (supuesto)
  const [x, z] = centro(p.p), L = largo(p.p); if (enSCEL(x, z) || L < 380 || A.aviones.some((a) => Math.hypot(a[0] - x, a[1] - z) < 900)) continue;
  for (const [s, k] of [[0.42, 0], [0.47, 1]]) { const [qx, qz, tx, tz] = en(p.p, L * s); if (!O.calzada(qx - tz * (p.w / 2 + 14), qz + tx * (p.w / 2 + 14), 4) && !O.casa(qx - tz * (p.w / 2 + 14), qz + tx * (p.w / 2 + 14), 5)) pon(qx - tz * (p.w / 2 + 14), qz + tx * (p.w / 2 + 14), Math.atan2(-tx, tz), 2); }
}
const vistosH = [];
for (const o of D.aero_helipad) {
  const [x, z] = centro(o.p);
  if (o.t.location === 'roof' || +o.t.layer > 0 || o.t.height || o.t.min_height || o.t.building || vistosH.some((h) => Math.hypot(h[0] - x, h[1] - z) < 15) || O.casa(x, z, 2)) continue;
  let r = 0; for (const [a, b] of o.p) r = Math.max(r, Math.hypot(a - x, b - z));
  vistosH.push([x, z]); A.helipuertos.push([x, z, Math.max(5, Math.min(14, r ? r * 0.8 : 8))]);
}
for (const o of D.aero_windsock) A.vientos.push(o.p[0]);
for (const o of D.aero_tower) A.torres.push([...o.p[0], 16]);
A.torres.push([590, 38150, 52]); // torre de control de Santiago: no viene en los datos (supuesto, entre las pistas, al norte del terminal)

const salida = {
  pistas: A.pistas.map((p) => [R(p.p), Math.round(p.w * 10), p.tierra, p.ref]),
  rodajes: A.rodajes.map((p) => [R(p.p), Math.round(p.w * 10), p.tierra]),
  losas: A.losas.map((p) => [R(p.p), p.tierra]),
  terminales: A.terminales.map((t) => [R(t.p), t.h, t.n]),
  hangares: A.hangares.map((h) => R(h.p)),
  mangas: A.mangas.map(R),
  aviones: A.aviones.map(([x, z, g, t, c]) => [Math.round(x * 10), Math.round(z * 10), Math.round(g * 1000), t, c]),
  helipuertos: A.helipuertos.map(([x, z, r]) => [Math.round(x * 10), Math.round(z * 10), Math.round(r * 10)]),
  vientos: A.vientos.map(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]),
  torres: A.torres.map(([x, z, h]) => [Math.round(x * 10), Math.round(z * 10), h]),
};
const zonasAero = new Set();
const marca = (p, m) => { const q = parte(p, 64); for (const [x, z] of q) for (const dx of [-m, m]) for (const dz of [-m, m]) zonasAero.add(clave(x + dx, z + dz)); };
for (const p of A.pistas) marca(p.p, p.w); for (const p of A.rodajes) marca(p.p, 30);
for (const p of [...A.losas, ...A.terminales, ...A.hangares]) { marca([...p.p, p.p[0]], 20); const [x, z] = centro(p.p); zonasAero.add(clave(x, z)); }
for (const [x, z] of [...A.helipuertos, ...A.vientos]) marca([[x, z]], 20);

// ---------- escribir ----------
const comprime = (o) => zlib.gzipSync(JSON.stringify(o), { level: 9 });
const dir = path.join(capa, 'data/rieles'), dirA = path.join(capa, 'data/aeropuerto');
for (const d of [dir, dirA]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }); }
let total = 0;
for (const [k, z] of zonas) { const b = comprime(z); total += b.length; fs.writeFileSync(path.join(dir, k + '.bin'), b); }
const r = comprime(rutas); total += r.length; fs.writeFileSync(path.join(dir, 'rutas.bin'), r);
fs.writeFileSync(path.join(dir, 'index.json'), JSON.stringify([...zonas.keys()].sort()));
const a = comprime(salida); total += a.length; fs.writeFileSync(path.join(dirA, 'aero.bin'), a);
const cajas = [];
for (const [x, z] of [...A.pistas.map((p) => centro(p.p)), ...A.losas.map((p) => centro(p.p)), ...A.helipuertos, ...A.vientos, ...A.hangares.map((h) => h.c)]) if (!cajas.some((c) => Math.hypot(c[0] - x, c[1] - z) < 1500)) cajas.push([Math.round(x), Math.round(z)]);
fs.writeFileSync(path.join(dirA, 'index.json'), JSON.stringify({ zonas: [...zonasAero].sort(), cerca: cajas }));
console.log({ zonas: zonas.size, vias: vias.length, andenes: andenes.length, letreros, cruces: cruces.filter((c) => !c.peaton).length, peatonales: cruces.filter((c) => c.peaton).length,
  cruzados: cruces.reduce((s, c) => s + c.ids.length, 0), postes, cierrosKm: +(mCierro / 1000).toFixed(1), haciaCalleKm: +(mCalle / 1000).toFixed(1), carros, rutas: rutas.length,
  pistas: A.pistas.length, aviones: A.aviones.length, anchos: A.aviones.filter((x) => x[3] === 1).length, avionetas: A.aviones.filter((x) => x[3] === 2).length, helipuertos: A.helipuertos.length, hangares: A.hangares.length,
  KB: Math.round(total / 1024), aeroKB: Math.round(a.length / 1024), rutasKB: Math.round(r.length / 1024) });
