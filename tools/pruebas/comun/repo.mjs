// Lo común de las pruebas de Node. El juego se monta con lo que ya existe (huella/arnes.mjs y puentes/juego.mjs).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { juego } from '../../puentes/juego.mjs';

export const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
export const ruta = (...a) => path.join(REPO, ...a);
export const json = (f) => JSON.parse(fs.readFileSync(ruta(f), 'utf8'));

let montado;
// El juego real en Node, con el suelo tallado. Demora unos 6 s y se arma una vez por archivo de prueba.
export function monta() {
  return (montado ||= (async () => {
    const error = console.error; console.error = (...a) => { if (!String(a[0]).startsWith('THREE.Object3D.add')) error(...a); }; // las piezas que dibujan son de mentira en el arnés
    const J = await juego(REPO), m = J.manifest;
    J.xz = (lat, lon) => [(lon - m.core.west) * m.mPerDegLon, (m.core.north - lat) * m.mPerDegLat];
    return J;
  })());
}
// Azar con semilla: las mismas muestras en todas las corridas.
export function azar(semilla = 1) { let s = semilla >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
