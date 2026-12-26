// Arma una tesela fuera del hilo principal (obrero.js) o en Node (pruebas). Usa la clase Urban del juego tal cual, sin copiarla:
// así la tesela hereda cualquier cambio de urban.js. Aquí solo se decide qué edificios se dibujan y se corta el suelo a 32 m.
import { CAPAS } from './decodifica.js';
import { PAREDES } from '../pueblos.js';
import { tonoVisto, tonoNeutro } from '../muro_color.js';
export const LADO = 512, CELDA = 32, RALEA = 700; // RALEA: m de la orilla en que los volúmenes lejanos van de todos a ninguno

// urban.js importa 'three' por nombre y shaders.js (solo textos GLSL, que aquí no se usan). Un Worker no tiene importmap: se
// reescriben esas dos líneas. Si urban.js empieza a importar otra cosa, falla con un mensaje claro en vez de a medias.
export function fuenteUrban(texto, urlThree) {
  const t = texto.replace(/from 'three'/g, `from '${urlThree}'`).replace(/import \{[^}]*\} from '\.\/shaders\.js';/, "const ATMOS_GLSL = '', COMMON_VERT = '';");
  const m = t.match(/^import .*from '\.\.?\/.*$/m); if (m) throw new Error('teselas: urban.js importa algo que el Worker no conoce: ' + m[0]);
  return t;
}

// --- relieve: recorte del DEM con la misma cuenta que heightfield.js (base), para no mandar el DEM entero
export function recorte(L, x0, z0, x1, z1) { // L: Layer de heightfield.js
  const a = Math.max(0, Math.min(L.w - 2, Math.floor((x0 - L.ox) / L.tx - 0.5))), b = Math.max(0, Math.min(L.h - 2, Math.floor((z0 - L.oz) / L.tz - 0.5)));
  const c = Math.max(a + 1, Math.min(L.w - 1, Math.ceil((x1 - L.ox) / L.tx) + 1)), d = Math.max(b + 1, Math.min(L.h - 1, Math.ceil((z1 - L.oz) / L.tz) + 1)), n = c - a + 1, q = new Uint16Array(n * (d - b + 1));
  for (let j = b; j <= d; j++) q.set(L.q.subarray(j * L.w + a, j * L.w + c + 1), (j - b) * n);
  return { q, n, i0: a, j0: b, w: L.w, h: L.h, step: L.step, ox: L.ox, oz: L.oz, tx: L.tx, tz: L.tz, sx: L.sx, sz: L.sz };
}
export function relieve(core, ctx, banda) {
  const bil = (L, x, z) => {
    let fx = (x - L.ox) / L.tx - 0.5, fz = (z - L.oz) / L.tz - 0.5;
    fx = fx < 0 ? 0 : fx > L.w - 1 ? L.w - 1 : fx; fz = fz < 0 ? 0 : fz > L.h - 1 ? L.h - 1 : fz;
    const i = Math.min(L.w - 2, Math.floor(fx)), j = Math.min(L.h - 2, Math.floor(fz)), u = fx - i, v = fz - j, k = (j - L.j0) * L.n + i - L.i0, q = L.q;
    return ((q[k] * (1 - u) + q[k + 1] * u) * (1 - v) + (q[k + L.n] * (1 - u) + q[k + L.n + 1] * u) * v) * L.step;
  };
  return { base(x, z) {
    const t = Math.min(1, Math.max(0, Math.min(x, core.sx - x, z, core.sz - z) / banda)), w = t * t * (3 - 2 * t);
    if (w >= 1) return bil(core, x, z); const c = bil(ctx, x, z); return w <= 0 ? c : c + (bil(core, x, z) - c) * w;
  } };
}

