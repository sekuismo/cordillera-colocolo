// Portones de pasaje: la reja que cierra la entrada de una calle, con sus dos hojas y los paños hasta las casas. Cuáles calles lo
// tienen y dónde es dato de OpenStreetMap (barrier=gate; tools/calles/portones.py, data/portones.bin). En 28 fotos donde se
// distingue, 17 estaban cerrados y 11 abiertos: ese estado y el color son sorteo fijo. Siempre queda por dónde pasar a pie.
export const FIJO = 32 * Math.PI; // sumado al giro: ese paño no lo mueve la vereda ni lo borra la calzada (props.js, _realCell)
const REJA = 0, HOJA = 3;
let pide = null;
// Dos archivos con el mismo formato: los de las calles (portones.bin) y los de vías interiores (portones_int.bin, tools/calles/barreras.py).
const baja = (f) => fetch(new URL('../data/' + f, import.meta.url)).then((r) => (r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null)).then((b) => {
  const m = new Map(); if (!b) return m; const v = new DataView(b), n = v.getUint32(4, true); let p = 8 + n * 6;
  for (let k = 0; k < n; k++) { const q = 8 + k * 6, c = v.getUint16(q + 4, true); m.set(v.getUint16(q, true) + '_' + v.getUint16(q + 2, true), new Uint8Array(b, p, c * 10)); p += c * 10; }
  return m;
}).catch((e) => { console.warn('[portones]', e); return new Map(); });
const lee = () => (pide ||= Promise.all([baja('portones.bin'), baja('portones_int.bin')]).then(([a, b]) => {
  for (const [k, y] of b) { const x = a.get(k), t = new Uint8Array((x ? x.length : 0) + y.length); if (x) t.set(x); t.set(y, t.length - y.length); a.set(k, t); }
  return new Map([...a].map(([k, t]) => [k, new DataView(t.slice().buffer)]));
}));
export const portones = async (zona) => (await lee()).get(zona) || null; // DataView con diez bytes por portón
// Los paños del portón n: pon(x, z, giro, largo, semilla).
export function porton(b, n, x0, z0, pon) {
  const o = n * 10, x = x0 + b.getUint16(o, true) / 16, z = z0 + b.getUint16(o + 2, true) / 16, a = b.getUint16(o + 4, true) / 65536 * 2 * Math.PI, hw = b.getUint8(o + 6) / 20, cerrado = b.getUint8(o + 9) & 1;
  const ix = Math.cos(a), iz = Math.sin(a), azar = (k) => { let h = Math.imul(Math.round(x * 16), 374761393) ^ Math.imul(Math.round(z * 16), 668265263) ^ Math.imul(k, 974634777); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  let v = 0; for (let k = 1; k < 40; k++) { v = (Math.floor(azar(k) * 498) + 0.25) / 500; if ((v * 173.3) % 1 >= 0.08 && (v * 5.3) % 1 < 0.64 && (v * 11.3) % 1 < 0.49) break; } // todo de fierro: sin enredadera, pilar de albañilería ni zócalo alto (ver el dibujo en props.js)
  const lados = [b.getUint8(o + 7) / 10, b.getUint8(o + 8) / 10], peaton = lados[0] >= lados[1] ? 0 : 1;
  // recta(desde el punto (e, f), hacia el rumbo r, largo l): e a la derecha mirando hacia adentro, f hacia adentro
  const recta = (e, f, r, l, k) => { const ux = Math.cos(r) * -iz + Math.sin(r) * ix, uz = Math.cos(r) * ix + Math.sin(r) * iz; pon(x - iz * e + ix * f + ux * l / 2, z + ix * e + iz * f + uz * l / 2, Math.atan2(-uz, ux) + FIJO, l, k + v); };
  const PUERTA = 1.05, conPuerta = lados[peaton] >= PUERTA + 0.15;
  for (const s of [0, 1]) {
    const g = s ? 1 : -1, r = s ? 0 : Math.PI, l = lados[s], hoja = hw - 0.04;
    // la hoja: cerrada cruza hasta el eje; abierta queda contra el costado. Sin lugar para una puerta de peatón, una hoja queda entreabierta.
    const abre = cerrado ? (!conPuerta && s === peaton ? 0.75 : 0) : 1.35 + 0.2 * azar(50 + s);
    recta(g * hw, 0, s ? Math.PI - abre : abre, hoja, HOJA);
    if (l < 0.3) continue;
    if (s === peaton && conPuerta) { recta(g * hw, 0, s ? 1.2 : Math.PI - 1.2, PUERTA - 0.05, HOJA); if (l - PUERTA > 0.2) recta(g * (hw + PUERTA), 0, r, l - PUERTA, REJA); } // la puerta de peatón, abierta hacia adentro
    else recta(g * hw, 0, r, l, REJA);
  }
}
