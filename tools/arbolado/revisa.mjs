// Revisa en Node, con los datos reales, que el arbolado no mueva ni agregue árboles, qué especie queda, cuánto miden de
// ancho las copas, dónde van las tazas y cuánto cuesta. Un pedazo por proceso:
//   node tools/arbolado/revisa.mjs huella <de> <n> salida.json      (pedazo «de» de «n» de las 950 zonas)
//   node tools/arbolado/revisa.mjs junta salida*.json
//   node tools/arbolado/revisa.mjs tiempo <zona...>   o   tiempo pedazo <de> <n>
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { montar } from '../huella/arnes.mjs';

const [modo, ...r] = process.argv.slice(2), repo = fileURLToPath(new URL('../..', import.meta.url));
if (modo === 'uno') { // los árboles de unas zonas, con o sin arbolado: (x, z, alto) ordenados y su huella de lo demás
  const [lista, busqueda, salida] = r, J = await montar({ repo, busqueda }), out = {};
  for (const k of JSON.parse(fs.readFileSync(lista, 'utf8'))) {
    const z = await J.zona(k, { cierros: true, crudo: true }), A = [], P = z.plantas || {}, esp = {};
    for (const [n, a] of Object.entries(P)) for (let i = 0; i < a.length; i += 5) {
      const sc = a[i + 3], vk = a[i + 4], f = (vk * 5.7) % 1, kind = Math.floor(vk);
      const h = n === 'palma' ? sc * 2.65 : n === 'alto' ? sc * 4.9 * (0.9 + f * 0.25) : sc * 2.65 * (kind === 0 ? 0.76 : 0.9 + f * 0.35);
      A.push([a[i], a[i + 1], h]);
      if (n === 'arbol' && [5, 12].includes(J.props._cls(a[i], a[i + 1]))) { const id = J.props.idForma?.get('3:' + kind) || 'tipo' + kind, c = kind > 4 ? J.props.copaDe(kind) : null, e = c ? c.x + (c.y - c.x) * 0.45 : kind === 4 ? 0.96 : 1;
        const w = 2 * 1.0 * sc * e * (1 + 0.12 * (Math.floor(a[i + 2] / (2 * Math.PI)) % 16)); (esp[id] ||= []).push([+(w / h).toFixed(3), +h.toFixed(1), +w.toFixed(1)]); }
    }
    A.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2]);
    out[k] = { a: A, casa: z.sha.casa, cierro: z.sha.cierro, casas: z.casas, esp };
  }
  fs.writeFileSync(salida, JSON.stringify(out));
  process.exit(0);
}
if (modo === 'huella') {
  const [de, n, salida] = r, { spawnSync } = await import('node:child_process');
  const todas = fs.readdirSync(repo + '/data/zones/bin').filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)).sort().filter((_, i) => i % +n === +de);
  const res = { zonas: 0, arboles: 0, distintos: 0, casas: 0, esp: {} };
  for (let i = 0; i < todas.length; i += 40) {
    fs.writeFileSync(salida + '.lista', JSON.stringify(todas.slice(i, i + 40)));
    const [a, b] = ['?arbolado=0', ''].map((q) => { const p = spawnSync(process.execPath, ['--max-old-space-size=3000', fileURLToPath(import.meta.url), 'uno', salida + '.lista', q, salida + '.tmp'], { encoding: 'utf8' }); if (p.status) throw new Error(p.stderr.slice(-800)); return JSON.parse(fs.readFileSync(salida + '.tmp', 'utf8')); });
    for (const k of Object.keys(a)) {
      const A = a[k].a, B = b[k].a; res.zonas++; res.arboles += B.length;
      let d = Math.abs(A.length - B.length); for (let j = 0; j < Math.min(A.length, B.length); j++) if (A[j][0] !== B[j][0] || A[j][1] !== B[j][1] || Math.abs(A[j][2] - B[j][2]) > 0.05) d++;
      res.distintos += d; if (a[k].casa !== b[k].casa || a[k].cierro !== b[k].cierro) res.casas++;
      for (const [id, l] of Object.entries(b[k].esp)) for (const v of l) (res.esp[id] ||= []).push(v);
    }
  }
  fs.rmSync(salida + '.lista', { force: true }); fs.rmSync(salida + '.tmp', { force: true });
  fs.writeFileSync(salida, JSON.stringify(res)); console.log(salida, res.zonas, res.arboles, res.distintos, res.casas);
}
if (modo === 'tiempo') { // lo que cuesta vestir los árboles de cada celda, y que ninguna taza quede en calzada ni en casa
  const J = await montar({ repo }), P = J.props, ms = [], orig = P.dropZone.bind(P), v = P._viste; let gasto = 0, tazas = 0, calzada = 0, casa = 0, arboles = 0;
  P._viste = function (x, z, ...q) {
    const t = performance.now(), giro = v.call(this, x, z, ...q); gasto += performance.now() - t; arboles++;
    if (Math.floor(giro / (2 * Math.PI) / 16) % 2 === 1) { tazas++; const st = this.streets.nearest(x, z, 16); if (this.streets.pisa(x, z, 0.6)) calzada++; if (this.buildingNear(x, z, 0.6, 24)) casa++; }
    return giro;
  };
  const dc = P._deCalle; let gastoDe = 0, deCalle = 0; P._deCalle = function (...q) { const t = performance.now(), e = dc.apply(this, q); gastoDe += performance.now() - t; deCalle++; return e; };
  P.dropZone = (k) => { const C = P.types[3].cell; for (const c of P.real[3].keys()) { const i = Math.round(c / 65536); gasto = 0; P._realCell(3, i, c - i * 65536); ms.push(gasto); } orig(k); };
  const lista = r[0] === 'pedazo' ? fs.readdirSync(repo + '/data/zones/bin').filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)).sort().filter((_, i) => i % +r[2] === +r[1]) : r;
  for (const k of lista) await J.zona(k, { cierros: true });
  ms.sort((a, b) => a - b);
  console.log(JSON.stringify({ zonas: lista.length, celdas: ms.length, arboles, p50: +ms[ms.length >> 1].toFixed(3), p95: +ms[Math.floor(ms.length * 0.95)].toFixed(3), max: +ms.at(-1).toFixed(2), tazas, tazasEnCalzada: calzada, tazasEnCasa: casa, elegirEspecieMicrosegundos: +((gastoDe / deCalle) * 1000).toFixed(2) }));
}
if (modo === 'junta') {
  const t = { zonas: 0, arboles: 0, distintos: 0, casas: 0 }, esp = {};
  for (const f of r) { const j = JSON.parse(fs.readFileSync(f, 'utf8')); for (const k in t) t[k] += j[k]; for (const [id, l] of Object.entries(j.esp)) (esp[id] ||= []).push(l); }
  console.log(JSON.stringify(t));
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  for (const [id, l] of Object.entries(esp)) { const v = l.flat(), g = v.filter((x) => x[1] >= 12);
    console.log(id.padEnd(20), String(v.length).padStart(8), 'ancho/alto', med(v.map((x) => x[0])), g.length ? `· de 12 m o más: ancho mediano ${med(g.map((x) => x[2]))} m` : ''); }
}
