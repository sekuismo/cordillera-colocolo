// data/bordes/<zona>.bin: barandas, bandejones, rejas de recintos, muros de autopista, ciclovías, pilotes y rejas de árbol.
// Dónde hay calle, semáforo, colegio, recinto o ciclovía es del mapa; que ahí haya una baranda o una reja es una regla (supuesto).
//   node tools/huella/dorada.mjs . antes.json --datos <carpeta>
//   node tools/bordes/genera.mjs . <carpeta> [--zonas 4_12,5_15] [--procesos 4]
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as K from './comun.mjs';
const { ZONA, azar, estorba, casaEn, enVereda, avenida, bandejon, frentes } = K;

const [rep, hue, ...r] = process.argv.slice(2), op = (n, d) => { const i = r.indexOf('--' + n); return i < 0 ? d : r[i + 1]; };
const repo = path.resolve(rep), huella = path.resolve(hue), F = await import(pathToFileURL(path.join(repo, 'src/bordes_datos.js')).href);
const hijo = op('hijo');

if (!hijo) {
  const todas = op('zonas')?.split(',') || fs.readdirSync(huella).filter((f) => f.endsWith('.casas.f64')).map((f) => f.split('.')[0]);
  const P = Math.min(+op('procesos', 4), todas.length), tam = (k) => fs.statSync(path.join(huella, k + '.casas.f64')).size;
  const lotes = Array.from({ length: P }, () => ({ n: 0, k: [] }));
  for (const k of todas.sort((a, b) => tam(b) - tam(a))) { const l = lotes.reduce((a, b) => (b.n < a.n ? b : a)); l.k.push(k); l.n += tam(k) + 20000; }
  const partes = await Promise.all(lotes.map((l, i) => new Promise((ok, mal) => {
    const sal = path.join(huella, `bordes.parte${i}.json`);
    const h = spawn(process.execPath, ['--max-old-space-size=3600', fileURLToPath(import.meta.url), repo, huella, '--hijo', sal, '--zonas', l.k.join(',')], { stdio: 'inherit' });
    h.on('close', (c) => { if (c) return mal(new Error('proceso ' + i + ' salió con ' + c)); ok(JSON.parse(fs.readFileSync(sal))); fs.rmSync(sal); });
  })));
  const zonas = new Map();
  for (const it of partes.flat()) { const k = Math.floor(it[2] / ZONA) + '_' + Math.floor(it[3] / ZONA); let l = zonas.get(k); if (!l) zonas.set(k, (l = [])); l.push(it); }
  const D = path.join(repo, 'data/bordes'); fs.mkdirSync(D, { recursive: true });
  if (!op('zonas')) for (const f of fs.readdirSync(D)) fs.rmSync(path.join(D, f));
  let bytes = 0, n = 0; const cuenta = {};
  for (const [k, l] of [...zonas].sort()) {
    const [i, j] = k.split('_').map(Number);
    // por celda de 64 m y después por tipo: así comprime mejor y el orden no depende de los procesos
    l.sort((a, b) => Math.floor(a[2] / 64) - Math.floor(b[2] / 64) || Math.floor(a[3] / 64) - Math.floor(b[3] / 64) || a[0] - b[0] || a[2] - b[2] || a[3] - b[3] || a[4] - b[4]);
    const N = l.length, b = Buffer.alloc(8 + N * 10); b.write('BOR1'); b.writeUInt32LE(N, 4);
    let x = 0, z = 0;
    l.forEach(([t, p, X, Z, dx, dz], e) => {
      const qx = Math.min(32767, Math.max(0, Math.round((X - i * ZONA) * 8))), qz = Math.min(32767, Math.max(0, Math.round((Z - j * ZONA) * 8)));
      b[8 + e] = t; b[8 + N + e] = p; b.writeUInt16LE((qx - x) & 65535, 8 + N * 2 + e * 2); b.writeUInt16LE((qz - z) & 65535, 8 + N * 4 + e * 2);
      b.writeInt16LE(Math.round(dx * 8), 8 + N * 6 + e * 2); b.writeInt16LE(Math.round(dz * 8), 8 + N * 8 + e * 2); x = qx; z = qz;
      cuenta[F.NOMBRES[t]] ||= { n: 0, km: 0 }; cuenta[F.NOMBRES[t]].n++; if (!F.SUELTAS(t)) cuenta[F.NOMBRES[t]].km += Math.hypot(dx, dz) / 1000;
    });
    const gz = zlib.gzipSync(b, { level: 9 }); fs.writeFileSync(path.join(D, k + '.bin'), gz); bytes += gz.length; n += N;
  }
  const indice = fs.readdirSync(D).filter((f) => f.endsWith('.bin')).map((f) => f.slice(0, -4)).sort();
  fs.writeFileSync(path.join(D, 'index.json'), JSON.stringify(indice));
  for (const c of Object.values(cuenta)) c.km = +c.km.toFixed(1);
  console.log(cuenta, { zonas: zonas.size, piezas: n, KB: Math.round(bytes / 1000) });
  process.exit(0);
}

