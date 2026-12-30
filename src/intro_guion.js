// El guion de la introducción (src/intro.js): una cinemática de Santiago montada sobre la canción de Esteban Muñoz.
//
// La canción va a 89 pulsos por minuto y dura 24 compases (65 s) más la cola: 69,4 s. Se toca entera y una sola vez. En compases (leído
// de la onda del archivo):
//   0 cuatro golpes solos   2 sube   4 CAE   11 respiro   12 CAE   20 calma   24 cola
// En cada compás el bombo y la caja pegan en los mismos lugares: 0, 1/4, 1/2, 5/8 y 3/4. Las tomas cambian en el pulso, y una se funde con la otra.
const COMPAS = 240 / 89, ATAQUE = 0.02; // segundos; los golpes del archivo vienen 0,02 s tarde
export const compas = (n) => (n ? n * COMPAS + ATAQUE : 0);
export const PISTA = { archivo: 'santiago_salvaje.mp3', nivel: 1 };
export const FIN = 69.3; // hasta que se apaga la última nota
export const EPOCA = 0.7; // mediados de septiembre: nieve en la cordillera y el valle verde
export const FUNDE = 1.1; // segundos que tarda una toma en fundirse con la siguiente
export const FONDO = 0.3; // cuánto se oyen el viento, los pájaros y el agua debajo de la canción (1 = como en el juego)

// Sectores: todo lo que se ve de cerca cabe en ellos, y quedan armados antes de partir (así nada aparece de golpe en cámara).
// Metros del juego: x crece al este, z crece al sur. ZONAS: de qué dos puntos se baja el mapa detallado, que cubre todos los sectores.
export const ZONAS = [{ x: 12500, z: 45100 }, { x: 17500, z: 42500 }];
export const SECTORES = { civico: [13500, 43650], armas: [13950, 43050], costanera: [17900, 40800], barrio: [11950, 50450] };

