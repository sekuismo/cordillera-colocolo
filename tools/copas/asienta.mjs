// Asienta las copas medidas y escribe data/zones/bin/<zona>.bin nuevos: cambia solo los árboles, las casas quedan byte a byte iguales.
//   node asienta.mjs <repo> <copas> <salida> <zona...>
// Se conservan los árboles de hoy: fuera de la zona urbana, en el centro (urban.js), en los cerros con verde propio, los que tienen especie de OpenStreetMap y los retirados a mano.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { montar } from '../huella/arnes.mjs';
const [repo, copas, sal, ...zonas] = process.argv.slice(2), J = await montar({ repo }), { props, hf, urban } = J, st = props.streets, S = 4096, D = (f) => path.join(repo, 'data', f); fs.mkdirSync(sal, { recursive: true });
const RADIO = 0.85, ALTO = 1.1, MIN = 4; // elegidos con la mitad de las fotos y revisados en la otra (afina.py)
const lee = (f) => (fs.existsSync(D(f)) ? JSON.parse(fs.readFileSync(D(f), 'utf8')) : null), especie = new Set();
for (const f of [].concat(J.manifest.urban || []).map((f) => f.replace('.json', '_especies.json')).concat('arboles_observados.json')) { const z = lee(f); if (z) for (let i = 0; i < z.arboles.length; i += 3) especie.add(z.arboles[i] + ',' + z.arboles[i + 1]); }
const vb = zlib.gunzipSync(fs.readFileSync(D('cerros_verde.bin'))), nc = vb.readUInt32LE(0), cab = JSON.parse(vb.subarray(4, 4 + nc)), quita = new Set((cab.quita || []).map((q) => q.join())), verde = new Set();
{ let o = 4 + nc; for (const [i, j, c] of cab.zonas) { for (let k = 0; k < c; k++) { const x = i * S + vb.readUInt16LE(o + k * 2) / 16, z = j * S + vb.readUInt16LE(o + c * 2 + k * 2) / 16; for (const a of [-12, 0, 12]) for (const b of [-12, 0, 12]) verde.add(Math.floor((x + a) / 12) + ',' + Math.floor((z + b) / 12)); } o += c * 5; } }
const enVerde = (x, z) => verde.has(Math.floor(x / 12) + ',' + Math.floor(z / 12)), dim = (v) => (v <= 200 ? v / 2 : 100 + (v - 200) * 4), suma = { hoy: 0, quedan: 0, copas: 0, puestas: 0, corridas: 0, en_calle: 0, en_casa: 0, juntas: 0 };
const BERMA = 1.8; // m: el juego borra lo que cae en la calzada o su berma (1 a 1,5 m, carve.js)
const calzada = (x, z) => st.pisa(x, z, BERMA) || (hf.height(x, z, true), hf.lastW > 0.95);
for (const key of zonas) {
  const f = path.join(copas, key + '.f32'); if (!fs.existsSync(f)) continue; const [i, j] = key.split('_').map(Number), x0 = i * S, z0 = j * S, b = zlib.gunzipSync(fs.readFileSync(D('zones/bin/' + key + '.bin'))), nt = b.readUInt32LE(0), nb = b.readUInt32LE(4);
  const q = fs.readFileSync(f), C = new Float32Array(q.buffer.slice(q.byteOffset, q.byteOffset + q.length)), U = fs.readFileSync(path.join(copas, key + '.urb')), urbano = (x, z) => U[Math.min(511, Math.floor((z - z0) / 8)) * 512 + Math.min(511, Math.floor((x - x0) / 8))] > 0;
  const casas = new Map(), B = 24; for (let n = 0, o = 8 + nt * 6; n < nb; n++, o += 8) { const c = [x0 + b.readUInt16LE(o) / 16, z0 + b.readUInt16LE(o + 2) / 16, dim(b[o + 4]) / 2, dim(b[o + 5]) / 2, b[o + 6] / 256 * Math.PI], R = Math.hypot(c[2], c[3]); for (let a = Math.floor((c[0] - R) / B); a <= Math.floor((c[0] + R) / B); a++) for (let e = Math.floor((c[1] - R) / B); e <= Math.floor((c[1] + R) / B); e++) { const k = a * 65536 + e; casas.has(k) ? casas.get(k).push(c) : casas.set(k, [c]); } }
  // ¿dentro de una casa? devuelve cuánto hay que correrse para salir, o null
  const adentro = (x, z) => { for (const c of casas.get(Math.floor(x / B) * 65536 + Math.floor(z / B)) || []) { const dx = x - c[0], dz = z - c[1], co = Math.cos(c[4]), si = Math.sin(c[4]), u = dx * co + dz * si, v = dz * co - dx * si, fu = c[2] + 0.4 - Math.abs(u), fv = c[3] + 0.4 - Math.abs(v); if (fu > 0 && fv > 0) { const [a, e] = fu < fv ? [Math.sign(u) * fu, 0] : [0, Math.sign(v) * fv]; return [a * co - e * si, a * si + e * co, Math.min(fu, fv)]; } } return null; };
  const T = [], grilla = new Map(), G = 4, junto = (x, z, r) => { const a = Math.floor(x / G), e = Math.floor(z / G); for (let p = -1; p <= 1; p++) for (let w = -1; w <= 1; w++) for (const t of grilla.get((a + p) * 65536 + e + w) || []) if (Math.hypot(t[0] - x, t[1] - z) < r) return true; return false; };
  const pon = (x, z, h, r) => { T.push([Math.min(65535, Math.max(0, Math.round((x - x0) * 16))), Math.min(65535, Math.max(0, Math.round((z - z0) * 16))), h, r]); const k = Math.floor(x / G) * 65536 + Math.floor(z / G); grilla.has(k) ? grilla.get(k).push([x, z]) : grilla.set(k, [[x, z]]); };
  for (let n = 0, o = 8; n < nt; n++, o += 6) { const a = b.readUInt16LE(o), e = b.readUInt16LE(o + 2), x = x0 + a / 16, z = z0 + e / 16; suma.hoy++;
    if (!urbano(x, z) || urban?.dentro(x, z) || enVerde(x, z) || quita.has(Math.round(x * 16) + ',' + Math.round(z * 16)) || especie.has(Math.round(x * 20) + ',' + Math.round(z * 20))) { pon(x, z, b[o + 4], b[o + 5]); suma.quedan++; } }
  const orden = [...Array(C.length / 4).keys()].sort((p, w) => C[w * 4 + 3] - C[p * 4 + 3]);
  for (const n of orden) { let x = C[n * 4], z = C[n * 4 + 1]; const h = C[n * 4 + 2], r = C[n * 4 + 3] * RADIO; suma.copas++; if (h < MIN && !(h >= 3 && r > 1 && st.pisa(x, z, 7)) || x < x0 || z < z0 || x >= x0 + S || z >= z0 + S || !urbano(x, z) || urban?.dentro(x, z) || enVerde(x, z)) continue;
    let ok = !calzada(x, z), corrida = false;
    if (!ok) { const s = st.nearest(x, z, 40), o = s && { ...s }; if (o) for (const [lado, m] of [[1, 1.9], [-1, 1.9], [1, 2.8], [-1, 2.8]]) { const k = lado > 0 ? o.hw + m - o.d : -(o.hw + m + o.d), a = x + o.nx * k, e = z + o.nz * k; if (!calzada(a, e)) { x = a; z = e; ok = corrida = true; break; } } if (!ok) { suma.en_calle++; continue; } }
    const d = adentro(x, z); if (d) { if (d[2] > r + 1.2 || adentro(x + d[0], z + d[1]) || calzada(x + d[0], z + d[1])) { suma.en_casa++; continue; } x += d[0]; z += d[1]; corrida = true; }
    if (x < x0 || z < z0 || x >= x0 + S || z >= z0 + S || junto(x, z, Math.max(1.8, r * 0.7))) { suma.juntas++; continue; }
    pon(x, z, Math.min(255, Math.round(h * ALTO * 4)), 128 | Math.min(127, Math.max(6, Math.round(r * 8)))); suma.puestas++; if (corrida) suma.corridas++; } // el bit alto dice "ancho medido" (props.js)
  T.sort((p, w) => p[1] - w[1] || p[0] - w[0]); const o = Buffer.alloc(8 + T.length * 6 + nb * 8); o.writeUInt32LE(T.length, 0); o.writeUInt32LE(nb, 4); T.forEach((t, n) => { const p = 8 + n * 6; o.writeUInt16LE(t[0], p); o.writeUInt16LE(t[1], p + 2); o[p + 4] = t[2]; o[p + 5] = t[3]; });
  b.copy(o, 8 + T.length * 6, 8 + nt * 6); fs.writeFileSync(path.join(sal, key + '.bin'), zlib.gzipSync(o, { level: 9 }));
}
console.log(JSON.stringify(suma)); process.exit(0);