// ---------------------------------------------------------------- un proceso: sus zonas
const C = await K.carga(repo, huella);
const salida = [];
const puestas = new K.Rejilla(8); // para no encimar dos reglas
const gal = (() => { // qué construcciones son galpones (src/galpones.js)
  const b = zlib.gunzipSync(fs.readFileSync(path.join(repo, 'data/galpones.bin'))), Z = new Map(); let o = 0;
  const u = () => { let v = 0, s = 1, q; do { q = b[o++]; v += (q & 127) * s; s *= 128; } while (q > 127); return v; };
  for (let n = u(); n > 0; n--) { const i = u(), j = u(), m = u(), k = new Set(); let a = 0; for (let e = 0; e < m; e++) k.add((a += u())); Z.set(i + '_' + j, k); }
  return (x, z) => { const i = Math.floor(x / ZONA), j = Math.floor(z / ZONA), d = Z.get(i + '_' + j); return !!d && d.has(Math.round((x - i * ZONA) * 4) * 65536 + Math.round((z - j * ZONA) * 4)); };
})();

// Une módulos seguidos y derechos en tramos de hasta 24 m. Los tramos más cortos que `min` se botan.
function tira(t, p, min = 0) {
  let a = null, b = null;
  const cierra = () => {
    if (a) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l >= Math.max(min, 0.3)) salida.push([t, p, a[0], a[1], b[0] - a[0], b[1] - a[1]]); }
    a = b = null;
  };
  return {
    modulo(p0, p1, suelo = false) {
      const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]); if (l < 0.2 || l > 6) return cierra();
      const mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2;
      if (!suelo) {
        if (puestas.en(mx, mz).some((s) => K.aTramo(mx, mz, s) < 0.7)) return cierra();
        const s = { ax: p0[0], az: p0[1], l, ux: (p1[0] - p0[0]) / l, uz: (p1[1] - p0[1]) / l };
        puestas.pon(s, Math.min(p0[0], p1[0]) - 1, Math.min(p0[1], p1[1]) - 1, Math.max(p0[0], p1[0]) + 1, Math.max(p0[1], p1[1]) + 1);
      }
      if (a) {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]), cos = ((b[0] - a[0]) * (p1[0] - p0[0]) + (b[1] - a[1]) * (p1[1] - p0[1])) / (L * l || 1);
        if (Math.hypot(p0[0] - b[0], p0[1] - b[1]) < 0.3 && cos > 0.998 && L + l <= 24) { b = p1; return; }
        cierra();
      }
      a = p0; b = p1;
    },
    cierra,
  };
}
// ¿Se puede poner de p0 a p1? Se mira en las puntas, al medio y a los cuartos.
const libre = (Z, p0, p1, o) => [0, 0.25, 0.5, 0.75, 1].every((k) => !estorba(C, Z, p0[0] + (p1[0] - p0[0]) * k, p0[1] + (p1[1] - p0[1]) * k, o));
// ¿Quedan 1,2 m de vereda detrás (hacia n)?
const paso = (Z, x, z, nx, nz) => [0.55, 1.0, 1.5].every((d) => { const X = x + nx * d, Zz = z + nz * d; return !casaEn(C, Z, X, Zz, 0) && !Z.cierros.cerca(X, Zz, 0.12) && !C.cajas.en(X, Zz).some((q) => q.que !== 'casa' && K.enCaja(q, X, Zz, 0)); });
// Color (0 galvanizado, 1 verde, 2 amarillo) y cruz de San Andrés, parejos por sectores de 600 m.
const estilo = (x, z) => { const i = Math.floor(x / 600), j = Math.floor(z / 600), c = azar(i, j, 1); return (c < 0.55 ? 0 : c < 0.88 ? 1 : 2) | (azar(i, j, 2) < 0.4 ? 4 : 0); };