// Cada toma. Puntos en [x, z, metros sobre el suelo de ese punto].
//   en: compás en que parte (dura hasta la siguiente)        s: sector que se arma alrededor
//   de, a: por dónde pasa la cámara        ve: a dónde mira (un punto, o dos si la mirada se mueve)
//   gira: vuelta alrededor de c, a r metros y h de alto, por los rumbos g en grados (0 = la cámara al norte), mirando a ve metros del suelo
//   hora: al partir y al terminar          fov: ángulo vertical de la cámara en una pantalla ancha       rueda: grados que se inclina
//   quienes: Juan Chelo y Josefina: van de un punto a otro (de, a) a paso parejo, o se quedan en p mirando al rumbo `yaw`. En bici, sentados o conversando
//   titulo: t grande, s la línea chica; en y sale: en qué parte de la toma aparece y se va (0 a 1)
//   animal: quién sale: volando delante de la cámara, o caminando de un punto a otro con la cámara detrás
//   sube: la cámara acelera hasta el final, como la canción        calma: la cámara va a paso parejo
//   gente: se ven peatones y autos (se ponen todos antes del corte; en las demás no se mueven)
//   agua: cuánto suena el río (0 a 1)
//   negro: segundos de negro antes del corte siguiente
const G = (c, r, h, g, ve) => ({ gira: { c, r, h, g, ve } });
export const TOMAS = [
  // El amanecer en la cordillera: cuatro vistas que se van fundiendo
  { en: 0, id: 'tupungato', s: 'civico', de: [84000, 36800, 900], a: [84600, 36600, 880], ve: [95500, 34200, -300], hora: [6.45, 6.5], fov: [38, 35] },
  { en: 0.5, id: 'andes', s: 'civico', de: [21000, 43500, 900], a: [21400, 43300, 900], ve: [36500, 40500, 500], hora: [6.6, 6.65], fov: [26, 24] },
  { en: 1, id: 'condor', s: 'civico', de: [65800, 61000, 900], a: [66000, 61600, 880], ve: [76000, 72000, 200], hora: [7, 7.05], fov: [40, 38],
    animal: { id: 'condor', delante: 4.6, lado: [-1, 0.6], alto: [-0.2, 0.3] } },
  { en: 1.5, id: 'cajon', s: 'civico', de: [72300, 83200, 500], a: [73000, 83100, 480], ve: [83700, 81200, 0], hora: [7.3, 7.35], fov: [40, 37] },
  // La subida: se baja de los cerros a la ciudad
  { en: 2, id: 'llegada', s: 'civico', de: [33400, 45100, 260], a: [23500, 44300, 420], ve: [[27800, 44400, 300], [13500, 43400, 0]], hora: [7.7, 7.8], fov: [50, 66], sube: true,
    titulo: { s: 'Un juego de', t: 'Esteban Muñoz', en: 0.1, sale: 0.72 } },
  // CAE: la ciudad y su gente
  { en: 4, id: 'santiago', s: 'civico', de: [12300, 44700, 330], a: [12950, 44150, 210], ve: [[17900, 40700, 100], [17900, 40700, 160]], hora: [9.3, 9.35], fov: [58, 50],
    titulo: { t: 'Santiago', en: 0, sale: 0.8, centro: true } },
  { en: 5.5, id: 'moneda', s: 'civico', gente: true, de: [13558, 44010, 70], a: [13560, 43800, 26], ve: [13562, 43560, 10], hora: [9.4, 9.45], fov: [48, 44] },
  { en: 7, id: 'paseo', s: 'armas', gente: true, de: [13820, 43315, 2.6], a: [13821.5, 43324, 2.4], ve: [13834, 43398, 2.6], hora: [12.6, 12.65], fov: [46, 42] },
  // El barrio de la historia: Juan Chelo en la bici, Josefina camino al colegio
  { en: 8.25, id: 'juanchelo', s: 'barrio', gente: true, hora: [8.6, 8.65], fov: [40, 36], quienes: [{ id: 'juanchelo', bici: true, de: [12100, 50649.5], a: [12090, 50674.5] }], sigue: { atras: [-5.5, -4.2], lado: [2.4, 1.6], alto: [1.3, 1.5], ve: [0, 1.15] } },
  { en: 9.75, id: 'josefina', s: 'barrio', gente: true, hora: [8.7, 8.75], fov: [38, 34], quienes: [{ id: 'josefina', de: [12111.6, 50623.4], a: [12113.6, 50619.1] }], sigue: { atras: [-3.6, -3], lado: [-1.5, -0.8], alto: [1.45, 1.5], ve: [0, 1.3] } },
  { en: 11, id: 'gato', s: 'armas', gente: true, hora: [9.7, 9.7], fov: [44, 40], calma: true,
    animal: { id: 'colocolo', camina: [[13832.3, 43010.2], [13826, 43005.6]], sigue: { atras: [1.7, 2], lado: [-0.6, 0.6], alto: [0.32, 0.5], ve: [6, 1.4] } } },
  // CAE: el oriente y vuelta al barrio, con la cordillera al fondo
  { en: 12, id: 'torre', s: 'costanera', gente: true, ...G([17937, 40708], [330, 300], [40, 330], [232, 262], 170), hora: [10.6, 10.65], fov: [66, 58] },
  { en: 13.5, id: 'mapocho', s: 'costanera', gente: true, de: [17260, 41172, 58], a: [17660, 40835, 40], ve: [[17800, 40760, 40], [18150, 40720, 75]], hora: [10.9, 11], fov: [62, 60], rueda: [5, -4], agua: 0.8 },
  { en: 14.5, id: 'copa', s: 'barrio', gente: true, ...G([11943, 50753], [95, 80], [16, 34], [235, 285], 20), hora: [16, 16.05], fov: [54, 48] },
  { en: 15.5, id: 'camino', s: 'barrio', gente: true, hora: [15.7, 15.75], fov: [40, 36], quienes: [{ id: 'juanchelo', de: [11920, 50089], a: [11925.2, 50091] }, { id: 'josefina', de: [11920.4, 50088], a: [11925.6, 50090] }], sigue: { atras: [-4.6, -4], lado: [1.6, 0.8], alto: [1.4, 1.5], ve: [0, 1.25] } },
  // Se pone el sol y se prenden las luces
  { en: 17, id: 'banca', s: 'barrio', hora: [16.4, 16.45], fov: [36, 32], calma: true, banca: [11939.5, 50112.3], quienes: [{ id: 'juanchelo', p: [11939.46, 50111.88], yaw: -90, sentado: true, conversa: true }, { id: 'josefina', p: [11939.46, 50112.72], yaw: -90, sentado: true, conversa: true, habla: true }],
    de: [11935.6, 50110.6, 1.5], a: [11936.1, 50113.2, 1.4], ve: [11939.4, 50112.3, 1.05] },
  { en: 18.25, id: 'rosa', s: 'costanera', de: [15900, 41900, 300], a: [16350, 41650, 270], ve: [19500, 39900, 230], hora: [17.45, 17.55], fov: [44, 38] },
  { en: 19, id: 'noche4', s: 'costanera', de: [16800, 41500, 130], a: [17450, 41180, 100], ve: [18300, 40300, 110], hora: [19.3, 19.4], fov: [56, 54], rueda: [4, -3] },
  // La calma: la ciudad entera de noche
  { en: 20, id: 'final', s: 'civico', de: [11600, 45400, 420], a: [10700, 46000, 760], ve: [[17000, 41500, 60], [19000, 40300, 500]], hora: [19.4, 19.6], fov: [50, 46], calma: true, negro: 1.6,
    titulo: { t: 'Santiago Salvaje', en: 0.2, sale: 1, centro: true, lento: true } },
];
export const CORTES = [...TOMAS.map((t) => compas(t.en)), FIN];
