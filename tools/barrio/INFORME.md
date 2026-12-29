# Vida de barrio

`src/barrio.js` (con `barrio_poner.js` y `barrio_atlas.js`). `?barrio=0` lo apaga. El código se baja al apretar jugar.

## Qué se hizo
- **En cada local con muro:** cortina a medio subir al abrir y cerrar, abajo y rayada de noche; vitrina y tubo de luz
  encendidos; letrero «ABIERTO»; toldo liso o a rayas; caja de luz perpendicular.
- **En la vereda, según rubro y hora:** fruta, balones de gas, sacos, ropa, neumáticos, plantas, colchones, bicicletas,
  escalera y tarro, mesas y sillas, heladeras, pizarras.
- **Almacenes y botillerías de esquina:** reja con ventanilla, muro pintado, banca y basurero.
- **Paraderos de 4 o más recorridos, Metro y hospitales:** sopaipillas, mote con huesillo, completos, kiosco, flores,
  lustrabotas y paño.
- **Tótems** en grupos de locales metidos hacia adentro y en galerías; **letreros pintados y gigantografías de dibujos**
  en costados de casas de dos pisos.

Una sola malla. La hora va en cada vértice, así que no se rehace nada al cambiar.
Cambios en lo que había: `comercios.js` dice de qué local es cada frente y si tiene la cortina abajo; `main.js` lo crea.

## Criterio (`CRITERIO.md`)
| # | Meta | Resultado | ¿Cumple? |
|---|---|---|---|
| 1 | 70 % de los locales con letrero sobre muro | 94 % (18.223 de 19.332). Sobre los 25.965 locales, 70 % | Sí |
| 2 | 0 en calzada, dentro de casa, sin muro o sin 1,2 m | 0 en 258 zonas y 3.984 puntos (alcance abajo) | Sí |
| 3 | A lo más 2 órdenes nuevas | 1 en 18 vistas en alta y 11 en liviana | Sí |
| 4 | 40.000 triángulos en alta, 15.000 en liviana | máximo 6.400 y 3.800 | Sí |
| 5 | 95 % de los cuadros que arman ≤ 2 ms | 2,0 ms (57 cuadros, 6 calles; mediana 1,1, peor 3,0) | Sí, justo |
| 6 | Datos ≤ 400 KB; código ≤ 90 KB; nada antes de jugar | 0 KB; 75 KB; se baja al jugar | Sí |
| 7 | Huella igual; `?barrio=0` no lo crea | 950 zonas iguales; no se crea | Sí |
| 8 | Nada más allá de 90 m / 45 m | lo recorta el sombreador | Sí |
| 9 | Se reconoce en 15 de 18 calles | **11** se reconocen altiro | **No** |
| 10 | Consola sin errores | solo falla la foto satelital (bloqueada en la prueba) | Sí |

**Sobre el 5:** con la máquina ocupada con otras pruebas, el peor cuadro por calle fue de 1 a 6 ms, y una vez 23,5 ms.

**Sobre el 9 (juicio mío):**
- Claras: San Diego, Diez de Julio, Meiggs, Patronato, Manuel Montt, Puente Alto, San Bernardo, Maipú, Independencia,
  La Cisterna y Recoleta.
- Flojas: Franklin (de día casi nada; de noche sí), Gran Avenida, Irarrázaval, Bandera (cortinas del centro y un tótem),
  San Pablo (una heladera), Quilín y Apoquindo.
- Causa: la vereda es angosta, o el local no tiene muro a la calle o rubro conocido, así que no hay dónde ni qué poner.

## Qué es supuesto
De OpenStreetMap: dónde hay un local, paradero, Metro u hospital, el nombre y el rubro.
Todo lo demás es supuesto, con sorteo fijo por lugar: horarios (bancos, talleres y peluquerías cierran el domingo), qué
mercadería saca cada uno, colores, medidas, rayados, qué esquina tiene reja, dónde va cada carro y vendedor, los tótems y
**todos los letreros de medianero y gigantografías** (no salen de ningún dato).

## Qué no se hizo
- Paseos peatonales: no se ponen vendedores solo por ser paseo (solo si hay paradero o Metro cerca).
- Iluminación propia de caracoles y galerías: solo el tótem.
- Gigantografías sobre estructura en avenidas: van solo en muros. Las vallas del mapa ya las dibuja `objetos_calle.js`.

## Qué no se probó
- Gráfica Intel ni teléfono: todo con Chromium por software.
- Chocar caminando contra lo nuevo.
- `revisa.mjs` no carga postes, objetos de calle, ferias, canchas, estacionamientos, equipamiento ni los detalles de
  `calle_viva.js`. En el juego esos lugares se excluyen o se esquivan, pero sin revisión automática.
- `calle_viva.js` no sabe de esto: podría poner un macetero encima de algo si se arma después.
- El paso de medianoche y el cambio a domingo.

## Revisar
- `node tools/huella/dorada.mjs . h.json --datos d` y `node tools/barrio/revisa.mjs d` (40 s).
- `node tools/barrio/capturas.mjs carpeta` (20 min); con `--cerca revision.json`, primeros planos.

## 16 puntos para comparar con fotos
(x, z del juego; rumbo 0 = norte, creciendo al este)

| Lugar | x | z | rumbo |
|---|---|---|---|
| Franklin | 14003.6 | 46954.5 | 320° |
| San Diego | 13707.5 | 45781.4 | 128° |
| Diez de Julio | 14384 | 44752 | 118° |
| Bandera | 13799.6 | 42704.1 | 299° |
| Meiggs | 11593.7 | 44694.6 | 304° |
| Irarrázaval | 18775.6 | 44902.9 | 44° |
| Manuel Montt | 16610.4 | 43279.8 | 317° |
| Gran Avenida | 13489.7 | 49832.5 | 168° |
| Puente Alto | 20999.5 | 61997.2 | 29° |
| San Bernardo | 9015.2 | 60289.9 | 61° |
| Maipú | 3813.8 | 51050.4 | 216° |
| La Cisterna | 12690.6 | 53608 | 158° |
| Recoleta | 14565.7 | 40380.2 | 221° |
| Independencia | 12524.1 | 40442.6 | 141° |
| San Pablo | 7195.6 | 43749.2 | 35° |
| Quilín | 19138.6 | 48794.3 | 330° |

## Láminas
En `laminas/`: las 18 calles de día, seis de noche, `antes_despues.jpg` y `primeros_planos.jpg`.
