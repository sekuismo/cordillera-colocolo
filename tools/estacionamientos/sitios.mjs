// Arma la lista de vistas: parado en el pasillo de una fila de puestos cercana al centro de cada recinto.
//   node tools/estacionamientos/sitios.mjs <carpeta de trabajo> <salida.json> <nombre:x,z:hora> …
import fs from 'node:fs';
import zlib from 'node:zlib';
import { leer, ANCHO, LARGO } from '../../src/estacionamientos_datos.js';
const [, , trabajo, salida, ...quiero] = process.argv;
const dir = new URL('../../data/estacionamientos/', import.meta.url), filas = [];
for (const k of JSON.parse(fs.readFileSync(new URL('index.json', dir)))) {
  const b = zlib.gunzipSync(fs.readFileSync(new URL(k + '.bin', dir))), [i, j] = k.split('_').map(Number);
  filas.push(...leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), i, j).filas);
}
const out = quiero.map((q) => {
  const [nombre, p, hora = '15'] = q.split(':'), [x, z] = p.split(',').map(Number);
  let m = null, md = Infinity;
  for (const f of filas) {
    const d = Math.hypot(f.x - x, f.z - z) - Math.min(f.n, 14) * 4;
    if (d < md) { md = d; m = f; }
  }
  const f = m, W = ANCHO[f.k], L = LARGO[f.k], rx = -f.az, rz = f.ax, atras = L / 2 + 3.2;
  const px = f.x - rx * 3 - f.ax * atras, pz = f.z - rz * 3 - f.az * atras; // en el pasillo, un poco antes de la fila
  const dx = rx + f.ax * 0.38, dz = rz + f.az * 0.38;
  return { nombre, x: +px.toFixed(1), z: +pz.toFixed(1), h: Math.round((Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360), hora: +hora, fila: f.k + 'x' + f.n };
});
fs.writeFileSync(salida, JSON.stringify(out, null, 1));
console.log(out.map((o) => JSON.stringify(o)).join('\n'));
