# Menos trabajo del procesador en cada cuadro: informe

El criterio (`CRITERIO4.md`) se escribió antes. La sesión que hizo el cambio no alcanzó a medir con su propio medidor
(`cuadro.mjs`, Chromium por software): **esas cuatro metas quedan sin comprobar.** Lo que sigue se midió después, en un PC.

## Qué cambia
- `src/turno.js`: un solo reloj reparte el tiempo de armado de cada cuadro entre los módulos.
- Los letreros se rehacen en varios cuadros y pasan juntos al final; mientras tanto se ve lo anterior.
- Las celdas que faltan se siguen buscando donde quedaron, y los árboles altos se rehacen cada 12 m al andar.
- Se recuerdan anchos de texto y cotas del terreno, y se pide menos memoria por cuadro.

## Medido en Intel, calidad alta, caminando 400 cuadros, dos pasadas alternadas (típico / percentil 99, ms)
| Lugar | Antes | Después |
|---|---|---|
| Autopista en Maipú | 9,1 / 29,6 y 8,2 / 20,6 | 6,8 / 14,2 y 7,1 / 13,8 |
| La Florida | 6,4 / 13,6 y 6,8 / 24,2 | 6,3 / 13,0 y 6,3 / 14,7 |
| Autopista en Quilicura | 7,1 / 18,1 y 7,2 / 19,7 | 6,5 / 17,8 y 6,3 / 19,0 |
| Maipú sur | 6,8 / 10,9 y 7,4 / 14,0 | 6,4 / 11,7 y 6,2 / 10,5 |

## Comprobado
- Huella de las 950 zonas: igual. Los 25.965 letreros de la región: iguales uno por uno.
- 10 vistas comparadas: solo cambian autos, gente, hojas y nubes.

## No se probó
Teléfono real, calidad liviana en Intel y memoria por cuadro.
