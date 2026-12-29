// Lo que comparten el generador y la revisión: las calles del juego, lo que no se puede pisar y la lista de candidatos.
// Necesita las casas y cierros finales del juego:  node tools/huella/dorada.mjs . antes.json --datos <carpeta>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

export const ZONA = 4096;
const URBANO = [13117, 42594, 14322, 43814]; // el centro lo dibuja urban.js: ahí no se pone nada

export class Rejilla {
  constructor(g = 32) { this.g = g; this.c = new Map(); }
  pon(o, x0, z0, x1, z1) {
    const g = this.g;
    for (let i = Math.floor(x0 / g); i <= Math.floor(x1 / g); i++) for (let j = Math.floor(z0 / g); j <= Math.floor(z1 / g); j++) { const k = i * 100000 + j; let l = this.c.get(k); if (!l) this.c.set(k, (l = [])); l.push(o); }
  }
  en(x, z) { return this.c.get(Math.floor(x / this.g) * 100000 + Math.floor(z / this.g)) || []; }
}
// Segmentos con margen: en(x, z) trae todos los que pueden quedar a menos de `margen` metros.
class Segmentos extends Rejilla {
  seg(ax, az, bx, bz, extra = {}, margen = 8) {
    const l = Math.hypot(bx - ax, bz - az) || 1e-6, s = { ax, az, bx, bz, l, ux: (bx - ax) / l, uz: (bz - az) / l, ...extra }, m = margen + (s.hw || 0);
    this.pon(s, Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m);
    return s;
  }
  cerca(x, z, d) { for (const s of this.en(x, z)) if (aTramo(x, z, s) < d + (s.hw || 0)) return s; return null; }
}
export const aTramo = (x, z, s) => { const t = Math.max(0, Math.min(s.l, (x - s.ax) * s.ux + (z - s.az) * s.uz)); return Math.hypot(x - s.ax - s.ux * t, z - s.az - s.uz * t); };
export const azar = (x, z, k = 0) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 1, 974634777); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export const enPoligono = (P, x, z) => { let si = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) si = !si; return si; };
export const aBorde = (P, x, z) => { let m = Infinity; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const ax = P[j][0], az = P[j][1], dx = P[i][0] - ax, dz = P[i][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return m; };
export const oriente = (x, z) => x > 15500 && z < 47500 && x < 32000; // Providencia, Ñuñoa, La Reina, Las Condes, Vitacura (a ojo)

const gz = (f) => zlib.gunzipSync(fs.readFileSync(f));
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const porZona = (D, dir) => (fs.existsSync(path.join(D, dir)) ? fs.readdirSync(path.join(D, dir)).map((f) => /^(-?\d+)_(-?\d+)\.bin$/.exec(f)).filter(Boolean).map((m) => [path.join(D, dir, m[0]), +m[1], +m[2]]) : []);

export async function carga(repo, huella) {
  const D = path.join(repo, 'data');
  registerHooks({ resolve: (s, c, n) => (s === 'three' ? { url: pathToFileURL(path.join(repo, 'vendor/three.module.min.js')).href, shortCircuit: true } : n(s, c)) });
  const imp = (f) => import(pathToFileURL(path.join(repo, 'src', f)).href);
  const M = { equip: await imp('equipamiento.js'), canchas: await imp('canchas_datos.js'), monumentos: await imp('monumentos_datos.js'), plazas: await imp('plazas_datos.js'), estac: await imp('estacionamientos_datos.js'), ferias: await imp('ferias_datos.js'), cuadras: await imp('cuadras_datos.js'), defensas: await imp('defensas.js'), metro: await imp('metro_estaciones.js') };
  const C = { calles: new Segmentos(), pasos: new Segmentos(), rejas: new Segmentos(), ciclo: [], cicloR: new Segmentos(), rieles: new Segmentos(), puentes: new Segmentos(), ferias: new Segmentos(), pantallas: new Segmentos(), defensas: new Segmentos(), puntos: new Rejilla(), cajas: new Rejilla(), formas: new Rejilla(), semaforos: new Rejilla(), colegios: [], malls: [], publicos: [], recintos: [], estaciones: [], puentesL: [], vias: [] };

  // ---------- calles ----------
  const lineas = (archivo) => {
    const b = gz(archivo), hl = b.readUInt32LE(0), h = JSON.parse(b.subarray(4, 4 + hl)), out = [];
    let p = 4 + hl;
    const v = () => { let r = 0, s = 0; for (;;) { const q = b[p++]; r += (q & 127) * 2 ** s; s += 7; if (q < 128) return r; } }, zz = (n) => (n % 2 ? -(n + 1) / 2 : n / 2);
    for (const k of h.classes) for (let i = 0; i < k.count; i++) { const hw = v() / 20, n = v(); let x = 0, y = 0; const q = []; for (let j = 0; j < n; j++) { x += zz(v()); y += zz(v()); q.push([x * h.unit, y * h.unit]); } out.push({ clase: k.name, hw, q }); }
    return out;
  };
  for (const f of ['lines', 'streets_ter', 'streets_res']) for (const l of lineas(path.join(D, f + '.bin'))) {
    if (!['pav', 'ter', 'res', 'dirt'].includes(l.clase) || l.hw < 1.5) continue;
    const av = l.clase === 'pav' || l.clase === 'ter';
    for (let i = 0; i + 1 < l.q.length; i++) {
      const s = C.calles.seg(...l.q[i], ...l.q[i + 1], { hw: l.hw, av, clase: l.clase, cls: av ? 4 : 5, ow: 0, id: C.vias.length }, 36);
      C.vias.push(s);
    }
  }
  // clase y sentido, desde los datos de tránsito (mismas vías de OSM)
  const dirigidos = [];
  for (const [f, i, j] of porZona(D, 'vida_region')) {
    const b = gz(f); if (b[0] !== 86) continue;
    let o = 4;
    const u = () => { let v = 0, s = 1, c; do { c = b[o++]; v += (c & 127) * s; s *= 128; } while (c > 127); return v; }, z = () => { const v = u(); return v % 2 ? -(v + 1) / 2 : v / 2; };
    let px = i * ZONA * 10, pz = j * ZONA * 10;
    for (let n = u(); n > 0; n--) {
      const c = b[o++], lanes = b[o++], doble = c & 8, P = []; u(); if (doble) u();
      const m = u(); let x = px, y = pz; for (let k = 0; k < m; k++) { x += z(); y += z(); P.push([x / 10, y / 10]); if (!k) { px = x; pz = y; } }
      for (let k = u(); k > 0; k--) u(); if (doble) for (let k = u(); k > 0; k--) u();
      const fw = lanes & 15, bw = lanes >> 4;
      dirigidos.push({ P, cls: c & 7, ow: bw && fw ? 0 : fw ? 1 : -1 });
    }
  }
  const SEC = ['vida_vias.json', ...fs.readdirSync(path.join(D, 'vida')).map((f) => 'vida/' + f)];
  for (const f of SEC) {
    const d = JSON.parse(fs.readFileSync(path.join(D, f), 'utf8'));
    for (const t of d.tramos || []) {
      const [, , n, total, vel, , g] = t, P = [[g[0] / 10, g[1] / 10]];
      for (let k = 2, x = g[0], z = g[1]; k < g.length; k += 2) { x += g[k]; z += g[k + 1]; P.push([x / 10, z / 10]); }
      dirigidos.push({ P, cls: vel >= 12 ? 2 : vel >= 10.5 ? 3 : vel >= 9 ? 4 : 5, ow: n === total ? 1 : 0 });
    }
  }
  const dir = new Segmentos();
  for (const t of dirigidos) for (let i = 0; i + 1 < t.P.length; i++) dir.seg(...t.P[i], ...t.P[i + 1], { cls: t.cls, ow: t.ow }, 10);
  for (const s of C.vias) {
    let mejor = 6;
    for (const k of [0.5, 0.25, 0.75]) {
      const x = s.ax + (s.bx - s.ax) * k, z = s.az + (s.bz - s.az) * k;
      for (const q of dir.en(x, z)) { const cos = s.ux * q.ux + s.uz * q.uz, d = aTramo(x, z, q); if (Math.abs(cos) > 0.9 && d < mejor) { mejor = d; s.cls = q.cls; s.ow = q.ow * Math.sign(cos); } }
      if (mejor < 6) break;
    }
  }

  // ---------- vías interiores: pasillos y senderos (pasos que se respetan) y ciclovías ----------
  {
    const b = gz(path.join(D, 'interiores.bin')), n = b.readUInt32LE(4); let o = 8, X = 0, Y = 0;
    const u = () => { let r = 0, s = 0, q; do { q = b[o++]; r |= (q & 127) << s; s += 7; } while (q > 127); return r; }, z = () => { const v = u(); return (v >>> 1) ^ -(v & 1); };
    for (let i = 0; i < n; i++) {
      const k = u(), hw = u() / 20, q = u(), P = [];
      for (let j = 0; j < q; j++) { X += z(); Y += z(); P.push([X * 0.2, Y * 0.2]); }
      for (let j = 0; j + 1 < P.length; j++) {
        if (k === 3) C.cicloR.seg(...P[j], ...P[j + 1], { hw }); else C.pasos.seg(...P[j], ...P[j + 1], { hw, auto: k <= 2 });
      }
      if (k === 3) C.ciclo.push({ hw, P });
    }
  }
  // ---------- rejas de OSM, pantallas, rieles, puentes, ferias ----------
  for (const [f, i, j] of porZona(D, 'rejas')) {
    const v = new DataView(ab(gz(f)));
    for (let o = 0; o + 10 <= v.byteLength; o += 10) { const P = (k) => v.getUint16(o + k, true) / 8 - 2048; C.rejas.seg(i * ZONA + P(0), j * ZONA + P(2), i * ZONA + P(4), j * ZONA + P(6)); }
  }
  for (const l of M.defensas.leer(ab(gz(path.join(D, 'defensas.bin')))).values()) for (let k = 0; k < l.length; k += 5) C.defensas.seg(l[k], l[k + 1], l[k + 2], l[k + 3]);
  const auto = JSON.parse(gz(path.join(D, 'autopistas.bin')));
  for (const l of auto.p || []) for (let i = 0; i + 3 < l.p.length; i += 2) C.pantallas.seg(l.p[i], l.p[i + 1], l.p[i + 2], l.p[i + 3], {}, 10);
  for (const [f, i, j] of porZona(D, 'rieles')) {
    const d = JSON.parse(gz(f));
    for (const [, , dd] of d.v) for (let k = 0, x = 0, z = 0, a = null; k < dd.length; k += 2) { x += dd[k]; z += dd[k + 1]; const p = [i * ZONA + x / 10, j * ZONA + z / 10]; if (a) C.rieles.seg(...a, ...p, {}, 10); a = p; }
  }
  const infra = JSON.parse(fs.readFileSync(path.join(D, 'infra.json'), 'utf8'));
  for (const [w, flat] of infra.bridges) {
    const b = { foot: w < 0, hw: Math.abs(w) / 20, P: [] };
    for (let i = 0; i < flat.length; i += 2) b.P.push([flat[i] / 10, flat[i + 1] / 10]);
    for (let i = 0; i + 1 < b.P.length; i++) C.puentes.seg(...b.P[i], ...b.P[i + 1], { hw: b.hw });
    C.puentesL.push(b);
  }
  for (const [f] of porZona(D, 'ferias')) for (const fe of M.ferias.leer(ab(gz(f)))) for (let k = 0; k + 3 < fe.p.length; k += 2) C.ferias.seg(fe.p[k], fe.p[k + 1], fe.p[k + 2], fe.p[k + 3], {}, 10);

  // ---------- puntos donde se deja pasar o hay un palo: [x, z, radio, tipo] ----------
  const punto = (x, z, r, t) => C.puntos.pon([x, z, r, t], x - r - 2, z - r - 2, x + r + 2, z + r + 2);
  {
    const b = fs.readFileSync(path.join(D, 'cruces.bin'));
    for (let o = 0; o + 12 <= b.length; o += 12) punto(b.readInt32LE(o) / 10, b.readInt32LE(o + 4) / 10, 3.2, 'cruce');
    const p = gz(path.join(D, 'portones.bin'));
    for (let o = 8; o + 13 <= p.length; o += 13) punto(p.readUInt32LE(o) / 16, p.readUInt32LE(o + 4) / 16, 3, 'porton');
    const br = gz(path.join(D, 'barreras.bin'));
    for (let o = 8; o + 13 <= br.length; o += 13) punto(br.readUInt32LE(o) / 16, br.readUInt32LE(o + 4) / 16, 4, 'porton');
    const e = gz(path.join(D, 'entradas.bin')), n = e.readUInt32LE(4); let q = 8 + n * 8;
    for (let k = 0; k < n; k++) {
      const h = 8 + k * 8, i = e.readUInt16LE(h), j = e.readUInt16LE(h + 2);
      for (const [c, marcas] of [[e.readUInt16LE(h + 4), 1], [e.readUInt16LE(h + 6), 0]]) {
        for (let m = 0, x = 0, z = 0; m < c; m++) { x = (x + e.readUInt16LE(q + m * 2)) % 65536; z = (z + e.readUInt16LE(q + c * 2 + m * 2)) % 65536; punto(i * ZONA + x / 8 - 64, j * ZONA + z / 8 - 64, e[q + c * 5 + m] / 10 + 1, 'porton'); }
        q += c * (marcas ? 7 : 6);
      }
    }
  }
  for (const [f, i, j] of porZona(D, 'objetos_calle')) {
    const b = gz(f);
    for (let k = 0, n = b.readUInt32LE(4), o = 8; k < n; k++, o += 8) {
      const x = i * ZONA + b.readUInt16LE(o) / 10, z = j * ZONA + b.readUInt16LE(o + 2) / 10, t = b[o + 4];
      if (t === 0 || t === 1) C.semaforos.pon([x, z], x - 30, z - 30, x + 30, z + 30);
      punto(x, z, t === 5 ? 1 : 0.45, 'palo');
    }
  }
  // ---------- superficies ocupadas ----------
  const caja = (cx, cz, ux, uz, hl, ha, que) => { const r = Math.hypot(hl, ha) + 3; C.cajas.pon({ cx, cz, ux, uz, hl, ha, que }, cx - r, cz - r, cx + r, cz + r); };
  const forma = (P, que, o) => { const xs = P.map((p) => p[0]), zs = P.map((p) => p[1]); C.formas.pon({ P, que, o }, Math.min(...xs) - 3, Math.min(...zs) - 3, Math.max(...xs) + 3, Math.max(...zs) + 3); };
  for (const [x, z, L, W, a] of JSON.parse(fs.readFileSync(path.join(D, 'skyline.json')))) caja(x, z, Math.cos(a / 1000), Math.sin(a / 1000), L / 2, W / 2, 'casa');
  { // villas por tipología: los mismos edificios que dibuja el juego (src/conjuntos.js)
    const real = globalThis.fetch;
    globalThis.location = { search: '', href: 'http://localhost/' };
    globalThis.fetch = async (u) => { const f = path.join(D, String(u).split('?')[0].split('/data/')[1]); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 }); };
    const { Conjuntos } = await imp('conjuntos.js');
    const villas = await Conjuntos.carga({ hf: { height: () => 0 }, env: {} });
    for (const m of villas.indice) await villas.baja(m.id);
    globalThis.fetch = real;
    for (const e of villas.ed) caja(e.x, e.z, e.ux, e.uz, e.largo / 2, e.ancho / 2, 'casa');
  }
  for (const [f, i, j] of porZona(D, 'equip')) for (const o of M.equip.leerZona(JSON.parse(gz(f)), i, j).obj) {
    forma(o.P, 'equipamiento', o);
    for (const s of o.reja || []) C.rejas.seg(...s);
    if (o.main && o.cls === 0) C.colegios.push(o);
    if (o.main && o.cls === 5 && o.tp === 1) C.malls.push(o);
    if (!o.reja && (o.cls === 4 || o.cls === 6 || o.cls === 7)) C.publicos.push(o);
  }
  for (const [f, i, j] of porZona(D, 'canchas')) for (const o of M.canchas.leer(ab(gz(f)), i, j)) C.formas.pon({ que: 'cancha', cancha: o }, o.x - 80, o.z - 80, o.x + 80, o.z + 80);
  for (const [f, i, j] of porZona(D, 'monumentos')) for (const o of M.monumentos.leer(ab(gz(f)), i, j)) {
    let [hx, hz] = M.monumentos.huella(o);
    if (o.p) for (let k = 0; k < o.p.length; k += 2) { hx = Math.max(hx, Math.abs(o.p[k])); hz = Math.max(hz, Math.abs(o.p[k + 1])); }
    caja(o.x, o.z, Math.cos(o.a), -Math.sin(o.a), hx, hz, 'monumento');
  }
  for (const [f, i, j] of porZona(D, 'plazas')) for (const o of M.plazas.leer(ab(gz(f)), i, j)) { const P = []; for (let k = 0; k < o.p.length; k += 2) P.push([o.p[k], o.p[k + 1]]); forma(P, 'plaza', o); }
  for (const [f, i, j] of porZona(D, 'estacionamientos')) {
    const { filas, cosas } = M.estac.leer(ab(gz(f)), i, j);
    for (const q of filas) { const W = M.estac.ANCHO[q.k], L = M.estac.LARGO[q.k], rx = -q.az, rz = q.ax, u = ((q.n - 1) * W) / 2; caja(q.x + rx * u, q.z + rz * u, rx, rz, (q.n * W) / 2, L / 2, 'puesto'); }
    for (const s of cosas.rejas || []) C.rejas.seg(...s);
  }
  for (const [f, i, j] of porZona(D, 'servicentros')) {
    const d = JSON.parse(gz(f));
    for (const o of d.b) for (const T of [...(o.T || []), o.p].filter(Boolean)) { const P = []; for (let k = 0; k < T.length; k += 2) P.push([i * ZONA + T[k] / 10, j * ZONA + T[k + 1] / 10]); if (P.length > 2) forma(P, 'bencinera', o); }
  }
  // ---------- recintos que van cercados ----------
  const lee = (f) => JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, f))));
  const E = lee('tools/estacionamientos/osm.json.gz'), K = lee('tools/campo/osm.json.gz');
  const cerrado = (o) => o.p.length > 3 && o.p[0][0] === o.p[o.p.length - 1][0] && o.p[0][1] === o.p[o.p.length - 1][1];
  for (const [clase, lista] of [['automotora', E.automotora], ['bodega', E.warehouse], ['chatarra', E.scrap_yard], ['obra', K.obra], ['estacionamiento', E.parking]]) for (const o of lista) {
    if (!cerrado(o) || (o.t.building && clase !== 'bodega')) continue;
    const t = o.t;
    if (clase === 'estacionamiento' && (/underground|multi|rooftop|lane|street|sheds|carports|garage/.test(t.parking || '') || t.covered || /yes|permissive|public/.test(t.access || ''))) continue;
    const P = o.p.slice(0, -1); let a = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) a += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    if (Math.abs(a) / 2 < (clase === 'estacionamiento' ? 400 : 150)) continue;
    C.recintos.push({ clase, P, giro: Math.sign(a) });
    if (clase === 'bodega' && t.building) forma(P, 'casa', o);
  }
  // ---------- estaciones de Metro a la vista ----------
  for (const [, flat, pil, bases] of JSON.parse(fs.readFileSync(path.join(D, 'paisaje.json'), 'utf8')).vias) {
    const P = []; for (let i = 0; i < flat.length; i += 2) P.push([flat[i] / 10, flat[i + 1] / 10]);
    const [mx, mz] = P[P.length >> 1], nombre = mx < 8000 ? 'l5p' : mx > 18500 && mz > 53000 ? 'l4' : 'l5';
    // pilares y cuerpos de estación del viaducto: [distancia a lo largo, corrimiento al costado]
    const en = (s) => { for (let i = 1, a = 0; ; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (s <= a + l || i === P.length - 1) { const k = (s - a) / (l || 1), tx = (P[i][0] - P[i - 1][0]) / (l || 1), tz = (P[i][1] - P[i - 1][1]) / (l || 1); return [P[i - 1][0] + tx * l * k, P[i - 1][1] + tz * l * k, tx, tz]; } a += l; } };
    for (let k = 0; pil && k < pil.length; k += 2) { const [x, z, tx, tz] = en(Math.abs(pil[k] / 10)), off = pil[k + 1] / 10; punto(x - tz * off, z + tx * off, 2.2, 'palo'); }
    for (let k = 0; bases && k < bases.length; k += 2) for (let s = bases[k] / 10; s <= bases[k + 1] / 10; s += 3) { const [x, z] = en(s); punto(x, z, 4.5, 'palo'); }
    for (const e of M.metro.estacionesDe(nombre)) for (let i = 1, s = 0; i < P.length; i++) {
      const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      if (e.c <= s + l) { const k = (e.c - s) / l; C.estaciones.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * k, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * k]); break; }
      s += l;
    }
  }
  C.excluye = [URBANO, ...M.cuadras.CUADRAS.map((c) => { const [ox, oz] = c.o, L = 260; return [ox - L, oz - L, ox + L, oz + L]; })];
  C.M = M; C.huella = huella; C.D = D;
  return C;
}

