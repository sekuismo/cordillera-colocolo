// Todo lo que ya está puesto en el juego y no se puede pisar, para el generador (arma.mjs) y la revisión (revisa.mjs).
// Las casas, cierros y árboles son los FINALES de la huella dorada:  node tools/huella/dorada.mjs . antes.json --datos <carpeta>
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { obstaculos, Rejilla } from '../lugares/obstaculos.mjs';

export const RADIO_TRONCO = 0.45;
const aTramo = (x, z, ax, az, bx, bz) => {
  const dx = bx - ax, dz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
export const enPoli = (p, x, z) => { // p: [x, z, x, z, …]
  let si = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) si = !si;
  return si;
};

export async function mundo(repo, huella, cerca) { // cerca(x, z): ¿importa lo que haya ahí? (para no cargar millones de árboles)
  const D = path.join(repo, 'data'), O = await obstaculos(repo, huella);
  const imp = (f) => import(pathToFileURL(path.join(repo, 'src', f)).href);
  const gz = (f) => { const b = zlib.gunzipSync(fs.readFileSync(f)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.length); };
  const zonas = (dir) => fs.readdirSync(path.join(D, dir)).filter((f) => /^-?\d+_-?\d+\.bin$/.test(f)).map((f) => [f.slice(0, -4).split('_').map(Number), path.join(D, dir, f)]);

  const troncos = new Rejilla();
  for (const f of fs.readdirSync(huella)) if (f.endsWith('.arboles.f64')) {
    const b = fs.readFileSync(path.join(huella, f)), a = new Float64Array(b.buffer, b.byteOffset, b.length / 8);
    for (let i = 0; i < a.length; i += 5) if (cerca(a[i], a[i + 1])) { const x = a[i], z = a[i + 1]; troncos.pon([x, z], x - 3, z - 3, x + 3, z + 3); }
  }

  const C = await imp('canchas_datos.js'), canchas = new Rejilla(), piscinas = [];
  for (const [[i, j], f] of zonas('canchas')) {
    if (path.basename(f) === 'fuera.bin') continue;
    for (const o of C.leer(gz(f), i, j)) {
      const r = o.clase === C.PIEZA ? 3.6 : Math.hypot(o.L || 1, o.W || 1) / 2 + 1;
      canchas.pon(o, o.x - r, o.z - r, o.x + r, o.z + r);
      if (o.clase === C.PISCINA) piscinas.push(o);
    }
  }
  const enCancha = (x, z, m = 0, conPiscina = true) => canchas.en(x, z).some((o) => {
    if (o.clase === C.PIEZA) return o.tipo === C.BARANDA ? Math.hypot(x - o.x, z - o.z) < o.v / 20 + m : Math.hypot(x - o.x, z - o.z) < Math.max(...C.HUELLA[o.tipo]) + m;
    if (o.clase === C.PISCINA) return conPiscina && C.dentro(o, x, z, m + 0.45);
    return C.dentro(o, x, z, m);
  });

  const M = await imp('monumentos_datos.js'), monumentos = new Rejilla();
  for (const [[i, j], f] of zonas('monumentos')) for (const o of M.leer(gz(f), i, j)) {
    let r = Math.hypot(...M.huella(o)); if (o.p) for (let k = 0; k < o.p.length; k += 2) r = Math.max(r, Math.hypot(o.p[k], o.p[k + 1]));
    monumentos.pon(o, o.x - r - 2, o.z - r - 2, o.x + r + 2, o.z + r + 2);
  }
  const enMonumento = (x, z, m = 0) => monumentos.en(x, z).some((o) => {
    const dx = x - o.x, dz = z - o.z, c = Math.cos(o.a), s = Math.sin(o.a), u = dx * c - dz * s, v = dx * s + dz * c;
    if (o.p) return enPoli(o.p, u, v) || Array.from({ length: o.p.length / 2 }).some((_, k) => aTramo(u, v, o.p[k * 2], o.p[k * 2 + 1], o.p[(k * 2 + 2) % o.p.length], o.p[(k * 2 + 3) % o.p.length]) < m);
    const [hx, hz] = M.huella(o);
    return Math.abs(u) < hx + m && Math.abs(v) < hz + m;
  });

  // bancas, basureros y quioscos que ya pone objetos_calle.js
  const OB = await imp('objetos_calle.js'), muebles = new Rejilla();
  for (const dir of ['vereda_viva', 'objetos_calle']) {
    if (!fs.existsSync(path.join(D, dir))) continue;
    for (const [[i, j], f] of zonas(dir)) {
      const celdas = new Map(); OB.leer(gz(f), i, j, celdas);
      for (const l of celdas.values()) for (let k = 0; k < l.length; k += 5) {
        const x = l[k], z = l[k + 1], tipo = l[k + 2], r = tipo === OB.BANCA ? 1 : tipo === OB.QUIOSCO ? 1.4 : tipo >= OB.FAUNA ? 0 : 0.6;
        if (r) muebles.pon([x, z, r], x - 3, z - 3, x + 3, z + 3);
      }
    }
  }
  const enMueble = (x, z, m = 0) => muebles.en(x, z).some((q) => Math.hypot(x - q[0], z - q[1]) < q[2] + m);

  // vías de tren, andenes, pistas y losas de aeropuerto
  const real = globalThis.fetch;
  globalThis.fetch = async (u) => { const f = fileURLToPath(String(u).split('?')[0]); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response(null, { status: 404 }); };
  const manifest = JSON.parse(fs.readFileSync(path.join(D, 'manifest.json'), 'utf8')), falso = { hf: { height: () => 0 }, manifest, env: { uniforms: {} } };
  const { Rieles } = await imp('rieles.js'), { Aeropuerto } = await imp('aeropuerto.js');
  const rieles = new Rieles(falso); await rieles.indice; for (const k of rieles.hay) await rieles.zona(k);
  const aero = new Aeropuerto(falso); await aero.carga();
  globalThis.fetch = real;
  const enVia = (x, z) => rieles.arbol(x, z) || aero.arbol(x, z, 2);

  const enTronco = (x, z, m = 0) => troncos.en(x, z).some((q) => Math.hypot(x - q[0], z - q[1]) < RADIO_TRONCO + m);
  // ¿El disco de radio m en (x, z) toca algo? Devuelve el nombre de lo que toca (para la revisión) o ''.
  const toca = (x, z, m = 0) => {
    if (O.casa(x, z, m)) return 'casa o edificio';
    if (O.calzada(x, z, m)) return 'calzada';
    for (let k = 0, n = m > 0.15 ? 5 : 1; k < n; k++) if (O.vereda(x + (k === 1 ? m : k === 2 ? -m : 0) * 0.9, z + (k === 3 ? m : k === 4 ? -m : 0) * 0.9)) return 'vereda';
    if (enCancha(x, z, m)) return 'cancha, juego o piscina';
    if (enMonumento(x, z, m)) return 'monumento';
    if (enMueble(x, z, m)) return 'banca o basurero ya puesto';
    if (enTronco(x, z, m)) return 'tronco';
    if (enVia(x, z)) return 'vía o andén';
    if (O.cierro(x, z, m)) return 'cierro';
    if (O.urbano(x, z)) return 'centro (urban.js)';
    return '';
  };
  return { O, toca, enCancha, enMonumento, enMueble, enTronco, enVia, canchas, piscinas, monumentos, C, aTramo, Rejilla };
}
