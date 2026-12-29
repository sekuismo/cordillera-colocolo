// Láminas en los 18 lugares de lugares.json: cada foto con ?altura puesto (después) y con su grupo escondido (antes).
//   node tools/altura/capturas.mjs carpeta [nombre,nombre]   (Q=lo: calidad liviana; HORA=21.5)
// En los de altura la cámara va fija; a la altura de los ojos se busca el edificio del tipo pedido más cercano al punto con un
// frente despejado hacia la calle, y queda anotado en carpeta/vistas.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { abre } from './juego.mjs';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const [dir, solo] = process.argv.slice(2);
fs.mkdirSync(dir, { recursive: true });
const M = JSON.parse(fs.readFileSync(path.join(aqui, '../../data/manifest.json'), 'utf8'));
const L = JSON.parse(fs.readFileSync(path.join(aqui, 'lugares.json'), 'utf8')).filter((l) => !solo || solo.split(',').includes(l.n));
const J = await abre({ q: process.env.Q || 'hi', puerto: +process.env.PUERTO || 8140 });
const hora = +(process.env.HORA || 15), vistas = fs.existsSync(dir + '/vistas.json') ? JSON.parse(fs.readFileSync(dir + '/vistas.json')) : {};

for (const s of L) {
  const x = (s.lon - M.core.west) * M.mPerDegLon, z = (M.core.north - s.lat) * M.mPerDegLat;
  await J.ve(x, z, s.rumbo || 0, hora);
  let v = vistas[s.n];
  if (!v && s.alto) {
    const y = await J.pag.evaluate(({ x, z }) => window.__juego.hf.height(x, z, true), { x, z });
    const r = (s.rumbo * Math.PI) / 180, b = (s.baja * Math.PI) / 180, desde = [x, y + s.sube, z];
    v = { desde, hacia: [x + Math.sin(r) * 300, desde[1] - Math.tan(b) * 300, z - Math.cos(r) * 300], fov: s.fov };
  } else if (!v) {
    v = await J.pag.evaluate(({ x, z, s }) => {
      const J = window.__juego, A = J.altura; if (!A.fijos.size) { for (const _ of A._indexa()) { /* todo */ } A.ndeCiudad = 0; }
      const eds = A.edificiosEn(x - 384, z - 384, 768).filter((r) => (s.clase === 'villa' ? r.villa : s.clase === 'block' ? r.clase === 'block' && r.t >= 0 && r.pisos >= 3 : r.clase === 'torre' && !r.villa && r.pisos >= s.min && r.t !== 4));
      eds.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
      const solidos = J.city.solidos;
      let mejor = null, nota = -1e9;
      for (const r of eds.slice(0, 60)) {
        const d = Math.min(45, Math.max(17, (r.y - r.base) * 0.8));
        for (const c of r.caras()) {
          if (c.vanos.length < 6 || c.L < 9) continue;
          const mx = (c.ax + c.bx) / 2, mz = (c.az + c.bz) / 2;
          for (const giro of [0.35, -0.35]) {
            const nx = c.nx * Math.cos(giro) - c.nz * Math.sin(giro), nz = c.nx * Math.sin(giro) + c.nz * Math.cos(giro), px = mx + nx * d, pz = mz + nz * d;
            let tapa = 0;
            for (let k = 2; k <= d + 4; k += 2) { const qx = mx + nx * k, qz = mz + nz * k; if (solidos.techo(qx, qz, 1e5) > r.base + 2 || J.props.buildingNear(qx, qz, 0.5) || J.conjuntos?.en(qx, qz, 0) || A.equip?.edificio(qx, qz, 1)) tapa++; }
            const calle = A.calle(px, pz);
            const n = -tapa * 40 - Math.hypot(r.x - x, r.z - z) / 12 + Math.min(c.vanos.length, 60) / 3 - Math.min(Math.abs(calle - 3), 25);
            if (n > nota) { nota = n; const g = Math.max(J.hf.height(px, pz, true), r.base - 1); mejor = { desde: [px, g + 1.7, pz], hacia: [mx, g + Math.min(r.y - g, 30) * 0.4, mz], fov: 62, x: px, z: pz, pisos: r.pisos, t: r.t, tapa }; }
          }
        }
      }
      return mejor;
    }, { x, z, s });
    if (!v) { console.log(s.n, 'SIN EDIFICIO'); continue; }
    await J.ve(v.desde[0], v.desde[2], 0, hora);
  } else if (!s.alto) await J.ve(v.desde[0], v.desde[2], 0, hora);
  vistas[s.n] = v;
  const r = await J.foto(v.desde, v.hacia, { fov: v.fov, conAntes: true });
  fs.writeFileSync(`${dir}/${s.n}_despues.png`, Buffer.from(r.png.split(',')[1], 'base64'));
  fs.writeFileSync(`${dir}/${s.n}_antes.png`, Buffer.from(r.antes.split(',')[1], 'base64'));
  vistas[s.n].medidas = r.medidas;
  console.log(s.n, v.pisos || '', v.t ?? '', JSON.stringify(r.medidas));
  fs.writeFileSync(dir + '/vistas.json', JSON.stringify(vistas));
}
console.log('avisos:', [...new Set(J.avisos.filter((a) => !/arcgis|ReadPixels|KHR_parallel/.test(a)))].slice(0, 12));
await J.cierra();
