// Árboles de calle como los de Santiago: formas que faltaban, qué especie va en cada calle, cuánto mide de ancho la copa,
// y la taza, la cal y la poda de cada uno. No mueve ni agrega árboles ni cambia su alto. ?arbolado=0 lo apaga.
import { BufferGeometry, Float32BufferAttribute } from 'three';
import { azar as azarCalle } from './calle_viva_poner.js';
import { conPimientos } from './consolidada.js';

export const ARBOLADO = !(typeof location !== 'undefined' && /[?&]arbolado=0/.test(location.search));
const CALLE_VIVA = !(typeof location !== 'undefined' && /[?&]calle=0/.test(location.search));
export const MAXC = ARBOLADO ? 28 : 16; // lugares en la tabla de copas del sombreador (las 5 primeras son las del paisaje)

// Formas nuevas, con los campos de data/arboles_formas.json. pintas: parte de las matas que va del color `flor`.
// En las caducas el sombreador oscurece el verde a la mitad: por eso sus colores van al doble.
const F = (id, alto, ancho, aplana, caduco, verde, mas) => ({ id, alto, tipo: 'copa', generos: [], ancho, aplana, caduco, verde, ...mas });
const NUEVAS = [
  F('jacaranda', [3.5, 16], [1.25, 1.2], 0.82, true, [[0.17, 0.25, 0.14], [0.26, 0.35, 0.19]], { flor: [0.15, 0.085, 0.36], pintas: 0.3, huecos: 0.34 }),
  F('ciruelo_flor', [2.5, 8], [1.12, 1.05], 1.0, true, [[0.066, 0.024, 0.036], [0.11, 0.038, 0.056]], { huecos: 0.22 }), // hoja morada todo el año de follaje
  F('tilo', [5, 18], [1.12, 0.55], 1.12, true, [[0.11, 0.2, 0.076], [0.17, 0.265, 0.098]], { huecos: 0.18 }),
  F('melia', [3.5, 14], [1.3, 1.22], 0.76, true, [[0.16, 0.25, 0.095], [0.24, 0.33, 0.125]], { huecos: 0.34 }),
  F('olmo', [4, 20], [1.04, 1.14], 1.08, true, [[0.13, 0.21, 0.075], [0.2, 0.28, 0.1]], { huecos: 0.22 }),
  F('aromo', [2.5, 12], [1.18, 1.0], 1.1, false, [[0.062, 0.088, 0.056], [0.1, 0.128, 0.078]], { huecos: 0.3 }),
  F('ceibo', [3, 10], [1.3, 1.12], 0.85, true, [[0.17, 0.27, 0.09], [0.25, 0.36, 0.13]], { flor: [0.46, 0.028, 0.012], pintas: 0.1, huecos: 0.3 }),
  F('quillay', [2.5, 16], [0.98, 0.82], 1.15, false, [[0.036, 0.062, 0.022], [0.068, 0.1, 0.036]], { huecos: 0.25 }),
  F('eucalipto_hoja', [6, 60], [0.66, 0.8], 1.3, false, [[0.055, 0.09, 0.07], [0.105, 0.145, 0.105]], { huecos: 0.34, parches: true }),
  F('tuya', [2, 8.5], [0.5, 0.2], 1.68, false, [[0.024, 0.054, 0.022], [0.048, 0.09, 0.034]], { huecos: 0.05 }),
];
const CUELGAN = new Set(['pimiento', 'sauce']); // ramas colgantes
// Las nuevas van antes de los arbustos: props.js y calle_viva.js toman por mata toda variante desde el primer arbusto (mata0).
export function formasArbolado(formas) {
  const o = formas.map((f) => (CUELGAN.has(f.id) ? { ...f, cae: true } : f.id === 'platano' ? { ...f, verde: [[0.072, 0.102, 0.046], [0.106, 0.14, 0.06]] } : f)), i = o.findIndex((f) => f.id.startsWith('arbusto'));
  o.splice(i < 0 ? o.length : i, 0, ...NUEVAS);
  // Frente a las fotos las copas salían pálidas: el verde baja un poco, más en las caducas.
  return o.map((f) => (f.verde ? { ...f, verde: f.verde.map((c) => c.map((v) => v * (f.caduco ? 0.5 : 0.75))) } : f));
}