// --- de UBT a polígonos
export function poligonos(e) { const P = []; let r = 0, v = 0; for (const n of e.anillos) { const p = []; for (let i = 0; i < n; i++, r++) { const q = []; for (let k = v, f = v + e.verts[r]; k < f; k++) q.push(e.x[k], e.z[k]); v += e.verts[r]; p.push(q); } P.push(p); } return P; }
const listas = (X, Z, N) => { let o = 0; return Array.from(N, (n) => { const r = []; for (let k = 0; k < n; k++, o++) r.push(X[o], Z[o]); return r; }); };
export function centroide(r, U) { // del anillo exterior, en metros locales
  let a = 0, x = 0, z = 0; const n = r.length; for (let i = 0, j = n - 2; i < n; j = i, i += 2) { const c = r[j] * r[i + 1] - r[i] * r[j + 1]; a += c; x += (r[j] + r[i]) * c; z += (r[j + 1] + r[i + 1]) * c; }
  return a ? [x / (3 * a * U), z / (3 * a * U)] : [r[0] / U, r[1] / U];
}
const contiene = (P, x, z) => { let c = false; for (const r of P) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < r[i] + ((z - r[i + 1]) / (r[j + 1] - r[i + 1])) * (r[j] - r[i])) c = !c; return c; };
// Tipología de urban.js (1 a 8, `formato` 2 de centro.json). Es la regla de tipologia() en tools/build_centro.py para un edificio sin más datos que uso, nombre y altura.
export function tipo(estilo, alto, x, z) {
  if (estilo === 3) return 1; if (estilo === 2) return 2; if (estilo === 1) return 8; if (alto < 16) return 2;
  return alto < 28 && ((Math.imul(x | 0, 73856093) ^ Math.imul(z | 0, 19349663)) >>> 0) % 100 < 30 ? 6 : 7;
}
// Tono del muro, el mismo de cerca y de lejos: el visto en una foto o, en las casas sin dato (sin uso especial, hasta 10 m de alto y 450 m²), uno
// neutro según la semilla del edificio. −1: sigue con la gama de su tipología. VISTO es el tono como se ve en la calle, en el hex que espera
// urban.js, que lo apaga para compensar la luz del juego; LEJOS es ese mismo muro ya apagado, para el bloque lejano.
const m2 = (r) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += r[j] * r[i + 1] - r[i] * r[j + 1]; return Math.abs(a) / 2; };
export const muro = (e, P, r) => { const t = tonoVisto(r.x, r.z); return t >= 0 ? t : !e.estilo[r.i] && r.alto <= 10 && m2(P[r.i][0]) * e.unidad ** 2 <= 450 ? tonoNeutro((e.semilla[r.i] + 0.5) / 256) : -1; };
const VISTO = PAREDES.map((p) => p.map((v) => Math.round(255 * Math.min(1, v / 0.82) ** (1 / 2.2)).toString(16).padStart(2, '0')).join(''));
const LEJOS = PAREDES.map((p) => { const q = p.map((v) => v / 0.82), g = 0.3 * q[0] + 0.55 * q[1] + 0.15 * q[2]; return q.map((v) => { const c = g + (v - g) * 0.62; return 0.38 * c + 0.16 * c ** 3; }); });
// Qué se hace con cada edificio: 2 se dibuja · 1 no se dibuja pero choca (su torre o hito ya lo dibuja city.js) · 0 no se toca (lo dibuja el
// juego de hoy: altura supuesta, centro o relevado a mano). ctx, en metros del mundo: rects, centro [x,z…], torres [x,z,L,W,a,pisos], hitos [x,z], relevados [x,z].
export function reparte(e, P, ctx) {
  const U = 1 / e.unidad, R = P.map((p, i) => {
    const conf = e.fuente[i] >> 4, [lx, lz] = centroide(p[0], U), x = lx + e.x0, z = lz + e.z0, alto = e.alto[i] / 10, d = { i, x, z, alto, conf, que: conf ? 2 : 0 };
    if (ctx.rects.some((r) => x > r[0] && z > r[1] && x < r[2] && z < r[3])) return { ...d, que: 0, por: 'centro' };
    for (let k = 0; k < ctx.centro.length; k += 2) if (Math.hypot(ctx.centro[k] - x, ctx.centro[k + 1] - z) < 1.5) return { ...d, que: 0, por: 'centro' };
    const en = (qx, qz) => contiene(p, (qx - e.x0) * U, (qz - e.z0) * U);
    if (ctx.relevados.some(([qx, qz]) => Math.hypot(qx - x, qz - z) < 60 && (en(qx, qz) || Math.hypot(qx - x, qz - z) < 12))) return { ...d, que: 0, por: 'relevado' };
    if (ctx.hitos.some(([qx, qz]) => Math.hypot(qx - x, qz - z) < 45 || en(qx, qz))) return { ...d, que: conf ? 1 : 0, por: 'hito' };
    for (const [tx, tz, L, W, a, pisos] of ctx.torres) {
      const dx = x - tx, dz = z - tz; if (Math.hypot(dx, dz) > Math.max(L, W) + 120) continue;
      const co = Math.cos(a / 1000), si = Math.sin(a / 1000); // city.js gira la caja -a/1000
      if (!(Math.abs(dx * co + dz * si) < L / 2 && Math.abs(-dx * si + dz * co) < W / 2) && !en(tx, tz)) continue;
      const h = pisos * 3.1; return conf && alto > h + 3 ? { ...d, por: 'sube torre' } : { ...d, que: 1, alto: h, por: 'torre' };
    }
    return d;
  });
  return R;
}

