// Color de muro de los edificios que se ven en una foto de calle libre: tools/relevamientos/muros_observados.csv → src/muros_vistos.js.
//   node tools/build_muros.mjs
// De la foto se toma el tono. La claridad depende de la luz de ese día: el muro se lleva a una exposición entre L 55 y 85 (a la sombra no se
// vuelve oscuro) y la claridad pesa la mitad al buscar el tono de PAREDES más parecido. Un color casi gris (croma < 14), o azulado en una foto sin sol, queda en blanco, crema,
// gris o piedra: el azul que le pone la sombra no es del muro. Los valores casi blancos o casi negros (L > 95 o L < 12) no se usan.
import fs from 'node:fs';
import { PAREDES } from '../src/pueblos.js';
const RAIZ = new URL('../', import.meta.url), lab = ([r, g, b]) => { const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116), X = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047), Y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), Z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883); return [116 * Y - 16, 500 * (X - Y), 200 * (Y - Z)]; };
const lin = (h) => [1, 3, 5].map((i) => { const c = parseInt(h.slice(i, i + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }), P = PAREDES.map((p, i) => (i === 10 ? [0.33, 0.07, 0.05] : p)).map((p) => lab(p.map((v) => v / 0.82)));
const NUEVOS = { madera: 17, granate: 18, ocre: 19, azul: 20 }; // en la columna luz: tonos que lo de siempre no alcanza, dichos por quien miró la foto
const e0 = (d) => !/^#[0-9a-f]{6}$/.test(d.muro_hex) || !(+d.x > 0 && +d.z > 0);
const filas = fs.readFileSync(new URL('tools/relevamientos/muros_observados.csv', RAIZ), 'utf8').trim().split(/\r?\n/), c = filas[0].split(','), o = []; let fuera = 0;
for (const f of filas.slice(1)) {
  const d = Object.fromEntries(f.split(',').map((v, i) => [c[i], v])), q = lab(lin(d.muro_hex)); if (q[0] > 95 || q[0] < 12) { fuera++; continue; }
  if (e0(d)) throw new Error('color mal escrito: ' + f);
  const L = Math.min(85, Math.max(55, q[0])), k = (L + 16) / (q[0] + 16), gris = Math.hypot(q[1], q[2]) * k < 14 || (q[2] < -2 && d.luz === 'apagada');
  const e = P.slice(0, 16).map((p, i) => (gris && ![0, 1, 4, 5].includes(i) ? Infinity : Math.hypot((p[0] - L) / 2, p[1] - q[1] * k, p[2] - q[2] * k)));
  let n = e.indexOf(Math.min(...e)); if (d.luz === 'oscuro') n = 16; else if (d.luz in NUEVOS) n = NUEVOS[d.luz]; // muro café oscuro de verdad, no a la sombra: lo dijo quien miró la foto
  o.push(`${(+d.x).toFixed(1)}, ${(+d.z).toFixed(1)}, ${n}`);
}
const t = o.reduce((l, x) => { if (l.length && l[l.length - 1].length + x.length < 140) l[l.length - 1] += ', ' + x; else l.push(x); return l; }, []);
fs.writeFileSync(new URL('src/muros_vistos.js', RAIZ), `// Hecho por tools/build_muros.mjs: edificios cuyo muro se ve en una foto libre. x, z del centro de su huella (m del mundo) e índice de PAREDES.\nexport const VISTOS = [\n  ${t.join(',\n  ')},\n];\n`);
console.log({ filas: filas.length - 1, fuera, edificios: o.length });
