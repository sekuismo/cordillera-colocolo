// Lo que comparten el juego y el generador (tools/monumentos/genera.mjs) sobre data/monumentos/<zona>.bin: clases,
// formato, huella en el suelo y sólidos para chocar.

export const ZONA = 4096; // m
export const PASO = 14; // números por vértice de un Molde (monumentos_formas.js)
export const [LISO, CHILE, GOTA, AGUA, LLAMA, REMOLINO, TEXTO, PANO, PAPEL] = [0, 1, 2, 3, 4, 5, 6, 7, 8]; // modos del sombreador
export const VIENTO = [0.83, -0.56]; // hacia dónde flamean las banderas: al nororiente, el viento de la tarde
export const [ESTATUA, BUSTO, ESCULTURA, PLACA, PIEDRA, MURO, OBELISCO, CRUZ, GHOST, ANIMITA, PILETA, MASTIL,
  BICI_PUB, BICI_FIERRO, PUNTO, SOS, BEBEDERO, MESA, JARDINERA, FLORES, TECHO, AVION, CANON, RELOJ, PANEL, BANO] = Array.from({ length: 26 }, (_, i) => i);
export const NOMBRES = ['estatua', 'busto', 'escultura', 'placa', 'piedra', 'muro', 'obelisco', 'cruz', 'ghost_bike', 'animita', 'pileta', 'mastil',
  'bicicletas_publicas', 'bicicletero', 'punto_limpio', 'sos', 'bebedero', 'mesa', 'jardinera', 'flores', 'techo', 'avion', 'canon', 'reloj', 'panel', 'bano'];
export const POLIGONO = 128;
// estatuas: var = silueta + 16 * material
export const [CAPA, LIBRO, SENTADO, ECUESTRE, FEMENINA, VIRGEN, RELIGIOSO] = [0, 1, 2, 3, 4, 5, 6];
export const [BRONCE, MARMOL, GRANITO, BLANCA] = [0, 1, 2, 3];
// esculturas: var = forma (0..7) + 16 * material
export const [E_PIEDRA, E_CORTEN, E_HORMIGON, E_ROJO, E_AZUL, E_AMARILLO, E_BRONCE] = [0, 1, 2, 3, 4, 5, 6];
// banderas: var
export const [BANDERA_CHILE, BANDERA_AZUL, BANDERA_VERDE, BANDERA_BLANCA, BANDERA_ROJA] = [0, 1, 2, 3, 4];

