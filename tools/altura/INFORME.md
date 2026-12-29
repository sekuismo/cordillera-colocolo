# Edificios habitados y techos con cosas

`src/altura_viva.js` (con `_edificios.js`, `_piezas.js` y `_atlas.js`). `?altura=0` lo apaga. Sin datos nuevos.

## Qué se hizo
- **Techos (3 pisos o más, galpones y supermercados):** antepecho, caja de escala y ascensor donde faltaba, estanques, extractores, ductos, clima, paneles, antenas de celular y balizas en torres altas, piscina y quincho en torres nuevas, tendederos en blocks, lucarnas y extractores eólicos, y paños de membrana de otro color en las torres. Hasta 250 m con todo; más lejos, solo los volúmenes.
- **Balcones y ventanas (hasta 120 m; 60 m en liviana):** cierros de aluminio, mallas, ropa, plantas, bicicletas, toldos, platos, aire acondicionado, cortinas, rejas, «se vende»/«se arrienda» y banderas (muchas más en septiembre).
- **Primer piso:** en torres, acceso iluminado, marquesina, número grande, jardineras y portón de estacionamiento; en blocks, ampliaciones, cierros de antejardín, escaleras exteriores, medidores, murales y paños pintados.

Cada tipo de edificio dice ahora dónde están sus vanos (cambios chicos en `city.js`, `conjuntos.js`, `urban.js` y `fachadas_tipos.js`, que no alteran lo que dibujan).

## Criterio (`CRITERIO.md`)
| # | Meta | Resultado | ¿Cumple? |
|---|---|---|---|
| 1 | Se reconoce altiro en 15 de 18 lugares | 13. Santa Lucía y Villa Frei: poco. San Cristóbal, Renca y Calán: casi nada | **No** |
| 2 | 0 choques y 0 flotando, en todas las zonas | 0 en 950 zonas (38.310 edificios, 577 mil puntos de suelo) | Sí |
| 3 | A lo más 2 órdenes nuevas | +2 o +1 | Sí |
| 4 | ≤ 150 mil triángulos en alta, ≤ 40 mil en liviana | máximo 141 mil y 36 mil | Sí |
| 5 | p95 de `update` armando ≤ 2 ms | 11 de 12 lugares en cada calidad; San Cristóbal 2,2 (alta) y 2,1 (liviana). Peor cuadro, 4,2 ms | **No** (por poco) |
| 6 | 0 KB de datos, código < 80 KB | 0 KB y 67 KB (23 KB comprimido) | Sí |
| 7 | `?altura=0` sin nada nuevo; huella igual | sin módulo ni errores; 950 zonas iguales a `main` | Sí |
| 8 | Consola sin errores | solo la foto satelital, bloqueada en este entorno | Sí |

Aparte del criterio, **el alcance de lejos pedido no se logra en los barrios densos**: el cupo de triángulos se llena. En alta: Providencia y Las Condes 1,5 km, centro desde el Santa Lucía 1,0 km. En liviana: 400 a 600 m (se pedían 600).

Sobre el 1: desde los cerros los techos se ven casi de canto y a más de 1 km un estanque son dos píxeles. Lo que más se nota a la altura de los ojos son balcones, cortinas y accesos.

El programa de revisión tarda unos 4 minutos con 4 procesos, no 1.

