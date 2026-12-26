// data/aguas.json: cauce entre muros del Mapocho central (entre el canal San Carlos y la Estación Mapocho) y canal San Carlos.
// Fuente: OpenStreetMap (ODbL). El ancho del Mapocho es el de su polígono de agua; el del canal, la etiqueta width de OSM (5 m si
// falta). La profundidad del Mapocho se estimó en fotos; la de los canales es supuesta. Donde una calle se mete en el cauce, el cauce se angosta por ese lado.
// Uso: node tools/build_aguas.mjs [canales_osm.json]; sin el archivo sale solo el Mapocho. El archivo es la respuesta de Overpass a
//   [out:json][bbox:-33.65,-70.65,-33.40,-70.45];way[waterway][name="Canal San Carlos"];out tags geom;
// Hay que repetirlo si cambian lines.bin, streets_*.bin o infra.json (va por índice de polilínea).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), [osmFile, otra] = process.argv.slice(2);
const M = JSON.parse(fs.readFileSync(path.join(RAIZ, 'data/manifest.json')));
const X = (lon) => (lon - M.core.west) * M.mPerDegLon, Z = (lat) => (M.core.north - lat) * M.mPerDegLat;
const src = fs.readFileSync(path.join(RAIZ, 'src/worker.js'), 'utf8');
const decodeLines = new Function(src.slice(src.indexOf('function decodeLines('), src.indexOf('self.onmessage')) + ';return decodeLines;')();
const abre = (r, f) => decodeLines(zlib.gunzipSync(fs.readFileSync(path.join(r, 'data', f))));
const lines = abre(RAIZ, 'lines.bin'), river = lines.river, lake = lines.lake;
const osm = osmFile ? JSON.parse(fs.readFileSync(osmFile)).elements : [];
const PROF_MAPOCHO = 55, PROF_CANAL = 25, PROF_ESTERO = 12; // dm bajo el terreno. Mapocho: estimado en fotos libres con la estatura de las personas junto a la baranda (6 a 7 m de la calle al agua en la Estación Mapocho); los canales, supuesto