// Casas, cierros y veredas de una zona y sus bordes (se cargan por zona: enteros son millones).
export function zona(C, i, j) {
  const casas = new Rejilla(16), cierros = new Segmentos(16), veredas = new Rejilla(16), arboles = [], M = 60;
  const x0 = i * ZONA - M, z0 = j * ZONA - M, x1 = (i + 1) * ZONA + M, z1 = (j + 1) * ZONA + M, dentro = (x, z) => x > x0 && x < x1 && z > z0 && z < z1;
  for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) {
    const lee = (q) => { const f = path.join(C.huella, `${a}_${b}.${q}.f64`); if (!fs.existsSync(f)) return new Float64Array(0); const d = fs.readFileSync(f); return new Float64Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.length)); };
    const c = lee('casas');
    for (let k = 0; k < c.length; k += 5) {
      if (!dentro(c[k], c[k + 1])) continue;
      const q = -c[k + 3], L = Math.floor(q / 1000) * 0.1, A = (q - Math.floor(q / 1000) * 1000) * 0.1; if (L <= 0) continue;
      const rot = c[k + 2] % (2 * Math.PI), r = Math.hypot(L, A) / 2 + 2;
      casas.pon({ cx: c[k], cz: c[k + 1], ux: Math.cos(rot), uz: -Math.sin(rot), hl: L / 2, ha: A / 2 }, c[k] - r, c[k + 1] - r, c[k] + r, c[k + 1] + r);
    }
    const s = lee('cierros');
    for (let k = 0; k < s.length; k += 5) {
      if (!dentro(s[k], s[k + 1]) || Math.abs(s[k + 2]) > 16 * Math.PI) continue; // los paños de portón ya dejan pasar
      const co = (Math.cos(s[k + 2]) * s[k + 3]) / 2, si = (Math.sin(s[k + 2]) * s[k + 3]) / 2;
      cierros.seg(s[k] - co, s[k + 1] + si, s[k] + co, s[k + 1] - si, {}, 4);
    }
    const t = lee('arboles');
    if (a === i && b === j) for (let k = 0; k < t.length; k += 5) arboles.push(t[k], t[k + 1]);
    const f = path.join(C.D, 'veredas', `${a}_${b}.bin`);
    if (!fs.existsSync(f)) continue;
    const v = gz(f); let p = 4;
    for (let r = 0, n = v.readUInt32LE(0); r < n; r++) {
      const m = v.readUInt16LE(p); p += 2; let antes = null;
      for (let e = 0; e < m; e++, p += 14) {
        const x = v.readUInt32LE(p) / 100, z = v.readUInt32LE(p + 4) / 100, an = (v.readUInt16LE(p + 8) / 65536) * 2 * Math.PI;
        const q = [x, z, Math.cos(an), Math.sin(an), v[p + 10] / 10, v[p + 11] / 10, v[p + 12] / 10];
        if (antes && dentro(x, z)) {
          const u = [antes, q], xs = [], zs = [];
          for (const c of u) { const w = c[4] + c[5] + c[6]; xs.push(c[0], c[0] + c[2] * w); zs.push(c[1], c[1] + c[3] * w); }
          veredas.pon(u, Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs));
        }
        antes = q;
      }
    }
  }
  return { casas, cierros, veredas, arboles };
}
// Como Veredas.en: { s: metros desde la calzada, total, franja } o null.
export function enVereda(Z, x, z) {
  for (const [a, b] of Z.veredas.en(x, z)) {
    const ex = b[0] - a[0], ez = b[1] - a[1], l2 = ex * ex + ez * ez || 1e-6, t = ((x - a[0]) * ex + (z - a[1]) * ez) / l2;
    if (t < -0.02 || t > 1.02) continue;
    const nx = a[2] + (b[2] - a[2]) * t, nz = a[3] + (b[3] - a[3]) * t, s = (x - a[0] - ex * t) * nx + (z - a[1] - ez * t) * nz;
    const franja = a[4] + (b[4] - a[4]) * t, total = franja + a[5] + (b[5] - a[5]) * t + a[6] + (b[6] - a[6]) * t;
    if (s >= 0 && s <= total) return { s, total, franja };
  }
  return null;
}

