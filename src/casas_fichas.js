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
