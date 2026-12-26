// Centro de San José de Maipo: árboles y casas que el mapa general trae mal o no trae. Se aplica a los datos de la zona
// recién cargada, así que dibujo, choques, carteles y colores siguen siendo los de siempre (props.js, pueblos.js).
// Fuentes: árboles, ejes de calle y planta del ex Sanatorio Laennec, © colaboradores de OpenStreetMap (ODbL). Frentes
// de Comercio, fotos de Mapillary de 2025 (CC BY-SA). El largo de cada casa de la cuadra oriente es aproximado.

// Eje de Comercio: x = EJE_X + PEND * (z - EJE_Z). Mide lo mismo de 1 Sur a Cañada Norte: es una recta en OSM.
const EJE_X = 41490.7, EJE_Z = 65535, PEND = -0.0974, K = Math.hypot(1, PEND), LADO = [1 / K, -PEND / K];
export const RUMBO = Math.atan2(1, PEND); // rumbo de Comercio, como lo guardan las casas de una zona
// Punto a `d` metros del eje (positivo: oriente), a la altura z de la calle.
export const enComercio = (z, d) => [EJE_X + PEND * (z - EJE_Z) + LADO[0] * d, z + LADO[1] * d];
export const TRANSVERSALES = [65044, 65155, 65251, 65347, 65442, 65535, 65633, 65729]; // z de cada cruce: ahí no van faroles

const FRENTE = 6; // m del eje a la línea de fachadas
// Cuadra oriente frente a la plaza: fachada continua. [z norte, z sur, fondo]
const CUADRA = [[65447.5, 65457.5, 10], [65457.5, 65464, 9], [65464, 65470.5, 10], [65470.5, 65490.5, 9], [65490.5, 65502, 11], [65502, 65515.5, 11], [65515.5, 65529.5, 10]];
// Cuerpos sueltos, por sus esquinas: [oeste, este, norte, sur] en distancia al eje y z sobre el eje, y pisos.
const CUERPOS = [
  [9.2, 16.5, 65540.8, 65559, 1], [9.2, 16.5, 65559, 65576.8, 1], [8, 16.5, 65577, 65597, 1], [8, 16.5, 65597, 65618.5, 1],   // ex Sanatorio Laennec: ala de Comercio
  [16.5, 42, 65540.5, 65550, 1], [16.5, 36, 65573, 65586, 1], [36, 47, 65553, 65586.5, 1],  // ala norte y cuerpos del patio
  [8, 28, 65618.5, 65628, 2], [28, 48, 65618.5, 65628, 2], [48, 68, 65618.5, 65628, 2], [68, 87, 65618.5, 65628, 2], // ala sur, de dos pisos
  [-29, -16, 65423, 65432, 1],                                                             // casa parroquial
];
// Cuerpos con su propio rumbo, fuera de Comercio: [x, z, largo, ancho, rumbo, pisos].
export const APARTE = [
  // Edificio blanco en L de De La Inmaculada: planta de OSM (way 1046388643), pisos vistos en fotos. El ala va en tramos: props.js solo busca choques a 15 m del centro.
  [41326.5, 65438.3, 17.2, 9.7, 1.648, 3], [41325.2, 65455.4, 17.2, 9.7, 1.648, 3], [41323.8, 65472.6, 17.2, 9.7, 1.648, 3], [41322.5, 65489.7, 17.2, 9.7, 1.648, 3],
  [41337.4, 65438.4, 15.6, 12, 1.648, 3],
];
const QUITA_APARTE = [[41330.3, 65464.5]]; // la huella que traía ese edificio, por su centro
const QUITA = [[2, 26, 65446, 65531], [4, 62, 65538, 65630], [-26, -4, 65388, 65436]]; // huellas que esto reemplaza
const PLAZA = [-86, -4.5, 65440, 65531];