// Peso de cada especie en la calle, por grupo de comunas (casas_vivas.js): [alto, medio, popular, pueblo]. Supuesto.
const MEZCLA = [
  ['platano', 22, 20, 9, 3], ['liquidambar', 18, 10, 4, 1], ['acacio', 8, 16, 22, 10], ['jacaranda', 12, 10, 6, 1], ['ciruelo_flor', 10, 12, 12, 3],
  ['tilo', 8, 5, 1, 0], ['melia', 3, 7, 11, 6], ['olmo', 4, 5, 4, 2], ['pimiento', 3, 5, 12, 18], ['quillay', 6, 4, 5, 14], ['aromo', 0, 1, 4, 9],
  ['ceibo', 1, 2, 3, 2], ['caduco_medio', 4, 6, 7, 4], ['siempreverde_urbano', 6, 6, 6, 4], ['tuya', 3, 3, 3, 2], ['peumo', 1, 1, 1, 3],
  ['eucalipto_hoja', 0, 0, 0, 6], ['columna', 0, 0, 0, 5],
];
// Según la calle (0 avenida, 1 calle, 2 pasaje, 3 patio o sitio) y la edad del barrio (0 antiguo, 1 medio, 2 nuevo).
const EN_CALLE = [{ platano: 2, jacaranda: 1.3, tilo: 1.5, tuya: 0, ciruelo_flor: 0.4 }, { tuya: 0 }, { platano: 0.15, tilo: 0.3, ciruelo_flor: 2.5, acacio: 1.2, tuya: 0 }, { platano: 0.2, tilo: 0.4, pimiento: 1.3, aromo: 1.5 }]; // la tuya, solo en sitios y patios
const EN_EPOCA = [{ platano: 1.9, olmo: 1.5, melia: 1.2 }, {}, { platano: 0.4, liquidambar: 1.3, ciruelo_flor: 1.4, acacio: 1.3, olmo: 0.5 }];
const PLAZA_X = 13857, PLAZA_Z = 43015; // Plaza de Armas: la edad del barrio se supone por la distancia
export const calleDe = (st) => (!st || st.d > st.hw + 7 ? 3 : st.hw >= 5.5 ? 0 : st.hw < 3.2 ? 2 : 1);
const epocaDe = (x, z) => { const d = Math.hypot(x - PLAZA_X, z - PLAZA_Z); return d < 7000 ? 0 : d < 12000 ? 1 : 2; };
const pesos = new Float64Array(MEZCLA.length);
// u: sorteo fijo del lugar (0 a 1). cabe(id): si la forma llega a ese alto.
export function especieCalle(x, z, st, grupo, u, cabe) {
  if (conPimientos(x, z) && cabe('pimiento')) return 'pimiento'; // visto en foto
  const a = EN_CALLE[calleDe(st)], b = EN_EPOCA[epocaDe(x, z)]; let total = 0;
  for (let i = 0; i < MEZCLA.length; i++) { const id = MEZCLA[i][0]; total += pesos[i] = cabe(id) ? MEZCLA[i][1 + grupo] * (a[id] ?? 1) * (b[id] ?? 1) : 0; }
  if (!total) return null;
  let q = u * total, i = 0; while (i < MEZCLA.length - 1 && q >= pesos[i]) q -= pesos[i++];
  return MEZCLA[i][0];
}

// Ancho de copa / alto que tiene cada especie adulta en la calle (supuesto, a ojo sobre fotos).
export const META = { platano: 1.08, acacio: 0.98, liquidambar: 0.68, parasol: 1.12, jacaranda: 1.06, tilo: 0.84, olmo: 1.0, melia: 1.12, ciruelo_flor: 1.06, pimiento: 1.1, quillay: 0.84, peumo: 0.84, aromo: 1.02, ceibo: 1.12, siempreverde_urbano: 0.8, caduco_medio: 0.92, sauce: 1.0, caduco_alto: 0.68, perenne_alto: 0.68, eucalipto_hoja: 0.5 };
export const RADIO = 1.0; // radio de la copa de la malla a escala 1 (ramos y sus matas, props.js)
// Vueltas de giroAncho (12 % de ancho cada una) para que la copa no quede más angosta que la de su especie.
// e: ancho propio de la forma; sc: escala; f: estiramiento vertical (0,9 a 1,25), el mismo del sombreador.
export function vueltasAncho(meta, e, f, n, parte = 1) {
  const falta = (meta * parte * 2.65 * f) / (2 * RADIO * e) - 1;
  return Math.max(n, Math.min(9, Math.ceil(falta / 0.12)));
}

