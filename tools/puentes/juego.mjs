// El juego montado en Node (huella/arnes.mjs) con el suelo tallado, como lo ven los puentes.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { montar } from '../huella/arnes.mjs';

export async function juego(repo, busqueda = '') {
  const J = await montar({ repo, busqueda }), { hf, data, manifest } = J;
  const { Carve, makeBase, CLASSES } = await import(pathToFileURL(path.join(repo, 'src/carve.js')).href);
  const lineas = {}; for (const k of CLASSES) if (data.lines[k]) lineas[k] = data.lines[k];
  hf.carve = Carve.build({ lines: lineas, bridges: data.infra.bridges, manifest, base: makeBase(manifest, data.core, data.ctx), flat: data.urban ? data.urban.map(({ rect: [x0, z0, x1, z1] }) => ({ x0, z0, x1, z1, drop: 0.35 })) : null });
  return J;
}
