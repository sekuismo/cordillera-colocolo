// Revisa TODOS los carteles de data/carteles/ contra lo que dibuja el juego.
//   node tools/carteles/mundo.mjs <carpeta>  &&  node tools/carteles/revisa.mjs <carpeta>
import fs from 'node:fs';
import path from 'node:path';
import { abre, gz, zonasDe, ruta, RAIZ } from './consultas.mjs';
import { leer, PLACA, LIENZO, OBRA, CAMINERO, DE_SENAL } from '../../src/carteles_datos.js';

const M = await abre(process.argv[2]), fallas = {}, ej = {};
const falla = (t, o) => { fallas[t] = (fallas[t] || 0) + 1; (ej[t] ||= []).length < 4 && ej[t].push([o.t, +o.x.toFixed(1), +o.z.toFixed(1)]); };
let n = 0, bytes = 0; const vistas = new Map();
for (const [f, i, k] of zonasDe('data/carteles')) {
  bytes += fs.statSync(ruta(f)).size;
  const b = gz(f);
  for (const o of leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), i, k)) {
    n++;
    if (DE_SENAL(o.t)) { // repetidas: mismo tipo, mismo sentido, a menos de 10 m
      const c = o.t + ':' + Math.floor(o.x / 64) + ',' + Math.floor(o.z / 64); let l = vistas.get(c); if (!l) vistas.set(c, (l = []));
      if (l.some((q) => Math.hypot(q.x - o.x, q.z - o.z) < 10 && Math.cos(q.yaw - o.yaw) > 0.7)) falla('repetida', o);
      l.push(o); }
    if (o.t === PLACA || o.t === LIENZO) { if (!o.texto) falla('sin_texto', o); }
    if (o.t === PLACA || o.t === LIENZO || o.t === OBRA) { // plano en un muro o reja: se mira el frente, a 30 cm
      const nx = Math.sin(o.yaw), nz = Math.cos(o.yaw);
      if (M.streets.pisa(o.x, o.z, 0)) falla('calzada', o);
      if (M.bloque(o.x + nx * 0.3, o.z + nz * 0.3)) falla('bloque', o);
      if (M.casa(o.x + nx * 0.3, o.z + nz * 0.3)) falla('casa', o);
      if (M.edificio(o.x + nx * 0.3, o.z + nz * 0.3)) falla('edificio', o);
      if (M.arbol(o.x + nx * 0.3, o.z + nz * 0.3, 0.6)) falla('arbol', o);
    } else {
      const q = M.estorba(o.x, o.z, 0.1); if (q) falla(q, o);
      if (o.t === CAMINERO && (await M.enVereda(o.x, o.z))) falla('caminero_en_vereda', o);
      if (M.arbol(o.x, o.z, 1.0)) falla('arbol', o);
      if (M.cierro(o.x, o.z, 1.1) || M.casa(o.x, o.z, 1.1)) falla('sin_paso', o);
    }
  }
}
const kb = bytes / 1024, indice = fs.statSync(path.join(RAIZ, 'data/carteles/index.json')).size;
console.log(JSON.stringify({ carteles: n, KB: +kb.toFixed(1), indiceBytes: indice, fallas, ejemplos: ej }));
process.exit(0);
