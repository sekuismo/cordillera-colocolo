// Piloto del centro: baja de Overpass las vías, edificios, áreas y mobiliario del rectángulo → raw/centro/{vias,edif,areas}.json,
// y decodifica el relieve del juego → raw/dem_hi.u16 (build_centro.py lo usa para corregir el suelo).
// Uso: node tools/centro_osm.mjs [carpeta de salida]
import { original } from './suelo_original.mjs';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import { RAW, DATA } from './config.mjs';

const BB = '-33.4465,-70.6620,-33.4325,-70.6420', dir = path.resolve(process.argv[2] || path.join(RAW, 'centro'));
const HOSTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];
const Q = {
  vias: `way[highway](${BB});way[railway](${BB});way[barrier](${BB});node[highway](${BB});node[natural=tree](${BB});node[amenity~"^(bench|fountain|waste_basket)$"](${BB});node[historic](${BB});`,
  edif: `way[building](${BB});relation[building](${BB});way["building:part"](${BB});relation["building:part"](${BB});`,
  areas: `nwr[landuse](${BB});nwr[leisure](${BB});nwr[natural~"^(water|cliff|bare_rock|peak)$"](${BB});way[amenity](${BB});nwr[place=square](${BB});`,
};
await fs.mkdir(dir, { recursive: true });
for (const [n, q] of Object.entries(Q)) {
  let ok = false;
  for (let k = 0; k < 9 && !ok; k++) try {
    const r = await fetch(HOSTS[k % 3], { method: 'POST', headers: { 'User-Agent': 'cordillera-game-builder/1.0', 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'data=' + encodeURIComponent(`[out:json][timeout:90];(${q});out geom;`), signal: AbortSignal.timeout(100000) });
    const t = await r.text(); if (!r.ok || !t.trimStart().startsWith('{')) throw new Error(`HTTP ${r.status}`);
    const d = JSON.parse(t); if (d.remark) throw new Error(d.remark); // Overpass avisa así una respuesta incompleta
    await fs.writeFile(path.join(dir, `${n}.json`), t); console.log(n, d.elements.length, 'elementos'); ok = true;
  } catch (e) { console.warn(n, HOSTS[k % 3], e.message); await new Promise((r) => setTimeout(r, 3000 * (k + 1))); }
  if (!ok) throw new Error(`no se pudo bajar ${n}`);
}

// Si el DEM está horneado (hornear_suelo.mjs), el piloto se ajusta sobre el original, no sobre el suelo ya rebajado.
const origen = (await original(DATA, path.resolve(DATA, '..', 'raw', 'dem_original'), 'core_hi.dem')).buf; // falla si está horneado y no hay original
const b = zlib.gunzipSync(origen), dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
const w = dv.getUint32(4, true), h = dv.getUint32(8, true), q = new Uint16Array(w * h); let o = 16;
for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k++) { // mismo formato que decodeDem en src/worker.js
  let z = b[o++];
  if (z === 254) { z = b[o] | (b[o + 1] << 8); o += 2; } else if (z === 255) { z = b[o] | (b[o + 1] << 8) | (b[o + 2] << 16); o += 3; }
  const l = i ? q[k - 1] : 0, a = j ? q[k - w] : 0; q[k] = (i && j ? l + a - q[k - w - 1] : i ? l : a) + (z & 1 ? -((z + 1) >> 1) : z >> 1);
}
await fs.writeFile(path.join(dir, '..', 'dem_hi.u16'), Buffer.from(q.buffer)); console.log('dem', w, h);
