// Fichas de casa: un rasgo visto en foto libre y las casas donde una foto lo confirma. No agrega geometría.
// Para sumar una ficha: su línea en FICHAS y sus casas en CASAS (x,z del centro de la huella, tal como vienen en la zona).
const FICHAS = {
  fronton: { gira: true }, // la huella viene más ancha que larga y el techo salía cruzado: el frontón va en el lado corto
};
const CASAS = {
  'fronton': [24380.8125,61865.0, 28742.25,60302.1875,
    // Vistas en fotos de Mapillary (CC BY-SA 4.0, 28-12-2026): el techo salía cruzado respecto del que se ve desde la calle
    4434.1875,31116.1875, 24715.125,44897.0625, 12119.75,37721.5, 7281.5,39325.125, 14017.9375,59091.9375, 12452.875,34130.9375, 14358.1875,56933.5625, 12541.8125,55067.5625, 14677.4375,50118.0625, 10446.0625,51143.5625, 6218.4375,44299.5625, 4827.5,49525.625, 9045.5,62951.9375, 8385,62752.625, 11238.6875,34106.5, 9681.9375,44965.375, 12816.875,57632.25, 30589.1875,59572.4375, 14911.125,53895.9375, 19564.0625,51969.5625, 27086,31129.3125, 12625.625,51809.4375, 18021,56749.125, 21331,42038.1875, 14332.375,39031.5, 11098.875,35453.75, 16042.375,36284.1875, 5087.0625,50721.1875, 15861.3125,36443.25, 5310.625,42024.9375, 106.875,57645.375, 10455.125,58092, 15634.3125,49379.6875, 9360.125,63932.75, 9644.125,40906.25, 16009.3125,39395.0625, 9186.75,64010.6875, 14765.125,52455.1875, 8373.8125,39594.875, 11828.125,38032.875, 16755.1875,52388.25, 16638.625,42332.5, 7472.4375,49817.0625, 6356.75,33856.875],
};
const clave = (x, z) => Math.round(x * 16) + ',' + Math.round(z * 16), mapa = new Map();
for (const [f, p] of Object.entries(CASAS)) for (let i = 0; i < p.length; i += 2) mapa.set(clave(p[i], p[i + 1]), FICHAS[f]);
export const fichaDe = (x, z) => mapa.get(clave(x, z)) || null;
// Para casas_vivas.js: esas casas no reciben agregados.
export const DE_FICHA = Object.values(CASAS).flat();