// Árboles de OSM: [lat, lon, alto en m, forma]. OSM no trae el alto: es el del dosel satelital o, si no lo ve, el que
// se estima en las fotos. Con las fotos se corrigió el sitio de la hilera de Comercio, que va junto a la solera y afuera
// del pórtico de la iglesia (OSM la trae 2,6 m más adentro), y se quitaron tres que no están: uno frente a la puerta y
// dos en la esquina con 1 Sur.
const FORMAS = ['caduco_medio', 'siempreverde_urbano', 'conifera_cono', 'palma_abanico'];
const ARBOLES = [
  [-33.640842, -70.352687, 6.5, 0], [-33.640795, -70.35323, 6.3, 0], [-33.640775, -70.353561, 6, 1],
  [-33.640752, -70.352639, 6.4, 0], [-33.640749, -70.352688, 5.1, 0], [-33.640744, -70.352738, 6.0, 0], [-33.640738, -70.352812, 5.1, 0], [-33.640732, -70.35286, 6.6, 0],
  [-33.64073, -70.352905, 6.0, 0], [-33.640727, -70.352953, 5.1, 0], [-33.640724, -70.353009, 6.7, 0], [-33.640719, -70.353057, 5.9, 0], [-33.640717, -70.353107, 6.7, 0],
  [-33.640709, -70.35321, 5.2, 0], [-33.640702, -70.353265, 6.7, 0], [-33.6407, -70.353315, 6.4, 0], [-33.640683, -70.353582, 14, 2], [-33.640682, -70.353633, 5.4, 0],
  [-33.640681, -70.352699, 6.0, 0], [-33.640645, -70.35318, 6.6, 0], [-33.640635, -70.352598, 6.5, 0], [-33.64062, -70.352452, 5.9, 0], [-33.640615, -70.353039, 8, 0],
  [-33.640607, -70.352637, 6.7, 0], [-33.640602, -70.353276, 6.0, 0], [-33.640564, -70.352446, 6.6, 0], [-33.640531, -70.352855, 17, 2], [-33.64053, -70.353168, 6.8, 0],
  [-33.640523, -70.352441, 5.4, 0], [-33.640516, -70.353259, 5.4, 0], [-33.640483, -70.352925, 8.0, 3], [-33.640481, -70.352436, 6.2, 0], [-33.640477, -70.353184, 6.0, 0],
  [-33.640452, -70.352705, 17, 2], [-33.640436, -70.353596, 7.4, 3], [-33.640431, -70.353669, 14, 2], [-33.640429, -70.35243, 6.1, 0], [-33.640398, -70.353021, 7.1, 3],
  [-33.640387, -70.352425, 5.7, 0], [-33.640357, -70.353321, 7.0, 0], [-33.640341, -70.35242, 5.1, 0], [-33.640305, -70.352628, 7.9, 0], [-33.640302, -70.353219, 7.0, 0],
  [-33.640299, -70.352415, 5.3, 0], [-33.640283, -70.35315, 8, 0], [-33.640253, -70.35241, 6.3, 0], [-33.640231, -70.353316, 6.0, 0], [-33.640225, -70.352583, 6.9, 0],
  [-33.640223, -70.353467, 5.3, 0], [-33.640212, -70.352405, 6.2, 0], [-33.640211, -70.352757, 6.6, 0], [-33.640196, -70.352881, 8, 0], [-33.640168, -70.3524, 5.1, 0],
  [-33.640164, -70.35305, 5.5, 0], [-33.640156, -70.353157, 8, 0], [-33.640154, -70.353212, 8, 0], [-33.640126, -70.353462, 6.4, 0], [-33.640124, -70.352677, 10, 1],
  [-33.640123, -70.352394, 5.8, 0], [-33.640094, -70.353205, 8, 0], [-33.640091, -70.352814, 7.6, 0], [-33.640073, -70.353135, 10, 1], [-33.640066, -70.352929, 7.5, 0],
  [-33.640053, -70.353055, 10, 1], [-33.640047, -70.352541, 6.2, 0], [-33.640044, -70.352583, 5.1, 0], [-33.64004, -70.352696, 6.4, 0], [-33.64004, -70.35264, 5.7, 0],
  [-33.64003, -70.352746, 5.1, 0], [-33.640024, -70.352801, 7.0, 0], [-33.640023, -70.352853, 7.0, 0], [-33.640015, -70.352902, 6.2, 0], [-33.640011, -70.352964, 6.4, 0],
  [-33.640006, -70.353024, 6.2, 0], [-33.640003, -70.353086, 6.0, 0], [-33.639999, -70.353153, 6.8, 0], [-33.639993, -70.353203, 6.2, 0], [-33.639952, -70.352548, 7.0, 0],
  [-33.639935, -70.352691, 8, 0], [-33.639931, -70.352755, 8, 0], [-33.639926, -70.352882, 5.4, 0], [-33.639919, -70.352927, 5.5, 0],
  [-33.639915, -70.352974, 7.0, 0], [-33.63991, -70.353057, 7.0, 0], [-33.639901, -70.353214, 8, 0], [-33.639682, -70.351936, 8, 0], [-33.63968, -70.352535, 5.1, 0],
  [-33.63968, -70.351805, 5.8, 0], [-33.639675, -70.351988, 8, 0], [-33.639658, -70.352041, 5.3, 0], [-33.639448, -70.353173, 8.0, 0], [-33.639392, -70.352521, 6.6, 0],
  [-33.639356, -70.353165, 6.3, 0], [-33.639305, -70.352513, 6.1, 0],
];

