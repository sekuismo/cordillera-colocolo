// Prueba de los choques sin navegador, con la regla del jugador (subir hasta 1,3 m) y el choque de infra.js.
//   node tools/puentes/choques.mjs
// 1. Sube y cruza cada paso elevado por su eje, en los dos sentidos: cuenta los que quedan trabados.
// 2. Camina de costado contra cada muro, pilar y baranda: cuenta los que se atraviesan (en una baranda, salir del tablero).
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { juego } from './juego.mjs';

const { infra, hf } = await juego(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
for (const [k, f] of infra.features) infra._build(k, f);
const paso = (p, dx, dz) => { // un cuadro de 1/60 s del jugador a pie
  let x = p.x + dx, z = p.z + dz; const c = infra.choque(x, z, p.y, p.x, p.z); if (c) { x = c.x; z = c.z; }
  // sobre un puente el jugador no se sale por el costado (player.js): resbala a lo largo del borde
  if (p.y > hf.height(p.x, p.z, true) + 0.05) {
    const fuera = (a, b) => infra.deckAt(a, b, undefined, undefined, p.y + 1.3) < p.y - 1.2 && hf.height(a, b) < p.y - 1.2;
    if (fuera(x, z)) { if (!fuera(x, p.z)) z = p.z; else if (!fuera(p.x, z)) x = p.x; else { x = p.x; z = p.z; } }
  }
  const g = hf.height(x, z, true), d = infra.deckAt(x, z, undefined, undefined, p.y + 1.3);
  p.x = x; p.z = z; p.y = d > g && p.y > d - 1.3 ? d : g;
};
const culpable = (p, q) => { const d = Math.hypot(q.x - p.x, q.z - p.z) || 1, x = p.x + ((q.x - p.x) / d) * 0.12, z = p.z + ((q.z - p.z) / d) * 0.12; for (const o of infra.solidos.get(Math.floor(x / 16) * 65536 + Math.floor(z / 16)) || []) { const l = infra.solidos, m = new Map([[Math.floor(x / 16) * 65536 + Math.floor(z / 16), [o]]]); infra.solidos = m; const h = infra.choque(x, z, p.y, p.x, p.z); infra.solidos = l; if (h) return [o.b.id, o.pared ? o.que : 'pilar']; } return null; };
const sobre = (b, p) => b.st.some((a, i) => { const c = b.st[i + 1]; if (!c) return false; const ex = c.x - a.x, ez = c.z - a.z, t = ((p.x - a.x) * ex + (p.z - a.z) * ez) / (ex * ex + ez * ez || 1e-9); return t >= 0 && t <= 1 && Math.hypot(p.x - a.x - ex * t, p.z - a.z - ez * t) < b.hw - 0.3 && Math.abs(a.y + (c.y - a.y) * t - p.y) < 0.4; });
const trabados = [];
let recorridos = 0;
for (const b of infra.bridges) {
  if (!b.elev) continue;
  for (const [dir, st] of [['ida', b.st], ['vuelta', b.st.slice().reverse()]]) {
    recorridos++;
    const p = { x: st[0].x, z: st[0].z, y: Math.max(hf.height(st[0].x, st[0].z, true), st[0].y) };
    let k = 1, n = 0, mejor = Infinity, sinAvanzar = 0;
    while (k < st.length && n++ < 40000) {
      const q = st[k], dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz);
      if (d < 0.5) { k++; mejor = Infinity; sinAvanzar = 0; continue; }
      if (d < mejor - 0.02) { mejor = d; sinAvanzar = 0; } else if (++sinAvanzar > 120) break;
      paso(p, (dx / d) * Math.min(d, 0.12), (dz / d) * Math.min(d, 0.12));
    }
    if (k < st.length) trabados.push({ por: culpable(p, st[k]), i: b.id, dir, s: +st[k].s.toFixed(0), L: +st[st.length - 1].s.toFixed(0), x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +p.y.toFixed(2), sobre: +(st[k].y - p.y).toFixed(2) });
  }
}
// de costado: desde 2 m, a la altura del suelo (muros y pilares) o del tablero (barandas)
const vistos = new Set(), pasan = { muro: [], baranda: [], pilar: [] }, n = { muro: 0, baranda: 0, pilar: 0 };
let i = 0;
for (const l of infra.solidos.values()) for (const o of l) {
  if (vistos.has(o)) continue; vistos.add(o);
  const tipo = o.pared ? o.que : 'pilar';
  if (i++ % 7) continue; // una de cada siete alcanza
  if (o.pared && o.l < 0.5) continue;
  for (const lado of [1, -1]) {
    const nx = -(o.pared ? o.tz : o.tz) * lado, nz = o.tx * lado, ox = o.x, oz = o.z, lejos = o.pared ? 1.2 : o.an + 1.2;
    const p = { x: ox + nx * lejos, z: oz + nz * lejos, y: 0 };
    if (tipo === 'baranda') p.y = o.lo0 / 2 + o.lo1 / 2 + 0.4; else p.y = hf.height(p.x, p.z, true);
    if (o.pared) { const lo = (o.lo0 + o.lo1) / 2, hi = (o.hi0 + o.hi1) / 2; if (p.y < lo + 0.1 || p.y > hi - 0.3) continue; } else if (p.y > o.y1 - 1 || p.y < o.y0 - 1) continue;
    if (tipo === 'baranda') { const d = infra.deckAt(p.x, p.z, undefined, undefined, p.y + 1.3); if (Math.abs(d - p.y) > 0.4 || !sobre(o.b, p)) continue; } // solo desde el lado de su propio tablero
    n[tipo]++;
    for (let k = 0; k < 40; k++) paso(p, -nx * 0.06, -nz * 0.06);
    const s = (p.x - ox) * nx + (p.z - oz) * nz;
    // en una baranda lo malo es quedar al otro lado sin tablero (caerse o salir al aire); pasar a otra calzada es un empalme
    if (s < 0 && (tipo !== 'baranda' || p.y < (o.lo0 + o.lo1) / 2 - 0.3)) pasan[tipo].push({ x: +ox.toFixed(1), z: +oz.toFixed(1), y: +p.y.toFixed(1) });
  }
}
console.log(JSON.stringify({ recorridos, trabados: trabados.length, probados: n, atraviesan: { muro: pasan.muro.length, baranda: pasan.baranda.length, pilar: pasan.pilar.length } }));
if (process.argv.includes('--lista')) console.log(JSON.stringify({ trabados, pasan }));