// ---------- casas2: tipos santiaguinos (casas_2.js; ?casas2=0 lo apaga) ----------
// Todo es supuesto: rasgos típicos de cada época, no datos de cada casa. Colores en RGB lineal.
// pend: pendiente del techo · tira: ancho de cada casa de una pareada (0: suelta) · muros: 7 colores · acabado: 0 estuco liso,
// 1 estuco rasgado, 2 ladrillo a la vista de soga, 3 ladrillo trabado, 4 tabla tinglada · zocalo: [alto, 0 pintado, 1 pizarra, 2 ladrillo]
// vano: [módulo, medio ancho, antepecho, dintel] (m) · marco: 0 madera blanca, 1 fierro, 2 aluminio, 3 PVC, 4 madera oscura
// hojas · rejas: fracción con protección · arco: medio punto · techo: 0 teja, 1 zinc, 2 pizarreño, 3 teja asfáltica
// piso2: 0 igual, 1 segundo piso de tabla, zinc o internit (a veces a medio hacer), 2 mansarda, 3 ampliación
// puerta: 0 simple, 1 alta con mampara · piezas (solo de cerca): 1 alero, 2 chimenea, 4 pilares de corredor, 8 cornisa
// Además: postigos y entramado (madera a la vista en el hastial y el segundo piso).
const c = (...l) => l.map((h) => [0, 2, 4].map((i) => +((parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2).toFixed(3)));
const PASTEL = c('e4dfd2', 'd9c089', 'a8bcc6', 'c4836a', 'a9b597', 'd8a94e', 'b86b57');
export const CASAS2 = [
  { id: 'adobe', nombre: 'fachada continua de adobe', pend: 0.2, tira: 7.5, muros: c('e6e0d0', 'd8bd80', '8ea9b8', 'c98a3f', 'a2503f', '9aa583', 'c9b9a2'), acabado: 0, zocalo: [0.85, 0], vano: [2.4, 0.42, 1.0, 2.55], marco: 4, hojas: 2, rejas: 1, techo: 0, puerta: 1, piezas: 8 },
  { id: 'inglesa', nombre: 'casa inglesa', pend: 1.6, tira: 0, muros: c('9b5540', 'e3ddcd', '8c4a38', 'd6c39a', 'a86048', 'c9c4b6', '7d4636'), acabado: 3, zocalo: [0.55, 1], vano: [2.6, 0.55, 1.05, 2.35], marco: 3, hojas: 3, rejas: 0.2, techo: 0, puerta: 0, piezas: 2, entramado: 1 },
  { id: 'chalet', nombre: 'chalet', pend: 1.35, tira: 0, muros: c('e8e2d2', 'd5bd8a', 'f0ece0', 'b9c3c4', 'c07a5e', 'cfc3a4', 'a8ad92'), acabado: 0, zocalo: [0.95, 2], vano: [3.0, 0.62, 1.15, 2.3], marco: 0, hojas: 2, rejas: 0.3, arco: 1, techo: 0, puerta: 0, piezas: 3, postigos: 1 },
  { id: 'bungalow', nombre: 'bungalow de los 40 y 50', pend: 0.5, tira: 0, muros: c('d6c49c', 'e2dccb', 'b9b3a3', 'c89a72', 'a7b3a0', 'd9ae62', 'b3bfc4'), acabado: 1, zocalo: [0.65, 1], vano: [3.9, 1.2, 1.1, 2.3], marco: 1, hojas: 4, rejas: 0.45, techo: 0, puerta: 0, piezas: 1 },
  { id: 'corvi', nombre: 'pareada CORVI o CORMU de un piso', pend: 0.4, tira: 6, muros: PASTEL, acabado: 0, zocalo: [0.5, 0], vano: [2.6, 0.68, 1.15, 2.2], marco: 1, hojas: 3, rejas: 0.8, techo: 2, puerta: 0, piezas: 1 },
  { id: 'dfl2', nombre: 'casa DFL-2', pend: 0.75, tira: 0, muros: c('e9e5d8', 'd3c08f', 'b7c4c9', 'cf9b85', 'bcc4ac', 'a86a52', 'd8d2c2'), acabado: 0, zocalo: [0.6, 1], vano: [3.2, 0.9, 1.05, 2.25], marco: 1, hojas: 3, rejas: 0.65, techo: 2, puerta: 0, piezas: 1 },
  { id: 'villa80', nombre: 'villa de los 80 y 90 con mansarda', pend: 0.55, tira: 5.4, muros: c('e5dfce', 'bf6a52', 'd7b56c', '8f4434', 'e8cfa8', 'a9b9c2', 'c98f7a'), acabado: 0, zocalo: [0.45, 2], vano: [2.6, 0.62, 1.1, 2.2], marco: 2, hojas: 2, rejas: 0.75, techo: 3, piso2: 2, puerta: 0, piezas: 1 },
  { id: 'social', nombre: 'vivienda social de los 90 y 2000 ampliada', pend: 0.3, tira: 5, muros: c('d9b25a', 'd8d3c4', '8fb0c2', 'c4745c', 'a3b98d', 'e0a878', 'b9a3b4'), acabado: 0, zocalo: [0.35, 0], vano: [2.4, 0.48, 1.3, 2.15], marco: 2, hojas: 2, rejas: 0.85, techo: 1, piso2: 3, puerta: 0, piezas: 1 },
  { id: 'auto', nombre: 'autoconstrucción de dos pisos', pend: 0.3, tira: 0, muros: c('9a4f3a', 'b8593f', 'd7d0bd', '86463a', 'c9a25c', '7f9aa8', 'a8a49a'), acabado: 2, zocalo: [0.25, 0], vano: [2.7, 0.55, 1.25, 2.15], marco: 2, hojas: 2, rejas: 0.9, techo: 1, piso2: 1, puerta: 0, piezas: 0 },
  { id: 'mediterranea', nombre: 'casa mediterránea', pend: 0.6, tira: 0, muros: c('d9a86c', 'e6d3ac', 'c57f55', 'eee6d4', 'cf9a5e', 'b9704e', 'dcc08c'), acabado: 1, zocalo: [0.4, 0], vano: [3.0, 0.6, 0.85, 2.25], marco: 4, hojas: 2, rejas: 0.1, arco: 1, techo: 0, puerta: 0, piezas: 3 },
  { id: 'condominio', nombre: 'casa de condominio', pend: 0.5, tira: 0, muros: c('ebe9e2', 'b9b6ae', 'd8cdb6', '8d8a84', 'f4f2ec', 'a89b86', 'cfd0cc'), acabado: 0, zocalo: [0.9, 1], vano: [3.6, 1.35, 0.4, 2.35], marco: 2, hojas: 3, rejas: 0, techo: 3, puerta: 0, piezas: 3 },
  { id: 'chilena', nombre: 'chilena de Chicureo', pend: 1.0, tira: 0, muros: c('f1efe7', 'e9e2cf', 'd8c8a2', 'f5f3ee', 'dcd6c6', 'c8ab86', 'e4ddd0'), acabado: 0, zocalo: [0.5, 2], vano: [2.7, 0.55, 0.85, 2.3], marco: 4, hojas: 2, rejas: 0, techo: 3, puerta: 0, piezas: 3, postigos: 1 },
  { id: 'campo', nombre: 'casa de campo con corredor', pend: 0.55, tira: 0, muros: c('e7e1cf', 'd9b673', 'b96a50', 'a9bcc4', 'efebe0', 'cfa45a', 'b7b09c'), acabado: 0, zocalo: [0.7, 0], vano: [2.8, 0.45, 1.0, 2.3], marco: 4, hojas: 2, rejas: 0.45, techo: 0, puerta: 0, piezas: 5 },
  { id: 'solida', nombre: 'casa de un piso arreglada por el dueño', pend: 0.45, tira: 0, muros: c('dcd6c4', 'd0a95c', 'a8583f', '93b0bd', 'c8c3b4', 'b98d76', '9fae86'), acabado: 0, zocalo: [0.5, 2], vano: [2.9, 0.75, 1.15, 2.2], marco: 2, hojas: 3, rejas: 0.8, techo: 1, puerta: 0, piezas: 1 },
  { id: 'villa2000', nombre: 'pareada de villa de los 2000', pend: 0.8, tira: 5.6, muros: c('e4d8bc', 'b55f48', 'cdb081', 'f0ebdd', '9d5442', 'c3c6c0', 'd99f70'), acabado: 0, zocalo: [0.95, 2], vano: [2.8, 0.7, 1.1, 2.2], marco: 3, hojas: 2, rejas: 0.55, techo: 3, puerta: 0, piezas: 1 },
  // El sector de la historia (Lo Espejo, Pedro Aguirre Cerda y San Miguel): los colores van en la proporción contada en 76 fachadas de fotos
  // de Mapillary (CC BY-SA 4.0): rojo colonial, blanco, crema, ocre, café y gris en `pob`; celeste, rosado y verde en `pobc`.
  { id: 'pob', nombre: 'casa de población', pend: 0.42, tira: 0, muros: c('7e463e', 'd9d5c9', 'd2c29a', '8a5042', 'bda05e', '6f4d3e', 'a3a198'), acabado: 0, zocalo: [0.5, 0], vano: [2.6, 0.62, 1.15, 2.2], marco: 1, hojas: 3, rejas: 0.9, techo: 1, piso2: 0, puerta: 0, piezas: 1 },
  { id: 'pobc', nombre: 'casa de población, pintada de color', pend: 0.42, tira: 0, muros: c('8fa9b5', 'c79a8e', '7f9482', 'a66a4c', 'd9d5c9', '4f6a66', 'bfae93'), acabado: 0, zocalo: [0.5, 0], vano: [2.6, 0.62, 1.15, 2.2], marco: 1, hojas: 3, rejas: 0.9, techo: 2, piso2: 0, puerta: 0, piezas: 1 },
  { id: 'tabla', nombre: 'casa de madera', pend: 0.5, tira: 0, muros: c('7d6a56', 'a0958a', '6b4434', '93a0a0', 'b9ac90', '5f5850', '8a7550'), acabado: 4, zocalo: [0.2, 0], vano: [2.4, 0.5, 1.1, 2.1], marco: 0, hojas: 2, rejas: 0.7, techo: 1, piso2: 0, puerta: 0, piezas: 0 },
];

// Qué tipo va dónde. Primero la comuna (grupo), después el año del barrio (clase del SII), si está pegada, los pisos y el tamaño.
// Para corregir a mano: cambiar un peso, mover una comuna de grupo o sumar una excepción [x, z, radio, id].
export const GRUPO_DE = {
  antiguo: ['Santiago', 'Independencia', 'Recoleta', 'Estación Central', 'Quinta Normal', 'San Miguel'],
  nunoa: ['Providencia', 'Ñuñoa'],
  oriente: ['Las Condes', 'Vitacura', 'Lo Barnechea', 'La Reina'],
  chicureo: ['Chicureo'],
  medio: ['La Florida', 'Peñalolén', 'Macul', 'San Joaquín', 'La Cisterna', 'Maipú', 'Huechuraba', 'Cerrillos'],
  campo: ['Paine', 'Buin', 'Pirque', 'Calera de Tango', 'San José de Maipo', 'Colina', 'Lampa', 'Isla de Maipo'],
}; // las demás: popular
export const EXCEPCIONES2 = []; // [x, z, radio en m, id]
export const PENALOLEN_ALTO = 23000; // Peñalolén al oriente de esta x: se trata como el oriente
// Pesos por grupo y pisos: p (pegada) y s (suelta).
export const REGLAS2 = {
  antiguo: { p1: { adobe: 55, dfl2: 20, corvi: 10, solida: 15 }, p2: { adobe: 55, inglesa: 15, chalet: 10, dfl2: 20 }, s1: { bungalow: 25, dfl2: 30, solida: 30, chalet: 15 }, s2: { chalet: 30, inglesa: 20, dfl2: 30, auto: 20 } },
  nunoa: { p1: { bungalow: 30, dfl2: 30, adobe: 20, inglesa: 20 }, p2: { inglesa: 40, chalet: 35, dfl2: 15, adobe: 10 }, s1: { bungalow: 40, chalet: 25, dfl2: 20, inglesa: 15 }, s2: { chalet: 40, inglesa: 30, dfl2: 20, mediterranea: 10 } },
  oriente: { p1: { condominio: 35, mediterranea: 35, dfl2: 15, bungalow: 15 }, p2: { condominio: 40, mediterranea: 35, chilena: 10, chalet: 15 }, s1: { mediterranea: 35, condominio: 30, chilena: 15, bungalow: 10, chalet: 10 }, s2: { mediterranea: 35, condominio: 35, chilena: 15, chalet: 15 } },
  chicureo: { p1: { chilena: 50, condominio: 30, mediterranea: 20 }, p2: { chilena: 50, condominio: 35, mediterranea: 15 }, s1: { chilena: 60, condominio: 25, mediterranea: 15 }, s2: { chilena: 60, condominio: 30, mediterranea: 10 } },
  medio: { p1: { corvi: 35, dfl2: 20, social: 20, solida: 25 }, p2: { villa80: 45, villa2000: 30, social: 15, dfl2: 10 }, s1: { dfl2: 35, solida: 40, corvi: 15, bungalow: 10 }, s2: { villa2000: 30, villa80: 25, dfl2: 20, auto: 15, chalet: 10 } },
  popular: { p1: { corvi: 30, social: 40, solida: 30 }, p2: { villa80: 35, social: 30, auto: 25, villa2000: 10 }, s1: { solida: 45, corvi: 25, social: 20, dfl2: 10 }, s2: { auto: 45, villa80: 20, social: 25, villa2000: 10 } },
  campo: { p1: { campo: 45, solida: 30, corvi: 25 }, p2: { villa2000: 40, chilena: 30, auto: 30 }, s1: { campo: 60, solida: 25, chilena: 15 }, s2: { chilena: 45, auto: 30, chalet: 25 } },
};
// El año del barrio manda sobre lo anterior. Clases del SII (epoca.js): 1 pareada 1980-99, 2 2000+, 3 y 6-7 de 1960-79, 9 de 1940-59.
export const POR_EPOCA = {
  1: { p1: { corvi: 40, social: 60 }, p2: { villa80: 75, social: 25 }, s1: { solida: 50, social: 50 }, s2: { villa80: 70, social: 30 } },
  2: { p1: { social: 60, solida: 40 }, p2: { villa2000: 75, social: 25 }, s1: { social: 50, solida: 50 }, s2: { villa2000: 100 } },
  60: { p1: { corvi: 55, dfl2: 45 }, p2: { dfl2: 70, corvi: 30 }, s1: { dfl2: 55, solida: 45 }, s2: { dfl2: 100 } },
  40: { p1: { bungalow: 40, dfl2: 40, corvi: 20 }, p2: { chalet: 35, dfl2: 35, inglesa: 30 }, s1: { bungalow: 60, dfl2: 40 }, s2: { chalet: 45, inglesa: 25, dfl2: 30 } },
};
export const GRANDES = ['inglesa', 'chalet', 'mediterranea', 'condominio', 'chilena']; // no caben en huellas de menos de 55 m2
// Donde transcurre la historia [x0, z0, x1, z1] la comuna no manda (San Miguel aquí no es de adobe): población de los 50 a los 70.
// Las de 1980 en adelante (clases 1 y 2) y las de adobe (5) siguen con su regla; la 8 es de madera.
export const SECTOR = [9300, 48700, 13300, 52300];
export const POR_SECTOR = {
  0: { p1: { pob: 62, pobc: 26, solida: 12 }, p2: { pob: 60, pobc: 25, auto: 15 }, s1: { pob: 60, pobc: 25, solida: 15 }, s2: { pob: 58, pobc: 22, auto: 20 } },
  8: { p1: { tabla: 75, pob: 25 }, p2: { tabla: 65, auto: 35 }, s1: { tabla: 75, pob: 25 }, s2: { tabla: 65, auto: 35 } },
};
