# Ferias libres: informe

Cada feria del catastro 2025 (Sercotec) queda puesta en su calle, el día y a la hora que corresponde. `?ferias=0` las apaga y `?dia=0..6` (0 = domingo) elige el día.

## Qué se hizo

- `tools/ferias/arma.mjs` lee el texto del catastro, elige calle y tramo, y escribe `data/ferias/`. La lista, una por una y con su confianza, está en `lista.csv`.
- `src/ferias.js` y `src/ferias_formas.js`: puestos con toldo, mesón, mercadería, carteles, feriantes, camionetas, hojas, cajones y el lienzo con el nombre. Se arman 1,5 h antes y se levantan hasta 1 h después; luego queda una hora de hojas, cajones y agua.
- En la calle con feria no se dibujan autos ni micros, hay más gente y se camina por el pasillo sin atravesar puestos. Al acercarse sale el nombre.
- Cambios chicos en `vida.js`, `estacionados.js`, `main.js` y `canchas.js` (solo se exporta una clase).

De 415 ferias quedan puestas 394: 211 con los dos límites entendidos, 128 con uno, 49 solo por el punto declarado y 6 dudosas. Las 21 que faltan: 11 sin horario, 1 sin días y 9 sin calle que calce.

## Criterio

| # | Meta | Resultado | |
|---|---|---|---|
| 1 | 340 ferias o más | 394 | cumple |
| 2 | 200 o más con dos límites | 211 | cumple |
| 3 | 75 % o más de los puestos | 80 % (59.550 de 74.390) | cumple |
| 4 | 0 puestos montados | 0 de 59.550 puestos y 12.160 camionetas | cumple |
| 5 | +2 órdenes; +120 mil triángulos en alta, +45 mil en liviana | Las ferias suman 2 órdenes propias. En el total de la escena se ven hasta 4 más, porque aparece gente donde no había. Triángulos: a lo más +95 mil en alta y +36 mil en liviana | cumple en triángulos y órdenes propias; **no cumple** si se cuenta el total de la escena |
| 6 | p95 de armado ≤ 2 ms | 1,7 ms en alta y 1,0 en liviana. Peor cuadro suelto: 23 ms y 5 ms | cumple |
| 7 | Datos ≤ 150 KB; índice ≤ 12 KB | 44 KB en total; índice 9 KB | cumple |
| 8 | Huella idéntica | 950 zonas iguales | cumple |
| 9 | Sin ferias, igual que antes | Con `?ferias=0`, mismas órdenes que `main` en 3 vistas y 154 triángulos de diferencia en una. Lejos de toda feria, prender o apagar no cambia las órdenes | cumple |
| 10 | Consola sin errores | Sin errores (se ignoran las imágenes satelitales, que la red de esta prueba bloquea) | cumple |
| 11 | 16 comunas y 2 al levantar | 18 comunas antes y después, más `laminas/levantar.jpg` | cumple |

Además, `camina.mjs` recorre las 394: el pasillo está libre en 223 mil puntos y ningún puesto se puede atravesar.

## Qué es supuesto

- Del catastro: comuna, nombre, días, horario y cantidad de puestos. El tramo sale de su texto y las calles de OpenStreetMap.
- Supuesto: rubros y sus proporciones, colores, formas, medidas, precios, camionetas, gente, cachureos al final de la feria, sandías solo en verano y la posición de cada puesto dentro del tramo.
- Las ferias con un límite, solo punto o dudosas pueden estar en otro tramo de la calle, o en otra calle.
- No se dibujan más de 1,3 km por feria ni puestos donde no caben; por eso algunas quedan más cortas.

## Qué no se probó o falta

- No se probó en un notebook Intel ni en teléfono: todo se midió con Chromium por software, así que falta el tiempo de cuadro real.
- No se vieron las láminas con imagen satelital, ni ferias con lluvia, en invierno o con sombras apagadas.
- La hora del juego no avanza sola (se mueve entre 5:18 y 18:48): el cambio de día a medianoche solo se probó forzando la hora. Al mover la hora, los puestos y autos cambian al tiro, aunque estén a la vista.
- No hay doble corrida ni carretones de fleteros. La sombra de los toldos es un parche suave, no una sombra calculada.

## 14 puntos para comparar con fotos

Ojo a 1,6 m, en el pasillo. Rumbo: 0° = norte y crece hacia el este.

| Comuna | Feria | Calle | x | z | Mirar | Día | Hora |
|---|---|---|---|---|---|---|---|
| Peñalolén | Feria Juan Pablo II (Lo Hermida) | Frontera | 21038 | 47165 | 202° | viernes (`?dia=5`) | 11:30 |
| Independencia | Maruri | Maruri | 13043 | 40537 | 331° | domingo (`?dia=0`) | 11:30 |
| Huechuraba | Jose Joaquin Aguirre Luco | José Joaquín Aguirre Luco | 14591 | 36277 | 289° | martes (`?dia=2`) | 11:30 |
| Cerro Navia | Feria Libre Roosevelt | Tomas Alba Edison | 5909 | 42566 | 90° | domingo (`?dia=0`) | 11:30 |
| Santiago | Coquimbo | Coquimbo | 14234 | 45071 | 257° | sábado (`?dia=6`) | 11:30 |
| Pedro Aguirre Cerda | La marina | Félix Mendelssohn | 11817 | 49133 | 202° | sábado (`?dia=6`) | 11:30 |
| La Cisterna | Feria Las Brisas | Brisas del Maipo | 11594 | 53176 | 291° | viernes (`?dia=5`) | 11:30 |
| La Florida | La Unión (María Elena) | María Elena | 17447 | 57002 | 263° | martes (`?dia=2`) | 11:30 |
| Macul | Los 3 Antonios | Los Industriales | 18071 | 48453 | 86° | miércoles (`?dia=3`) | 11:30 |
| El Bosque | Temuco | Las Canteras | 12283 | 58253 | 283° | viernes (`?dia=5`) | 11:30 |
| Maipú | Guayaquil | Libertador Bernardo O'Higgins | 2614 | 50211 | 269° | viernes (`?dia=5`) | 11:30 |
| San Miguel | Carmen Mena | José Miguel Luis Cerda | 13958 | 50887 | 14° | martes (`?dia=2`) | 11:30 |
| San Bernardo | Colón Oriente | Avenida Balmaceda | 10904 | 60156 | 301° | viernes (`?dia=5`) | 11:30 |
| San Ramón | La Blanca | Alvear | 14466 | 52759 | 11° | domingo (`?dia=0`) | 11:30 |

Láminas en `tools/ferias/laminas/`.

## Para rehacer

```
node tools/ferias/huella.mjs <carpeta> && node tools/ferias/arma.mjs <carpeta>
node tools/ferias/revisa.mjs <carpeta> && node tools/ferias/camina.mjs
node tools/ferias/capturas.mjs <carpeta> 37,55        # agrega --sin para el antes
node tools/ferias/mide.mjs salida.json --q lo          # --camina para los tiempos
```
