// Arma los datos de los lugares emblemáticos desde hitos_osm.json.gz (© colaboradores de OpenStreetMap, ODbL):
//   node tools/hitos/construye.mjs
// data/hitos/indice.json (lo único que se pide antes de jugar): dónde está cada uno y qué planta queda despejada, por zona.
// data/hitos/datos.bin (gzip): contornos, hoyos, partes y juegos. En decímetros desde el origen de cada lugar.
import fs from 'node:fs';
import zlib from 'node:zlib';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const AQUI = path.dirname(fileURLToPath(import.meta.url)), REPO = path.join(AQUI, '../..');
const H = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(AQUI, 'hitos_osm.json.gz'))));
const porId = new Map(); for (const l of Object.values(H)) for (const o of l) porId.set(o.id, o);
// Los lugares del modo historia y el Costanera Center: contornos de OpenStreetMap vía Overture (ODbL). Las copas de agua traen solo el centro
// y la cancha de la Plaza Mario Palestro no está en el mapa: su lugar se miró en la foto aérea.
for (const [id, p] of Object.entries(JSON.parse(fs.readFileSync(path.join(AQUI, 'extra.json'))))) porId.set(id, { id, p });

// id de la ficha → contorno principal (o varios) y partes que usa
export const SEL = {
  nacional: { o: 'w28092600', hoyos: 'r8647176', p: ['w708502156'] },
  monumental: { o: 'w297163434', hoyos: 'r8641055' },
  santalaura: { o: 'w38622394', hoyos: 'r447657' },
  sancarlos: { o: 'w23672224', hoyos: 'r447642' },
  florida: { o: 'w39791043', hoyos: 'r9097044' },
  velodromo: { o: 'w236844639', hoyos: 'r8647179' },
  movistar: { o: 'w32864171', p: ['w1095042909'] },
  fantasilandia: { o: 'w182039757', juegos: true },
  planetario: { o: 'w405045346', p: ['w60776525'] },
  historianatural: { o: 'r1205050' },
  artequin: { o: 'w607199304' },
  mac: { o: 'w530129252' },
  bellasartes: { o: 'w944936374' },
  memoria: { o: 'w80216503' },
  biblioteca: { recorta: [[266, 6]], o: 'w173295662' },
  cousino: { o: 'w180191376' },
  vega: { recorta: [[195, 1], [285, 2], [20, 3]], o: 'w295912178' },
  uc: { recorta: [[322, 5]], o: 'r2314673', p: ['w1455212970', 'w1455212971', 'w1455212973'] },
  caupolican: { o: 'w41690263' },
  eao: { o: 'r8166006' },
  cousinomacul: { o: 'w530305071' },
  santarita: { o: 'w206651051' },
  sacramentinos: { recorta: [[82, 2.5]], o: 'w41691117', p: ['w1373865072'] },
  lourdes: { o: 'w60778987', p: ['w1219608508'] },
  salvador: { o: 'w180191510' },
  dominicos: { o: 'w1286862595' },
  recoletadominica: { o: 'w651768261' },
  recoletafranciscana: { o: 'r3438691' },
  gratitud: { recorta: [[75, 4.5]], o: 'w264856862' },
  benedictino: { recorta: [[195, 3.5], [150, 2]], o: 'w116016676' },
  filomena: { o: 'w405360215' },
  sanbernardo: { o: 'w399060885' },
  consorcio: { o: 'w38889765' },
  santamaria: { o: 'w38618797' },
  marriott: { o: 'w754677061' },
  cepal: { o: 'r2034146', sinHoyos: true },
  innovacion: { o: 'w1387835690', mas: ['w1387835693', 'w1387835694'], p: ['w1387835690', 'w1387835693', 'w1387835694'] },
  caracol: { o: 'w307199781' },
  copadavila: { o: 'copa_davila' },
  copasantaolga: { o: 'copa_santaolga' },
  palestro: { o: 'cancha_palestro', mas: ['palestro_e', 'palestro_j1', 'palestro_j2', 'palestro_j3'], p: ['palestro_e', 'palestro_j1', 'palestro_j2', 'palestro_j3'] },
  metropac: { o: 'metro_pac', mas: ['metro_pac_patio'] },
  bocadepartamental: { o: 'dep_o', mas: ['dep_p'], p: ['dep_o', 'dep_p'] },
  bocanino: { o: 'nino_o', mas: ['nino_asc', 'nino_p'], p: ['nino_o', 'nino_asc', 'nino_p'] },
  bocaovalle: { o: 'ova_o', mas: ['ova_p', 'ova_asc'], p: ['ova_o', 'ova_p', 'ova_asc'] },
  metrovalledor: { o: 'valledor' },
  ga5986: { o: 'ga5986', mas: ['ga5986_f', 'ga5986_t'], p: ['ga5986_f', 'ga5986_t'] },
  ochagavia: { o: 'och_placa', mas: ['och_t1', 'och_t2'], p: ['och_t1', 'och_t2'] },
  costanera: { o: 'cc_mall', mas: ['cc_torre', 'cc_t4', 'cc_t3', 'cc_t1'], p: ['cc_torre', 'cc_t4', 'cc_t3', 'cc_t1', 'cc_p30', 'cc_p36', 'cc_p41'] },
};

