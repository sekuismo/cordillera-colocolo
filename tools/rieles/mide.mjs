// Los números de CRITERIO.md que salen en Node. Desde la raíz:
//   node tools/huella/dorada.mjs . antes.json --datos <dirA> --busqueda '?rieles=0&aeropuerto=0'
//   node tools/huella/dorada.mjs . despues.json --datos <dirB>
//   node tools/rieles/mide.mjs . <dirA> <dirB> [antes.json despues.json]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const [repo, dirA, dirB, hA, hB] = process.argv.slice(2).map((p) => path.resolve(p));
const { montar } = await import('../huella/arnes.mjs');
const J = await montar({ repo });
const imp = (f) => import(path.join(repo, 'src', f));
const { Rieles, ALTO_RIEL } = await imp('rieles.js'), { Aeropuerto } = await imp('aeropuerto.js');
const env = { uniforms: {}, hour: 14 };
const R = new Rieles({ hf: J.hf, manifest: J.manifest, env, shadowTex: null, calles: J.props.streets, liviano: false });
const A = new Aeropuerto({ hf: J.hf, manifest: J.manifest, env, shadowTex: null, liviano: false });
await R.indice; await A.carga();
for (const k of R.hay) await R.zona(k);

const osm = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(repo, 'tools/rieles/osm.json.gz'))));
const { sizeX, sizeZ } = J.manifest.core, enMundo = (x, z) => x >= 0 && z >= 0 && x <= sizeX && z <= sizeZ;
const dSeg = (x, z, ax, az, bx, bz) => { const ex = bx - ax, ez = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez || 1))); return Math.hypot(x - ax - ex * t, z - az - ez * t); };

// segmentos puestos (los propios de cada zona) en celdas de 64 m
const celdas = new Map(), segs = [];
const vistos = new Set();
for (const c of R.cuadros.values()) for (const [s] of c.vias) if (!vistos.has(s)) {
  vistos.add(s); segs.push(s);
  for (let i = Math.floor(Math.min(s.ax, s.bx) / 64); i <= Math.floor(Math.max(s.ax, s.bx) / 64); i++) for (let j = Math.floor(Math.min(s.az, s.bz) / 64); j <= Math.floor(Math.max(s.az, s.bz) / 64); j++) { const k = i * 100000 + j; let l = celdas.get(k); if (!l) celdas.set(k, (l = [])); l.push(s); }
}
const aVia = (x, z, m = 8) => { let d = 1e9; for (let i = Math.floor((x - m) / 64); i <= Math.floor((x + m) / 64); i++) for (let j = Math.floor((z - m) / 64); j <= Math.floor((z + m) / 64); j++) for (const s of celdas.get(i * 100000 + j) || []) d = Math.min(d, dSeg(x, z, s.ax, s.az, s.bx, s.bz)); return d; };

// 1. km
let hay = 0, puesto = 0;
for (const o of osm.rail) {
  if (o.t.tunnel === 'yes') continue;
  for (let i = 1; i < o.p.length; i++) {
    const [ax, az] = o.p[i - 1], [bx, bz] = o.p[i], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 10));
    for (let k = 0; k < n; k++) { const x = ax + ((bx - ax) * (k + 0.5)) / n, z = az + ((bz - az) * (k + 0.5)) / n; if (!enMundo(x, z)) continue; hay += l / n; if (aVia(x, z) < 1) puesto += l / n; }
  }
}
console.log(`1. vía puesta: ${(puesto / 1000).toFixed(1)} de ${(hay / 1000).toFixed(1)} km (${((100 * puesto) / hay).toFixed(1)} %)`);

// 2. cruces
for (const [clase, peaton] of [['level_crossing', 0], ['crossing', 1]]) {
  let total = 0, ok = 0, ras = 0, libre = 0, barreras = 0;
  for (const o of osm[clase]) {
    const [x, z] = o.p[0]; if (!enMundo(x, z) || aVia(x, z) > 3) continue; total++;
    const c = R.listaCruces.find((c) => { const u = (x - c.x) * c.ux + (z - c.z) * c.uz, v = -(x - c.x) * c.uz + (z - c.z) * c.ux; return Math.abs(v) < c.hw + 4 && u > c.a - 4 && u < c.b + 4; });
    if (!c) continue; ok++; if (c.peaton || c.barrera) barreras++;
    if (Math.abs(R.alto(x, z) - J.hf.height(x, z, true)) < 0.12) ras++;
    let pasa = true; // se cruza a pie: por la calzada en la calle, y en el peatonal con un zigzag entre las rejas
    if (!c.peaton) for (let u = c.a - 7; u <= c.b + 7; u += 0.25) {
      const v = Math.min(1.2, c.hw * 0.4), px = c.x + c.ux * u - c.uz * v, pz = c.z + c.uz * u + c.ux * v, y = J.hf.height(px, pz, true);
      const q = R.choca(px, pz, Math.max(y, R.piso(px, pz)), 0.33);
      if (Math.hypot(q[0] - px, q[1] - pz) > 0.05) pasa = false;
    }
    if (pasa) libre++;
  }
  console.log(`2. ${peaton ? 'peatonales' : 'cruces a nivel'}: ${ok}/${total} puestos, ${ras} a ras, ${libre} se cruzan${peaton ? '' : `, ${barreras} con barrera (el resto, crossing:barrier=no)`}`);
}

