// El guion de la introducción (src/intro.js): una cinemática de Santiago montada sobre la canción de Esteban Muñoz.
//
// La canción va a 89 pulsos por minuto y dura 24 compases (65 s) más la cola. Para llegar a los 2 minutos se toca con una vuelta: al
// terminar el compás 20, justo antes del final suave, vuelve al 2. En compases, contando la vuelta (leído de la onda del archivo):
//   0 cuatro golpes solos   2 sube   4 CAE   11 respiro   12 CAE   20 sube otra vez   22 CAE   29 respiro   30 CAE   38 calma   42 cola
// En cada compás el bombo y la caja pegan en los mismos lugares: 0, 1/4, 1/2, 5/8 y 3/4. Los cortes y los golpes de cámara van ahí.
const COMPAS = 240 / 89, ATAQUE = 0.02; // segundos; los golpes del archivo vienen 0,02 s tarde
export const compas = (n) => (n ? n * COMPAS + ATAQUE : 0);
export const PISTA = { archivo: 'santiago_salvaje.mp3', nivel: 1, vuelta: { en: 20 * COMPAS, a: 2 * COMPAS } }; // sin vuelta: se toca una vez
export const FIN = compas(43);
export const EPOCA = 0.7; // mediados de septiembre: nieve en la cordillera y el valle verde
export const FONDO = 0.3; // cuánto se oyen el viento, los pájaros y el agua debajo de la canción (1 = como en el juego)

// [segundo, fuerza] de cada golpe. En los respiros (la segunda mitad del 11 y del 29) y en la calma final no hay.
export const GOLPES = [];
for (let b = 0; b < 38; b++) for (const [en, f] of b < 2 ? [[0, 1], [0.5, 0.8]] : b === 11 || b === 29 ? [[0, 0.7], [0.25, 0.4]] : [[0, 1], [0.25, 0.45], [0.5, 0.8], [0.625, 0.7], [0.75, 0.6]])
  GOLPES.push([compas(b + en), [4, 12, 22, 30].includes(b + en) ? 1.6 : f]);

// Sectores: todo lo que se ve de cerca cabe en ellos, y quedan armados antes de partir (así nada aparece de golpe en cámara).
// Metros del juego: x crece al este, z crece al sur. ZONAS: de qué dos puntos se baja el mapa detallado, que cubre todos los sectores.
export const ZONAS = [{ x: 12500, z: 45100 }, { x: 17500, z: 42500 }];
export const SECTORES = { civico: [13500, 43650], armas: [13950, 43050], lucia: [14700, 43050], cristobal: [15500, 41750], costanera: [17900, 40800],
  nacional: [17500, 46050], parque: [12750, 45650], barrio: [11950, 50450], ochagavia: [12290, 49050], falda: [27920, 47810] };