const X0 = 41360, X1 = 41600, Z0 = 65370, Z1 = 65660;
export function ajustaPueblo(d, manifest, formas) {
  if (d.x0 > X1 || d.x0 + 4096 < X0 || d.z0 > Z1 || d.z0 + 4096 < Z0) return d;
  const B = [], T = [], mio = (x, z) => x >= d.x0 && x < d.x0 + 4096 && z >= d.z0 && z < d.z0 + 4096;
  const lado = (x, z) => { const o = (x - EJE_X - PEND * (z - EJE_Z)) * LADO[0]; return [o, z - LADO[1] * o]; }; // (x, z) → distancia al eje y z sobre él
  const dentro = (r, x, z) => { const [o, s] = lado(x, z); return o > r[0] && o < r[1] && s > r[2] && s < r[3]; };
  for (let k = 0; k < d.bld.length; k += 6) if (!QUITA.some((r) => dentro(r, d.bld[k], d.bld[k + 1])) && !QUITA_APARTE.some(([x, z]) => Math.hypot(d.bld[k] - x, d.bld[k + 1] - z) < 1)) for (let i = 0; i < 6; i++) B.push(d.bld[k + i]);
  const cuerpo = (a, b, n, s, pisos) => {
    const [x, z] = enComercio((n + s) / 2, (a + b) / 2), largo = (s - n) * K, ancho = b - a; if (!mio(x, z)) return;
    if (largo >= ancho) B.push(x, z, largo, ancho, RUMBO, pisos); else B.push(x, z, ancho, largo, RUMBO - Math.PI / 2, pisos); // la cumbrera va por el lado largo
  };
  for (const [n, s, f] of CUADRA) cuerpo(FRENTE, FRENTE + f, n, s, 1);
  for (const c of CUERPOS) cuerpo(...c);
  for (const c of APARTE) if (mio(c[0], c[1])) B.push(...c);
  const id = FORMAS.map((f) => formas.findIndex((q) => q.id === f) + 1);
  const A = ARBOLES.map(([lat, lon, h, f]) => [(lon - manifest.core.west) * manifest.mPerDegLon, (manifest.core.north - lat) * manifest.mPerDegLat, h, id[f] ? -id[f] : 2]);
  for (const a of A) if (mio(a[0], a[1])) T.push(...a);
  for (let k = 0; k < d.trees.length; k += 4) { // los del dosel satelital sobran donde OSM ya tiene cada árbol
    const x = d.trees[k], z = d.trees[k + 1]; if (dentro(PLAZA, x, z) || A.some((a) => Math.hypot(a[0] - x, a[1] - z) < 5)) continue;
    T.push(x, z, d.trees[k + 2], d.trees[k + 3]);
  }
  return { ...d, bld: new Float32Array(B), trees: new Float32Array(T) };
}