// ---------- taza, cal y poda ----------
export const TAZA = 1, CAL = 2, PODA_V = 4, PODA_MOCHA = 8, CALLE = 16; // CALLE: todo árbol junto a una vereda
const azar = (x, z, k) => { let h = Math.imul(Math.round(x), 374761393) ^ Math.imul(Math.round(z), 668265263) ^ Math.imul(k, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const VUELTA = 6.283185307;
// Devuelve el giro del árbol con sus marcas. st: calle más cercana; h: alto (m); conCasa(): hay una casa a menos de 0,75 m.
export function viste(x, z, giro, h, st, grupo, forma, conCasa) {
  if (!st) return giro;
  const orilla = st.d - st.hw; if (orilla < 0.72 || orilla > 5.5) return giro;
  const bx = x / 90, bz = z / 90, cx = Math.floor(bx), cz = Math.floor(bz);
  // Donde calle_viva_poner.js (enArbol) dibuja la taza quebrada, no se pone otra encima: el mismo sorteo suyo.
  const quebrada = CALLE_VIVA && azarCalle(x, z, 100) < (grupo !== 0 && Math.hypot(x - PLAZA_X, z - PLAZA_Z) < 9000 ? 0.55 : 0.22);
  let m = !quebrada && azar(x * 4, z * 4, 71) < 0.85 && !conCasa() ? TAZA : 0;
  if (azar(cx, cz, 72) < [0.03, 0.1, 0.28, 0.35][grupo] && azar(x * 4, z * 4, 73) < 0.75) m |= CAL; // tronco encalado: por cuadra
  // Poda bajo los cables: el tendido va por un costado (el mismo en que parte postes.js) y no en el centro, que es soterrado.
  const lado = st.nx * -st.tz + st.nz * st.tx > 0;
  if (lado && st.hw <= 9 && orilla < 3.5 && h >= 4.5 && h < 14 && forma !== 'tuya' && forma !== 'columna' && Math.hypot(x - PLAZA_X, z - PLAZA_Z) > 3500 && azar(cx, cz, 74) < [0.15, 0.3, 0.45, 0.35][grupo])
    m |= h < 8.5 && azar(x * 4, z * 4, 75) < 0.25 ? PODA_MOCHA : PODA_V;
  const n = Math.floor(giro / VUELTA) % 16;
  let a = m ? Math.atan2(-st.tz, st.tx) + (azar(x * 4, z * 4, 76) < 0.5 ? Math.PI : 0) : giro; a = ((a % VUELTA) + VUELTA) % VUELTA; // con taza o poda, queda a lo largo de la calle
  m |= CALLE;
  return Math.min(VUELTA - 0.001, Math.max(0.001, a)) + (n + 16 * m) * VUELTA;
}

// ---------- la geometría de la base: taza (2 triángulos) y dos tutores (8) ----------
// aC.w = 3 la taza, 4 los tutores; x, y son coordenadas propias. El sombreador las pone en metros o las esconde.
export function geoBase() {
  const pos = [], nrm = [], ac = [], idx = [];
  const quad = (p, n, c) => { const b = pos.length / 3; for (let i = 0; i < 4; i++) { pos.push(...p[i]); nrm.push(...n); ac.push(...c[i]); } idx.push(b, b + 1, b + 2, b, b + 2, b + 3); };
  quad([[-1, 0, 1], [1, 0, 1], [1, 0, -1], [-1, 0, -1]], [0, 1, 0], [[-1, 1, 0, 3], [1, 1, 0, 3], [1, -1, 0, 3], [-1, -1, 0, 3]]);
  for (const s of [-1, 1]) for (const cara of [-1, 1]) {
    const a = -cara, b = cara;
    quad([[a, 0, 0], [b, 0, 0], [b, 1, 0], [a, 1, 0]], [0, 0, cara], [[a, s, 0, 4], [b, s, 0, 4], [b, s, 0, 4], [a, s, 0, 4]]);
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new Float32BufferAttribute(nrm, 3));
  g.setAttribute('aC', new Float32BufferAttribute(ac, 4)); g.setIndex(idx);
  return g;
}