// --- suelo: cortado por la retícula de 32 m (sin perder área) y fuera de los rectángulos de otras zonas
const corta = (p, k, c, s) => { const o = []; for (let i = 0; i < p.length; i++) { const A = p[i], B = p[(i + 1) % p.length], a = (A[k] - c) * s, b = (B[k] - c) * s; if (a >= 0) o.push(A); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); o.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } } return o; };
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return Math.abs(a) / 2; };
// Franjas entre las cotas z de los vértices, par-impar: exacta para cualquier conjunto de anillos que no se crucen.
function franjas(A, f) {
  const Z = [...new Set(A.flat().map((q) => q[1]))].sort((a, b) => a - b);
  for (let k = 0; k + 1 < Z.length; k++) {
    const a = Z[k], b = Z[k + 1], m = (a + b) / 2, L = []; if (b - a < 1e-7) continue;
    for (const r of A) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const P = r[j], Q = r[i]; if (P[1] > m === Q[1] > m) continue; const x = (z) => P[0] + ((z - P[1]) / (Q[1] - P[1])) * (Q[0] - P[0]); L.push([x(m), x(a), x(b)]); }
    L.sort((p, q) => p[0] - q[0]); for (let i = 0; i + 1 < L.length; i += 2) { const p = [[L[i][1], a], [L[i + 1][1], a], [L[i + 1][2], b], [L[i][2], b]]; f([p[0], p[1], p[2]]); f([p[0], p[2], p[3]]); }
  }
}
// ¿Más del 6 % de la tesela sube sobre 12 % de pendiente, medida en 128 m? (en ese largo no pesan los techos que trae el DEM)
export function empinada(hf, x0, z0) { let n = 0; for (let j = 0; j < 16; j++) for (let i = 0; i < 16; i++) { const x = x0 + i * 32 + 16, z = z0 + j * 32 + 16; if (Math.hypot(hf.base(x + 64, z) - hf.base(x - 64, z), hf.base(x, z + 64) - hf.base(x, z - 64)) / 128 > 0.12) n++; } return n / 256 > 0.06; }
export const cuentaSuelo = { celdas: 0, franjas: 0 };
// Polígono con hoyos → triángulos f([a, b, c]), celda por celda. Se corta antes de triangular: con cientos de hoyos en un solo polígono el
// triangulador de three pierde pedazos. En cada celda se compara el área; si no calza, se hace por franjas.
export function trocea(THREE, rings, rects, f) {
  const X = rings[0].map((q) => q[0]), Z = rings[0].map((q) => q[1]), i0 = Math.floor(Math.min(...X) / CELDA), i1 = Math.ceil(Math.max(...X) / CELDA), j0 = Math.floor(Math.min(...Z) / CELDA), j1 = Math.ceil(Math.max(...Z) / CELDA);
  const corte = (R, k, a, b) => R.map((r) => { let lo = Infinity, hi = -Infinity; for (const q of r) { lo = Math.min(lo, q[k]); hi = Math.max(hi, q[k]); } return hi <= a || lo >= b ? [] : lo >= a && hi <= b ? r : corta(corta(r, k, a, 1), k, b, -1); }).filter((r) => r.length > 2);
  const limpia = (r) => { const o = []; for (const q of r) { const u = o[o.length - 1]; if (!u || Math.abs(u[0] - q[0]) + Math.abs(u[1] - q[1]) > 1e-7) o.push(q); } while (o.length > 1 && Math.abs(o[0][0] - o[o.length - 1][0]) + Math.abs(o[0][1] - o[o.length - 1][1]) <= 1e-7) o.pop(); return o; };
  const hace = (A) => {
    A = A.map(limpia).filter((r) => r.length > 2 && area(r) > 1e-5); if (!A.length) return; cuentaSuelo.celdas++;
    const quiere = A.reduce((s, r, i) => s + (i ? -1 : 1) * area(r), 0), all = A.flat(); let T = [], hay = 0;
    try { T = THREE.ShapeUtils.triangulateShape(A[0].map((q) => new THREE.Vector2(q[0], q[1])), A.slice(1).map((r) => r.map((q) => new THREE.Vector2(q[0], q[1])))); } catch { /* va por franjas */ }
    for (const t of T) hay += area(t.map((i) => all[i]));
    if (Math.abs(hay - quiere) > 0.01 + 0.0005 * Math.abs(quiere)) { cuentaSuelo.franjas++; return franjas(A, f); }
    for (const t of T) f(t.map((i) => all[i]));
  };
  for (let j = j0; j < j1; j++) {
    const F = corte(rings, 1, j * CELDA, (j + 1) * CELDA); if (!F.length) continue;
    for (let i = i0; i < i1; i++) {
      let L = [corte(F, 0, i * CELDA, (i + 1) * CELDA)];
      for (const [x0, z0, x1, z1] of rects) if (x0 < (i + 1) * CELDA && x1 > i * CELDA && z0 < (j + 1) * CELDA && z1 > j * CELDA) L = L.flatMap((R) => { const m = corte(R, 0, x0, x1); return [corte(R, 0, -1e9, x0), corte(R, 0, x1, 1e9), corte(m, 1, -1e9, z0), corte(m, 1, z1, 1e9)]; });
      for (const R of L) if (R.length) hace(R);
    }
  }
}