// --- calles que no van sobre puente, en trozos de 4 m con su semiancho
const calles = new Map(), cruces = new Map(), C = 64;
for (const r of [RAIZ, otra].filter(Boolean)) {
  const infra = JSON.parse(fs.readFileSync(path.join(r, 'data/infra.json'))), pu = new Map();
  for (const [w, f] of infra.bridges) for (let i = 0; i < f.length - 2; i += 2) {
    const s = [f[i] / 10, f[i + 1] / 10, f[i + 2] / 10, f[i + 3] / 10, w < 0 ? 1.5 : w / 20];
    for (let a = Math.floor((Math.min(s[0], s[2]) - 20) / C); a <= (Math.max(s[0], s[2]) + 20) / C; a++) for (let b = Math.floor((Math.min(s[1], s[3]) - 20) / C); b <= (Math.max(s[1], s[3]) + 20) / C; b++) { const q = a * 65536 + b; if (!pu.has(q)) pu.set(q, []); pu.get(q).push(s); }
  }
  const sobre = (x, z) => (pu.get(Math.floor(x / C) * 65536 + Math.floor(z / C)) || []).some(([a, b, c, d, w]) => { const ex = c - a, ez = d - b, t = Math.max(0, Math.min(1, ((x - a) * ex + (z - b) * ez) / (ex * ex + ez * ez || 1e-9))); return Math.hypot(x - a - ex * t, z - b - ez * t) < w + 1; });
  // Un estribo tampoco puede quedar dentro del cauce (las juntas entre dos puentes sí).
  const ext = new Map(); for (const [w, f] of infra.bridges) for (const i of [0, f.length - 2]) { const q = Math.round(f[i] / 5) + ',' + Math.round(f[i + 1] / 5); ext.set(q, [(ext.get(q)?.[0] || 0) + 1, f[i] / 10, f[i + 1] / 10]); }
  for (const [n, x, z] of ext.values()) if (n === 1) { const q = Math.floor(x / C) * 65536 + Math.floor(z / C); if (!calles.has(q)) calles.set(q, []); calles.get(q).push([x, z, -1]); }
  const cls = { ...lines && abre(r, 'lines.bin'), ...abre(r, 'streets_ter.bin'), ...abre(r, 'streets_res.bin') };
  for (const n of ['pav', 'ter', 'res', 'dirt']) { const c = cls[n]; for (let k = 0; k < c.types.length; k++) for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) {
    const x0 = c.coords[i * 2], z0 = c.coords[i * 2 + 1], dx = c.coords[i * 2 + 2] - x0, dz = c.coords[i * 2 + 3] - z0, L = Math.hypot(dx, dz);
    if (x0 < 12000 || x0 > 31000 || z0 < 39000 || z0 > 62500) continue;
    for (let e = 0; e <= L; e += 4) { const x = x0 + (dx * e) / (L || 1), z = z0 + (dz * e) / (L || 1); if (sobre(x, z)) continue; if (n !== 'dirt') { const q = Math.floor(x / C) * 65536 + Math.floor(z / C); if (!cruces.has(q)) cruces.set(q, []); const e1 = Math.min(L, e + 4); cruces.get(q).push([[x, z], [x0 + (dx * e1) / (L || 1), z0 + (dz * e1) / (L || 1)], c.types[k] / 20]); } const q = Math.floor(x / C) * 65536 + Math.floor(z / C); if (!calles.has(q)) calles.set(q, []); calles.get(q).push([x, z, c.types[k] / 20]); }
  } }
}
// Cuánto cabe a cada lado del eje antes de topar una calle, mirando hw + 3 m a lo ancho y 10 m a lo largo.
function cabe(x, z, tx, tz, hw) {
  const r = [hw, hw]; // izquierda (−n), derecha (+n), con n = (−tz, tx)
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const [cx, cz, w] of calles.get((Math.floor(x / C) + a) * 65536 + Math.floor(z / C) + b) || []) {
    const u = (cx - x) * tx + (cz - z) * tz, v = -(cx - x) * tz + (cz - z) * tx;
    if (Math.abs(u) > 10) continue;
    const s = v < 0 ? 0 : 1; r[s] = Math.min(r[s], Math.abs(v) - w - 1.5);
  }
  return r;
}
const remuestra = (p, paso) => { const o = [p[0]]; for (let i = 1; i < p.length; i++) { const d = Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]), k = Math.max(1, Math.ceil(d / paso)); for (let j = 1; j <= k; j++) o.push([p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * j) / k, p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * j) / k]); } return o; };
const tang = (p, i) => { const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
const mediana = (v, i, r) => { const w = v.slice(Math.max(0, i - r), i + r + 1).sort((a, b) => a - b); return w[w.length >> 1]; };
const plano = (p) => p.flatMap(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]);
const cauces = [], recortes = { mapocho: 0, canal: 0, minimo: 99 };
// Parte la línea donde cambia el ancho (escalones de `esc` m) y corre el eje si solo topa por un lado.
function emite(p, anchos, esc, extra, cual) {
  const w = [], q = p.map(([x, z], i) => {
    const [tx, tz] = tang(p, i), hw = anchos[i] / 2, [a, b] = cabe(x, z, tx, tz, hw), l = Math.max(a, 1 - b), r = Math.max(b, 1 - a);
    if (a < hw || b < hw) recortes[cual]++;
    const an = Math.max(2, l + r), m = (r - l) / 2; w.push(an); recortes.minimo = Math.min(recortes.minimo, an);
    return i && i < p.length - 1 ? [x - tz * m, z + tx * m] : [x, z];
  });
  const s = w.map((_, i) => Math.max(2, Math.round(Math.min(...w.slice(Math.max(0, i - 1), i + 2)) / esc) * esc));
  for (let i = 0; i < q.length - 1;) { let j = i + 1; const a = Math.min(s[i], s[i + 1]); while (j < q.length - 1 && Math.min(s[j], s[j + 1]) === a) j++; cauces.push({ ancho: Math.round(a * 10), ...extra, p: plano(q.slice(i, j + 1)) }); i = j; }
  return q;
}

