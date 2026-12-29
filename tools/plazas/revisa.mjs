// Revisa TODOS los lugares de data/plazas/ con el mismo código del juego: cada cosa, línea, sendero y cuadro de suelo.
//   node tools/plazas/revisa.mjs . <carpeta de la huella> [--procesos 4]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const [repo, huella] = process.argv.slice(2, 4).map((p) => path.resolve(p));
const op = (n, d) => { const i = process.argv.indexOf('--' + n); return i < 0 ? d : process.argv[i + 1]; };
const N = +op('procesos', 4), parte = op('parte', null);
if (parte === null) {
  const t0 = Date.now();
  const partes = await Promise.all(Array.from({ length: N }, (_, i) => new Promise((ok, mal) => {
    const h = spawn(process.execPath, ['--max-old-space-size=3000', fileURLToPath(import.meta.url), repo, huella, '--procesos', N, '--parte', i], { stdio: ['ignore', 'pipe', 'inherit'] });
    let s = ''; h.stdout.on('data', (d) => { s += d; }); h.on('close', (c) => (c ? mal(new Error('falló la parte ' + i)) : ok(JSON.parse(s.slice(s.indexOf('{"'))))));
  })));
  const suma = {}, choques = {}, ejemplos = [];
  for (const p of partes) { for (const [k, v] of Object.entries(p.suma)) suma[k] = (suma[k] || 0) + v; for (const [k, v] of Object.entries(p.choques)) choques[k] = (choques[k] || 0) + v; ejemplos.push(...p.ejemplos); }
  console.log(suma);
  console.log('choques:', Object.values(choques).reduce((a, b) => a + b, 0), choques);
  if (ejemplos.length) console.log(ejemplos.slice(0, 15).join('\n'));
  console.log(((Date.now() - t0) / 1000).toFixed(0), 's');
} else {
  const { mundo, enPoli } = await import('./mundo.mjs');
  const F = await import('../../src/plazas_datos.js'), { amuebla } = await import('../../src/plazas_armado.js');
  const zonas = JSON.parse(fs.readFileSync(path.join(repo, 'data/plazas/index.json'))).filter((_, i) => i % N === +parte);
  const lugares = zonas.flatMap((k) => { const b = zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data/plazas', k + '.bin'))); return F.leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ...k.split('_').map(Number)); });
  const G = 256, grilla = new Set();
  for (const o of lugares) for (let i = Math.floor((o.x0 - 8) / G); i <= Math.floor((o.x1 + 8) / G); i++) for (let j = Math.floor((o.z0 - 8) / G); j <= Math.floor((o.z1 + 8) / G); j++) grilla.add(i + ',' + j);
  const W = await mundo(repo, huella, (x, z) => grilla.has(Math.floor(x / G) + ',' + Math.floor(z / G))), { O, toca } = W;
  const THREE = await import('three');
  const { Plazas, carga } = await import(pathToFileURL(path.join(repo, 'src/plazas.js')).href); await carga();
  // las calles de verdad y las veredas, como las pregunta el juego
  const calles = { nearest(x, z) { let m = null; for (const s of O.calles.en(x, z)) { if (!s.calle) continue; const d = W.aTramo(x, z, s.ax, s.az, s.bx, s.bz); if (!m || d - s.hw < m.d - m.hw) m = { d, hw: s.hw }; } return m; } };
  const juego = { calles, veredas: { en: (x, z) => O.vereda(x, z) }, canchas: { ocupado: (x, z) => W.enCancha(x, z, 0) }, estac: { ocupado: (x, z) => W.enEstac(x, z, 0) }, rieles: { arbol: (x, z) => W.enVia(x, z) }, omite: null };

  function entra(o, paredes) {
    const P = 0.3, x0 = o.x0 - 3, z0 = o.z0 - 3, n = Math.ceil((o.x1 - o.x0 + 6) / P), m = Math.ceil((o.z1 - o.z0 + 6) / P), G2 = new Uint8Array(n * m);
    for (const l of paredes) for (let k = 2; k < l.p.length; k += 2) {
      const ax = l.p[k - 2], az = l.p[k - 1], bx = l.p[k], bz = l.p[k + 1], R = 0.33 + (l.tipo === F.MURO ? 0.15 : 0.05);
      for (let i = Math.max(0, Math.floor((Math.min(ax, bx) - R - x0) / P)); i <= Math.min(n - 1, Math.ceil((Math.max(ax, bx) + R - x0) / P)); i++) for (let j = Math.max(0, Math.floor((Math.min(az, bz) - R - z0) / P)); j <= Math.min(m - 1, Math.ceil((Math.max(az, bz) + R - z0) / P)); j++) if (W.aTramo(x0 + i * P, z0 + j * P, ax, az, bx, bz) < R) G2[i * m + j] = 1;
    }
    const pila = [], pon = (i, j) => { if (i >= 0 && j >= 0 && i < n && j < m && !G2[i * m + j]) { G2[i * m + j] = 2; pila.push(i * m + j); } };
    for (let i = 0; i < n; i++) { pon(i, 0); pon(i, m - 1); } for (let j = 0; j < m; j++) { pon(0, j); pon(n - 1, j); }
    while (pila.length) { const k = pila.pop(), i = (k / m) | 0, j = k % m; pon(i + 1, j); pon(i - 1, j); pon(i, j + 1); pon(i, j - 1); }
    // adentro: a más de 2 m del contorno, o el medio si es muy angosto
    let adentro = 0, llega = 0;
    for (let i = 0; i < n; i += 3) for (let j = 0; j < m; j += 3) if (enPoli(o.p, x0 + i * P, z0 + j * P) && G2[i * m + j] !== 1) { adentro++; if (G2[i * m + j] === 2) llega++; }
    return !adentro || llega / adentro > 0.5;
  }

  const suma = {}, choques = {}, ejemplos = [], mas = (k, n = 1) => (suma[k] = (suma[k] || 0) + n);
  const choca = (que, con, x, z) => { if (!con) return false; const k = que + ' en ' + con; choques[k] = (choques[k] || 0) + 1; if (ejemplos.length < 4) ejemplos.push(`${k}: ${x.toFixed(1)}, ${z.toFixed(1)}`); return true; };
  const punto = (que, x, z, r) => choca(que, toca(x, z, r), x, z);
  const rect = (que, c) => { const ux = Math.cos(c.a), uz = Math.sin(c.a), n = Math.ceil(c.L / 0.6), m = Math.ceil(c.W / 0.6); for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) { const u = (i / n - 0.5) * (c.L - 0.3), v = (j / m - 0.5) * (c.W - 0.3); if (punto(que, c.x + u * ux - v * uz, c.z + u * uz + v * ux, 0)) return; } };
  const NOMBRE = { 0: 'farol', 1: 'banca', 2: 'basurero', 3: 'arbusto', 4: 'macetero', 5: 'medidor', 6: 'letrero', 8: 'bebedero', 9: 'mesa', 10: 'círculo', 20: 'escaño', 21: 'techo', 22: 'baño', 23: 'cantero' };
  const RADIO = { 0: 0.12, 2: 0.2, 3: 0.3, 4: 0.6, 5: 0.3, 8: 0.2, 9: 0.6 };
  for (const o of lugares) {
    let n = 0;
    const { cosas, lineas } = amuebla(o, () => { const v = (o.bits[n >> 3] >> (n & 7)) & 1; n++; return v === 1; });
    if (n !== o.nbits) choca('lectura de respuestas descuadrada', 'datos', o.x0, o.z0);
    mas('lugares');
    let algo = cosas.length + lineas.length + o.lineas.filter((l) => l.tipo <= F.ASFALTO).length;
    if (!(o.marcas & F.SIN_SUELO)) algo++;
    if (algo) mas('lugares con algo');
    if (cosas.length || lineas.length) mas('lugares con muebles, setos o rejas');
    const area = Math.abs(o.p.reduce((s, _, i) => (i % 2 ? s : s + o.p[i] * o.p[(i + 3) % o.p.length] - o.p[(i + 2) % o.p.length] * o.p[i + 1]), 0)) / 2;
    if (o.clase === F.PLAZA && area >= 500 && area <= 3000) { mas('plazas de 500 a 3000'); if (cosas.some((c) => c.t === F.FAROL || c.t === F.BANCA)) mas('plazas de 500 a 3000 con farol o banca'); }
    for (const c of cosas) {
      mas('cosas'); const q = NOMBRE[c.t];
      if (W.enCementerio(c.x, c.z)) choca(q, 'cementerio', c.x, c.z);
      if (c.t === F.BANCA || c.t === F.LETRERO) { const ux = Math.cos(c.a), uz = Math.sin(c.a); for (const s of [-0.75, 0, 0.75]) if (punto(q, c.x + ux * s, c.z + uz * s, c.t === F.BANCA ? 0.22 : 0.05)) break; }
      else if (c.t === F.CIRCULO) { const r = c.v / 10; for (let i = 0; i < 16; i++) if (punto(q, c.x + Math.cos(i * 0.393) * r * 0.95, c.z + Math.sin(i * 0.393) * r * 0.95, 0)) break; }
      else if (F.conMedidas(c.t)) rect(q, c);
      else punto(q, c.x, c.z, RADIO[c.t]);
    }
    const todas = [...lineas, ...o.lineas.filter((l) => l.tipo <= F.ASFALTO || l.tipo === F.AGUA)];
    for (const l of todas) {
      const que = ['sendero', 'sendero', 'sendero', 'sendero', 'muro', 'reja', 'seto', 'bolardo', 'agua'][l.tipo];
      for (let i = 2; i < l.p.length; i += 2) {
        const ax = l.p[i - 2], az = l.p[i - 1], L = Math.hypot(l.p[i] - ax, l.p[i + 1] - az), m = Math.max(1, Math.ceil(L / 0.5));
        for (let k = 0; k <= m; k++) {
          const x = ax + ((l.p[i] - ax) * k) / m, z = az + ((l.p[i + 1] - az) * k) / m;
          mas('muestras de líneas');
          if (l.tipo <= F.ASFALTO) {
            // el sendero: solo el eje (lo ancho se corta en el juego contra calle y vereda); las vías de servicio son suyas
            const calle = calles.nearest(x, z);
            const con = O.casa(x, z) ? 'casa o edificio' : calle && calle.d < calle.hw - 0.3 ? 'calzada' : W.enCancha(x, z) ? 'cancha, juego o piscina' : W.enMonumento(x, z) ? 'monumento' : W.enVia(x, z) ? 'vía o andén' : W.enCementerio(x, z) ? 'cementerio' : '';
            choca(que, con, x, z);
          } else punto(que, x, z, l.tipo === F.SETO ? 0.2 : 0);
        }
      }
    }
    // nadie queda afuera: con reja o muro, desde fuera tiene que poder llegarse adentro (cuerpo de 33 cm de radio)
    const paredes = lineas.filter((l) => l.tipo === F.MURO || l.tipo === F.REJA);
    if (paredes.length) { mas('lugares con reja o muro'); if (entra(o, paredes)) mas('… a los que se puede entrar'); else choca('encierro', 'sin entrada', o.x0, o.z0); }
    if (o.marcas & F.SIN_SUELO) continue;
    // el suelo: se arma como en el juego (cerca) y ningún triángulo puede caer en la calzada ni en un cementerio
    const yo = Object.assign(Object.create(Plazas.prototype), juego, { hf: { height: () => 0 }, faroles: new Map(), tejas: new Map(), stats: {}, solidos: new Map() });
    o.listo = false; yo._prepara(o);
    for (const t of yo.tejas.values()) for (const e of t.lugares) {
      const M = { _v(x, y, z) { this.p.push(x, z); }, p: [] };
      for (const _ of yo._suelo(M, t, e, 0));
      for (let i = 0; i < M.p.length; i += 6) {
        const x = (M.p[i] + M.p[i + 2] + M.p[i + 4]) / 3, z = (M.p[i + 1] + M.p[i + 3] + M.p[i + 5]) / 3;
        mas('triángulos de suelo revisados');
        const calle = calles.nearest(x, z);
        if (calle && calle.d < calle.hw - 0.5) choca('suelo', 'calzada', x, z);
      }
    }
  }
  process.stdout.write(JSON.stringify({ suma, choques, ejemplos }));
}