export function creaTesela(Urban, THREE) {
  return class extends Urban {
    _suelo({ agua, verde, ...capas }, data, en, U) { // río y áreas verdes no se dibujan: se ve el relieve del juego, con su cauce y su material
      this._enSuelo = en; super._suelo(capas, data, en, U); this._enSuelo = null; }
    _tapa(m, rings, y, tipo, seed, up) {
      if (!this._enSuelo) return super._tapa(m, rings, y, tipo, seed, up);
      rings = rings.map((r) => { const a = r[0], b = r[r.length - 1]; return r.length > 1 && a[0] === b[0] && a[1] === b[1] ? r.slice(0, -1) : r; });
      const n = [0, 1, 0];
      trocea(THREE, rings, this.fuera || [], ([a, b, c]) => {
        const g = (b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1]); if (Math.abs(g) < 1e-9) return; const M = this._enSuelo((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3);
        for (const [x, z] of g > 0 ? [a, b, c] : [a, c, b]) M.v(x, y(x, z), z, n, 0, 0, 0, 0, tipo, seed, 0, 0);
      });
    }
    _edificios(en) { // los que no se dibujan van a una malla que se bota; los fantasmas solo sirven para saber qué hay al lado
      const b = this.b, basura = new (en(0, 0).constructor)(); let oculto = false;
      b.forEach = (f) => { for (let i = 0; i < b.length && !b[i].fantasma; i++) { oculto = b[i].oculto; f(b[i], i, b); } };
      super._edificios((x, z) => (oculto ? basura : en(x, z))); delete b.forEach;
    }
    constructor(o) { super(o); }
  };
}

