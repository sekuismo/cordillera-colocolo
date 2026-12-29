# Gente nueva: informe

## Qué se hizo
- `src/gente.js` y `src/gente_mallas.js`: cuerpo de hombre y de mujer con cuello, hombros, manos, pies, rodillas y codos que doblan; 7 cortes de pelo más cola y moño; contextura, estatura, niños, jóvenes y mayores encorvados; cara simple; ropa de verano con cuello, mangas, cinturón, basta y suela.
- Toda la gente sale en **una** orden de dibujo (antes dos). Tres niveles por distancia, y con mucha gente a la vista los finos se achican. La pose se calcula en el sombreador.
- Caminata distinta por persona; quietos que cambian de pierna, miran el teléfono o cruzan los brazos; parejas y grupos de tres que conversan; espera en semáforos y cerca de paraderos; gente sentada en bancas; niños de la mano.
- Guardia, barrendero, maestro, repartidor (a veces con bici), vendedor (paño o carrito), coche de guagua, perro y bastón.
- `vida.js` cambia poco (unas 20 líneas) y `main.js` una. `?gente=0` deja la figura de antes.

## Criterio
Chromium por software, 12 lugares, `?gente=0` contra la nueva.

| # | Qué | Resultado | ¿Cumple? |
|---|-----|-----------|----------|
| 1 | Órdenes de dibujo de la gente | antes 2, ahora 1 | Sí |
| 2 | Triángulos en alta, 180 personas | ×0,99 a ×1,58 | Sí |
| 2 | Triángulos en alta, en la vista | ×0,70 a ×2,35; pasa de 1,6 en plaza_armas, huerfanos y alameda | **No** |
| 3 | Triángulos en liviana | 180 personas: ×0,65 a ×1,28 (pasa en huerfanos, noche y providencia). En la vista: hasta ×1,96 | **No** |
| 4 | CPU de `vida.update` | a lo más 0,21 ms sobre antes | Sí |
| 5 | Armado de mallas | 18 a 23 ms con la máquina libre; hasta 64 ms con 12 pruebas a la vez | Sí, con la máquina libre |
| 6 | Patinaje del tobillo | a lo más 0,11 cm (antes 0,18) | Sí los 3 cm; **no** «no más que antes» a paso lento (0,05 contra 0,01 cm) |
| 7 | Personas distintas en 60 | 60 | Sí |
| 8 | Fuera de la rejilla caminable | 0 antes y 0 ahora | Sí |
| 9 | Pares a menos de 35 cm, alta | igual o menos que antes en los 12 | Sí |
| 9 | Lo mismo en liviana | 3 lugares suben de 0 a 0,03–0,07 pares por cuadro | **No** |
| 10 | Huella de la región | 950 zonas idénticas | Sí |
| 11 | Consola | sin errores ni avisos del juego (se filtran los de la red cerrada, los 404 y la extensión que falta en la tarjeta por software) | Sí |
| 12 | A ojo | sin codos ni rodillas al revés ni ropa atravesada en las láminas | Sí, con los peros de abajo |

Sobre 2 y 3: cada corrida deja a la gente en otro lugar (ahora conversa, espera y se sienta), así que la vista a vista compara personas distintas, y la cámara se eligió donde la nueva tenía más gente. Contando la figura de antes sobre **las mismas personas**: en alta ×1,12 a ×1,39; en liviana a lo más ×0,97 con 180 y ×1,03 en la vista (paradero). El criterio no se cambió.

Diferencias de método: la CPU es el promedio de 1.000 cuadros (el reloj del navegador es muy grueso para la mediana). Que el armado parta después del botón está en el código, no se cronometró aparte.

## Peros que se ven
- Queda un pequeño escalón en los hombros y las manos son tipo mitón.
- De lejos (más de 40 m) las piernas terminan en punta; en liviana, además, sin brazos desde unos 28 m.
- Coche, carrito, bici y perro no chocan: pueden meterse en un muro o en otra persona. No se midió.
- Algunos niños quedan sin adulto cerca y andan solos.

## Supuestos
- Proporciones de ropa, colores, cuántos mayores, niños y oficios hay: nada sale de un conteo.
- Guardias y vendedores se quedan donde nacieron; mayores, barrenderos, coches y bastones van más lentos; quienes conversan, esperan o se sientan se detienen. El lugar de partida y la cantidad no cambian.
- No hay refugios de paradero en los datos: se espera cerca de los puntos donde paran las micros.

## No se probó
- Un notebook Intel real ni un teléfono: ni los ms de la tarjeta ni el tirón al compilar el sombreador.
- Caminar largo rato jugando, ni la rama de ferias junta con esta.
- `main` avanzó durante el trabajo (trenes y aeropuerto): git la junta sin conflictos, pero no se probó junta.
- `archivos.json` no lista `src/gente.js` ni `src/gente_mallas.js` (no se tocó): hay que regenerarlo al publicar.

## Para comparar con fotos
x, z del juego; rumbo en grados (0 = norte, 90 = este).

| Lugar | x | z | Rumbo | Hora |
|---|---|---|---|---|
| Paseo Ahumada | 13848 | 43215 | 90 | 13 |
| Plaza de Armas | 13848 | 43025 | 330 | 11 |
| Alameda | 13857 | 43633 | 0 | 17 |
| Huérfanos | 13739 | 43230 | 270 | 12 |
| Providencia | 17123 | 41802 | 240 | 18 |
| Paradero en Providencia | 17484 | 41693 | 330 | 8 |
| Ñuñoa | 19094 | 45009 | 180 | 19 |
| Puente Alto | 20841 | 62074 | 300 | 16 |
| San José de Maipo | 41483 | 65499 | 180 | 15 |
| Bellavista, noche | 15329 | 42506 | 90 | 22 |

## Láminas (`tools/gente/laminas/`)
`lamina24` (frente, lado, espalda a 3 m), `paso` (8 cuadros), `caras`, `oficios` (también sentada, grupo, niño de la mano y lejos), `lugares_1` a `3` (antes y ahora).

## Repetir las pruebas
`sh tools/gente/todas.sh carpeta` (con `Q=lo` hay que correr `vistas.mjs` para la liviana), `node tools/gente/patinaje.mjs`, `node tools/gente/laminas.mjs`.