// Camina por la avenida desde (x, z) en el sentido (ux, uz), de s0 a s1, por la orilla del lado `lado`, y pone ahí la pieza.
function orilla(Z, t, p, e, dir, lado, s0, s1, dist = 0.35, min = 3) {
  const T = tira(t, p, min);
  let antes = null, puesto = 0, x = e.x + e.ux * dir * (s0 - 2), z = e.z + e.uz * dir * (s0 - 2), ux = e.ux * dir, uz = e.uz * dir;
  const nx0 = -e.uz * lado, nz0 = e.ux * lado;
  for (let s = s0; s <= s1; s += 2) {
    const a = avenida(C, x + ux * 2, z + uz * 2, ux, uz, 7, true); if (!a) break;
    const q = a.s, sg = Math.sign(q.ux * ux + q.uz * uz) || 1; ux = q.ux * sg; uz = q.uz * sg; x = a.px; z = a.pz;
    let nx = -q.uz, nz = q.ux; if (nx * nx0 + nz * nz0 < 0) { nx = -nx; nz = -nz; }
    let off = q.hw + dist, medio = false;
    const b = bandejon(C, q, x, z);
    if (b && b.nx * nx + b.nz * nz > 0.9 && b.gap < 2.4) { if (!b.canon) { antes = null; T.cierra(); continue; } off = q.hw + b.gap / 2; medio = true; }
    const pt = [x + nx * off, z + nz * off];
    const ok = !estorba(C, Z, pt[0], pt[1], { calzada: 0.12 }) && (medio || paso(Z, pt[0], pt[1], nx, nz));
    if (ok && antes && libre(Z, antes, pt, { calzada: 0.12 })) { T.modulo(antes, pt); puesto++; } else T.cierra();
    antes = ok ? pt : null;
  }
  T.cierra();
  return puesto;
}