## Antes y ahora en 12 vistas
| vista | órdenes alta | triángulos alta | ms p95 / máx | órdenes liviana | triángulos liviana | ms p95 / máx |
|---|---|---|---|---|---|---|
| san_cristobal | 98 → 100 | 1193 → 1237 mil | 2.2 / 4.0 | 89 → 90 | 688 → 696 mil | 2.1 / 3.0 |
| santa_lucia | 108 → 110 | 1155 → 1277 mil | 1.4 / 2.8 | 105 → 107 | 801 → 828 mil | 1.5 / 2.2 |
| renca | 95 → 97 | 921 → 935 mil | 1.7 / 2.3 | 87 → 89 | 674 → 679 mil | 1.5 / 3.2 |
| cerro_blanco | 179 → 181 | 1373 → 1418 mil | 1.2 / 1.7 | 175 → 177 | 1014 → 1031 mil | 2.0 / 2.5 |
| paso_nivel | 96 → 98 | 1073 → 1213 mil | 1.5 / 3.2 | 89 → 91 | 706 → 741 mil | 1.2 / 3.2 |
| calan | 149 → 151 | 1284 → 1300 mil | 1.6 / 2.5 | 140 → 141 | 867 → 869 mil | 0.9 / 0.9 |
| puente_alto | 115 → 117 | 1090 → 1098 mil | 1.3 / 2.0 | 113 → 115 | 786 → 790 mil | 1.3 / 1.9 |
| pudahuel | 185 → 187 | 1422 → 1448 mil | 1.8 / 2.9 | 181 → 183 | 1128 → 1140 mil | 0.8 / 0.9 |
| santiago_centro | 139 → 141 | 1104 → 1183 mil | 1.3 / 4.2 | 134 → 136 | 821 → 841 mil | 1.0 / 2.7 |
| estacion_central | 179 → 181 | 1301 → 1354 mil | 1.3 / 3.0 | 171 → 173 | 1012 → 1034 mil | 0.9 / 1.0 |
| san_miguel | 125 → 127 | 1017 → 1085 mil | 1.6 / 2.6 | 118 → 120 | 711 → 746 mil | 0.9 / 1.3 |
| nunoa | 123 → 125 | 1492 → 1583 mil | 1.3 / 3.2 | 109 → 111 | 1072 → 1109 mil | 1.5 / 2.7 |

## Qué es supuesto
Solo es real dónde están los edificios, su planta, sus pisos y sus vanos tal como los dibuja el juego. **Todo lo demás es supuesto**: qué edificio lleva qué, cuánto, colores, medidas y los murales (los números de las torres salen de las direcciones reales de `data/numeros`; sin dato, sin número). Se sortea fijo por lugar, con pesos según comuna, altura y tipo de fachada; no hay dato de época de cada torre. No se comparó con fotos.

## Qué falta o se ve raro
- En terrazas que el juego pinta cerradas, algunas plantas quedan como pegadas al vidrio. En los blocks de ladrillo o lisos el juego pinta vanos planos, así que ropa y rejas van sobre el muro.
- Los balcones de la Villa Frei y la Olímpica reciben poco (pasillos sin cierros ni toldos, a propósito).
- El centro (`urban.js`) no lleva primer piso (es de los locales) ni membranas (su techo toma el color de la foto).
- Las bicicletas, los paneles, los quinchos y las piscinas salen poco; no los revisé de cerca uno por uno.
- Las ampliaciones no chocan al caminar.
- Al entrar `nube-hitos`, sus edificios salen solos de las torres; revisar que nada quede sobre ellos y sobre los supermercados que esconde.

## Qué no se probó
Gráfica Intel ni teléfono real (todo con Chromium por software: no hay tiempos de cuadro), septiembre, nieve, sombras encima de lo nuevo (no proyecta sombra), `?teselas=1`.

## Revisar
- `node tools/altura/revisa.mjs` (o con `--zonas 3_10`).
- `node tools/altura/capturas.mjs carpeta [nombres]` (`Q=lo`, `HORA=21.3`).
- `node tools/altura/mide.mjs salida.json` (`Q=lo`).

## 16 puntos para comparar con fotos
(x, z del juego; rumbo 0 = norte, creciendo al este)

| Lugar | x | z | rumbo |
|---|---|---|---|
| san_cristobal | 16111 | 41463 | 150 |
| santa_lucia | 14489 | 43326 | 200 |
| cerro_blanco | 14600 | 40930 | 190 |
| paso_nivel | 18447 | 40819 | 100 |
| la_pintana | 15704 | 56780 | 249 |
| puente_alto | 20254 | 60167 | 104 |
| pudahuel | 4650 | 43783 | 114 |
| santiago_centro | 14517 | 45144 | 283 |
| estacion_central | 10882 | 44906 | 30 |
| san_miguel | 13772 | 48249 | 80 |
| nunoa | 18549 | 45074 | 341 |
| la_florida | 18537 | 51632 | 169 |
| providencia | 17281 | 42227 | 186 |
| las_condes | 20428 | 40305 | 355 |
| vitacura | 19995 | 38405 | 153 |
| villa_frei | 20068 | 45052 | 82 |

## Láminas
`laminas/`: los 18 lugares, antes a la izquierda y ahora a la derecha.