export const azar = (x, z, k = 0) => { let h = Math.imul(Math.round(x * 4), 374761393) ^ Math.imul(Math.round(z * 4), 668265263) ^ Math.imul(k + 1, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// Alto del pedestal de una estatua o un busto (sale del lugar: siempre igual).
export const pedestal = (o) => (o.c === BUSTO ? 1.25 + 0.45 * azar(o.x, o.z, 1) : o.v % 16 === ECUESTRE ? 2.6 + 0.6 * azar(o.x, o.z, 1) : 1.1 + 1.3 * azar(o.x, o.z, 1));

// Medio ancho y medio fondo de lo que ocupa en el suelo, en sus ejes (x a lo ancho, z hacia el frente).
export function huella(o) {
  switch (o.c) {
    case ESTATUA: return o.v % 16 === ECUESTRE ? [1.1, 1.9] : [0.8, 0.8];
    case BUSTO: return [0.45, 0.45];
    case ESCULTURA: { const r = Math.max(0.35, Math.min(2, o.alto * 0.3)); return [r, r]; }
    case PLACA: return [0.55, 0.3];
    case PIEDRA: return [0.6, 0.45];
    case MURO: return [1.4, 0.45];
    case OBELISCO: { const r = Math.max(0.35, Math.min(2.2, o.alto * 0.11)); return [r, r]; }
    case CRUZ: { const r = Math.max(0.3, o.alto * 0.07); return [r, r]; }
    case GHOST: return [0.9, 0.3];
    case ANIMITA: return [0.55, 0.45];
    case PILETA: return [o.e / 10 + 0.2, o.e / 10 + 0.2];
    case MASTIL: return [0.3, 0.3];
    case BICI_PUB: return [(o.e * 0.75) / 2 + 0.7, 1.0];
    case BICI_FIERRO: return [o.e * 0.45, 0.45];
    case PUNTO: return [o.e * 0.72, 0.65];
    case SOS: return [0.3, 0.25];
    case BEBEDERO: return [0.3, 0.3];
    case MESA: return [1.0, 0.9];
    case JARDINERA: case FLORES: return [o.e / 10, o.e / 10];
    case TECHO: return [o.e / 10, (o.e / 10) * 0.7];
    case AVION: return o.v === 2 ? [10, 9] : o.v === 1 ? [4.5, 6.5] : [5.5, 4.5];
    case CANON: return [0.7, 1.4];
    case RELOJ: return [0.4, 0.4];
    case PANEL: return [0.7, 0.2];
    case BANO: return [1.0, 1.1];
  }
  return [0.5, 0.5];
}

// Sólidos para chocar, en el mundo: [ax, az, bx, bz, alto, radio] por cada tramo (un punto es un tramo de largo cero).
export function solidos(o, out) {
  const co = Math.cos(o.a), si = Math.sin(o.a), W = (x, z) => [o.x + x * co + z * si, o.z - x * si + z * co];
  const seg = (x0, z0, x1, z1, alto, r) => out.push(...W(x0, z0), ...W(x1, z1), alto, r), punto = (alto, r, x = 0, z = 0) => seg(x, z, x, z, alto, r);
  const [hx, hz] = huella(o);
  switch (o.c) {
    case ESTATUA: if (o.v % 16 === ECUESTRE) seg(0, -1.1, 0, 1.1, 5.5, 0.85); else punto(pedestal(o) + 2.2, 0.65); break;
    case BUSTO: punto(pedestal(o) + 0.8, 0.38); break;
    case ESCULTURA: punto(o.alto, Math.min(1.4, hx * 0.8)); break;
    case MURO: seg(-hx + 0.3, 0, hx - 0.3, 0, 1.1, 0.3); break;
    case PLACA: punto(1.1, 0.4); break;
    case PIEDRA: punto(1.3, 0.45); break;
    case OBELISCO: punto(o.alto, hx); break;
    case CRUZ: punto(o.alto, Math.max(0.15, hx * 0.6)); break;
    case GHOST: seg(-0.6, 0, 0.6, 0, 1.1, 0.12); break;
    case ANIMITA: punto(0.9, 0.35); break;
    case PILETA: {
      const P = o.p || aro(o.e / 10, 10);
      for (let i = 0, j = P.length - 2; i < P.length; j = i, i += 2) seg(P[j], P[j + 1], P[i], P[i + 1], 0.55, 0.15);
      break;
    }
    case MASTIL: punto(o.alto, 0.14); break;
    case BICI_PUB: seg(-hx + 0.6, 0, hx - 0.6, 0, 1.0, 0.55); punto(2.1, 0.2, hx - 0.1); break;
    case BICI_FIERRO: seg(-hx + 0.2, 0, hx - 0.2, 0, 0.8, 0.3); break;
    case PUNTO: seg(-hx + 0.6, 0, hx - 0.6, 0, 1.6, 0.55); break;
    case SOS: punto(2.6, 0.14); break;
    case BEBEDERO: punto(1.0, 0.18); break;
    case MESA: punto(0.8, 0.7); break;
    case JARDINERA: punto(0.55, o.e / 10); break;
    case TECHO: for (const x of [-hx + 0.15, hx - 0.15]) for (const z of [-hz + 0.15, hz - 0.15]) punto(2.5, 0.1, x, z); break;
    case AVION: seg(0, -hz * 0.6, 0, hz * 0.6, 3, 0.8); break;
    case CANON: seg(0, -0.8, 0, 0.9, 1.1, 0.45); break;
    case RELOJ: punto(3.5, 0.16); break;
    case PANEL: seg(-0.55, 0, 0.55, 0, 2, 0.1); break;
    case BANO: seg(0, -0.4, 0, 0.4, 2.4, 0.8); break;
  }
  return out;
}
export const aro = (r, n) => Array.from({ length: n }, (_, i) => [Math.sin((i / n) * 6.2832) * r, Math.cos((i / n) * 6.2832) * r]).flat();

// ---------- formato ----------
// 'MON1', u32 cantidad; por cosa: u8 clase (+128 si trae contorno), u16 x, u16 z (dm dentro de la zona), u8 rumbo, u8 var,
// u8 alto (dm), u8 e (número o radio en dm), u8 con nombre; contorno: u8 n y n × (i16, i16) en dm y en sus ejes.
// Al final, los nombres de las cosas que lo traen, en orden, separados por '\n' (UTF-8).
export function leer(buf, ix, iz) {
  const v = new DataView(buf), n = v.getUint32(4, true), out = [], conNombre = [];
  let p = 8;
  for (let i = 0; i < n; i++) {
    const k = v.getUint8(p), o = { c: k & 127, x: ix * ZONA + v.getUint16(p + 1, true) / 10, z: iz * ZONA + v.getUint16(p + 3, true) / 10, a: (v.getUint8(p + 5) / 256) * 6.2831853, v: v.getUint8(p + 6), alto: v.getUint8(p + 7) / 10, e: v.getUint8(p + 8), nombre: '', p: null };
    if (v.getUint8(p + 9)) conNombre.push(o);
    p += 10;
    if (k & POLIGONO) { const m = v.getUint8(p++); o.p = []; for (let j = 0; j < m; j++, p += 4) o.p.push(v.getInt16(p, true) / 10, v.getInt16(p + 2, true) / 10); }
    out.push(o);
  }
  if (conNombre.length) new TextDecoder().decode(new Uint8Array(buf, p)).split('\n').forEach((t, i) => { if (conNombre[i]) conNombre[i].nombre = t; });
  return out;
}
