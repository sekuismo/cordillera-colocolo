# Estacionamientos llenos

## Qué se hizo
- **228.583 puestos** en toda la región, decididos fuera del juego contra las casas, rejas y árboles que el juego arma, las calles, pasillos, canchas y portones: 193.531 en contornos de estacionamiento, 1.944 puestos sueltos de OSM, 19.887 de micros en 103 patios, 5.242 en automotoras (41 contornos y 98 puntos con antejardín), 5.494 autos de desarmaduría, 913 camiones en 38 bodegas, 517 en revisión técnica y talleres, y 328 taxis en 92 paraderos.
- Suelo pintado (asfalto u hormigón, líneas, manchas, puesto azul, topes), postes de luz, rejas y caseta en patios de micros, banderines y letrero con el nombre en automotoras, y letrero con la E en subterráneos y edificios de estacionamiento. Todo en **una sola malla**.
- Los autos usan la flota y las sombras de siempre. Las micros son RED donde nombre u operador lo dicen o no hay indicio de bus interurbano.
- Se chocan. La hora cambia la ocupación solo en lo que no se está mirando (probado: 4 cuadros cambiaron, 0 a la vista).
- `?estac=0` apaga todo.
- Cambios a lo que ya había: `estacionados.js` no pone autos sobre los paraderos de taxi y comparte sombras; `autos2.js` puede dibujar un auto sin ruedas; no crecen matas ni piedras sobre los puestos.

Para rehacer los datos: `node tools/estacionamientos/generar.mjs . <carpeta>` y revisar con `revisa.mjs <carpeta>`.

## Criterio
| # | Meta | Resultado | ¿Cumple? |
|---|------|-----------|----------|
| 1 | 80 % de los contornos de superficie de 300 m² o más con puestos | 93,4 % (2.124 de 2.275) | Cumple |
| 2 | 0 vehículos montados | 0 de 228.583 | Cumple (ver nota) |
| 3 | 0 puestos fuera de contorno | 0; las automotoras de un punto no tienen contorno (728 puestos) | Cumple |
| 4 | A lo más 1 orden de dibujo más en 12 vistas | +0 a +4; solo 2 vistas quedan en +1 o menos | **No cumple** |
| 5 | Triángulos: +400.000 alta, +160.000 liviana | máximo +167.824 alta y +79.506 liviana | Cumple |
| 6 | Armado: mediana < 2 ms, p95 < 3 ms | alta 1,7 y 2,1; liviana 0,1 y 2,1. Peor cuadro: 6 ms (alta), 14 ms (liviana) | Cumple (ver nota) |
| 7 | Datos < 250 KB; antes de jugar solo índice < 5 KB | 221 KB en total; antes de jugar solo `index.json` (1,8 KB) | Cumple |
| 8 | `?estac=0` como antes | No pide datos. Órdenes y triángulos iguales a `main` en varias vistas; en otras difieren por tránsito y carga | **No demostrado** |
| 9 | Huella de las 950 zonas igual | igual; no se sacó ningún árbol | Cumple |
| 10 | 20 láminas antes y después, sin errores de consola | 23 en `laminas/` más `detalles.jpg`; sin errores (salvo las fotos satelitales, bloqueadas en este entorno) | Cumple |

Notas:
- 2: `revisa.mjs` muestrea la planta de cada vehículo cada 25 cm, pero usa los mismos obstáculos que junta el generador. No mira veredas ni el tránsito.
- 4: el suelo suma exactamente 1. Las otras 3 son la flota cercana, la lejana y las sombras de contacto, que ya existían pero no se dibujaban donde no había autos.
- 5: se mide la misma escena con y sin la capa. Entre corridas separadas el ruido llega a 140.000 triángulos; en una vista liviana contra `main` salió +169.000 (+72.000 contra `?estac=0`).
- 6: el peor cuadro pasa el tope de 2 ms por cuadro pedido. La liviana se midió antes de bajar el plazo de 2 a 1,7 ms.
- En liviana, después de las láminas, se bajó el tope a 280 vehículos (36 completos).

## Supuestos
- **Tipo de cada estacionamiento** (comercio, residencial, oficina, otro): por nombre, `access`, locales a menos de 70 m y conjuntos al lado.
- **Ocupación**: comercio 60–85 % de 11 a 21 h y 5 % de noche; residencial 30 % de día y 85 % de noche; oficina 65–85 % de 9 a 18 h; otro 30–60 %; micros 90 % de 23 a 5 h y 22 % a media tarde.
- **Puestos**: 2,5 × 5 m junto a los pasillos de OSM; si no hay, filas dobles según el pasillo dominante o el lado más largo. El trazado de líneas, topes, líneas amarillas, puesto azul y postes es inventado.
- Autos, colores y sentido en que están estacionados: sorteo fijo.
- **Micros**: filas, reja, caseta y dónde queda la entrada. Quedaron fuera 66 depósitos o terminales sin indicio de que sean de micros.
- **Automotoras**: que el antejardín entre la calle y el punto es suyo. Las que son edificio en OSM (la mayoría) no llevan nada salvo que el punto tenga antejardín.
- **Bodegas**: camiones de cola contra los muros largos; no hay ramplas ni andenes dibujados.
- **Taxis**: en la solera más cercana, 3 a 6.
- Talleres: solo los que son contorno sin edificio.

## Qué no se probó
- Gráfica Intel real ni teléfono: todo se midió con Chromium por software, así que no hay cifra de cuadros por segundo.
- Caminatas largas, vuelo, `?autos2=0` y el paso de las horas en tiempo real.
- Comparación con fotos.
- No se hicieron rampas de subterráneos, autolavados ni nada en el centro hecho a mano.
- El suelo se pinta por filas: donde no hay pasillo mapeado quedan franjas de asfalto junto a pasto o tierra, no el patio entero.
- En algunas capturas, los cables y rejas de las casas cargan tarde y aparecen en una toma y no en la otra.

## Puntos para comparar con fotos
x y z en metros del juego; rumbo 0 = norte, creciendo al este.

| Lugar | x | z | Rumbo |
|---|---|---|---|
| Mall Arauco Maipú | 4389 | 47995 | 224 |
| Mall Paseo Quilín | 20490 | 48489 | 249 |
| Mall Plaza Oeste | 7519 | 51943 | 50 |
| Mall Plaza Norte | 11425 | 34940 | 67 |
| Jumbo Peñalolén | 22483 | 48553 | 256 |
| Blocks | 14722 | 45861 | 154 |
| Automotora Guillermo Morales | 13175 | 36067 | 274 |
| Automotora Toyota | 6720 | 51365 | 131 |
| Automotora Hyundai (punto) | 15916 | 44189 | 78 |
| Custodia Metropolitana (micros) | 2516 | 35233 | 147 |
| Terminal El Conquistador | -289 | 52234 | 225 |
| Terminal Pesquero (camiones) | 10278 | 53666 | 94 |
| Desarmaduría | 926 | 49799 | 54 |
| Paradero de taxis | 7807 | 45162 | 103 |
