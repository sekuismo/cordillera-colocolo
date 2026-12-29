// Revisa en TODAS las ferias, desde los datos ya escritos y con las mismas posiciones que usa el juego, que ningún puesto ni
// camioneta quede montado en algo.  node tools/ferias/revisa.mjs <carpeta de huella.mjs>
import { suelo, chocan } from './suelo.mjs';
import { ferias } from './vistas.mjs';
import { ranura, FRENTE, FONDO, ATRAS, P_IZQ, C_IZQ, PASO } from '../../src/ferias_datos.js';

const O = await suelo(process.argv[2]), F = ferias(), rej = new Map(), mal = {}, ejemplos = [];
let puestos = 0, camionetas = 0;
const clave = (x, z) => Math.floor(x / 16) * 100000 + Math.floor(z / 16);
const anota = (que, q, k, r) => { mal[que] = (mal[que] || 0) + 1; if (ejemplos.length < 8) ejemplos.push([que, q.id, k, Math.round(r.x), Math.round(r.z)]); };
for (const q of F) {
  for (let k = 0; k < q.f.ranuras.length; k++) for (let lado = 0; lado < 2; lado++) {
    const bits = q.f.ranuras[k];
    for (const [hay, mas, a, b] of [[bits & (P_IZQ << lado), 0, FRENTE / 2, FONDO / 2], [bits & (C_IZQ << lado), ATRAS, 2.35, 0.95]]) {
      if (!hay) continue;
      if (mas) camionetas++; else puestos++;
      const p = ranura(q.f, k, lado, mas), r = { x: p.x, z: p.z, ux: p.ux, uz: p.uz, a, b, d: q.d, q, k };
      const e = O.estorba(r.x, r.z, r.ux, r.uz, a, b); if (e) anota(e, q, k, r);
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const s of rej.get(clave(r.x + i * 16, r.z + j * 16)) || []) if (s.d & r.d && chocan(r, s)) anota('otro puesto', q, k, r);
      const c = clave(r.x, r.z); let l = rej.get(c); if (!l) rej.set(c, (l = [])); l.push(r);
    }
  }
}
const n = Object.values(mal).reduce((a, b) => a + b, 0);
console.log(JSON.stringify({ ferias: F.length, puestos, camionetas, montados: n, por_causa: mal }));
if (n) { console.log(ejemplos); process.exit(1); }
