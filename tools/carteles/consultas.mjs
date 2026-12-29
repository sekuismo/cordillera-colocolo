// Qué hay en cada punto del mundo, en Node: lo usan arma.mjs (para elegir dónde va cada cartel) y revisa.mjs (para comprobarlo).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const ZONA = 4096;
// JUEGO=<repo> permite correrlo desde una capa suelta: lo que no está en la capa se lee del repo
export const BASE = process.env.JUEGO ? path.resolve(process.env.JUEGO) : RAIZ;
export const ruta = (f) => (fs.existsSync(path.join(RAIZ, f)) ? path.join(RAIZ, f) : path.join(BASE, f));
export const imp = (f) => import(pathToFileURL(path.join(BASE, f)).href);
export const gz = (f) => zlib.gunzipSync(fs.readFileSync(ruta(f)));
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
export const zonasDe = (d, ext = '.bin') => [...new Set([RAIZ, BASE].flatMap((r) => (fs.existsSync(path.join(r, d)) ? fs.readdirSync(path.join(r, d)) : [])))].filter((f) => /^-?\d+_-?\d+\./.test(f) && f.endsWith(ext)).map((f) => [d + '/' + f, ...f.slice(0, -ext.length).split('_').map(Number)]);
export const dentro = (P, x, z) => { let d = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) d = !d; return d; };
export const aTramo = (x, z, ax, az, bx, bz) => { const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
export class Rejilla {
  constructor(c = 32) { this.c = c; this.m = new Map(); }
  pon(o, x0, z0, x1 = x0, z1 = z0) { const c = this.c; for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) { const k = i * 65536 + j; let l = this.m.get(k); if (!l) this.m.set(k, (l = [])); l.push(o); } }
  en(x, z) { return this.m.get(Math.floor(x / this.c) * 65536 + Math.floor(z / this.c)) || []; }
  cerca(x, z, r) { const c = this.c, out = new Set(); for (let i = Math.floor((x - r) / c); i <= Math.floor((x + r) / c); i++) for (let j = Math.floor((z - r) / c); j <= Math.floor((z + r) / c); j++) for (const o of this.m.get(i * 65536 + j) || []) out.add(o); return out; }
}

// Rejilla compacta para millones de puntos o tramos (de a n números), en arreglos tipados.
class Densa {
  constructor(n, c) { this.n = n; this.c = c; this.d = []; this.k = []; this.id = []; this.m = 0; }
  pon(v, x0, z0, x1 = x0, z1 = z0) { const c = this.c, m = this.m++; for (let j = 0; j < this.n; j++) this.d.push(v[j]); for (let i = Math.floor(x0 / c); i <= Math.floor(x1 / c); i++) for (let j = Math.floor(z0 / c); j <= Math.floor(z1 / c); j++) { this.k.push((i + 32768) * 65536 + j + 32768); this.id.push(m); } }
  cierra() { // ordena las casillas por cuenta
    const cuenta = new Map(); for (const k of this.k) cuenta.set(k, (cuenta.get(k) || 0) + 1);
    const ini = new Map(), fin = new Map(); let p = 0; for (const [k, q] of cuenta) { ini.set(k, p); fin.set(k, p); p += q; }
    const l = new Int32Array(p); for (let i = 0; i < this.k.length; i++) { const k = this.k[i], q = fin.get(k); l[q] = this.id[i]; fin.set(k, q + 1); }
    this.ini = ini; this.fin = fin; this.l = l; this.d = Float32Array.from(this.d); this.k = this.id = null;
  }
  algun(x, z, f) { const k = (Math.floor(x / this.c) + 32768) * 65536 + Math.floor(z / this.c) + 32768, a = this.ini.get(k); if (a === undefined) return false; for (let i = a, b = this.fin.get(k), d = this.d; i < b; i++) { const o = this.l[i] * this.n; if (f(d, o)) return true; } return false; }
}