// Los anillos de una relación vienen en tramos: se cosen.
function anillos(o, rol) {
  if (o.p) return rol === 'inner' ? [] : [o.p];
  const t = o.anillos.filter(([r]) => (r === 'inner') === (rol === 'inner')).map(([, p]) => [...p]), sale = [], d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  while (t.length) {
    let a = t.shift();
    for (let i = 0; i < t.length && d(a[0], a.at(-1)) > 0.3; i++) {
      if (d(t[i][0], a.at(-1)) < 0.3) a = a.concat(t.splice(i, 1)[0].slice(1)); else if (d(t[i].at(-1), a.at(-1)) < 0.3) a = a.concat(t.splice(i, 1)[0].reverse().slice(1)); else continue;
      i = -1;
    }
    sale.push(a);
  }
  return sale;
}
const area = (p) => { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += (p[j][0] - p[i][0]) * (p[j][1] + p[i][1]); return Math.abs(s / 2); };
const abre = (p) => (p.length > 2 && Math.hypot(p[0][0] - p.at(-1)[0], p[0][1] - p.at(-1)[1]) < 0.3 ? p.slice(0, -1) : p); // sin repetir el primer punto
const mayor = (l) => abre(l.sort((a, b) => area(b) - area(a))[0]);
function simple(p, tol) {
  if (p.length < 6) return p;
  const corta = (a, b, l) => {
    let m = 0, k = 0; const [ax, az] = p[a], [bx, bz] = p[b % p.length], dx = bx - ax, dz = bz - az, n = dx * dx + dz * dz || 1;
    for (let i = a + 1; i < b; i++) { const t = Math.max(0, Math.min(1, ((p[i][0] - ax) * dx + (p[i][1] - az) * dz) / n)), d = Math.hypot(p[i][0] - ax - dx * t, p[i][1] - az - dz * t); if (d > m) { m = d; k = i; } }
    if (m > tol) { corta(a, k, l); l.push(p[k]); corta(k, b, l); }
  };
  const mitad = p.length >> 1, l = [p[0]];
  corta(0, mitad, l); l.push(p[mitad]); corta(mitad, p.length, l);
  return l;
}

const datos = {}, indice = [];
for (const [id, s] of Object.entries(SEL)) {
  const falta = [s.o, ...(s.p || []), ...(s.mas || []), ...(s.hoyos ? [s.hoyos] : [])].filter((k) => !porId.has(k));
  if (falta.length) { console.log('SALTADO', id, 'falta en OSM:', falta.join(' ')); continue; }
  let o = mayor(anillos(porId.get(s.o), 'outer'));
  // donde el contorno se monta en la calzada, la vereda o un estacionamiento del juego (lo dice revisa.mjs), se mete unos metros
  const cortes = [];
  for (const [az, m] of s.recorta || []) {
    const nx = Math.sin((az * Math.PI) / 180), nz = -Math.cos((az * Math.PI) / 180), tope = Math.max(...o.map(([x, z]) => x * nx + z * nz)) - m;
    const corta = (p) => p.map(([x, z]) => { const d = x * nx + z * nz - tope; return d > 0 ? [x - nx * d, z - nz * d] : [x, z]; });
    cortes.push(corta); o = corta(o);
  }
  const recortado = (p) => cortes.reduce((q, f) => f(q), p);
  const xs = o.map((q) => q[0]), zs = o.map((q) => q[1]), x0 = Math.round((Math.min(...xs) + Math.max(...xs)) / 2), z0 = Math.round((Math.min(...zs) + Math.max(...zs)) / 2);
  const plano = (p) => p.flatMap(([x, z]) => [Math.round((x - x0) * 10), Math.round((z - z0) * 10)]);
  const hoyos = s.sinHoyos ? [] : (s.hoyos ? anillos(porId.get(s.hoyos), 'inner') : anillos(porId.get(s.o), 'inner')).map(abre).filter((p) => p.length > 2);
  const d = { x: x0, z: z0, o: plano(o) };
  if (hoyos.length) d.i = hoyos.map(plano);
  if (s.p) d.p = Object.fromEntries(s.p.map((k) => [k, plano(recortado(mayor(anillos(porId.get(k), 'outer'))))]));
  if (s.juegos) {
    d.j = [];
    for (const j of H.juego) {
      const p = j.p || anillos(j, 'outer')[0], cx = p.reduce((a, q) => a + q[0], 0) / p.length, cz = p.reduce((a, q) => a + q[1], 0) / p.length;
      if (Math.abs(cx - x0) > 135 || Math.abs(cz - z0) > 210) continue;
      const k = j.t.roller_coaster === 'track' ? 'track' : j.t.attraction;
      d.j.push({ k, n: j.t.name || '', p: plano(k === 'track' ? p : abre(p)) });
    }
  }
  datos[id] = d;
  const despeja = [o, ...(s.mas || []).map((k) => mayor(anillos(porId.get(k), 'outer')))];
  const r = Math.max(...despeja.flat().map(([x, z]) => Math.hypot(x - x0, z - z0)));
  indice.push([id, x0, z0, Math.ceil(r), despeja.map((p) => plano(simple(p, 1.2)).map((v) => Math.round(v / 10)))]);
}
// qué lugares tocan cada zona de 4 km
const zonas = {};
for (const [id, x, z, r] of indice) for (let i = Math.floor((x - r) / 4096); i <= Math.floor((x + r) / 4096); i++) for (let j = Math.floor((z - r) / 4096); j <= Math.floor((z + r) / 4096); j++) (zonas[i + '_' + j] ||= []).push(id);
const salida = path.join(REPO, 'data/hitos'); fs.mkdirSync(salida, { recursive: true });
fs.writeFileSync(path.join(salida, 'indice.json'), JSON.stringify({ lugares: indice, zonas }));
fs.writeFileSync(path.join(salida, 'datos.bin'), zlib.gzipSync(JSON.stringify(datos), { level: 9 }));
for (const f of ['indice.json', 'datos.bin']) console.log(f, fs.statSync(path.join(salida, f)).size, 'bytes');
console.log(indice.length, 'lugares en', Object.keys(zonas).length, 'zonas');