function zonaUna(i, j) {
  const Z = K.zona(C, i, j);
  const cerca = [...C.colegios.map((o) => [o.puerta.x, o.puerta.z]), ...C.estaciones];
  // ---- esquinas con semáforo
  for (const e of K.esquinas(C, i, j)) {
    const junto = cerca.some(([x, z]) => Math.hypot(x - e.x, z - e.z) < 90);
    const prob = [0.4, 0.4, 0.4, 0.3, 0.15, 0.1][e.cls] + (junto ? 0.2 : 0);
    let puesto = 0;
    for (const dir of [1, -1]) for (const lado of [1, -1]) {
      const k = (dir > 0 ? 0 : 2) + (lado > 0 ? 0 : 1);
      if (azar(e.x, e.z, 10 + k) > prob) continue;
      puesto += orilla(Z, F.BARANDA, estilo(e.x, e.z), e, dir, lado, e.cruza + 5, e.cruza + 13 + azar(e.x, e.z, 20 + k) * 12);
    }
    if (puesto || azar(e.x, e.z, 41) > 0.12) continue; // en las fotos casi no hay pilotes
    const t = K.oriente(e.x, e.z) ? F.CADENA : F.BOLARDOS;
    for (const dir of [1, -1]) for (const lado of [1, -1]) if (azar(e.x, e.z, 30 + dir + lado * 3) < 0.75) orilla(Z, t, t === F.CADENA ? 0 : azar(e.x, e.z, 40) < 0.5 ? 2 : 0, e, dir, lado, e.cruza + 4.5, e.cruza + 10.5);
  }
  // ---- frente a colegios, centros comerciales y estaciones de Metro a la vista
  const aqui = (x, z) => Math.floor(x / ZONA) === i && Math.floor(z / ZONA) === j;
  const baranda = (o, lejos, max, p) => {
    let a = 0; for (let k = 0, m = o.P.length - 1; k < o.P.length; m = k++) a += o.P[m][0] * o.P[k][1] - o.P[k][0] * o.P[m][1];
    const fr = frentes(C, o.P, Math.sign(a), lejos, 2); if (!fr.length) return;
    fr.sort((u, v) => Math.hypot(u.x - o.puerta.x, u.z - o.puerta.z) - Math.hypot(v.x - o.puerta.x, v.z - o.puerta.z));
    const usadas = new Set();
    for (const f of fr) { // primero la calle de la puerta; si ahí no cabe, los otros frentes
      if (usadas.has(f.calle) || usadas.size > 3) continue; usadas.add(f.calle);
      const q = f.calle, t = Math.max(0, Math.min(q.l, (f.x - q.ax) * q.ux + (f.z - q.az) * q.uz)), e = { x: q.ax + q.ux * t, z: q.az + q.uz * t, ux: q.ux, uz: q.uz };
      const lado = (-q.uz) * (f.x - e.x) + q.ux * (f.z - e.z) > 0 ? 1 : -1;
      let n = 0; for (const dir of [1, -1]) n += orilla(Z, F.BARANDA, p, e, dir, dir > 0 ? lado : lado, 0, max / 2);
      if (n >= 4) return;
    }
  };
  for (const o of C.colegios) if (aqui(o.x, o.z) && azar(o.x, o.z, 42) < 0.6) baranda(o, 16, 30, (azar(o.x, o.z, 43) < 0.5 ? 2 : 0) | (azar(o.x, o.z, 3) < 0.3 ? 4 : 0));
  for (const o of C.malls) if (aqui(o.x, o.z)) baranda(o, 30, 50, estilo(o.x, o.z));
  for (const [x, z] of C.estaciones) if (aqui(x, z)) {
    const a = avenida(C, x, z, 1, 0, 40, true) || avenida(C, x, z, 0, 1, 40, true); if (!a) continue;
    for (const dir of [1, -1]) for (const lado of [1, -1]) orilla(Z, F.BARANDA, estilo(x, z) & 3, { x: a.px, z: a.pz, ux: a.s.ux, uz: a.s.uz }, dir, lado, 0, 24);
  }
  // ---- rejas altas de recintos
  const cerco = (frente, o, { hacia = [0, -0.15, -0.6, 0.4], portonEn = null } = {}) => {
    let T = null, lado = -1;
    frente.forEach((f, k) => {
      if (f.lado !== lado) { T?.cierra(); T = tira(o.t, o.p, 3); lado = f.lado; }
      if (portonEn !== null && Math.abs(k - portonEn) < 2) return T.cierra(); // el portón: se deja abierto
      for (const d of hacia) {
        let x = f.x + f.nx * d, z = f.z + f.nz * d, v;
        for (let n = 0; n < 8 && (v = enVereda(Z, x, z)) && v.s < v.total - 0.15; n++) { x -= f.nx * 0.6; z -= f.nz * 0.6; } // nunca en la vereda
        const p0 = [x - (f.ux * f.l) / 2, z - (f.uz * f.l) / 2], p1 = [x + (f.ux * f.l) / 2, z + (f.uz * f.l) / 2];
        if (!libre(Z, p0, p1, { calzada: 0.3, cierro: 2, casa: 0.1 }) || (enVereda(Z, x, z)?.s ?? 9) < 1.2) continue;
        const u = [p0, p1]; if (u[0][0] * f.ux + u[0][1] * f.uz > u[1][0] * f.ux + u[1][1] * f.uz) u.reverse();
        T.modulo(...u); return;
      }
      T.cierra();
    });
    T?.cierra();
  };
  for (const q of C.recintos) {
    const [x, z] = q.P[0]; if (!aqui(x, z)) continue;
    const fr = frentes(C, q.P, q.giro, 18); if (!fr.length) continue;
    const h = azar(x, z, 4), p = azar(x, z, 5) < 0.6 ? 0 : azar(x, z, 6) < 0.5 ? 1 : 2;
    const t = q.clase === 'automotora' ? (h < 0.75 ? F.REJA : F.MALLA) : q.clase === 'bodega' ? (h < 0.5 ? F.PANDERETA : h < 0.8 ? F.MALLA : F.REJA) : q.clase === 'chatarra' ? (h < 0.6 ? F.LATAS : F.PANDERETA) : q.clase === 'obra' ? (h < 0.55 ? F.LATAS : h < 0.8 ? F.MALLA : F.PANDERETA) : (h < 0.55 ? F.REJA : F.MALLA);
    cerco(fr, { t, p }, { portonEn: Math.floor(azar(x, z, 7) * fr.length), hacia: q.clase === 'bodega' ? [0, 0.5, 1.2, 2] : [0, -0.15, -0.6, -1.4, 0.4] });
  }
  // edificios públicos sin cierro, con antejardín
  for (const o of C.publicos) if (aqui(o.x, o.z)) {
    let a = 0; for (let k = 0, m = o.P.length - 1; k < o.P.length; m = k++) a += o.P[m][0] * o.P[k][1] - o.P[k][0] * o.P[m][1];
    const fr = frentes(C, o.P, Math.sign(a), 22, 2).filter((f) => Math.abs((f.x - o.puerta.x) * f.ux + (f.z - o.puerta.z) * f.uz) > 2.5);
    cerco(fr, { t: F.REJA, p: azar(o.x, o.z, 8) < 0.5 ? 0 : 1 }, { hacia: [4, 3, 2.2] });
  }
  // galpones retirados de la calle
  for (const [k, c] of new Set([...Z.casas.c.values()].flat()).entries()) {
    void k; if (!aqui(c.cx, c.cz) || c.hl * c.ha < 70 || !gal(c.cx, c.cz)) continue;
    const vx = -c.uz, vz = c.ux, P = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => [c.cx + c.ux * u * c.hl + vx * v * c.ha, c.cz + c.uz * u * c.hl + vz * v * c.ha]);
    let a = 0; for (let n = 0, m = 3; n < 4; m = n++) a += P[m][0] * P[n][1] - P[n][0] * P[m][1];
    const h = azar(c.cx, c.cz, 9);
    cerco(frentes(C, P, Math.sign(a), 20, 2), { t: h < 0.35 ? F.REJA : h < 0.6 ? F.MALLA : F.PANDERETA, p: azar(c.cx, c.cz, 5) < 0.6 ? 0 : 1 }, { hacia: [5, 4, 3, 2] });
  }
  // ---- bandejones, muros de autopista y rejas en las muestras de avenida
  const obj = {}; const de = (k, t, p, min) => (obj[k] ||= tira(t, p, min));
  const cierraTodo = () => { for (const k in obj) { obj[k].cierra(); delete obj[k]; } };
  let via = null, antes = null, largo = 0;
  const nariz = (c, b, hacia) => { // en la punta del bandejón que da a un cruce
    const x = c[0] + b.tx * hacia * 2.5, z = c[1] + b.tz * hacia * 2.5;
    if (!['calzada', 'cruce'].includes(estorba(C, Z, x, z, { calzada: 0.6 }))) return;
    if (puestas.en(c[0], c[1]).some((s) => s.nariz && Math.hypot(s.ax - c[0], s.az - c[1]) < 9)) return;
    puestas.pon({ ax: c[0], az: c[1], l: 0, ux: 1, uz: 0, nariz: true }, c[0] - 10, c[1] - 10, c[0] + 10, c[1] + 10);
    salida.push([F.NARIZ, 0, c[0], c[1], b.tx * hacia, b.tz * hacia]);
    if (b.gap >= 1.8) for (const s of [-1, 1]) salida.push([F.BOLARDOS, 2, c[0] - b.nx * s * 0.35, c[1] - b.nz * s * 0.35, -b.nx * s * (b.gap / 2 - 0.8), -b.nz * s * (b.gap / 2 - 0.8)]);
  };
  for (const m of K.muestras(C, i, j)) {
    const q = m.s;
    if (q !== via) { // los tramos consecutivos de una misma calle siguen la tira
      if (!via || q.id !== via.id + 1 || Math.hypot(q.ax - via.bx, q.az - via.bz) > 0.5) { cierraTodo(); antes = null; largo = 0; }
      via = q;
    }
    largo += m.d;
    // muro o reja donde la autopista da a las casas
    if (q.cls === 0 && q.ow) {
      const tx = q.ux * q.ow, tz = q.uz * q.ow, nx = -tz, nz = tx, p = [m.x + nx * (q.hw + 2.2), m.z + nz * (q.hw + 2.2)];
      const h = azar(Math.floor(m.x / 400), Math.floor(m.z / 400), 11), k = 'muro' + (h < 0.6);
      const vecinas = [6, 10, 14, 18, 22, 26].some((d) => casaEn(C, Z, p[0] + nx * d, p[1] + nz * d, 1));
      if (vecinas && !C.pantallas.cerca(p[0], p[1], 9) && !C.puentes.cerca(m.x, m.z, 5) && !estorba(C, Z, p[0], p[1], { calzada: 1, cierro: 5, reja: 6, casa: 2 })) {
        const p0 = [p[0] - tx, p[1] - tz], p1 = [p[0] + tx, p[1] + tz];
        if (libre(Z, p0, p1, { calzada: 0.8, cierro: 3 })) de(k, h < 0.6 ? F.MURO : F.REJA, 0, 8).modulo(p0, p1);
      }
    }
    const b = bandejon(C, q, m.x, m.z);
    let c = b && b.canon ? [m.x + b.nx * (q.hw + b.gap / 2), m.z + b.nz * (q.hw + b.gap / 2)] : null;
    if (c && estorba(C, Z, c[0], c[1], { calzada: Math.min(0.6, b.gap / 2 - 0.1), cierro: 0.5, casa: 0.5 })) c = null;
    if (antes && (!c || Math.hypot(c[0] - antes.c[0], c[1] - antes.c[1]) > m.d + 1.6)) { nariz(antes.c, antes.b, Math.sign((antes.b.tx * via.ux + antes.b.tz * via.uz)) || 1); antes = null; }
    if (!c) continue;
    if (!antes) { antes = { c, b }; nariz(c, b, -1); continue; }
    const p0 = antes.c, p1 = c; antes = { c, b };
    // cada muestra trae un módulo; si el sentido de la calle va contra el dibujo, se da vuelta para que la tira siga
    const h = azar(Math.floor(c[0] / 160), Math.floor(c[1] / 160), 12), oriente = K.oriente(c[0], c[1]);
    if (!enVereda(Z, c[0], c[1]) && b.gap <= 16 && b.gap >= 1 && !C.puentes.cerca(c[0], c[1], 3) && [[0, 0], [40, 0], [-40, 0], [0, 40], [0, -40]].some(([u, v]) => Z.casas.en(c[0] + u, c[1] + v).length)) {
      const ancho = Math.max(1, Math.min(63, Math.round((b.gap - 0.3) * 2))), suelo = oriente ? (azar(Math.floor(c[0] / 300), Math.floor(c[1] / 300), 13) < 0.8 ? 0 : 2) : h < 0.3 ? 0 : h < 0.65 ? 1 : 2;
      de('suelo' + suelo + '.' + ancho, F.SUELO, suelo | (ancho << 2), 2).modulo(p0, p1, true);
      for (const s of [-1, 1]) { const e = s * (b.gap / 2 - 0.14); de('sol' + s, F.SOLERA, 0, 2).modulo([p0[0] + b.nx * e, p0[1] + b.nz * e], [p1[0] + b.nx * e, p1[1] + b.nz * e], true); }
    }
    if (b.gap >= 2.2 && h < (oriente ? 0.45 : 0.25)) { if (largo % 22 < 18) de('seto', F.SETO, oriente ? 0 : 1, 3).modulo(p0, p1); else obj.seto?.cierra(); }
    else if (b.gap >= 1 && b.gap < 2.8 && q.cls <= 3 && h < 0.55) de('bar', F.BARANDA, estilo(c[0], c[1]), 5).modulo(p0, p1);
    else if (b.gap >= 1 && h > 0.95) {
      if (b.gap < 4) de('bol', F.BOLARDOS, azar(Math.floor(c[0] / 300), 0, 14) < 0.5 ? 2 : 0, 3).modulo(p0, p1);
      else for (const s of [-1, 1]) { const e = s * (b.gap / 2 - 0.5); const u = [p0[0] + b.nx * e, p0[1] + b.nz * e], v = [p1[0] + b.nx * e, p1[1] + b.nz * e]; if (libre(Z, u, v, { calzada: 0.3, cierro: 0.3 })) de('bol' + s, F.BOLARDOS, 0, 3).modulo(u, v); else obj['bol' + s]?.cierra(); }
    }
  }
  cierraTodo();
  // ---- mallas de caída de objetos en los pasos sobre autopistas
  for (const b of C.puentesL) {
    if (!aqui(b.P[0][0], b.P[0][1])) continue;
    const rangos = []; let s = 0;
    for (let k = 0; k + 1 < b.P.length; k++) {
      const [ax, az] = b.P[k], [bx, bz] = b.P[k + 1], l = Math.hypot(bx - ax, bz - az); if (!l) continue;
      for (let u = 0; u < l; u += 2) {
        const x = ax + ((bx - ax) * u) / l, z = az + ((bz - az) * u) / l;
        if (C.calles.en(x, z).some((q) => q.av && q.cls <= 1 && Math.abs(q.ux * (bx - ax) + q.uz * (bz - az)) / l < 0.7 && K.aTramo(x, z, q) < q.hw + 3)) rangos.push(s + u);
      }
      s += l;
    }
    if (!rangos.length) continue;
    const en = (d) => { let s0 = 0; for (let k = 0; k + 1 < b.P.length; k++) { const [ax, az] = b.P[k], [bx, bz] = b.P[k + 1], l = Math.hypot(bx - ax, bz - az); if (d <= s0 + l || k + 2 === b.P.length) { const u = (d - s0) / (l || 1); return [ax + (bx - ax) * u, az + (bz - az) * u, -(bz - az) / (l || 1), (bx - ax) / (l || 1)]; } s0 += l; } return null; };
    for (const lado of [-1, 1]) {
      const T = tira(F.MALLA_PUENTE, 0, 4); let antes = null, d0 = -9;
      for (const d of rangos) {
        const [x, z, nx, nz] = en(d), p = [x + nx * lado * (b.hw - 0.05), z + nz * lado * (b.hw - 0.05)];
        if (antes && d - d0 < 4.5) T.modulo(antes, p, true); else T.cierra();
        antes = p; d0 = d;
      }
      T.cierra();
    }
  }
  // ---- ciclovías junto a la calzada
  for (const c of C.ciclo) {
    if (!aqui(c.P[0][0], c.P[0][1])) continue;
    const T = new Map(), de = (k, t, p, min) => { let x = T.get(k); if (!x) T.set(k, (x = tira(t, p, min))); return x; };
    let antes = null;
    for (let k = 0; k + 1 < c.P.length; k++) {
      const [ax, az] = c.P[k], [bx, bz] = c.P[k + 1], l = Math.hypot(bx - ax, bz - az); if (l < 0.1) continue;
      const ux = (bx - ax) / l, uz = (bz - az) / l, n = Math.max(1, Math.round(l / 1.5));
      for (let e = 0; e <= n; e++) {
        const x = ax + (ux * l * e) / n, z = az + (uz * l * e) / n;
        let junto = null, md = c.hw + 3.2;
        for (const q of C.calles.en(x, z)) { if (Math.abs(q.ux * ux + q.uz * uz) < 0.85) continue; const d = K.aTramo(x, z, q) - q.hw; if (d < md) { md = d; junto = q; } }
        let pt = null, li = null;
        if (junto && md > 0.15) {
          let nx = -uz, nz = ux; const t = Math.max(0, Math.min(junto.l, (x - junto.ax) * junto.ux + (z - junto.az) * junto.uz));
          if ((junto.ax + junto.ux * t - x) * nx + (junto.az + junto.uz * t - z) * nz < 0) { nx = -nx; nz = -nz; }
          const d = Math.max(0, Math.min(c.hw, md - 0.15)), q = [x + nx * d, z + nz * d];
          if (!estorba(C, Z, q[0], q[1], { calzada: 0.1, cierro: 0.3 })) pt = q;
          li = [[x + nx * (d - 0.22), z + nz * (d - 0.22)], [x - nx * c.hw * 0.9, z - nz * c.hw * 0.9]];
        }
        const h = azar(Math.floor(x / 500), Math.floor(z / 500), 15), tipo = h < 0.35 ? F.TACHONES : h < 0.65 ? F.HITO : h < 0.85 ? F.TOPELLANTAS : F.SEGREGADOR;
        if (pt && antes?.pt && antes.tipo === tipo) de(tipo, tipo, 0, 3).modulo(antes.pt, pt); else for (const u of [F.TACHONES, F.HITO, F.TOPELLANTAS, F.SEGREGADOR]) T.get(u)?.cierra();
        if (li && antes?.li) for (const s of [0, 1]) { if (libre(Z, antes.li[s], li[s], { calzada: 0.05, cierro: 0, casa: 0 })) de('l' + s, F.LINEA, 0, 2).modulo(antes.li[s], li[s], true); else T.get('l' + s)?.cierra(); }
        else { T.get('l0')?.cierra(); T.get('l1')?.cierra(); }
        antes = { pt, li, tipo };
      }
    }
    for (const x of T.values()) x.cierra();
  }
  // ---- rejas de árbol en las veredas de avenida del oriente
  for (let k = 0; k < Z.arboles.length; k += 2) {
    const x = Z.arboles[k], z = Z.arboles[k + 1]; if (!K.oriente(x, z) || azar(x, z, 16) > 0.45) continue;
    const v = enVereda(Z, x, z); if (!v || v.s < 0.7 || (v.total - v.s < 1.9 && v.s < 1.9)) continue;
    let q = null; for (const s of C.calles.en(x, z)) if (s.av && K.aTramo(x, z, s) < s.hw + 7) { q = s; break; }
    if (!q || estorba(C, Z, x, z, { calzada: 0.7, casa: 1.9, cierro: 1.9 }) || puestas.en(x, z).some((s) => K.aTramo(x, z, s) < 1.4)) continue;
    puestas.pon({ ax: x, az: z, l: 0, ux: 1, uz: 0 }, x - 2, z - 2, x + 2, z + 2);
    salida.push([F.REJA_ARBOL, azar(x, z, 17) < 0.6 ? 0 : 1, x, z, q.ux, q.uz]);
  }
}