// e, s: tesela y suelo decodificados (s null si no hay) · vecinas: [[e, [n…]]…] edificios de al lado (vecinos.json) · sol: Vector3 o null
export function armaTesela(Tesela, THREE, { e, s, vecinas = [], ctx, hf, manifest, sol, formato }) {
  if (s && empinada(hf, e.x0, e.z0)) s = null; // en una ladera la calle dibujada aparte taparía el cerro con un paño liso: ahí se sigue viendo el relieve
  const x0 = e.x0, z0 = e.z0, P = poligonos(e), R = reparte(e, P, ctx), nom = {}; e.nombreEn.forEach((i, k) => (nom[i] = e.nombres[k]));
  const F = (r) => { const t = muro(e, P, r), o = e.estilo[r.i] === 2 ? { P: 0 } : {}; if (t >= 0) o.c = VISTO[t]; return t >= 0 || o.P === 0 ? o : undefined; };
  const ed = (r, p) => [r.alto, tipo(e.estilo[r.i], r.alto, r.x, r.z), e.fuente[r.i] & 15, nom[r.i] || '', p, F(r)], propios = [...R.filter((r) => r.que === 2), ...R.filter((r) => r.que === 1)];
  const E = [...propios.map((r) => ed(r, P[r.i])), ...R.filter((r) => !r.que).map((r) => ed(r, P[r.i]))], nd = R.filter((r) => r.que === 2).length;
  for (const [v, ns] of vecinas) { const Q = poligonos(v), dx = (v.x0 - x0) * 20, dz = (v.z0 - z0) * 20; for (const n of ns) if (Q[n]) E.push([v.alto[n] / 10, 2, 2, '', Q[n].map((r) => r.map((q, k) => q + (k & 1 ? dz : dx)))]); }
  const rects = ctx.rects.map((r) => [r[0] - x0, r[1] - z0, r[2] - x0, r[3] - z0]).filter((r) => r[0] < LADO && r[1] < LADO && r[2] > 0 && r[3] > 0), libre = (x, z) => !rects.some((r) => x / 20 > r[0] && z / 20 > r[1] && x / 20 < r[2] && z / 20 < r[3]);
  const d = { formato, rect: [x0, z0, x0 + LADO, z0 + LADO], u: 20, solera: 0.15, edificios: E, capas: {}, soleras: [], marcas: [], arboles: [], faroles: [], semaforos: [], bancos: [] };
  if (s) {
    const S = poligonos(s); let o = 0; CAPAS.forEach((c, i) => (d.capas[c] = S.slice(o, (o += s.porCapa[i]))));
    for (const l of listas(s.solX, s.solZ, s.solN)) { let t = []; for (let i = 0; i < l.length; i += 2) { if (i && !libre((l[i] + l[i - 2]) / 2, (l[i + 1] + l[i - 1]) / 2)) { if (t.length > 2) d.soleras.push(t); t = []; } t.push(l[i], l[i + 1]); } if (t.length > 2) d.soleras.push(t); }
    d.marcas = Array.from(s.mx, (x, i) => [x, s.mz[i], s.ma[i] / 1000, s.ml[i], s.mw[i], s.mk[i]]).filter((m) => libre(m[0], m[1]));
    [d.arboles, d.faroles, d.semaforos, d.bancos] = listas(s.mobX, s.mobZ, s.mobN).map((l) => { const r = []; for (let i = 0; i < l.length; i += 2) if (libre(l[i], l[i + 1])) r.push(l[i], l[i + 1]); return r; });
  }
  // `oculto`, `fantasma` y `fuera` tienen que estar puestos antes de que el constructor de Urban arme la malla: entran por el prototipo.
  const np = propios.length; class T extends Tesela { _suelo(...a) { this.fuera = rects; this.b.forEach((b, i) => { b.oculto = i >= nd && i < np; b.fantasma = i >= np; }); super._suelo(...a); } }
  const u = new T({ data: d, hf, manifest, env: {}, noise: null, coreAlb: null });
  if (sol) { u.sol.copy(sol); u._sombras(sol); }
  // Fuera los fantasmas de la rejilla (otro los dibuja y otro choca con ellos) y rejilla recortada a lo que asoman los propios.
  let asoma = 0, cima = -Infinity; for (let i = 0; i < np; i++) { const b = u.b[i]; cima = Math.max(cima, b.techo + b.puntas.reduce((m, p) => Math.max(m, p.h), 0)); for (const [x, z] of b.rings[0]) asoma = Math.max(asoma, -x, -z, x - LADO, z - LADO); }
  const em = Math.ceil(asoma / 0.5) + 1, enx = u.nx + 2 * em, enz = u.nz + 2 * em, edif = new Uint16Array(enx * enz), q = u.em - em;
  if (q >= 0) for (let j = 0; j < enz; j++) for (let i = 0; i < enx; i++) { const v = u.edif[(j + q) * u.enx + i + q]; edif[j * enx + i] = v > np ? 0 : v; }
  // Para el tallado del relieve, en celdas de 2 m: 1 río (relieve natural) · 2 área verde (a ras de la solera) · 0 hundido bajo la calle.
  let mapa = null; if (s) { mapa = new Uint8Array(65536); const de = [0, 0, 0, 0, 2, 1, 0, 0]; for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { let v = -1; for (let b = -1; b < 5 && v; b++) for (let a = -1; a < 5; a++) { const c = de[u.capa[Math.max(0, Math.min(1023, j * 4 + b)) * 1024 + Math.max(0, Math.min(1023, i * 4 + a))]]; if (v < 0) v = c; else if (v !== c) { v = 0; break; } } mapa[j * 256 + i] = v; } }
  // Techo más alto por cuadro de 32 m: con eso la oclusión de rótulos se salta lo que no puede tapar (teselas.js, _tapa).
  const cimas = new Float32Array(256).fill(-Infinity), cu = (v) => Math.min(15, Math.max(0, Math.floor(v / 32)));
  for (const b of u.b) {
    const h = b.techo + (b.cub ? b.cub.h : 0) + b.puntas.reduce((m, p) => Math.max(m, p.h), 0); let a = 1e9, c = 1e9, d = -1e9, e = -1e9; for (const [x, z] of b.rings[0]) { a = Math.min(a, x); d = Math.max(d, x); c = Math.min(c, z); e = Math.max(e, z); }
    for (let q = cu(c - 1); q <= cu(e + 1); q++) for (let k = cu(a - 1); k <= cu(d + 1); k++) cimas[q * 16 + k] = Math.max(cimas[q * 16 + k], h);
  }
  return {
    mapa, campos: { x0, z0, x1: x0 + LADO, z1: z0 + LADO, W: LADO, H: LADO, alza: u.alza, nx: u.nx, nz: u.nz, capa: s ? u.capa : null, asoma, em, enx, edif, cima, cimas, y0: u.y0, sx: u.sx, sz: u.sz, alt: u.alt, tope: u.tope, sdat: u.sdat, segs: u.segs, tris: u.tris, conSuelo: !!s,
      b: u.b.slice(0, np).map((b) => ({ i: b.i, alto: b.alto, tipo: b.tipo, fuente: b.fuente, nombre: b.nombre, piso: b.piso, techo: b.techo, seed: b.seed, puntas: b.puntas, oculto: b.oculto, visto: false, rings: [] })) },
    fichas: u.fich.image.data, nFichas: u.b.length, sol: sol ? [sol.x, sol.y, sol.z] : null,
    trozos: u.trozos.map((m) => { const g = m.geometry, b = g.boundingSphere, a = (k) => g.attributes[k].array; return { p: a('position'), n: a('normal'), a: a('aA'), b: a('aB'), c: [b.center.x, b.center.y, b.center.z, b.radius] }; }),
    cuenta: { dibujados: nd, solo_choque: np - nd, hoy: R.length - np, sube_torre: R.filter((r) => r.por === 'sube torre').length },
  };
}
export const transferibles = (r) => [...(r.campos ? [r.campos.edif.buffer, r.campos.alt.buffer, r.campos.tope.buffer, r.campos.sdat.buffer, r.fichas.buffer, ...(r.campos.capa ? [r.campos.capa.buffer] : [])] : []), ...r.trozos.flatMap((t) => Object.values(t).filter((v) => ArrayBuffer.isView(v)).map((v) => v.buffer))];