export async function abre(mundo) {
  const { montar } = await imp('tools/huella/arnes.mjs'), J = await montar({ repo: BASE, capa: BASE === RAIZ ? null : RAIZ });
  const { leerZona: leerEquip } = await imp('src/equipamiento.js'), { lados } = await imp('src/equipamiento_formas.js');
  const M = { J, lados, streets: J.props.streets };

  // edificios de uso público, con su reja
  M.equip = []; const eq = new Rejilla(64), rejas = new Rejilla(32);
  for (const [f, i, k] of zonasDe('data/equip')) for (const o of leerEquip(JSON.parse(gz(f)), i, k).obj) {
    M.equip.push(o); const xs = o.P.map((q) => q[0]), zs = o.P.map((q) => q[1]);
    eq.pon(o, Math.min(...xs) - 2, Math.min(...zs) - 2, Math.max(...xs) + 2, Math.max(...zs) + 2);
    for (const s of o.reja || []) rejas.pon(s, Math.min(s[0], s[2]) - 1, Math.min(s[1], s[3]) - 1, Math.max(s[0], s[2]) + 1, Math.max(s[1], s[3]) + 1);
  }
  M.edificio = (x, z, m = 0) => eq.en(x, z).find((o) => dentro(o.P, x, z) || (m > 0 && o.P.some((q, i) => aTramo(x, z, ...o.P[(i || o.P.length) - 1], ...q) < m))) || null;

  // lo volcado por mundo.mjs: casas, cierros, árboles y bloques
  const tapadas = new Set(); for (const [g, i, k] of zonasDe('data/equip')) for (const t of leerEquip(JSON.parse(gz(g)), i, k).tapadas) tapadas.add(t); // casas que equipamiento.js no dibuja
  // las veredas corren los árboles y los cierros (veredas.mover): se hace lo mismo que el juego, zona por zona
  const { Veredas } = await imp('src/veredas.js'), indice = JSON.parse(fs.readFileSync(ruta('data/veredas/indice.json'), 'utf8'));
  const W = new Veredas({ base: null, indice, hf: J.hf, env: {}, shadowTex: null, manifest: J.manifest });
  const porZona = new Map(), Z = indice.zona, junta = (ti, a, i) => { const k = Math.floor(a[i] / Z) + '_' + Math.floor(a[i + 1] / Z); let q = porZona.get(k); if (!q) porZona.set(k, (q = [[], []])); if (ti === 3) q[0].push(a[i], a[i + 1]); else q[1].push(a[i], a[i + 1], a[i + 2], a[i + 3]); };
  const abierto = (x, z, giro, largo) => { // como equipamiento.abre: bajo un edificio, junto a su reja o frente a su puerta
    const ax = Math.cos(giro) * largo * 0.45, az = -Math.sin(giro) * largo * 0.45;
    return [[x, z], [x + ax, z + az], [x - ax, z - az]].some(([px, pz]) => M.edificio(px, pz, 0.6) || rejas.en(px, pz).some((s) => aTramo(px, pz, ...s) < 1.2)
      || eq.en(px, pz).some((o) => { const d = o.puerta, v = (px - d.x) * d.nx + (pz - d.z) * d.nz; return o.main && v > -0.5 && v < 14 && Math.abs((px - d.x) * d.nz - (pz - d.z) * d.nx) < d.w / 2 + 0.2; }));
  };
  const casas = new Rejilla(32), cierros = new Densa(4, 32), arboles = new Densa(2, 16), bloques = new Rejilla(64);
  const f64 = (f) => new Float64Array(ab(zlib.gunzipSync(fs.readFileSync(path.join(mundo, f)))));
  const bloque = (b) => { const R = Math.hypot(Math.max(-b[4], b[5]), b[6]) + 3; bloques.pon(b, b[0] - R, b[1] - R, b[0] + R, b[1] + R); };
  for (const f of fs.readdirSync(mundo)) {
    if (f.endsWith('.casas')) { const a = f64(f); for (let i = 0; i < a.length; i += 5) { if (tapadas.has(Math.round(a[i] * 16) * 1e7 + Math.round(a[i + 1] * 16))) continue; const q = -a[i + 3], L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1, c = [a[i], a[i + 1], Math.cos(a[i + 2]), Math.sin(a[i + 2]), L / 2, W / 2], R = Math.hypot(L, W) / 2 + 1; casas.pon(c, c[0] - R, c[1] - R, c[0] + R, c[1] + R); } }
    else if (f.endsWith('.cierros')) { const a = f64(f); for (let i = 0; i < a.length; i += 5) junta(8, a, i); }
    else if (f.endsWith('.arboles')) { const a = f64(f); for (let i = 0; i < a.length; i += 5) junta(3, a, i); }
    else if (f.endsWith('.bloques')) { const a = f64(f); for (let i = 0; i < a.length; i += 7) bloque(Array.from(a.subarray(i, i + 7))); }
  }
  for (const b of JSON.parse(fs.readFileSync(path.join(mundo, '_ciudad.json'), 'utf8'))) bloque(b);
  {
    for (const [k, [ar, ci]] of porZona) {
      W.rejilla.clear(); W.baldosas.clear();
      if (indice.zonas.includes(k)) { const b = gz('data/veredas/' + k + '.bin'); await W._lee(ab(b), k); }
      for (let i = 0; i < ar.length; i += 2) { const [x, z] = W.rejilla.size ? W.mover(3, ar[i], ar[i + 1]) : [ar[i], ar[i + 1]]; arboles.pon([x, z], x - 3, z - 3, x + 3, z + 3); }
      for (let i = 0; i < ci.length; i += 4) {
        const [x, z] = W.rejilla.size ? W.mover(8, ci[i], ci[i + 1]) : [ci[i], ci[i + 1]], g = ci[i + 2], L = ci[i + 3];
        if (abierto(ci[i], ci[i + 1], g, L)) continue; // abre según el lugar original
        const h = L / 2, ax = x - Math.cos(g) * h, az = z + Math.sin(g) * h, bx = x + Math.cos(g) * h, bz = z - Math.sin(g) * h; cierros.pon([ax, az, bx, bz], Math.min(ax, bx) - 2, Math.min(az, bz) - 2, Math.max(ax, bx) + 2, Math.max(az, bz) + 2);
      }
      porZona.delete(k);
    }
    arboles.cierra(); cierros.cierra();
  }
  const Wp = new Veredas({ base: null, indice, hf: J.hf, env: {}, shadowTex: null, manifest: J.manifest }), leidas = new Set();
  M.enVereda = async (x, z) => {
    for (let i = Math.floor((x - 40) / indice.zona); i <= Math.floor((x + 40) / indice.zona); i++) for (let j = Math.floor((z - 40) / indice.zona); j <= Math.floor((z + 40) / indice.zona); j++) {
      const k = i + '_' + j; if (!leidas.has(k) && indice.zonas.includes(k)) await Wp._lee(ab(gz('data/veredas/' + k + '.bin')), k); leidas.add(k);
    }
    return !!Wp.en(x, z);
  };
  M.casa = (x, z, r = 0) => casas.en(x, z).some(([cx, cz, co, si, lx, lz]) => { const ox = x - cx, oz = z - cz; return Math.abs(co * ox - si * oz) < lx + r && Math.abs(si * ox + co * oz) < lz + r; });
  M.bloque = (x, z, r = 0) => bloques.en(x, z).some(([bx, bz, tx, tz, t0, t1, S]) => { const ox = x - bx, oz = z - bz, t = ox * tx + oz * tz; return t > t0 - r && t < t1 + r && Math.abs(oz * tx - ox * tz) < S + r; });
  M.cierro = (x, z, m) => cierros.algun(x, z, (d, o) => aTramo(x, z, d[o], d[o + 1], d[o + 2], d[o + 3]) < m);
  M.arbol = (x, z, r) => arboles.algun(x, z, (d, o) => Math.hypot(d[o] - x, d[o + 1] - z) < r);

  // canchas, estacionamientos y monumentos, con sus propias clases
  const nada = { uniforms: {} }, base = { hf: J.hf, manifest: J.manifest, env: nada, shadowTex: null, liviano: false };
  const otros = [];
  { const { Canchas } = await imp('src/canchas.js'), F = await imp('src/canchas_formas.js'), D = await imp('src/canchas_datos.js').catch(() => F);
    const C = new Canchas({ ...base, env: {} }); for (const [f, i, k] of zonasDe('data/canchas')) for (const o of (D.leer || F.leer)(ab(gz(f)), i, k)) C._guarda(o); otros.push(['cancha', (x, z) => C.ocupado(x, z)]); }
  { const { Estacionamientos } = await imp('src/estacionamientos.js'), F = await imp('src/estacionamientos_datos.js');
    const E = new Estacionamientos(base); for (const [f, i, k] of zonasDe('data/estacionamientos')) E._guarda(F.leer(ab(gz(f)), i, k)); otros.push(['estacionamiento', (x, z) => E.ocupado(x, z)]); }
  { const { Monumentos } = await imp('src/monumentos.js'), F = await imp('src/monumentos_datos.js');
    const Mo = new Monumentos(base); for (const [f, i, k] of zonasDe('data/monumentos')) for (const o of F.leer(ab(gz(f)), i, k)) Mo._guarda(o); otros.push(['monumento', (x, z) => Mo.ocupado(x, z)]); }
  const vias = new Rejilla(64);
  for (const [f, i, k] of zonasDe('data/rieles')) for (const [, , dd] of JSON.parse(gz(f)).v) {
    let x = i * ZONA * 10, z = k * ZONA * 10, a = null;
    for (let n = 0; n < dd.length; n += 2) { x += dd[n]; z += dd[n + 1]; const b = [x / 10, z / 10]; if (a) vias.pon([...a, ...b], Math.min(a[0], b[0]) - 5, Math.min(a[1], b[1]) - 5, Math.max(a[0], b[0]) + 5, Math.max(a[1], b[1]) + 5); a = b; }
  }
  otros.push(['vía', (x, z) => vias.en(x, z).some((s) => aTramo(x, z, ...s) < 3.5)]);
  if (J.cuadra) otros.push(['cuadra hecha a mano', (x, z) => J.cuadra.tapa(x, z)]);
  if (J.infra) otros.push(['puente', (x, z) => [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([a, b]) => J.infra.deckAt(x + a, z + b) > -Infinity)]);

  // ¿Qué impide plantar un poste aquí? Cadena vacía: nada.
  M.estorba = (x, z, r = 0.15) => {
    const U = J.urban;
    if (M.streets.pisa(x, z, r)) return 'calzada';
    if (U && U.dentro(x, z) && !U.libre(x, z, r)) return 'centro';
    if (M.casa(x, z, r)) return 'casa';
    if (M.bloque(x, z, r)) return 'bloque';
    if (M.edificio(x, z, r)) return 'edificio';
    for (const [n, f] of otros) if (f(x, z)) return n;
    return '';
  };
  return M;
}
