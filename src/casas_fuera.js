// Casas que no son casas: la huella satelital era la losa de una cancha o una piscina (OpenStreetMap, ODbL). No se dibujan ni
// llevan cierro. data/canchas/fuera.bin: pares int32 (x, z) en dieciseisavos de metro, el centro final de cada una
// (tools/lugares/casas_fuera.py). ?canchas=0 las devuelve.
import { pideDespues } from './boton.js';
const clave = (x, z) => Math.round(x * 16) * 1e7 + Math.round(z * 16);

export function casasFuera(zones, props) {
  const fuera = new Set();
  const lista = pideDespues(new URL('../data/canchas/fuera.bin', import.meta.url)).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => {
    if (b) for (let v = new Int32Array(b), i = 0; i < v.length; i += 2) fuera.add(v[i] * 1e7 + v[i + 1]);
  }).catch(() => {});
  const poner = zones.onBin; // ninguna zona se arma antes de tener la lista
  zones.onBin = (key, d) => { const viva = zones.bins.get(key); lista.then(() => { if (zones.bins.get(key) === viva) poner(key, d); }); };
  props.falsa = (x, z) => fuera.has(clave(x, z));
}
