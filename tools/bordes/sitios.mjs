// Elige 18 lugares para las láminas, uno por avenida, donde haya de lo nuevo: node tools/bordes/sitios.mjs  → sitios.json
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as F from '../../src/bordes_datos.js';

const R = path.resolve(import.meta.dirname, '../..'), D = path.join(R, 'data');
const items = [];
for (const f of fs.readdirSync(path.join(D, 'bordes'))) {
  const m = /^(-?\d+)_(-?\d+)\.bin$/.exec(f); if (!m) continue;
  const b = zlib.gunzipSync(fs.readFileSync(path.join(D, 'bordes', f)));
  for (const it of F.leer(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), +m[1], +m[2])) items.push(it);
}
const rej = new Map(), llave = (x, z) => Math.floor(x / 40) * 100000 + Math.floor(z / 40);
for (const it of items) { const k = llave(it.x, it.z); (rej.get(k) || rej.set(k, []).get(k)).push(it); }
const cerca = (x, z, d) => { const o = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const it of rej.get(llave(x + a * 40, z + b * 40)) || []) if (Math.hypot(it.x + it.dx / 2 - x, it.z + it.dz / 2 - z) < d) o.push(it); return o; };
const palos = [];
for (const f of fs.readdirSync(path.join(D, 'objetos_calle'))) {
  const m = /^(-?\d+)_(-?\d+)\.bin$/.exec(f); if (!m) continue;
  const b = zlib.gunzipSync(fs.readFileSync(path.join(D, 'objetos_calle', f)));
  for (let k = 0, n = b.readUInt32LE(4), o = 8; k < n; k++, o += 8) palos.push([+m[1] * 4096 + b.readUInt16LE(o) / 10, +m[2] * 4096 + b.readUInt16LE(o + 2) / 10]);
}
const calles = [];
for (const f of fs.readdirSync(path.join(D, 'zones/names'))) {
  const m = /^(\d+)_(\d+)\.json$/.exec(f); if (!m) continue;
  for (const [nombre, , ...ps] of JSON.parse(fs.readFileSync(path.join(D, 'zones/names', f), 'utf8'))) for (const p of ps) calles.push({ nombre, p: p.map((v, i) => v + (i % 2 ? +m[2] : +m[1]) * 4096) });
}
const B = F.BARANDA;
// [lámina, expresión del nombre, tipo buscado, caja [x0, z0, x1, z1] para caer en la comuna que interesa]
const PIDE = [
  ['vicuna_mackenna', /Vicuña Mackenna/, B, [15000, 47000, 19000, 55000]], ['gran_avenida', /Gran Avenida|José Miguel Carrera/, B, [11000, 49000, 14000, 58000]],
  ['pajaritos', /Pajaritos/, F.SETO, [3000, 46000, 8000, 53000]], ['irarrazaval', /Irarrázaval/, B], ['apoquindo', /Apoquindo/, F.REJA_ARBOL],
  ['recoleta', /Recoleta/, B, [12000, 36000, 17000, 41500]], ['independencia', /Independencia/, F.BOLARDOS, [11000, 35000, 14000, 41500]], ['san_pablo', /San Pablo/, F.REJA, [0, 38000, 9000, 44000]],
  ['grecia', /Grecia/, F.HITO], ['departamental', /Departamental/, F.TACHONES], ['la_florida', /(Avenida|Av\.) La Florida/, F.PANDERETA], ['concha_y_toro', /Concha y Toro/, B],
  ['tobalaba', /Tobalaba/, F.SEGREGADOR], ['vespucio', /Vespucio/, F.MALLA_PUENTE], ['santa_rosa', /Santa Rosa/, F.BARANDA, [13000, 46000, 18000, 57000]], ['los_pajaritos', /Pajaritos/, F.NARIZ, [6000, 45000, 9500, 49000]],
  ['providencia', /Providencia/, B, [14400, 38000, 20000, 45000]], ['alameda', /Libertador Bernardo O'Higgins/, B, [6000, 40000, 13000, 46000]],
];
const out = [], usados = [];
for (const [nombre, re, tipo, caja] of PIDE) {
  let mejor = null;
  for (const c of calles) {
    if (!re.test(c.nombre)) continue;
    for (let i = 0; i + 3 < c.p.length; i += 2) {
      const [ax, az, bx, bz] = c.p.slice(i, i + 4), L = Math.hypot(bx - ax, bz - az); if (L < 0.5) continue;
      for (let u = 0; u < L; u += 20) {
        const x = ax + ((bx - ax) * u) / L, z = az + ((bz - az) * u) / L;
        if (caja && (x < caja[0] || x > caja[2] || z < caja[1] || z > caja[3])) continue;
        if (usados.some(([p, q]) => Math.hypot(p - x, q - z) < 500)) continue;
        for (const it of cerca(x, z, 28)) {
          if (it.t !== tipo && !(mejor === null && it.t === B)) continue;
          const mx = it.x + (F.SUELTAS(it.t) ? 0 : it.dx / 2), mz = it.z + (F.SUELTAS(it.t) ? 0 : it.dz / 2), v = cerca(mx, mz, 30);
          const largo = v.filter((o) => o.t === tipo).reduce((s, o) => s + (F.SUELTAS(o.t) ? 3 : Math.hypot(o.dx, o.dz)), 0);
          const puntos = (it.t === tipo ? 1000 : 0) + Math.min(60, largo) + 4 * new Set(v.map((o) => o.t)).size;
          if (mejor && puntos <= mejor.puntos) continue;
          // la cámara: en la calzada (a lo más 2,5 m del eje, hacia la pieza), unos metros antes, mirándola; sin un palo delante
          const vx = (bx - ax) / L, vz = (bz - az) / L, t = (mx - ax) * vx + (mz - az) * vz, px = ax + vx * t, pz = az + vz * t, d = Math.hypot(mx - px, mz - pz) || 1;
          if (d > 30) continue;
          const lado = Math.min(2.5, Math.max(0, d - 2.5)), corto = [F.REJA_ARBOL, F.TACHONES, F.HITO, F.SEGREGADOR].includes(it.t);
          for (const atras of tipo === F.MALLA_PUENTE ? [30, 40, 22] : corto ? [6, 8, 4.5] : [10, 13, 8, 16]) {
            let cx = px + ((mx - px) / d) * lado - vx * atras, cz = pz + ((mz - pz) / d) * lado - vz * atras, sx = vx, sz = vz;
            if (tipo === F.NARIZ && it.t === tipo) { const l = Math.hypot(it.dx, it.dz); sx = -it.dx / l; sz = -it.dz / l; cx = mx - sx * atras - sz * 2.5; cz = mz - sz * atras + sx * 2.5; }
            const ex = mx + sx * 2 - cx, ez = mz + sz * 2 - cz, l2 = ex * ex + ez * ez;
            if (palos.some(([p, q]) => { const k = Math.max(0, Math.min(0.8, ((p - cx) * ex + (q - cz) * ez) / l2)); return Math.hypot(p - cx - ex * k, q - cz - ez * k) < 1.4; })) continue;
            mejor = { puntos, it, x: cx, z: cz, mx, mz, rumbo: ((Math.atan2(ex, -ez) * 180) / Math.PI + 360) % 360 };
            break;
          }
        }
      }
    }
  }
  if (!mejor) { console.log('sin lugar:', nombre); continue; }
  const { mx, mz, x, z, rumbo, it } = mejor;
  out.push({ nombre, x: +x.toFixed(1), z: +z.toFixed(1), rumbo: Math.round(rumbo), busca: F.NOMBRES[tipo], hay: F.NOMBRES[it.t] });
  usados.push([mx, mz]);
}
fs.writeFileSync(path.join(R, 'tools/bordes/sitios.json'), JSON.stringify(out, null, 0).replace(/\},\{/g, '},\n{') + '\n');
console.log(out.map((o) => `${o.nombre} ${o.x} ${o.z} ${o.rumbo} ${o.busca} / ${o.hay}`).join('\n'));
