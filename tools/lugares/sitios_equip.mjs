// Elige lugares de cada clase repartidos por la región, desde el resumen del generador:
//   node tools/lugares/sitios_equip.mjs resumen.json > sitios.jsonl
import fs from 'node:fs';
const R = JSON.parse(fs.readFileSync(process.argv[2])).lugares;
const en = (l) => l.c[0] > 3000 && l.c[0] < 30000 && l.c[1] > 30000 && l.c[1] < 68000 && l.n && l.dist < 22;
const elegidos = [];
let s = 7;
const azar = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
function toma(nombre, f, n) {
  const l = R.filter((x) => en(x) && f(x));
  for (let k = 0, i = 0; k < n && i < 4000 && l.length; i++) {
    const x = l[Math.floor(azar() * l.length)];
    if (elegidos.some((e) => Math.hypot(e.c[0] - x.c[0], e.c[1] - x.c[1]) < 2500)) continue;
    elegidos.push({ ...x, nombre: `${nombre}${++k}` });
  }
}
toma('colegio', (x) => x.cls === 'colegio' && x.tp === 0 && !x.casa, 4);
toma('colegio_casa', (x) => x.cls === 'colegio' && x.tp === 0 && x.casa, 1);
toma('jardin', (x) => x.cls === 'colegio' && x.tp === 1, 1);
toma('capilla', (x) => x.cls === 'templo' && x.tp === 0, 2);
toma('parroquia', (x) => x.cls === 'templo' && x.tp === 1, 1);
toma('mormon', (x) => x.cls === 'templo' && x.tp === 2, 1);
toma('jehova', (x) => x.cls === 'templo' && x.tp === 3, 1);
toma('super', (x) => x.cls === 'tienda' && x.tp === 0, 2);
toma('mall', (x) => x.cls === 'tienda' && x.tp === 1, 1);
toma('hogar', (x) => x.cls === 'tienda' && x.tp === 2, 1);
toma('bomberos', (x) => x.cls === 'bomberos', 3);
toma('cesfam', (x) => x.cls === 'salud' && x.tp === 0, 2);
toma('hospital', (x) => x.cls === 'salud' && x.tp === 1, 1);
toma('carabineros', (x) => x.cls === 'policia', 1);
toma('sede', (x) => x.cls === 'publico' && x.tp === 1, 1);
toma('municipal', (x) => x.cls === 'publico' && x.tp === 0, 1);
toma('universidad', (x) => x.cls === 'universidad', 1);
toma('gimnasio', (x) => x.cls === 'deporte', 1);
for (const e of elegidos) console.log(JSON.stringify({ nombre: e.nombre, n: e.n, c: e.c, p: e.p, f: e.f, dist: e.dist }));
