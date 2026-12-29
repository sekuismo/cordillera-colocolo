// Entradas de auto de las calles interiores (data/entradas.bin, tools/calles/entradas.py). Pasadas: donde un cierro cruzaba la vía,
// se corta del ancho de la vía; si OpenStreetMap tiene ahí un portón, va uno de reja. Bocas: donde la vía sale a la calle, va la
// losa con rebaje (accesos.js). Trazado y portón son dato de OSM; ancho y abierto o cerrado, supuestos. Manda la foto: un cierro
// visto no se corta.
export const PROPIO = -32 * Math.PI; // sumado al giro: paño de estos portones (no cambia el dibujo; accesos.js no le pone su losa chica)
const LARGO = 3, REJA_PORTON = 3, G = 16; // m: medio largo de la pasada a lo largo de la vía
let pide = null, mapa = null;
const lee = () => (pide ||= fetch(new URL('../data/entradas.bin', import.meta.url)).then((r) => (r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null)).then((b) => {
  const m = new Map(); if (!b) return (mapa = m); const v = new DataView(b), n = v.getUint32(4, true); let p = 8 + n * 8;
  for (let k = 0; k < n; k++) {
    const q = 8 + k * 8, i = v.getUint16(q, true), j = v.getUint16(q + 2, true);
    const tabla = (cuantos, marcas) => { // columnas: x, z (diferencias), rumbo, semiancho y marcas
      const o = []; let x = 0, z = 0;
      for (let e = 0; e < cuantos; e++) { x = (x + v.getUint16(p + e * 2, true)) % 65536; z = (z + v.getUint16(p + cuantos * 2 + e * 2, true)) % 65536; const a = v.getUint8(p + cuantos * 4 + e) / 256 * 2 * Math.PI; o.push({ x: i * 4096 + x / 8 - 64, z: j * 4096 + z / 8 - 64, dx: Math.cos(a), dz: Math.sin(a), hw: v.getUint8(p + cuantos * 5 + e) / 10, f: marcas ? v.getUint8(p + cuantos * 6 + e) : 0 }); }
      p += cuantos * (marcas ? 7 : 6); return o;
    };
    const pas = tabla(v.getUint16(q + 4, true), true); m.set(i + '_' + j, { pas, boc: tabla(v.getUint16(q + 6, true), false) });
  }
  return (mapa = m);
}).catch((e) => { console.warn('[entradas]', e); return (mapa = new Map()); }));
// Bocas de una zona; undefined mientras no llega el archivo.
export const bocas = (zona) => { if (!mapa) { lee(); return undefined; } return mapa.get(zona)?.boc || []; };

// Las pasadas de una zona, listas para cortar paños. corta() devuelve los trozos [x, z, largo] que quedan; portones() pone las rejas.
export async function entradas(zona) {
  const z = (await lee()).get(zona); if (!z || !z.pas.length) return null;
  const celdas = new Map(), llave = (i, j) => i * 65536 + j, hechas = new Set(), vistas = new Set();
  for (const e of z.pas) { const k = llave(Math.floor(e.x / G), Math.floor(e.z / G)); let l = celdas.get(k); if (!l) celdas.set(k, (l = [])); l.push(e); }
  const junto = new Set(); // celdas con una pasada en ellas o al lado: fuera de ahí no hay nada que cortar (casi todos los paños)
  for (const k of celdas.keys()) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) junto.add(k + llave(a, b));
  const corta = (x, z0, giro, largo, visto) => {
      const ux = Math.cos(giro), uz = -Math.sin(giro), h = largo / 2, i = Math.floor(x / G), j = Math.floor(z0 / G); let trozos = null;
      let de, hasta;
      const recorta = (p, v, tope) => { // sin armar arreglos: se corta millones de veces
        if (Math.abs(v) < 1e-6) { if (Math.abs(p) >= tope) hasta = -Infinity; return; }
        const s = (-tope - p) / v, t = (tope - p) / v; de = Math.max(de, Math.min(s, t)); hasta = Math.min(hasta, Math.max(s, t));
      };
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = celdas.get(llave(i + a, j + b)); if (l) for (const e of l) {
        // tramo del paño, en metros desde su centro, que cae dentro del rectángulo de la pasada
        const qx = x - e.x, qz = z0 - e.z; de = -h; hasta = h;
        recorta(qx * e.dx + qz * e.dz, ux * e.dx + uz * e.dz, LARGO); recorta(qz * e.dx - qx * e.dz, uz * e.dx - ux * e.dz, e.hw);
        if (hasta - de <= 0.02) continue;
        if (visto) { vistas.add(e); continue; }
        hechas.add(e); trozos = (trozos || [[-h, h]]).flatMap(([p, q]) => (hasta <= p || de >= q ? [[p, q]] : [[p, de], [hasta, q]].filter(([m, n]) => n - m >= 0.35)));
      } }
      return trozos && trozos.map(([p, q]) => [x + ux * (p + q) / 2, z0 + uz * (p + q) / 2, q - p]);
  };
  return {
    corta: (x, z0, giro, largo, visto) => (junto.has(llave(Math.floor(x / G), Math.floor(z0 / G))) ? corta(x, z0, giro, largo, visto) : null),
    // Dos hojas que cruzan la vía; cerrado, una queda entreabierta para poder pasar. Solo donde de verdad se cortó un cierro.
    portones(pon) {
      for (const e of hechas) {
        if (!(e.f & 1) || vistas.has(e)) continue;
        let h = Math.imul(Math.round(e.x * 8), 374761393) ^ Math.imul(Math.round(e.z * 8), 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177);
        const v = REJA_PORTON + (((h >>> 16) % 498) + 0.25) / 500, hoja = e.hw - 0.04, rumbo = Math.atan2(e.dz, e.dx);
        for (const g of [1, -1]) {
          const abre = e.f & 2 ? (g > 0 ? Math.acos(Math.max(0, e.hw - 0.9) / hoja) : 0) : 1.4, // entreabierta: deja 0,9 m, o el jugador (0,33 de radio) no pasa
            r = rumbo + g * (Math.PI / 2 - abre); // de la bisagra hacia el eje; abierta, hacia adentro (el rumbo de la pasada va hacia adentro)
          const bx = e.x + e.dz * g * e.hw, bz = e.z - e.dx * g * e.hw;
          pon(bx + Math.cos(r) * hoja / 2, bz + Math.sin(r) * hoja / 2, -Math.atan2(Math.sin(r), Math.cos(r)) + PROPIO, hoja, v);
        }
      }
    },
  };
}