// --- Mapocho: la línea que nace en -33.40943, -70.60544 y el polígono de agua que la contiene
const cerca = (c, k, lon, lat) => Math.hypot(c.coords[c.offsets[k] * 2] - X(lon), c.coords[c.offsets[k] * 2 + 1] - Z(lat)) < 3;
const km = [...river.types.keys()].find((k) => cerca(river, k, -70.6054442, -33.4094292));
const pts = (c, k) => { const o = []; for (let i = c.offsets[k]; i < c.offsets[k + 1]; i++) o.push([c.coords[i * 2], c.coords[i * 2 + 1]]); return o; };
const dentro = (P, x, z) => { let s = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < ((P[j][0] - P[i][0]) * (z - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) s = !s; return s; };
let eje = remuestra(pts(river, km), 12); const medio = eje[eje.length >> 1];
const kp = [...lake.types.keys()].filter((k) => lake.types[k] === 1).find((k) => dentro(pts(lake, k), ...medio)), anillo = pts(lake, kp);
if (Math.hypot(anillo[0][0] - anillo.at(-1)[0], anillo[0][1] - anillo.at(-1)[1]) < 1) anillo.pop();
// Corte del polígono en la sección perpendicular a un punto: [distancia al borde, arista, punto] hacia un lado
const rayo = (x, z, dx, dz) => { let best = null; anillo.forEach((a, i) => { const b = anillo[(i + 1) % anillo.length], ex = b[0] - a[0], ez = b[1] - a[1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) return; const t = ((a[0] - x) * ez - (a[1] - z) * ex) / den, u = ((a[0] - x) * dz - (a[1] - z) * dx) / den; if (t > 0 && u >= 0 && u < 1 && (!best || t < best.t)) best = { t, i, u, p: [x + dx * t, z + dz * t] }; }); return best; };
let ancho;
for (let v = 0; v < 3; v++) {
  const d = eje.map(([x, z], i) => { const [tx, tz] = tang(eje, i); return [rayo(x, z, tz, -tx), rayo(x, z, -tz, tx)].map((r) => (r ? Math.min(r.t, 45) : 15)); });
  const I = d.map((e) => e[0]), D = d.map((e) => e[1]), li = I.map((_, i) => mediana(I, i, 3)), ld = D.map((_, i) => mediana(D, i, 3));
  ancho = li.map((a, i) => a + ld[i]);
  eje = eje.map(([x, z], i) => { if (!i || i === eje.length - 1) return [x, z]; const [tx, tz] = tang(eje, i), m = (ld[i] - li[i]) / 2; return [x - tz * m, z + tx * m]; });
  eje = eje.map((p, i) => (i && i < eje.length - 1 ? [(eje[i - 1][0] + 2 * p[0] + eje[i + 1][0]) / 4, (eje[i - 1][1] + 2 * p[1] + eje[i + 1][1]) / 4] : p));
}
const corte = (i) => { const [x, z] = eje[i], [tx, tz] = tang(eje, i); return [rayo(x, z, tz, -tx), rayo(x, z, -tz, tx)]; };
eje = emite(eje, ancho.map((a) => Math.min(48, Math.max(22, a))), 1, { prof: PROF_MAPOCHO, muro: 1 }, 'mapocho');
// Los dos restos del polígono (aguas arriba y aguas abajo) se conservan tal cual.
const resto = (c, haciaAtras) => { // recorre el anillo de un corte al otro por el lado que no contiene el tramo
  const n = anillo.length, arma = (a, b) => { const o = [a.p]; for (let i = (a.i + 1) % n; ; i = (i + 1) % n) { o.push(anillo[i]); if (i === b.i || o.length > n + 2) break; } o.push(b.p); return o; };
  const [p, q] = [arma(c[0], c[1]), arma(c[1], c[0])]; return dentro(p, ...medio) ? q : p;
};
const poligonos = [resto(corte(0)), resto(corte(eje.length - 1))].map((p) => plano([...p, p[0]]));

// --- canal San Carlos, de aguas arriba (Maipo) a aguas abajo (Mapocho)
const sc = osm.filter((e) => e.geometry && /Canal San Carlos/.test(e.tags?.name || '')), quitarRios = [km], fin = [];
for (const e of sc) {
  const g = e.geometry.map((p) => [X(p.lon), Z(p.lat)]), oculto = (e.tags.tunnel && e.tags.tunnel !== 'no') || e.tags.bridge, w = parseFloat(e.tags.width) || 5;
  if (e.id === 195234374) { let b = eje[0]; const u = g.at(-1); for (const p of eje) if (Math.hypot(p[0] - u[0], p[1] - u[1]) < Math.hypot(b[0] - u[0], b[1] - u[1])) b = p; g.push(b); fin.push(Math.hypot(b[0] - u[0], b[1] - u[1])); }
  if (e.tags.waterway === 'stream') for (const k of river.types.keys()) if (Math.hypot(river.coords[river.offsets[k] * 2] - g[0][0], river.coords[river.offsets[k] * 2 + 1] - g[0][1]) < 1 && !quitarRios.includes(k)) quitarRios.push(k);
  if (oculto) cauces.push({ ancho: w * 10, prof: PROF_CANAL, tapado: 1, p: plano(g) });
  else { const p = remuestra(g, 16); emite(p, p.map(() => w), 0.5, { prof: w < 5 ? PROF_ESTERO : PROF_CANAL, muro: 2 }, 'canal'); }
}
// --- calles que cruzan un estero sin puente (los caminos de tierra se dejan: son vados)
const rios2 = [], cruza = (a, b, c, d) => { const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], den = rx * sz - rz * sx; if (Math.abs(den) < 1e-9) return -1; const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1; };
for (const k of river.types.keys()) {
  if (quitarRios.includes(k)) continue;
  const p = pts(river, k), hw = river.types[k] / 20, sv = [0]; for (let i = 1; i < p.length; i++) sv.push(sv[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  let hoyos = [];
  for (let i = 1; i < p.length; i++) { const vistos = new Set(); for (let e = 0, L = sv[i] - sv[i - 1]; e <= L; e += 8) { const x = p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * e) / (L || 1), z = p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * e) / (L || 1);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of cruces.get((Math.floor(x / C) + a) * 65536 + Math.floor(z / C) + b) || []) { if (vistos.has(s)) continue; vistos.add(s); const t = cruza(p[i - 1], p[i], s[0], s[1]); if (t >= 0) { const c = sv[i - 1] + t * L, r = s[2] + hw + 1.5; hoyos.push([c - r, c + r]); } } } }
  // y donde el eje de una calle corre dentro del agua sin llegar a cortar la línea del estero
  for (let i = 1; i < p.length; i++) for (let e = 0, L = sv[i] - sv[i - 1]; e <= L; e += 2) { const x = p[i - 1][0] + ((p[i][0] - p[i - 1][0]) * e) / (L || 1), z = p[i - 1][1] + ((p[i][1] - p[i - 1][1]) * e) / (L || 1);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const s of cruces.get((Math.floor(x / C) + a) * 65536 + Math.floor(z / C) + b) || []) { const [[ax, az], [bx, bz]] = s, ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1e-9))); if (Math.hypot(x - ax - ex * t, z - az - ez * t) < hw) { const c = sv[i - 1] + e, r = s[2] + 1.5; hoyos.push([c - r, c + r]); recortes.dentro = (recortes.dentro || 0) + 1; } } }
  if (!hoyos.length) continue;
  hoyos.sort((a, b) => a[0] - b[0]); hoyos = hoyos.reduce((o, h) => { if (o.length && h[0] < o.at(-1)[1] + 6) o.at(-1)[1] = Math.max(o.at(-1)[1], h[1]); else o.push(h); return o; }, []);
  const en = (s) => { let i = 1; while (i < p.length - 1 && sv[i] < s) i++; const t = (s - sv[i - 1]) / (sv[i] - sv[i - 1] || 1); return [p[i - 1][0] + (p[i][0] - p[i - 1][0]) * t, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * t]; };
  const trozo = (a, b) => plano([en(a), ...p.filter((_, i) => sv[i] > a + 0.3 && sv[i] < b - 0.3), en(b)]), fin = sv.at(-1); let s = 0;
  for (const [a, b] of hoyos) { const A = Math.max(0, a), B = Math.min(fin, b); if (A - s > 1) rios2.push({ ancho: river.types[k], p: trozo(s, A) }); else if (A > s) cauces.push({ ancho: 10, prof: 5, tapado: 1, p: trozo(s, A) }); cauces.push({ ancho: river.types[k], prof: 5, tapado: 1, p: trozo(A, B) }); s = B; }
  if (fin - s > 1) rios2.push({ ancho: river.types[k], p: trozo(s, fin) });
  quitarRios.push(k); recortes.entubados = (recortes.entubados || 0) + hoyos.length;
}
// --- edificios y caminos que el tallado de un río haría bajar: junto a ellos aguas.js no cava para nivelar. Se arma el tallado del
// juego y se repite hasta que no aparezcan nuevos.
const salida = { fuente: 'OpenStreetMap, ODbL', rios: river.types.length, lagos: lake.types.length, quitarRios, quitarLagos: [kp], rios2, poligonos, cauces, cuida: [] };
{
  const J = (f) => JSON.parse(fs.readFileSync(path.join(RAIZ, 'data', f))), url = (f) => pathToFileURL(path.join(RAIZ, 'src', f));
  const fn = (n, sig) => src.slice(src.indexOf('function ' + n + '('), src.indexOf(sig)), { decodeDem, parcheSuelo } = new Function(fn('decodeDem', '// Suelo corregido') + fn('parcheSuelo', '// Normales del DEM') + ';return { decodeDem, parcheSuelo };')();
  const { sumarAguas } = await import(url('aguas.js')), { Carve, makeBase } = await import(url('carve.js')), urban = [].concat(M.urban || []).map(J);
  const dem = (f, sx, sz, s) => { const d = decodeDem(zlib.gunzipSync(fs.readFileSync(path.join(RAIZ, 'data', f)))); if (d.step === 0.5) { d.step = 0.125; for (let k = 0; k < d.q.length; k++) d.q[k] *= 4; } for (const p of s) if (p) parcheSuelo(d.q, d.w, d.h, d.step, sx / d.w, sz / d.h, p); return d; };
  const relieve = (tier) => makeBase(M, dem(M.tiers[tier].dem, M.core.sizeX, M.core.sizeZ, urban.map((u) => u.suelo)), dem('ctx.dem', M.ctx.sizeX, M.ctx.sizeZ, [])), bases = [relieve('hi'), relieve('lo')];
  const calle = { ...abre(RAIZ, 'streets_ter.bin'), ...abre(RAIZ, 'streets_res.bin') }, bridges = J('infra.json').bridges, zonas = path.join(RAIZ, 'data/zones/bin'), casas = [];
  for (const f of fs.readdirSync(zonas)) { const [i, j] = f.replace('.bin', '').split('_').map(Number), b = zlib.gunzipSync(fs.readFileSync(path.join(zonas, f))), nt = b.readUInt32LE(0), nb = b.readUInt32LE(4); for (let k = 0; k < nb; k++) { const o = 8 + 6 * nt + 8 * k; casas.push(i * 4096 + b.readUInt16LE(o) / 16, j * 4096 + b.readUInt16LE(o + 2) / 16); } }
  for (const base of bases) for (let v = 0, nuevos = 1; nuevos && v < 5; v++) {
    const l = sumarAguas({ ...abre(RAIZ, 'lines.bin'), ...calle }, salida), c = Carve.build({ lines: l, bridges, manifest: M, base, flat: null }), o = {}, puestos = new Set(); nuevos = 0;
    for (let i = 0; i < salida.cuida.length; i += 2) puestos.add(Math.floor(salida.cuida[i] / 10) + ',' + Math.floor(salida.cuida[i + 1] / 10));
    const cuida = (a, b) => { const x = Math.round(a), z = Math.round(b), q = Math.floor(x / 10) + ',' + Math.floor(z / 10); if (puestos.has(q)) return; puestos.add(q); salida.cuida.push(x, z); nuevos++; };
    for (let i = 0; i < casas.length; i += 2) { c.query(casas[i], casas[i + 1], o); if (o.w * o.D < -1) cuida(casas[i], casas[i + 1]); }
    let v0 = 0; for (const n of ['pav', 'ter', 'res', 'dirt']) { const t = l[n]; for (let k = 0; k < t.types.length; k++) for (let i = t.offsets[k]; i < t.offsets[k + 1] - 1; i++) {
      const x0 = t.coords[i * 2], z0 = t.coords[i * 2 + 1], dx = t.coords[i * 2 + 2] - x0, dz = t.coords[i * 2 + 3] - z0, m = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 8));
      for (let j = 0; j < m; j++) { const x = x0 + (dx * j) / m, z = z0 + (dz * j) / m; c.query(x, z, o); if (o.w && base.base(x, z) + o.w * o.D < c.H[v0 + i] + ((c.H[v0 + i + 1] - c.H[v0 + i]) * j) / m - 0.8 && c._bridgeGap(x, z) > 1) cuida(x, z); } } v0 += t.coords.length / 2; }
    console.log('protegidos', salida.cuida.length / 2, 'nuevos', nuevos);
  }
}
fs.writeFileSync(path.join(RAIZ, 'data/aguas.json'), JSON.stringify(salida));
const an = ancho.slice().sort((a, b) => a - b);
console.log({ km, kp, quitarRios, cauces: cauces.length, puntos: cauces.reduce((s, c) => s + c.p.length / 2, 0), ancho_mapocho_p10_50_90: [0.1, 0.5, 0.9].map((q) => +an[Math.floor(q * an.length)].toFixed(1)), recortes, muestras: eje.length, fin, poligonos: poligonos.map((p) => p.length / 2), anillo: anillo.length, KB: fs.statSync(path.join(RAIZ, 'data/aguas.json')).size / 1024 });
