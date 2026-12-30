// El guion de la introducción (src/intro.js): unos 2 minutos de vistas de Santiago con títulos grandes.
//
// La canción, de Esteban Muñoz, va a 89 pulsos por minuto y dura 24 compases (65 s) más la cola. Para llegar a los 2 minutos se toca con
// una vuelta: al terminar el compás 20, justo antes del final suave, vuelve al 2, donde entra la banda. Son 42 compases en total.
//   0 calma   2 entra todo   11 respiro   12 golpe   20 vuelta   29 respiro   30 golpe   38 final suave   42 cola
// CORTES dice en qué segundo parte cada toma, y al final cuándo termina todo; aquí va contado en compases. Los movimientos y los
// títulos se estiran o encogen solos con su toma. Otra canción: dejarla en data/musica/, cambiar PISTA y rehacer esta cuenta.
const COMPAS = 240 / 89, ATAQUE = 0.02; // segundos; los golpes del archivo vienen 0,02 s tarde
const compas = (n) => (n ? n * COMPAS + ATAQUE : 0);
export const PISTA = { archivo: 'santiago_salvaje.mp3', nivel: 1, vuelta: { en: 20 * COMPAS, a: 2 * COMPAS } }; // sin vuelta: se toca una vez
export const CORTES = [0, 4, 8, 12, 17, 20, 23, 26, 30, 33, 35, 38, 43].map(compas);
export const EPOCA = 0.7; // mediados de septiembre: nieve en la cordillera y el valle verde

// Cada toma. Lugares en [latitud, longitud, metros sobre el suelo de ese punto].
//   de, a: por dónde pasa la cámara        ve: a dónde mira (un punto, o dos si la mirada se mueve)
//   gira: vuelta alrededor de un punto: [lat, lon], radio, alto y rumbos en grados (0 = la cámara al norte)
//   hora: al partir y al terminar          fov: ángulo de la cámara, vertical, en una pantalla ancha
//   titulo: t grande, s la línea chica; en y sale: en qué parte de la toma aparece y se va (0 a 1); lugar: 'centro' o 'abajo'
//   animal: quién sale: volando delante de la cámara, o caminando de un punto a otro con la cámara detrás (sigue: metros atrás, al
//     lado, de alto, y a qué distancia adelante y altura mira)
//   lejos: true si no se ven casas ni árboles de cerca: mientras tanto se arma la toma que viene
//   golpe: true si la toma parte de un golpe de la canción: aparece de inmediato
//   negro: segundos de negro antes del corte siguiente
export const TOMAS = [
  { id: 'plomo', lejos: true, de: [-33.262, -70.262, 700], a: [-33.252, -70.243, 620], ve: [-33.235, -70.2133, -100], hora: [6.2, 6.75], fov: [46, 40],
    titulo: { s: 'Un juego de', t: 'Esteban Muñoz', en: 0.49, sale: 0.95, lugar: 'abajo' } },
  { id: 'condor', lejos: true, de: [-33.60, -70.09, 900], a: [-33.628, -70.075, 760], ve: [-33.70, -69.98, 200], hora: [7.6, 7.8], fov: [44, 44],
    animal: { id: 'condor', lejos: true, delante: 6.5, lado: [-2.6, 1.2], alto: [-0.4, 0.5], v: 22 } },
  { id: 'cajon', lejos: true, de: [-33.80, -70.02, 500], a: [-33.797, -69.985, 420], ve: [-33.782, -69.897, 0], hora: [8.4, 8.6], fov: [46, 42],
    titulo: { t: 'Cajón del Maipo', en: 0.12, sale: 0.88, lugar: 'abajo' }, negro: 0.8 },
  { id: 'revela', lejos: true, golpe: true, de: [-33.4570, -70.4400, 170], a: [-33.452, -70.505, 700], ve: [[-33.450, -70.50, 300], [-33.440, -70.66, 0]], hora: [9.5, 9.7], fov: [58, 54],
    titulo: { t: 'Santiago', en: 0.52, sale: 0.97, lugar: 'centro', enorme: true } },
  { id: 'costanera', gira: { c: [-33.417, -70.6065], r: [620, 480], alto: [330, 250], rumbo: [250, 305], ve: 150 }, hora: [9.8, 10], fov: [48, 48],
    titulo: { s: 'Casas y edificios', t: '1,6 millones', en: 0.15, sale: 0.88, lugar: 'abajo' } },
  { id: 'virgen', gira: { c: [-33.4253, -70.63316], r: [120, 170], alto: [35, 60], rumbo: [235, 290], ve: 12 }, hora: [10.1, 10.3], fov: [50, 50] },
  { id: 'plaza', hora: [10.4, 10.5], fov: [50, 50],
    animal: { id: 'colocolo', camina: [[-33.437735, -70.65078], [-33.437695, -70.65091]], sigue: { atras: [1.9, 2.3], lado: [-0.7, 0.8], alto: [0.35, 0.6], ve: [6, 1.6] } } },
  { id: 'centro', de: [-33.4505, -70.6535, 150], a: [-33.4452, -70.6538, 70], ve: [-33.4430, -70.6537, 15], hora: [13.5, 13.7], fov: [52, 52],
    titulo: { t: 'El centro', en: 0.12, sale: 0.88, lugar: 'abajo' }, negro: 0.6 },
  { id: 'barrio', golpe: true, de: [-33.4990, -70.6720, 75], a: [-33.5020, -70.6700, 45], ve: [-33.5050, -70.6680, 0], hora: [15, 15.2], fov: [56, 56],
    titulo: { t: 'Los barrios', en: 0.12, sale: 0.88, lugar: 'abajo' } },
  { id: 'puma', hora: [16.9, 17.2], fov: [44, 48],
    animal: { id: 'puma', camina: [[-33.4810, -70.4988], [-33.48102, -70.49886]], sigue: { atras: [3.6, 5], lado: [1.6, -0.6], alto: [0.9, 1.5], ve: [40, -1.5] } } },
  { id: 'rosa', de: [-33.4290, -70.6350, 260], a: [-33.4250, -70.6260, 240], ve: [-33.405, -70.55, 260], hora: [17.3, 17.6], fov: [46, 42] },
  { id: 'final', de: [-33.4420, -70.7000, 300], a: [-33.4440, -70.6900, 520], ve: [-33.425, -70.50, 500], hora: [17.7, 18.5], fov: [52, 46],
    titulo: { t: 'Santiago Salvaje', en: 0.39, sale: 1, lugar: 'centro', enorme: true }, negro: 1.2 },
];