// 3. nada encima: cada casa final contra los ejes, con una cuenta aparte de la del juego
const lee = (dir, f) => { const p = path.join(dir, f); if (!fs.existsSync(p)) return new Float64Array(0); const b = fs.readFileSync(p); return new Float64Array(b.buffer, b.byteOffset, b.length / 8); };
const esquinas = (a, i) => {
  const q = -a[i + 3], L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1, rot = a[i + 2] % (2 * Math.PI), co = Math.cos(rot), si = Math.sin(rot), out = [];
  if (L <= 0) return out;
  for (let u = -1; u <= 1; u += 2 / Math.max(2, Math.ceil(L / 1.5))) for (let v = -1; v <= 1; v += 2 / Math.max(2, Math.ceil(W / 1.5))) out.push([a[i] + (co * u * L + si * v * W) / 2, a[i + 1] + (-si * u * L + co * v * W) / 2]);
  return out;
};
const enAero = (x, z) => A.arbol(x, z, -0.2);
let sobreVia = 0, sobrePista = 0, total = 0;
const sacadas = new Map(); let nSac = 0, nNuevas = 0, sacLejos = 0, cierrosNuevos = 0, cierrosSalen = 0;
for (const f of fs.readdirSync(dirB)) {
  const b = lee(dirB, f), a = lee(dirA, f);
  const clave = (v, i) => v[i].toFixed(2) + ',' + v[i + 1].toFixed(2) + ',' + (v[i + 3] | 0);
  if (f.endsWith('.casas.f64')) {
    for (let i = 0; i < b.length; i += 5) { total++; const E = esquinas(b, i); if (E.some(([x, z]) => aVia(x, z) < 2.5)) sobreVia++; else if (E.some(([x, z]) => enAero(x, z))) sobrePista++; }
    const quedan = new Set(); for (let i = 0; i < b.length; i += 5) quedan.add(clave(b, i));
    const habia = new Set();
    for (let i = 0; i < a.length; i += 5) {
      habia.add(clave(a, i));
      if (quedan.has(clave(a, i))) continue;
      nSac++; sacadas.set(f.split('.')[0], (sacadas.get(f.split('.')[0]) || 0) + 1);
      if (!esquinas(a, i).some(([x, z]) => aVia(x, z) < 3.2 || A.arbol(x, z, 3.5) || (R.planos.en(x, z) || []).length)) sacLejos++;
    }
    for (const k of quedan) if (!habia.has(k)) nNuevas++;
  } else if (f.endsWith('.cierros.f64')) {
    const de = new Set(); for (let i = 0; i < a.length; i += 5) de.add(clave(a, i));
    const a2 = new Set(); for (let i = 0; i < b.length; i += 5) { a2.add(clave(b, i)); if (!de.has(clave(b, i))) cierrosNuevos++; }
    for (const k of de) if (!a2.has(k)) cierrosSalen++;
  }
}
console.log(`3. casas: ${total}; sobre la vía ${sobreVia}, sobre pista o losa ${sobrePista}`);
console.log(`   salen ${nSac} casas en ${sacadas.size} zonas (${sacLejos} sin vía, andén, pista ni losa a la vista de esta cuenta); aparecen ${nNuevas}; cierros: salen ${cierrosSalen}, nuevos ${cierrosNuevos}`);
{ // árboles que quedan
  let arboles = 0, malos = 0, maloA = 0;
  const suelta = J.props.dropZone.bind(J.props);
  J.props.dropZone = (k) => { for (const t of [3, 6, 9]) for (const l of J.props.real[t].values()) for (let i = 0; i < l.length; i += 5) { arboles++; if (aVia(l[i], l[i + 1]) < 3) malos++; else if (A.arbol(l[i], l[i + 1], 0)) maloA++; } suelta(k); };
  const zonas = new Set([...R.hay, ...A.index.zonas]);
  for (const k of zonas) if (fs.existsSync(path.join(repo, `data/zones/bin/${k}.bin`))) await J.zona(k, { cierros: true });
  J.props.dropZone = suelta;
  console.log(`   árboles en esas zonas: ${arboles}; a menos de 3 m de una vía ${malos}, sobre pista o losa ${maloA}`);
}
if (hA && hB) {
  const a = JSON.parse(fs.readFileSync(hA)), b = JSON.parse(fs.readFileSync(hB)), s = (h, f) => Object.values(h.zonas).reduce((t, z) => t + f(z), 0);
  for (const [n, f] of [['casas', (z) => z.casas], ['árboles', (z) => z.n.arbol + z.n.alto + z.n.palma], ['cierros', (z) => z.n.cierro]]) console.log(`   huella ${n}: ${s(a, f)} -> ${s(b, f)} (${s(b, f) - s(a, f)}) en ${Object.keys(a.zonas).filter((k) => f(a.zonas[k]) !== f(b.zonas[k])).length} zonas`);
  console.log(`   torres y sus choques: ${JSON.stringify(a.ciudad) === JSON.stringify(b.ciudad) ? 'iguales' : 'CAMBIAN'}; conjuntos: ${s(a, (z) => z.n.conjunto)} -> ${s(b, (z) => z.n.conjunto)}`);
}
{ // torres del skyline que quedan sobre vía o pista (no se sacan)
  let v = 0, p = 0;
  for (const [x, z] of JSON.parse(fs.readFileSync(path.join(repo, 'data/skyline.json')))) { if (aVia(x, z) < 3) v++; else if (A.arbol(x, z, 0)) p++; }
  console.log(`   torres con el centro sobre vía: ${v}, sobre pista o losa: ${p}`);
}

