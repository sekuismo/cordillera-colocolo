// Fichas de casa: un rasgo visto en foto libre y las casas donde una foto lo confirma. No agrega geometría.
// Para sumar una ficha: su línea en FICHAS y sus casas en CASAS (x,z del centro de la huella, tal como vienen en la zona).
const FICHAS = {
  fronton: { gira: true }, // la huella viene más ancha que larga y el techo salía cruzado: el frontón va en el lado corto
};
const CASAS = {
  'fronton': [24380.8125,61865.0, 28742.25,60302.1875],
};
const clave = (x, z) => Math.round(x * 16) + ',' + Math.round(z * 16), mapa = new Map();
for (const [f, p] of Object.entries(CASAS)) for (let i = 0; i < p.length; i += 2) mapa.set(clave(p[i], p[i + 1]), FICHAS[f]);
export const fichaDe = (x, z) => mapa.get(clave(x, z)) || null;
