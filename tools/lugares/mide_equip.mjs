// Criterio 7: cuánto toma cada cuadro de armado (sin tarjeta gráfica), caminando por los lugares con más edificios.
//   node tools/lugares/mide_equip.mjs . [--lo]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { montar } from '../huella/arnes.mjs';

const repo = path.resolve(process.argv[2]), lo = process.argv.includes('--lo');
const J = await montar({ repo });
const { Equipamiento } = await import(pathToFileURL(path.join(repo, 'src/equipamiento.js')).href);
const E = new Equipamiento({ hf: J.hf, manifest: J.manifest, env: {}, shadowTex: null, calles: J.props.streets, liviano: lo });
await E.indice;
for (const k of E.hay) await E.zona(k);
// las 8 manzanas de 1 km con más edificios
const G = new Map(); for (const l of E.celdas.values()) for (const o of l) { const k = Math.floor(o.x / 1000) + ',' + Math.floor(o.z / 1000); G.set(k, (G.get(k) || 0) + 1); }
const sitios = [...G].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k]) => k.split(',').map((n) => +n * 1000 + 500));
const t = [], cam = { position: { x: 0, y: 0, z: 0 } };
let tris = 0;
for (const [x, z] of sitios) for (let paso = 0; paso < 600; paso++) { // 1,4 m por cuadro: un trote largo
  cam.position.x = x - 400 + paso * 1.4; cam.position.z = z;
  const trabaja = E.obra !== null, a = performance.now(); E.update(cam); const d = performance.now() - a;
  if (trabaja) t.push(d); tris = Math.max(tris, E.stats.tris);
}
t.sort((a, b) => a - b);
const q = (p) => +t[Math.floor((t.length - 1) * p)].toFixed(2);
console.log(JSON.stringify({ calidad: lo ? 'liviana' : 'alta', cuadrosConTrabajo: t.length, mediana: q(0.5), p95: q(0.95), p99: q(0.99), peor: q(1), trisMax: Math.round(tris), verticesMax: Math.round(tris * 3), tope: E.max }));
process.exit(0);