// 4. rasante
{
  const d = []; let max = 0, min = 9, donde = null, n = 0;
  for (const s of segs) {
    if (s.via.f & 8) continue;
    for (let t = 0; t < s.l; t += 6) {
      const x = s.ax + s.ex * t, z = s.az + s.ez * t; if (!enMundo(x, z)) continue;
      const h = R._cota(s, t).y + ALTO_RIEL - J.hf.height(x, z, true); d.push(h);
      if (h > max) { max = h; donde = [Math.round(x), Math.round(z)]; } min = Math.min(min, h);
    }
  }
  d.sort((a, b) => a - b);
  console.log(`4. riel sobre el terreno (m): mínimo ${min.toFixed(3)}, mediana ${d[d.length >> 1].toFixed(2)}, p99 ${d[Math.floor(d.length * 0.99)].toFixed(2)}, máximo ${max.toFixed(2)} en ${donde}; ${d.length} puntos`);
}

// 6. armado: tiempo de cada cuadro en que se arma algo
for (const [nombre, m, sitios] of [['rieles', R, [[9350, 58900], [11215, 44700], [9547, 61750], [11384, 47151], [6640, 75660], [5848, 50318], [11180, 45400]]], ['aeropuerto', A, [[420, 38180], [1232, 36200], [23560, 44720], [10050, 57250]]]]) {
  const t = [];
  for (const [x, z] of sitios) {
    const cam = { position: { x, y: 500, z } };
    for (let i = 0; i < 2000; i++) {
      const antes = performance.now(); m.update(cam, 0.016); const d = performance.now() - antes;
      if (m.obra.obra || d > 0.3) t.push(d);
      if (i % 20 === 0) await new Promise((ok) => setTimeout(ok, 0));
      if (i > 30 && !m.obra.obra && !m.obra.sucio) break;
    }
  }
  t.sort((a, b) => a - b);
  console.log(`6. ${nombre}: cuadros armando ${t.length}; mediana ${t[t.length >> 1].toFixed(2)} ms, p95 ${t[Math.floor(t.length * 0.95)].toFixed(2)} ms, peor ${t[t.length - 1].toFixed(1)} ms`);
}

// 7. datos
const peso = (d) => fs.readdirSync(path.join(repo, d)).reduce((s, f) => s + fs.statSync(path.join(repo, d, f)).size, 0);
const ind = fs.statSync(path.join(repo, 'data/rieles/index.json')).size + fs.statSync(path.join(repo, 'data/aeropuerto/index.json')).size;
console.log(`7. datos nuevos: ${((peso('data/rieles') + peso('data/aeropuerto')) / 1024).toFixed(0)} KB; antes de jugar (índices): ${(ind / 1024).toFixed(1)} KB`);
process.exit(0);