for (const k of op('zonas').split(',')) zonaUna(...k.split('_').map(Number));
// pase final: se mira cada medio metro y se corta lo que quede sobre algo (con un margen sobre lo que pide la revisión)
const zonas = new Map(), deZona = (x, z) => { const k = Math.floor(x / ZONA) + '_' + Math.floor(z / ZONA); let v = zonas.get(k); if (!v) { zonas.set(k, (v = K.zona(C, ...k.split('_').map(Number)))); if (zonas.size > 6) zonas.delete(zonas.keys().next().value); } return v; };
const mal = (t, p, x, z, tx, tz) => {
  const Z = deZona(x, z), medio = t === F.SUELO ? (p >> 2) / 4 - 0.1 : 0;
  for (const e of medio ? [-medio, 0, medio] : [0]) {
    const X = x - tz * e, Y = z + tx * e;
    if (C.calles.en(X, Y).some((q) => K.aTramo(X, Y, q) < q.hw + (F.ALTO[t] ? 0.07 : 0.12))) return true;
    if (casaEn(C, Z, X, Y, 0.05)) return true;
    if (C.cajas.en(X, Y).some((q) => q.que !== 'casa' && K.enCaja(q, X, Y, 0.1))) return true;
    for (const f of C.formas.en(X, Y)) { if (f.cancha) { if (C.M.canchas.dentro(f.cancha, X, Y, 0.1)) return true; } else if (f.que !== 'plaza' && K.enPoligono(f.P, X, Y)) return true; }
    if (C.rieles.cerca(X, Y, 2.2) || C.ferias.cerca(X, Y, 5.3)) return true;
  }
  if (C.rejas.cerca(x, z, 2.1) || (F.ALTO[t] && C.defensas.cerca(x, z, 1.2))) return true;
  if (F.ALTO[t] <= 0.4) return false;
  return C.pasos.en(x, z).some((q) => K.aTramo(x, z, q) < q.hw + 0.1) || C.puntos.en(x, z).some((q) => q[3] === 'cruce' && Math.hypot(x - q[0], z - q[1]) < 2.7);
};
const q8 = (v) => Math.round(v * 8) / 8, limpio = [];
for (const it of salida) {
  const [t, p] = it, x = q8(it[2]), z = q8(it[3]), dx = q8(it[4]), dz = q8(it[5]);
  if (t === F.MALLA_PUENTE) { limpio.push([t, p, x, z, dx, dz]); continue; }
  if (F.SUELTAS(t)) { if (!mal(t, p, x, z, 1, 0)) limpio.push([t, p, x, z, it[4], it[5]]); continue; }
  const L = Math.hypot(dx, dz), n = Math.ceil(L / 0.2); if (!n) continue;
  let desde = -1, cortado = false;
  for (let k = 0; k <= n + 1; k++) {
    const malo = k > n || mal(t, p, x + (dx * k) / n, z + (dz * k) / n, dx / L, dz / L);
    if (!malo) { if (desde < 0) desde = k; continue; }
    if (k <= n) cortado = true;
    if (desde >= 0) {
      const a = desde / n, b = (k - 1) / n;
      if (!cortado) limpio.push([t, p, x, z, dx, dz]);
      else if ((b - a) * L >= 1.5) limpio.push([t, p, q8(x + dx * a), q8(z + dz * a), q8(dx * (b - a)), q8(dz * (b - a))]);
      desde = -1;
    }
  }
}
fs.writeFileSync(hijo, JSON.stringify(limpio));
process.exit(0);
