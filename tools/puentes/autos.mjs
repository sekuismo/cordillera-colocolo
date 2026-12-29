// Los vehículos (vida.js, _y) sobre los pasos sobre nivel: que sigan la pendiente sin saltos y que los de abajo pasen.
//   node tools/puentes/autos.mjs antes.json      (antes.json: salida de mide.mjs, para la lista de cruces)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { juego } from './juego.mjs';

const { infra, hf } = await juego(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));
for (const [k, f] of infra.features) infra._build(k, f);
// lo mismo que Vida._y, leído de vida.js para que no se desfase
const src = fs.readFileSync(new URL('../../src/vida.js', import.meta.url), 'utf8').match(/\n  _y\(x, z, dx, dz, antes\) \{(.*)\}\n/)[1];
const y = new Function('x', 'z', 'dx', 'dz', 'antes', src).bind({ hf, infra });
let recorridos = 0; const saltos = [];
for (const b of infra.bridges) {
  if (!b.elev || b.foot) continue;
  recorridos++;
  let antes = b.st[0].y, mal = null;
  for (let i = 0; i + 1 < b.st.length; i++) {
    const a = b.st[i], c = b.st[i + 1], l = Math.hypot(c.x - a.x, c.z - a.z) || 1, n = Math.ceil(l);
    for (let k = 0; k < n; k++) {
      const q = y(a.x + ((c.x - a.x) * k) / n, a.z + ((c.z - a.z) * k) / n, (c.x - a.x) / l, (c.z - a.z) / l, antes);
      if (antes !== undefined && Math.abs(q - antes) > 0.5 && (!mal || Math.abs(q - antes) > mal.d)) mal = { i: b.id, d: +Math.abs(q - antes).toFixed(2), s: +(a.s + (l * k) / n).toFixed(0) };
      antes = q;
    }
  }
  if (mal) saltos.push(mal);
}
let abajo = 0, subidos = 0; const lista = [];
for (const c of JSON.parse(fs.readFileSync(process.argv[2])).lista) {
  if (c.tipo !== 'calzada') continue;
  const g = hf.height(c.x, c.z, true); abajo++;
  if (y(c.x, c.z, c.ux, c.uz, g) > g + 1) { subidos++; lista.push({ i: c.i, lat: c.lat, lon: c.lon }); }
}
console.log(JSON.stringify({ recorridos, con_salto_de_mas_de_medio_metro: saltos.length, pasos_por_debajo: abajo, se_suben_al_tablero: subidos }));
if (process.argv.includes('--lista')) console.log(JSON.stringify({ saltos, lista }));