// Bloque lejano (4×4 teselas del nivel Cuadras): solo volúmenes con altura conocida, en el formato de city.js más el número de tesela (aT).
const CONCRETO = [[0.36, 0.34, 0.31], [0.30, 0.29, 0.28], [0.40, 0.37, 0.32], [0.27, 0.25, 0.23]], VIDRIO = [[0.10, 0.15, 0.19], [0.13, 0.17, 0.18], [0.09, 0.12, 0.16]], TECHO = [0.16, 0.16, 0.17];
export function armaBloque(THREE, { x0, z0, teselas, ctx, hf }) { // teselas: [[k 0..15, e]…]
  const p = [], n = [], c = [], f = [], t = []; let cuantos = 0, y0 = Infinity;
  for (const [k, e, borde] of teselas) { // borde: m hasta la orilla del corredor en las esquinas de la tesela [NO, NE, SO, SE]
    const P = poligonos(e), U = 1 / e.unidad;
    for (const r of reparte(e, P, ctx)) {
      if (r.que !== 2) continue;
      const h = ((Math.imul(r.x | 0, 73856093) ^ Math.imul(r.z | 0, 19349663)) >>> 0) / 4294967296;
      // Las alturas estimadas llegan hasta la orilla del corredor: ahí se ralean de a poco (de lejos), para que no se vea una línea.
      if (r.conf === 1 && borde) { const a = (r.x - e.x0) / 512, b = (r.z - e.z0) / 512, m = (borde[0] * (1 - a) + borde[1] * a) * (1 - b) + (borde[2] * (1 - a) + borde[3] * a) * b, q = Math.min(1, Math.max(0, m / RALEA)); if ((h * 7919) % 1 > q * q * (3 - 2 * q)) continue; }
      cuantos++; const vid = r.alto > 38 && h < 0.45, mu = muro(e, P, r), col = mu >= 0 ? LEJOS[mu] : (vid ? VIDRIO : CONCRETO)[Math.floor(h * 97) % (vid ? 3 : 4)], g = hf.base(r.x, r.z) - 1.5, y1 = g + 1.5 + r.alto, H = y1 - g;
      const A = P[r.i].map((q) => { const o = []; for (let i = 0; i < q.length; i += 2) o.push([q[i] / U + e.x0 - x0, q[i + 1] / U + e.z0 - z0]); return o; }); y0 = Math.min(y0, g);
      const V = (x, y, z, m, cc, u, v, kind) => { p.push(x, y, z); n.push(...m); c.push(...cc); f.push(u, v, kind); t.push(k); };
      A.forEach((a, hoyo) => { let s = 0; for (let i = 0, j = a.length - 1; i < a.length; j = i++) s += a[j][0] * a[i][1] - a[i][0] * a[j][1]; if (s > 0 !== (hoyo === 0)) a.reverse(); let u = 0;
        a.forEach((q, i) => { const w = a[(i + 1) % a.length], L = Math.hypot(w[0] - q[0], w[1] - q[1]); if (L < 0.05) return; const m = [(w[1] - q[1]) / L, 0, -(w[0] - q[0]) / L]; for (const [b, y, v] of [[0, g, 0], [1, y1, H], [1, g, 0], [0, g, 0], [0, y1, H], [1, y1, H]]) V(b ? w[0] : q[0], y, b ? w[1] : q[1], m, col, u + b * L, v, vid ? 1 : 0); u += L; }); });
      let T = []; try { const S = A.map((a) => a.map((q) => new THREE.Vector2(q[0], q[1]))); T = THREE.ShapeUtils.triangulateShape(S[0], S.slice(1)); } catch { /* techo degenerado: quedan los muros */ }
      const all = A.flat(); for (const i of T.flat()) V(all[i][0], y1, all[i][1], [0, 1, 0], TECHO, 0, 0, 2);
    }
  }
  if (!cuantos) return { trozos: [], cuantos }; for (let i = 1; i < p.length; i += 3) p[i] -= y0;
  const pos = new Float32Array(p), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeBoundingSphere(); const b = g.boundingSphere;
  return { cuantos, y0, trozos: [{ p: pos, n: new Int8Array(n.map((v) => Math.round(v * 127))), col: new Uint8Array(c.map((v) => Math.round(v * 255))), f: new Float32Array(f), t: new Uint8Array(t), c: [b.center.x, b.center.y, b.center.z, b.radius] }] };
}