export const enCaja = (r, x, z, m) => { const dx = x - r.cx, dz = z - r.cz; return Math.abs(dx * r.ux + dz * r.uz) < r.hl + m && Math.abs(dz * r.ux - dx * r.uz) < r.ha + m; };
export const casaEn = (C, Z, x, z, m = 0) => Z.casas.en(x, z).some((r) => enCaja(r, x, z, m)) || C.cajas.en(x, z).some((r) => r.que === 'casa' && enCaja(r, x, z, m));
// ¿Qué impide poner algo en (x, z)? Devuelve el nombre o null. o.puerta: m a pasos y portones; o.reja: m a rejas de OSM.
export function estorba(C, Z, x, z, o = {}) {
  const { calzada = 0.12, reja = 2, cierro = 0.3, casa = 0.2, pasos = true } = o;
  for (const r of C.excluye) if (x > r[0] && x < r[2] && z > r[1] && z < r[3]) return 'centro';
  for (const s of C.calles.en(x, z)) if (aTramo(x, z, s) < s.hw + calzada) return 'calzada';
  if (pasos) {
    for (const s of C.pasos.en(x, z)) if (aTramo(x, z, s) < s.hw + (s.auto ? 0.4 : 0.3)) return 'paso';
    for (const p of C.puntos.en(x, z)) if (p[3] !== 'palo' && Math.hypot(x - p[0], z - p[1]) < p[2]) return p[3];
  }
  for (const p of C.puntos.en(x, z)) if (p[3] === 'palo' && Math.hypot(x - p[0], z - p[1]) < p[2]) return 'palo';
  if (casaEn(C, Z, x, z, casa)) return 'casa';
  for (const r of C.cajas.en(x, z)) if (r.que !== 'casa' && enCaja(r, x, z, 0.3)) return r.que;
  for (const f of C.formas.en(x, z)) {
    if (f.cancha) { if (C.M.canchas.dentro(f.cancha, x, z, 0.4)) return 'cancha'; continue; }
    if (enPoligono(f.P, x, z)) { if (f.que !== 'plaza' || aBorde(f.P, x, z) > 0.6) return f.que; } else if (f.que !== 'plaza' && aBorde(f.P, x, z) < 0.3) return f.que;
  }
  if (C.rieles.cerca(x, z, 4)) return 'via';
  if (C.defensas.cerca(x, z, 1.2)) return 'defensa'; // ya hay guardavía o barrera de hormigón
  if (C.puentes.cerca(x, z, 2)) return 'puente'; // el tablero y sus accesos ya traen baranda
  if (C.ferias.cerca(x, z, 7)) return 'feria';
  if (reja && C.rejas.cerca(x, z, reja)) return 'reja';
  if (cierro && Z.cierros.cerca(x, z, cierro)) return 'cierro';
  return null;
}
// La avenida más cercana a (x, z), paralela a (ux, uz): { s, px, pz, t } o null.
export function avenida(C, x, z, ux, uz, max = 8, todas = false) {
  let m = null, md = max;
  for (const s of C.calles.en(x, z)) {
    if ((!s.av && !todas) || Math.abs(s.ux * ux + s.uz * uz) < 0.85) continue;
    const t = Math.max(0, Math.min(s.l, (x - s.ax) * s.ux + (z - s.az) * s.uz)), px = s.ax + s.ux * t, pz = s.az + s.uz * t, d = Math.hypot(x - px, z - pz);
    if (d < md) { md = d; m = { s, px, pz, d }; }
  }
  return m;
}
// Cruces de avenida con semáforo cuya posición cae en la zona: { x, z, ux, uz (la avenida), hw, cruza (semiancho), cls, s }.
export function esquinas(C, i, j) {
  const out = [], vistos = new Rejilla(32);
  for (const s of C.vias) {
    if (!s.av || Math.floor(s.ax / ZONA) !== i || Math.floor(s.az / ZONA) !== j) continue;
    const cerca = new Set();
    for (let u = 0; u <= s.l + 24; u += 24) { const w = Math.min(u, s.l); for (const q of C.calles.en(s.ax + s.ux * w, s.az + s.uz * w)) cerca.add(q); }
    for (const q of cerca) {
      const cos = Math.abs(s.ux * q.ux + s.uz * q.uz); if (cos > 0.6) continue;
      const den = s.ux * q.uz - s.uz * q.ux, dx = q.ax - s.ax, dz = q.az - s.az, a = (dx * q.uz - dz * q.ux) / den, b = (dx * s.uz - dz * s.ux) / den;
      if (a < -1 || a > s.l + 1 || b < -1 || b > q.l + 1) continue;
      const x = s.ax + s.ux * a, z = s.az + s.uz * a, cruza = q.hw / Math.sqrt(1 - cos * cos);
      if (!C.semaforos.en(x, z).some((p) => Math.hypot(p[0] - x, p[1] - z) < s.hw + cruza + 14)) continue;
      if (vistos.en(x, z).some((o) => Math.hypot(o.x - x, o.z - z) < 14)) continue;
      const e = { x, z, ux: s.ux, uz: s.uz, hw: s.hw, cruza: Math.min(cruza, 16), cls: s.cls, s };
      out.push(e); vistos.pon(e, x - 14, z - 14, x + 14, z + 14);
    }
  }
  return out;
}
// Calzada de enfrente de una avenida de un sentido (el bandejón queda a la izquierda de quien va): { gap, nx, nz } o null.
export function bandejon(C, s, x, z) {
  if (!s.ow) return null;
  const tx = s.ux * s.ow, tz = s.uz * s.ow, nx = tz, nz = -tx;
  for (let d = s.hw + 0.4; d < s.hw + 34; d += 0.5) {
    const px = x + nx * d, pz = z + nz * d;
    let hay = null;
    for (const q of C.calles.en(px, pz)) if (q !== s && aTramo(px, pz, q) < q.hw) { hay = q; break; }
    if (!hay) continue;
    const cos = (hay.ux * tx + hay.uz * tz);
    if (!hay.av || Math.abs(cos) < 0.9 || (hay.ow && cos * hay.ow > 0)) return null;
    const gap = aTramo(x, z, hay) - s.hw - hay.hw;
    return gap > 0.6 && gap < 30 ? { gap, nx, nz, tx, tz, otra: hay, canon: tx > 1e-6 || (Math.abs(tx) <= 1e-6 && tz > 0) } : null;
  }
  return null;
}
// Muestras cada `paso` metros de las avenidas que empiezan en la zona.
export function* muestras(C, i, j, paso = 2) {
  for (const s of C.vias) {
    if (!s.av || Math.floor(s.ax / ZONA) !== i || Math.floor(s.az / ZONA) !== j) continue;
    const n = Math.max(1, Math.round(s.l / paso)), d = s.l / n;
    for (let k = 0; k < n; k++) yield { s, k, d, x: s.ax + s.ux * (k + 0.5) * d, z: s.az + s.uz * (k + 0.5) * d };
  }
}
// El frente de un contorno que da a una calle: puntos cada 1,5 m del borde, con la calle a menos de `lejos` m hacia afuera.
export function frentes(C, P, giro, lejos = 16, paso = 1.5) {
  const out = [];
  for (let i = 0; i < P.length; i++) {
    const [ax, az] = P[i], [bx, bz] = P[(i + 1) % P.length], L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
    const ux = (bx - ax) / L, uz = (bz - az) / L, nx = uz * giro, nz = -ux * giro, n = Math.max(1, Math.round(L / paso));
    for (let k = 0; k < n; k++) {
      const x = ax + ux * (L * (k + 0.5)) / n, z = az + uz * (L * (k + 0.5)) / n;
      let calle = null;
      for (let d = 1; d <= lejos && !calle; d += 1.5) for (const q of C.calles.en(x + nx * d, z + nz * d)) if (Math.abs(q.ux * ux + q.uz * uz) > 0.7 && aTramo(x + nx * d, z + nz * d, q) < q.hw) { calle = q; break; }
      if (calle) out.push({ x, z, ux, uz, nx, nz, l: L / n, lado: i, calle });
    }
  }
  return out;
}
