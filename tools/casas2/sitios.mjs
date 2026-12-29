// Elige 24 calles (comuna y ficha) y dónde pararse a mirar: escribe sitios.jsonl.  node tools/casas2/sitios.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { montar } from '../huella/arnes.mjs';
const repo = fileURLToPath(new URL('../..', import.meta.url)), aqui = path.join(repo, 'tools/casas2');
// [nombre, lat, lon, ficha buscada]
const QUIERO = [
  ['yungay', -33.441, -70.674, 'adobe'], ['brasil', -33.446, -70.667, 'adobe'], ['franklin', -33.474, -70.649, 'dfl2'], ['independencia', -33.424, -70.659, 'adobe'],
  ['providencia', -33.436, -70.615, 'inglesa'], ['nunoa', -33.455, -70.595, 'bungalow'], ['nunoa_chalet', -33.450, -70.603, 'chalet'], ['lascondes', -33.415, -70.565, 'bungalow'],
  ['barnechea', -33.355, -70.520, 'condominio'], ['lareina', -33.443, -70.548, 'mediterranea'], ['penalolen_alto', -33.475, -70.537, 'mediterranea'], ['chicureo', -33.283, -70.645, 'chilena'],
  ['recoleta', -33.400, -70.645, 'corvi'], ['quintanormal', -33.438, -70.700, 'dfl2'], ['maipu', -33.505, -70.770, 'villa80'], ['pudahuel', -33.445, -70.750, 'corvi'],
  ['cerronavia', -33.425, -70.735, 'auto'], ['quilicura', -33.365, -70.730, 'villa2000'], ['florida', -33.535, -70.585, 'villa80'], ['puentealto', -33.595, -70.585, 'social'],
  ['lapintana', -33.585, -70.630, 'social'], ['sanbernardo', -33.595, -70.705, 'solida'], ['paine', -33.808, -70.741, 'campo'], ['pirque', -33.668, -70.588, 'campo'],
];
const J = await montar({ repo }), C = await import(pathToFileURL(path.join(repo, 'src/casas_2.js')).href), { CASAS2 } = await import(pathToFileURL(path.join(repo, 'src/casas_fichas.js')).href);
const S = J.manifest.zones.size, sale = [];
let mapa = null; const suelta = J.props.dropZone.bind(J.props); J.props.dropZone = (k) => { mapa = new Map([...J.props.casas2].map(([z, m]) => [z, new Map(m)])); suelta(k); };
for (const [nombre, lat, lon, ficha] of QUIERO) {
  const tx = (lon + 70.8) * 92700, tz = (-33.05 - lat) * 110922, d = (await J.zona(`${Math.floor(tx / S)}_${Math.floor(tz / S)}`, { crudo: true })).datos, id = CASAS2.findIndex((f) => f.id === ficha);
  const casas = [];
  for (let i = 0; i < d.length; i += 5) { const c = mapa.get(Math.floor(d[i] / S) * 1024 + Math.floor(d[i + 1] / S))?.get(C.clave(d[i], d[i + 1])); if (c && d[i + 3] < 0) casas.push({ x: d[i], z: d[i + 1], g: d[i + 2], sc: d[i + 3], f: C.partes(c).ficha }); }
  const de = casas.filter((c) => c.f === id);
  let mejor = null, nota = -1e9;
  for (const c of de) {
    const dist = Math.hypot(c.x - tx, c.z - tz); if (dist > 1500) continue;
    const n = J.props.streets.nearest(c.x, c.z, 25); if (!n) continue;
    const L = Math.floor(-c.sc / 1000) / 10, W = (-c.sc % 1000) / 10, hueco = n.d - n.hw - Math.min(L, W) / 2; if (hueco < 1 || hueco > 9 || Math.max(L, W) > 18) continue;
    const vecinas = de.filter((o) => Math.hypot(o.x - c.x, o.z - c.z) < 30).length, v = vecinas * 30 - dist / 20 - n.hw * 4;
    if (v > nota) { nota = v; mejor = { c, n: { nx: n.nx, nz: n.nz, d: n.d, hw: n.hw, tx: n.tx, tz: n.tz } }; }
  }
  if (!mejor) { console.log('sin sitio', nombre, ficha, de.length); continue; }
  const { c, n } = mejor, atras = Math.min(n.d + n.hw * 0.7, n.d + 4), x = c.x - n.nx * atras + n.tx * 7, z = c.z - n.nz * atras + n.tz * 7; // al otro lado de la calzada, en diagonal
  const hx = c.x - n.tx * 2, hz = c.z - n.tz * 2, rumbo = (Math.atan2(hx - x, -(hz - z)) * 180 / Math.PI + 360) % 360;
  sale.push({ nombre, ficha, x: +x.toFixed(1), z: +z.toFixed(1), hx: +hx.toFixed(1), hz: +hz.toFixed(1), rumbo: Math.round(rumbo) });
  console.log(nombre, ficha, de.length, Math.round(x), Math.round(z), Math.round(rumbo));
}
fs.writeFileSync(path.join(aqui, 'sitios.jsonl'), sale.map((s) => JSON.stringify(s)).join('\n') + '\n');
process.exit(0);
