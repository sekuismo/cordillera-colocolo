// Formato de data/bordes/<zona>.bin (lo escribe tools/bordes/genera.mjs). Lo leen el juego y las pruebas.
// gzip de: 'BOR1', u32 n y columnas de n filas: tipo (u8), p (u8), x, z (u16, 1/8 m en la zona, en diferencias), dx, dz (i16, 1/8 m).
// Cada fila es un tramo recto de (x, z) a (x + dx, z + dz). En las piezas sueltas (nariz, reja de árbol) (dx, dz) es su rumbo.
export const ZONA = 4096;
export const [BARANDA, BOLARDOS, CADENA, REJA, MALLA, PANDERETA, LATAS, MURO, MALLA_PUENTE, SETO, SUELO, SOLERA, NARIZ, TACHONES, HITO, TOPELLANTAS, SEGREGADOR, LINEA, REJA_ARBOL] = Array.from({ length: 19 }, (_, i) => i);
export const NOMBRES = ['baranda', 'bolardos', 'cadena', 'reja alta', 'malla', 'pandereta', 'latas', 'muro autopista', 'malla sobre autopista', 'seto', 'suelo de bandejón', 'solera de bandejón', 'nariz de bandejón', 'tachones', 'bolardo plástico', 'topellantas', 'segregador', 'línea de ciclovía', 'reja de árbol'];
// p: bits 0-1 color (gris galvanizado, verde, amarillo), bit 2 cruz de San Andrés (barandas); en SUELO: 0 pasto, 1 tierra, 2 maicillo, y bits 2-7 el ancho en medios metros.
// Alto (m) y medio ancho (m) de lo que detiene al que anda a pie; alto 0: se pisa.
export const ALTO = [1.08, 0.75, 0.75, 2.1, 2.0, 2.2, 2.2, 2.6, 2.6, 0.6, 0, 0, 1.3, 0, 0.75, 0, 0.25, 0, 0.6];
export const ANCHO = [0.05, 0.08, 0.06, 0.06, 0.05, 0.1, 0.08, 0.15, 0.05, 0.3, 0, 0, 0.12, 0, 0.06, 0, 0.18, 0, 0.55];
export const SUELTAS = (t) => t === NARIZ || t === REJA_ARBOL;

// Lo que va en piezas de largo parejo: cuántas caben. Las barandas, de 2 m; los postes sueltos, cada `CADA` metros.
export const MODULO = 2;
export const CADA = { [BOLARDOS]: 2, [CADENA]: 1.6, [HITO]: 3 };
export const partes = (largo, paso) => Math.max(1, Math.round(largo / paso));
export const azar = (x, z, k = 0) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 1, 974634777); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Un módulo de baranda: 0 entero, 1 falta, 2 chocado (ladeado). (x, z): su centro.
export const estado = (x, z) => { const h = azar(x, z, 21); return h < 0.04 ? 1 : h < 0.085 ? 2 : 0; };

export function leer(buf, ix, iz) {
  const v = new DataView(buf), out = [];
  if (buf.byteLength < 8 || v.getUint32(0, true) !== 0x31524f42) return out;
  const n = v.getUint32(4, true), x0 = ix * ZONA, z0 = iz * ZONA;
  let x = 0, z = 0;
  for (let i = 0, o = 8; i < n; i++) {
    x = (x + v.getUint16(o + n * 2 + i * 2, true)) & 65535; z = (z + v.getUint16(o + n * 4 + i * 2, true)) & 65535;
    out.push({ t: v.getUint8(o + i), p: v.getUint8(o + n + i), x: x0 + x / 8, z: z0 + z / 8, dx: v.getInt16(o + n * 6 + i * 2, true) / 8, dz: v.getInt16(o + n * 8 + i * 2, true) / 8 });
  }
  return ix === 3 && iz === 12 ? tachas(out) : out;
}
// Donde las fotos muestran que la mediana es solo pavimento con dos filas de tachas amarillas (Departamental al oriente de los blocks de San
// Miguel, Mapillary 2024): fuera el pasto, su solera y las barandas de encima. [x0, z0, x1, z1]
const CON_TACHAS = [12650, 50020, 13300, 50260];
function tachas(l) {
  const [a, b, c, d] = CON_TACHAS, en = (q) => q.x > a && q.x < c && q.z > b && q.z < d, S = l.filter((q) => q.t === SUELO && en(q)); if (!S.length) return l;
  const cerca = (x, z) => S.some((q) => { const L2 = q.dx * q.dx + q.dz * q.dz || 1, t = Math.max(0, Math.min(1, ((x - q.x) * q.dx + (z - q.z) * q.dz) / L2)); return Math.hypot(x - q.x - q.dx * t, z - q.z - q.dz * t) < (q.p >> 2) / 4 + 0.6; });
  const quedan = l.filter((q) => !(en(q) && (q.t === BARANDA || q.t === SOLERA || q.t === REJA_ARBOL || q.t === SETO || q.t === NARIZ) && cerca(q.x + (q.t === REJA_ARBOL ? 0 : q.dx / 2), q.z + (q.t === REJA_ARBOL ? 0 : q.dz / 2))));
  for (const q of S) { const L = Math.hypot(q.dx, q.dz) || 1, e = Math.min(0.7, (q.p >> 2) / 4), nx = -q.dz / L * e, nz = q.dx / L * e; q.p = (q.p & ~3) | 3; for (const s of [-1, 1]) quedan.push({ t: TACHONES, p: 0, x: q.x + nx * s, z: q.z + nz * s, dx: q.dx, dz: q.dz }); }
  return quedan;
}
