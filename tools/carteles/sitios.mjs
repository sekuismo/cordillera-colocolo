// Elige 18 carteles de comunas y tipos distintos para las láminas: node tools/carteles/sitios.mjs sitios.json
import fs from 'node:fs';
import path from 'node:path';
import { gz, zonasDe, RAIZ } from './consultas.mjs';
import { leer } from '../../src/carteles_datos.js';
import { comunaDe } from './comunas.mjs';
const todos = [];
for (const [f, i, k] of zonasDe('data/carteles')) { const b = gz(f); for (const o of leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), i, k)) todos.push(o); }
const COMUNAS = ['Santiago', 'Providencia', 'Ñuñoa', 'Maipú', 'La Florida', 'Puente Alto', 'San Bernardo', 'La Pintana', 'Estación Central', 'Quinta Normal', 'Renca', 'Recoleta', 'Independencia', 'Peñalolén', 'La Cisterna', 'Pudahuel', 'Quilicura', 'San Miguel'];
const TIPOS = [5, 0, 2, 5, 6, 5, 7, 3, 5, 4, 5, 8, 5, 1, 6, 5, 2, 5];
const sitios = COMUNAS.map((c, n) => {
  const l = todos.filter((o) => o.t === TIPOS[n] && comunaDe(o.x, o.z) === c).sort((a, b) => a.x - b.x || a.z - b.z);
  const o = l[Math.floor(l.length / 2)] || todos.filter((q) => comunaDe(q.x, q.z) === c)[0];
  return o && { nombre: c.toLowerCase().normalize('NFD').replace(/[^a-z]/g, ''), comuna: c, ...o };
}).filter(Boolean);
fs.writeFileSync(path.resolve(process.argv[2]), JSON.stringify(sitios, null, 1));
for (const s of sitios) console.log(s.nombre, s.t, s.x.toFixed(1), s.z.toFixed(1), s.texto);
