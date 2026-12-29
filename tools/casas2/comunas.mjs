// Escribe src/casas_comunas.js: puntos de referencia por comuna. No hay límites comunales completos en el repo: la comuna de una
// casa se toma del punto más cercano (aproximada). Los puntos salen de las ferias libres del catastro (tools/ferias, con su
// comuna) y, donde no hay ferias, de los puntos a mano de abajo (lat, lon; supuestos).
import fs from 'node:fs';
import zlib from 'node:zlib';
const MANO = {
  'Santiago': [[-33.450, -70.660], [-33.440, -70.675], [-33.462, -70.648], [-33.437, -70.645]], 'Providencia': [[-33.431, -70.610], [-33.425, -70.615], [-33.440, -70.622]],
  'Ñuñoa': [[-33.456, -70.598], [-33.457, -70.610]], 'La Reina': [[-33.445, -70.545], [-33.450, -70.528], [-33.442, -70.560]],
  'Las Condes': [[-33.410, -70.560], [-33.415, -70.530], [-33.400, -70.510], [-33.425, -70.570]], 'Vitacura': [[-33.390, -70.575], [-33.383, -70.545], [-33.400, -70.595]],
  'Lo Barnechea': [[-33.355, -70.515], [-33.352, -70.535], [-33.368, -70.505]], 'Chicureo': [[-33.283, -70.645], [-33.270, -70.620], [-33.290, -70.670]],
  'Colina': [[-33.200, -70.675]], 'Huechuraba': [[-33.370, -70.635], [-33.365, -70.615]], 'Pirque': [[-33.670, -70.590], [-33.640, -70.560], [-33.700, -70.570]],
  'Buin': [[-33.733, -70.742], [-33.725, -70.715], [-33.735, -70.680], [-33.760, -70.780], [-33.700, -70.760]], 'Paine': [[-33.808, -70.741], [-33.775, -70.735], [-33.860, -70.750], [-33.840, -70.640], [-33.790, -70.680], [-33.880, -70.690], [-33.810, -70.820], [-33.900, -70.750]], 'Calera de Tango': [[-33.630, -70.785]],
  'San José de Maipo': [[-33.642, -70.353], [-33.600, -70.420]],
  'Peñaflor': [[-33.607, -70.878], [-33.590, -70.900]], 'Talagante': [[-33.664, -70.928], [-33.650, -70.960]], 'Padre Hurtado': [[-33.567, -70.815], [-33.575, -70.840]],
  'Isla de Maipo': [[-33.753, -70.900], [-33.740, -70.860], [-33.710, -70.920]], 'Lampa': [[-33.286, -70.875], [-33.230, -70.810], [-33.280, -70.820], [-33.300, -70.780]],
};
const F = JSON.parse(zlib.gunzipSync(fs.readFileSync(new URL('../ferias/ferias.json.gz', import.meta.url)))).ferias, G = {};
for (const f of F) (G[f.comuna] ||= []).push([f.x, f.z]);
for (const [c, l] of Object.entries(G)) { // a lo más 7 por comuna, los más separados entre sí
  const e = [l[0]]; while (e.length < Math.min(7, l.length)) { let m = null, d = -1; for (const p of l) { const q = Math.min(...e.map((a) => Math.hypot(a[0] - p[0], a[1] - p[1]))); if (q > d) { d = q; m = p; } } if (d < 200) break; e.push(m); }
  G[c] = e;
}
for (const [c, l] of Object.entries(MANO)) (G[c] ||= []).push(...l.map(([la, lo]) => [(lo + 70.8) * 92700, (-33.05 - la) * 110922]));
const sale = Object.keys(G).sort().map((c) => `  ['${c}', [${G[c].map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join(', ')}]],`).join('\n');
fs.writeFileSync(new URL('../../src/casas_comunas.js', import.meta.url), `// Generado por tools/casas2/comunas.mjs: puntos de referencia (x, z) por comuna; manda el más cercano. Es una comuna aproximada.
export const PUNTOS = [
${sale}
];
`);
console.log(Object.keys(G).length, 'comunas');
