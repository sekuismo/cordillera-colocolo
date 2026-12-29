// Fuentes que usan el generador y el revisor: datos de OSM y lo del juego que no depende de armar las zonas.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL } from 'node:url';

export const lee = (f) => { const b = fs.readFileSync(f); return b[0] === 0x1f && b[1] === 0x8b ? zlib.gunzipSync(b) : b; };

export async function fuentes(repo) {
  const D = (f) => path.join(repo, 'data', f), imp = (f) => import(pathToFileURL(path.join(repo, 'src', f)).href);
  const osm = JSON.parse(lee(path.join(repo, 'tools/estacionamientos/osm.json.gz')));
  const manifest = JSON.parse(fs.readFileSync(D('manifest.json'), 'utf8'));
  // vías interiores: {k (0 asfalto, 1 adoquín, 2 tierra, 3 ciclovía, 4 peatonal), hw, p: [[x, z]…]}
  const interiores = [];
  {
    const B = lee(D('interiores.bin')), n = B.readUInt32LE(4); let o = 8, X = 0, Y = 0;
    const u = () => { let r = 0, s = 0, b; do { b = B[o++]; r |= (b & 127) << s; s += 7; } while (b > 127); return r; }, z = () => { const v = u(); return (v >>> 1) ^ -(v & 1); };
    for (let i = 0; i < n; i++) { const k = u(), hw = u() / 20, m = u(), p = []; for (let j = 0; j < m; j++) { X += z(); Y += z(); p.push([X * 0.2, Y * 0.2]); } interiores.push({ k, hw, p }); }
  }
  const portones = []; // {x, z, r}
  for (const f of ['portones.bin', 'portones_int.bin']) {
    const B = lee(D(f)), n = B.readUInt32LE(4); let p = 8 + n * 6;
    for (let k = 0; k < n; k++) {
      const q = 8 + k * 6, i = B.readUInt16LE(q), j = B.readUInt16LE(q + 2), c = B.readUInt16LE(q + 4);
      for (let e = 0; e < c; e++, p += 10) portones.push({ x: i * 4096 + B.readUInt16LE(p) / 16, z: j * 4096 + B.readUInt16LE(p + 2) / 16, r: B[p + 6] / 20 + 1 });
    }
  }
  {
    const B = lee(D('entradas.bin')), n = B.readUInt32LE(4); let p = 8 + n * 8;
    for (let k = 0; k < n; k++) {
      const q = 8 + k * 8, i = B.readUInt16LE(q), j = B.readUInt16LE(q + 2);
      for (const [cuantos, marcas] of [[B.readUInt16LE(q + 4), 1], [B.readUInt16LE(q + 6), 0]]) {
        let x = 0, z = 0;
        for (let e = 0; e < cuantos; e++) { x = (x + B.readUInt16LE(p + e * 2)) % 65536; z = (z + B.readUInt16LE(p + cuantos * 2 + e * 2)) % 65536; portones.push({ x: i * 4096 + x / 8 - 64, z: j * 4096 + z / 8 - 64, r: B[p + cuantos * 5 + e] / 10 + 0.6 }); }
        p += cuantos * (marcas ? 7 : 6);
      }
    }
  }
  const F = await imp('canchas_datos.js'), canchas = [];
  for (const k of JSON.parse(fs.readFileSync(D('canchas/index.json'), 'utf8'))) {
    const b = lee(D(`canchas/${k}.bin`)), [i, j] = k.split('_').map(Number);
    canchas.push(...F.leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), i, j));
  }
  const cruces = [];
  { const B = fs.readFileSync(D('cruces.bin')); for (let o = 0; o + 12 <= B.length; o += 12) cruces.push([B.readInt32LE(o) / 10, B.readInt32LE(o + 4) / 10]); }
  const pois = (key) => { const f = D(`zones/pois/${key}.json`); if (!fs.existsSync(f)) return []; const [i, j] = key.split('_').map(Number); return JSON.parse(fs.readFileSync(f, 'utf8')).map(([n, t, x, z]) => [n, t, i * 4096 + x, j * 4096 + z]); };
  return { osm, manifest, interiores, portones, canchas, F, cruces, pois, D, imp };
}
