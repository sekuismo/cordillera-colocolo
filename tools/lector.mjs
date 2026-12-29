// Lector común de los archivos de data/ en cualquiera de sus formatos (original o empaquetado .p).
//   import { lee } from './lector.mjs';   const bytes = await lee('data/lines.bin');   // contenido ya descomprimido
//   node tools/lector.mjs data/lines.bin.p > lines.raw                                 // para generadores en Python
// lee('x.bin') usa x.bin si existe y, si no, x.bin.p. Con un nombre terminado en .p lee ese paquete.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { encodeDem } from './codec.mjs';
import { FORMATOS, desempaca } from '../src/desempaca.js';

const worker = fs.readFileSync(new URL('../src/worker.js', import.meta.url), 'utf8');
export const { decodeDem2, rearmaLineas, decodeSuelo } = new Function('self', 'postMessage', 'fetch', worker + '\nreturn { decodeDem2, rearmaLineas, decodeSuelo };')({});

export async function abre(b) { // b: los bytes de un archivo de data/
  const magia = b.toString('latin1', 0, 4);
  if (magia === 'DEM2') { const d = decodeDem2(b); return zlib.gunzipSync(encodeDem(d.q, d.w, d.h, d.step)); }
  if (magia === 'PQL1') return Buffer.from(await rearmaLineas(new Uint8Array(b)));
  if (magia === 'PQS1') return Buffer.from(decodeSuelo(b));
  if (magia in FORMATOS) return Buffer.from(await desempaca(b));
  return b[0] === 31 && b[1] === 139 ? zlib.gunzipSync(b) : b;
}
export const lee = (f) => abre(fs.readFileSync(fs.existsSync(f) ? f : f + '.p'));

if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(await lee(process.argv[2]));
