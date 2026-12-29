// Lectura de los binarios de una zona, sin dependencias: la usan el hilo principal (zones.js, corre.js) y zona-worker.js.

// Formato de data/zones/bin/<i>_<j>.bin (gzip), ver tools/build_zones.mjs:
//   u32 nTrees, u32 nBuildings
//   árboles:   u16 x, u16 z (1/16 m dentro de la zona), u8 altura (1/4 m), u8 radio de copa (1/8 m)
//   edificios: u16 x, u16 z (1/16 m), u8 largo, u8 ancho (1/2 m hasta 100 m, de a 4 m desde ahí), u8 rumbo (π/256),
//              u8 pisos (0 = sin dato)
const dim = (v) => (v <= 200 ? v / 2 : 100 + (v - 200) * 4);
export function decodeZone(buf, key, size) {
  const [i, j] = key.split('_').map(Number), x0 = i * size, z0 = j * size;
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const nt = dv.getUint32(0, true), nb = dv.getUint32(4, true);
  const trees = new Float32Array(nt * 4), bld = new Float32Array(nb * 6);
  let o = 8;
  for (let n = 0; n < nt; n++, o += 6) {
    trees[n * 4] = x0 + dv.getUint16(o, true) / 16; trees[n * 4 + 1] = z0 + dv.getUint16(o + 2, true) / 16;
    trees[n * 4 + 2] = buf[o + 4] / 4; trees[n * 4 + 3] = buf[o + 5] / 8;
  }
  for (let n = 0; n < nb; n++, o += 8) {
    bld[n * 6] = x0 + dv.getUint16(o, true) / 16; bld[n * 6 + 1] = z0 + dv.getUint16(o + 2, true) / 16;
    bld[n * 6 + 2] = dim(buf[o + 4]); bld[n * 6 + 3] = dim(buf[o + 5]); bld[n * 6 + 4] = (buf[o + 6] / 256) * Math.PI; bld[n * 6 + 5] = buf[o + 7];
  }
  return { trees, bld, x0, z0 };
}

// data/corre/<zona>.bin (formato en corre.js). id: la clave de cada edificio de la zona, en orden. Devuelve las que se mueven,
// ordenadas (claves, fuentes), los nodos y los árboles que se sacan, ordenados; null si el archivo es de otra versión.
const CAB = 9 * 9 * 4;
export function leeCorre(b, id) {
  const nb = id.length, fin = CAB + Math.ceil(nb / 4);
  if (b.length < fin || (b.length - fin) % 4) return null;
  const de = new Map(); for (let n = 0; n < nb; n++) { const f = (b[CAB + (n >> 2)] >> ((n & 3) * 2)) & 3; if (f) de.set(id[n], f); }
  const claves = Float64Array.from(de.keys()).sort(), fuentes = new Uint8Array(claves.length); for (let n = 0; n < claves.length; n++) fuentes[n] = de.get(claves[n]);
  const v = new DataView(b.buffer, b.byteOffset + fin), fuera = new Set(); for (let o = 0; o < b.length - fin; o += 4) fuera.add(v.getUint32(o, true));
  return { nodos: new Int8Array(b.slice(0, CAB).buffer), claves, fuentes, fuera: Uint32Array.from(fuera).sort() };
}