// Cada toma. Puntos en [x, z, metros sobre el suelo de ese punto].
//   en: compás en que parte (dura hasta la siguiente)        s: sector que se arma alrededor
//   de, a: por dónde pasa la cámara        ve: a dónde mira (un punto, o dos si la mirada se mueve)
//   gira: vuelta alrededor de c, a r metros y h de alto, por los rumbos g en grados (0 = la cámara al norte), mirando a ve metros del suelo
//   hora: al partir y al terminar          fov: ángulo vertical de la cámara en una pantalla ancha       rueda: grados que se inclina
//   titulo: t grande, s la línea chica; en y sale: en qué parte de la toma aparece y se va (0 a 1)
//   animal: quién sale: volando delante de la cámara, o caminando de un punto a otro con la cámara detrás
//   sube: la cámara acelera hasta el final, como la canción        late: aparece con el golpe y se apaga        calma: sin golpes de cámara
//   gente: se ven peatones y autos (se ponen todos antes del corte; en las demás no se mueven)
//   agua: cuánto suena el río (0 a 1)
//   negro: segundos de negro antes del corte siguiente
const G = (c, r, h, g, ve) => ({ gira: { c, r, h, g, ve } });
export const TOMAS = [
  // Cuatro golpes solos: la cordillera aparece y se apaga
  { en: 0, id: 'tupungato', s: 'civico', de: [84000, 36800, 900], a: [84600, 36600, 880], ve: [95500, 34200, -300], hora: [6.45, 6.5], fov: [38, 35], late: true },
  { en: 0.5, id: 'andes', s: 'civico', de: [21000, 43500, 900], a: [21400, 43300, 900], ve: [36500, 40500, 500], hora: [6.6, 6.65], fov: [26, 24], late: true },
  { en: 1, id: 'condor', s: 'civico', de: [65800, 61000, 900], a: [66000, 61600, 880], ve: [76000, 72000, 200], hora: [7, 7.05], fov: [40, 38], late: true,
    animal: { id: 'condor', delante: 4.6, lado: [-1, 0.6], alto: [-0.2, 0.3] } },
  { en: 1.5, id: 'cajon', s: 'civico', de: [72300, 83200, 500], a: [73000, 83100, 480], ve: [83700, 81200, 0], hora: [7.3, 7.35], fov: [40, 37], late: true },
  // La subida: se baja de los cerros a la ciudad, cada vez más rápido
  { en: 2, id: 'llegada', s: 'civico', de: [33400, 45100, 260], a: [23500, 44300, 420], ve: [[27800, 44400, 300], [13500, 43400, 0]], hora: [7.7, 7.8], fov: [50, 66], sube: true, negro: 0.3,
    titulo: { s: 'Un juego de', t: 'Esteban Muñoz', en: 0.1, sale: 0.72 } },
  // CAE: la ciudad
  { en: 4, id: 'santiago', s: 'civico', de: [12300, 44700, 330], a: [12950, 44150, 210], ve: [[17900, 40700, 100], [17900, 40700, 160]], hora: [9.3, 9.35], fov: [58, 50],
    titulo: { t: 'Santiago', en: 0, sale: 0.8, centro: true } },
  { en: 5.5, id: 'entel', s: 'civico', ...G([13349, 43759], [170, 160], [25, 32], [200, 206], 75), hora: [9.35, 9.35], fov: [56, 54] },
  { en: 5.625, id: 'moneda1', s: 'civico', gente: true, de: [13560, 43860, 16], a: [13561, 43840, 16], ve: [13562, 43592, 12], hora: [9.35, 9.35], fov: [40, 38] },
  { en: 5.75, id: 'catedral', s: 'armas', gente: true, de: [13935, 43075, 9], a: [13925, 43066, 10], ve: [13800, 42975, 16], hora: [9.35, 9.4], fov: [54, 50] },
  { en: 6, id: 'moneda', s: 'civico', gente: true, de: [13558, 44010, 70], a: [13560, 43800, 26], ve: [13562, 43560, 10], hora: [9.4, 9.45], fov: [48, 44] },
  { en: 7, id: 'entel2', s: 'civico', ...G([13349, 43759], [330, 300], [150, 170], [215, 240], 85), hora: [9.45, 9.5], fov: [44, 44] },
  { en: 7.5, id: 'lucia', s: 'lucia', ...G([14489, 43315], [380, 330], [120, 105], [205, 230], 35), hora: [9.5, 9.5], fov: [46, 44] },
  { en: 8, id: 'alameda', s: 'civico', gente: true, de: [12700, 44085, 55], a: [13900, 43690, 38], ve: [[14300, 43530, 25], [15300, 42990, 30]], hora: [9.5, 9.6], fov: [62, 62] },
  { en: 9.5, id: 'italia', s: 'lucia', de: [14900, 43090, 120], a: [14920, 43080, 116], ve: [15342, 42916, 5], hora: [9.6, 9.6], fov: [54, 52] },
  { en: 9.625, id: 'artes', s: 'lucia', de: [14600, 42630, 62], a: [14590, 42640, 58], ve: [14469, 42738, 8], hora: [9.6, 9.6], fov: [52, 50] },
  { en: 9.75, id: 'armas', s: 'armas', de: [14000, 43180, 75], a: [13985, 43165, 70], ve: [13850, 43000, 8], hora: [9.6, 9.6], fov: [52, 48] },
  { en: 10, id: 'techos', s: 'armas', de: [14650, 42500, 170], a: [14250, 42750, 130], ve: [13400, 43700, 60], hora: [9.6, 9.65], fov: [50, 48], rueda: [-4, 3] },
  { en: 11, id: 'gato', s: 'armas', gente: true, hora: [9.7, 9.7], fov: [44, 40], calma: true, negro: 0.35,
    animal: { id: 'colocolo', camina: [[13832.3, 43010.2], [13826, 43005.6]], sigue: { atras: [1.7, 2], lado: [-0.6, 0.6], alto: [0.32, 0.5], ve: [6, 1.4] } } },
  // CAE: el oriente
  { en: 12, id: 'torre', s: 'costanera', gente: true, ...G([17937, 40708], [330, 300], [40, 330], [232, 262], 170), hora: [10.6, 10.65], fov: [66, 58] },
  { en: 13.5, id: 'torre1', s: 'costanera', ...G([17937, 40708], [520, 500], [300, 300], [20, 24], 200), hora: [10.65, 10.65], fov: [38, 36] },
  { en: 13.625, id: 'torre2', s: 'costanera', ...G([17937, 40708], [240, 235], [10, 12], [150, 153], 150), hora: [10.65, 10.65], fov: [68, 66] },
  { en: 13.75, id: 'torre3', s: 'costanera', ...G([17937, 40708], [700, 660], [240, 240], [290, 296], 170), hora: [10.65, 10.7], fov: [40, 37] },
  { en: 14, id: 'oriente', s: 'costanera', ...G([17937, 40708], [1000, 900], [380, 330], [235, 262], 130), hora: [10.7, 10.8], fov: [46, 44] },
  { en: 15, id: 'virgen', s: 'cristobal', ...G([15466, 41629], [105, 120], [32, 42], [350, 385], 14), hora: [10.8, 10.8], fov: [50, 48] },
  { en: 15.5, id: 'cerro', s: 'cristobal', de: [15150, 41950, 330], a: [15300, 41850, 310], ve: [17937, 40708, 130], hora: [10.8, 10.85], fov: [32, 30] },
  { en: 16, id: 'mapocho', s: 'costanera', gente: true, de: [16900, 41420, 60], a: [17700, 41060, 40], ve: [[17600, 41130, 20], [18500, 40300, 60]], hora: [10.9, 11], fov: [62, 60], rueda: [5, -4], agua: 0.8 },
  { en: 17.5, id: 'estadio1', s: 'nacional', de: [17554, 46330, 60], a: [17554, 46310, 56], ve: [17554, 45974, 5], hora: [11, 11], fov: [54, 52] },
  { en: 17.625, id: 'movistar', s: 'parque', de: [12960, 45950, 55], a: [12950, 45940, 53], ve: [12798, 45781, 10], hora: [11, 11], fov: [50, 48] },
  { en: 17.75, id: 'estadio2', s: 'nacional', de: [17380, 46130, 95], a: [17390, 46120, 90], ve: [17554, 45974, 5], hora: [11, 11.05], fov: [56, 52] },
  { en: 18, id: 'estadio', s: 'nacional', ...G([17554, 45974], [330, 280], [130, 100], [230, 262], 5), hora: [11.05, 11.1], fov: [50, 48] },
  { en: 19, id: 'fantasilandia', s: 'parque', ...G([12762, 45514], [250, 220], [62, 50], [250, 268], 14), hora: [11.1, 11.1], fov: [50, 46] },
  { en: 19.5, id: 'ohiggins', s: 'parque', de: [12500, 46250, 170], a: [12560, 46020, 150], ve: [13400, 43760, 60], hora: [11.1, 11.15], fov: [40, 36] },
  // Otra subida: a ras de techo por los barrios
  { en: 20, id: 'barrio', s: 'barrio', gente: true, de: [11770, 51000, 26], a: [12060, 50020, 40], ve: [[11850, 50700, 12], [12400, 48600, 120]], hora: [15.6, 15.8], fov: [56, 76], sube: true, negro: 0.3 },
  // CAE: los barrios, con la cordillera al fondo
  { en: 22, id: 'copa', s: 'barrio', gente: true, ...G([11943, 50753], [95, 80], [16, 34], [235, 285], 20), hora: [16, 16.05], fov: [54, 48] },
  { en: 23.5, id: 'palestro1', s: 'barrio', de: [11850, 50215, 34], a: [11853, 50210, 33], ve: [11920, 50109, 3], hora: [16.05, 16.05], fov: [54, 52] },
  { en: 23.625, id: 'ochagavia1', s: 'ochagavia', de: [12060, 49260, 60], a: [12070, 49250, 58], ve: [12286, 49035, 14], hora: [16.05, 16.05], fov: [50, 48] },
  { en: 23.75, id: 'copa2', s: 'barrio', gente: true, de: [11975, 50800, 14], a: [11973, 50797, 14], ve: [11943, 50753, 24], hora: [16.05, 16.1], fov: [62, 58] },
  { en: 24, id: 'techos2', s: 'barrio', de: [11500, 50900, 85], a: [11720, 50650, 60], ve: [[12700, 49900, 0], [13200, 49700, 60]], hora: [16.1, 16.2], fov: [48, 44], rueda: [4, -3] },
  { en: 25, id: 'ochagavia', s: 'ochagavia', ...G([12286, 49035], [360, 320], [110, 90], [205, 228], 12), hora: [16.2, 16.25], fov: [46, 44] },
  { en: 25.5, id: 'palestro', s: 'barrio', de: [11800, 50260, 55], a: [11840, 50210, 42], ve: [11920, 50109, 4], hora: [16.25, 16.3], fov: [50, 48] },
  { en: 26, id: 'sur', s: 'ochagavia', gente: true, de: [12100, 49700, 45], a: [12200, 48900, 75], ve: [[12250, 49000, 15], [13400, 43760, 90]], hora: [16.4, 16.5], fov: [58, 50] },
  { en: 27.5, id: 'copa3', s: 'barrio', de: [12010, 50700, 30], a: [12008, 50702, 30], ve: [11943, 50753, 24], hora: [16.6, 16.6], fov: [40, 38] },
  { en: 27.625, id: 'estadio3', s: 'nacional', de: [17800, 46100, 70], a: [17790, 46096, 68], ve: [17554, 45974, 8], hora: [16.6, 16.6], fov: [50, 48] },
  { en: 27.75, id: 'entel3', s: 'civico', ...G([13349, 43759], [230, 220], [60, 62], [140, 144], 80), hora: [16.6, 16.65], fov: [52, 48] },
  { en: 28, id: 'valle', s: 'cristobal', de: [15800, 41200, 240], a: [15640, 41420, 215], ve: [13400, 43800, 20], hora: [17, 17.1], fov: [38, 34] },
  { en: 29, id: 'puma', s: 'falda', hora: [17.35, 17.4], fov: [42, 38], calma: true, negro: 0.35,
    animal: { id: 'puma', camina: [[27921.2, 47806.8], [27917.8, 47808.5]], sigue: { atras: [3.4, 4.2], lado: [1.4, 0.2], alto: [1, 1.4], ve: [40, -2] } } },
  // CAE: se pone el sol y se prenden las luces
  { en: 30, id: 'rosa', s: 'costanera', de: [15900, 41900, 300], a: [16350, 41650, 270], ve: [19500, 39900, 230], hora: [17.45, 17.55], fov: [44, 38] },
  { en: 31.5, id: 'rosa1', s: 'costanera', ...G([17937, 40708], [420, 410], [210, 212], [250, 253], 190), hora: [17.6, 17.6], fov: [44, 42] },
  { en: 31.625, id: 'rosa2', s: 'cristobal', ...G([15466, 41629], [75, 73], [14, 15], [200, 204], 14), hora: [17.6, 17.6], fov: [40, 38] },
  { en: 31.75, id: 'rosa3', s: 'civico', ...G([13349, 43759], [420, 405], [130, 130], [262, 266], 90), hora: [17.6, 17.65], fov: [36, 33] },
  { en: 32, id: 'rosa4', s: 'civico', de: [11900, 44500, 160], a: [12350, 44250, 140], ve: [15600, 42300, 110], hora: [17.65, 17.75], fov: [42, 38], rueda: [-3, 3] },
  { en: 33, id: 'ocaso', s: 'costanera', ...G([17937, 40708], [560, 520], [260, 240], [70, 92], 150), hora: [17.8, 17.9], fov: [48, 46] },
  { en: 34, id: 'noche', s: 'civico', de: [12600, 44700, 260], a: [12900, 44400, 230], ve: [16500, 41800, 60], hora: [17.9, 19.2], fov: [50, 46] },
  { en: 35.5, id: 'noche1', s: 'civico', ...G([13349, 43759], [200, 192], [40, 42], [215, 219], 75), hora: [19.3, 19.3], fov: [52, 50] },
  { en: 35.625, id: 'noche2', s: 'civico', gente: true, de: [13561, 43850, 18], a: [13561, 43838, 17], ve: [13562, 43592, 12], hora: [19.3, 19.3], fov: [42, 40] },
  { en: 35.75, id: 'noche3', s: 'costanera', ...G([17937, 40708], [380, 360], [60, 66], [205, 211], 150), hora: [19.3, 19.3], fov: [56, 52] },
  { en: 36, id: 'noche4', s: 'costanera', de: [16800, 41500, 130], a: [17450, 41180, 100], ve: [18300, 40300, 110], hora: [19.3, 19.4], fov: [56, 54], rueda: [4, -3] },
  { en: 37, id: 'noche5', s: 'civico', gente: true, de: [12950, 43910, 85], a: [13500, 43730, 70], ve: [15300, 42960, 50], hora: [19.4, 19.4], fov: [60, 58], negro: 0.25 },
  // La calma: la ciudad entera de noche
  { en: 38, id: 'final', s: 'civico', de: [11600, 45400, 420], a: [10700, 46000, 760], ve: [[17000, 41500, 60], [19000, 40300, 500]], hora: [19.4, 19.6], fov: [50, 46], calma: true, negro: 1.6,
    titulo: { t: 'Santiago Salvaje', en: 0.2, sale: 1, centro: true, lento: true } },
];
export const CORTES = [...TOMAS.map((t) => compas(t.en)), FIN];
