# Postes y cables como en Santiago

`src/tendido.js` (nuevo) y cambios chicos en `src/postes.js`. `?tendido=0` deja los mismos postes y cables de antes.

## Qué se hizo
- **Manojo:** negro, grueso (hasta unos 40 cm), trenzado, con huecos y cables sueltos que cuelgan más; segundo manojo con otra catenaria.
- **Lo que cuelga:** mufas, rollos, cajas y amplificadores, colas cortadas, cables soltados.
- **Postes:** abrazaderas y soportes, caja o medidor, tirantes con funda amarilla, número pintado, inclinados, el poste viejo
  junto al nuevo, transformador (a lo más 2 por manzana y por tramo armado) y en calle ancha sobre dos postes.
- **Acometidas:** hasta 3 más por poste, a distintos ángulos y alturas.
- **Menos:** sin cables en el centro cívico, El Golf, parte de Vitacura, La Dehesa y Chicureo.
- Todo va en las mismas instancias de antes (no hay mallas ni materiales nuevos). Las cintas pasan de 6 a 4 tramos.

## Criterio (`CRITERIO.md`)
| # | Meta | Resultado | |
|---|---|---|---|
| 1 | Cables en 12 vistas: 1,7 a 2,3 veces | 1,75 en la suma (162 mil → 283 mil píxeles); por vista de 1,05 a 2,49, y 5 de 12 bajo 1,7 | cumple, justo |
| 2 | Órdenes de dibujo +0 | totales 1280 → 1283; las del tendido 444 → 449 (+1 en algunas vistas) | **no cumple** |
| 3 | Triángulos del tendido ≤ +15 % | +3,4 % en las 12 vistas, +2,7 % en las 950 zonas | cumple |
| 4 | 0 choques | 950 zonas: 0 en 13.058 postes nuevos y en las acometidas nuevas | cumple |
| 5 | Misma distancia a la solera | mismo corrimiento, a lo largo de la calle (por construcción; no se midió aparte) | cumple |
| 6 | Armado ≤ +25 % | +21 % por celda (mejor de 5 corridas, 1 proceso, 1 de cada 5 zonas); tope por cuadro igual | cumple |
| 7 | < 20 KB de código, 0 KB de datos | 18,3 KB | cumple |
| 8 | `?tendido=0` igual; huella igual | 950 zonas con los mismos postes y cables que `main`; huella de casas «950 iguales» | cumple |
| 9 | 10 de 12 vistas reconocibles; consola sin errores | 10 (juicio mío). No: Macul (sector de torres, sin cables) y Cerrillos (casi igual). Solo falla la foto de Esri, bloqueada aquí | cumple |

Las órdenes de más salen de que hay trozos que ahora entran a la vista (creo que porque lo que cuelga agranda su caja; no lo comprobé).

## Qué es supuesto
Todo: grosores, cantidades, qué poste lleva qué, colores, números pintados y alturas. Los sectores sin cables son círculos puestos
a ojo en `tendido.js` (`SIN_CABLES`), no salen de ningún dato.

## Qué no se probó o quedó pendiente
- Gráfica Intel y teléfono: solo Chromium por software. El manojo cubre más píxeles con transparencia y eso no se midió.
- No se hizo `banco.html`: se trabajó con el programa de Node y el juego completo.
- Mufas, rollos en el aire y amplificadores se vieron solo de lejos, no uno por uno.
- Afiches no se hicieron: ya los trae `nube-calle`. Al juntar esa rama, sus cosas no siguen la inclinación de los postes
  inclinados (hasta 11 cm a 3,4 m); habría que correrlas con `ladeo()` de `tendido.js`.
- Los cables siguen cruzando copas de árboles, como antes; solo lo que se agregó esquiva las copas grandes, y de forma aproximada.
- El programa de Node no carga tren, ferias, canchas ni equipamiento: los postes nuevos solo usan las reglas de siempre.
- No se rehízo la comparación con las 1.200 fotos.

## Revisar
- `node tools/tendido/arma.mjs salida.json` (`--sin`, `--repo`), unos 50 s con 4 procesos.
- `node tools/tendido/capturas.mjs carpeta [--sin] [--sitios 0,3]`, cerca de 1 minuto por vista.
- Láminas antes y después en `laminas/`, más `detalle_transformador.jpg`.

## 16 puntos para comparar con fotos
(x, z del juego; rumbo 0 = norte, creciendo al este)

| Lugar | x | z | rumbo |
|---|---|---|---|
| puente_alto | 20550.3 | 61065.9 | 276° |
| la_pintana | 15528.2 | 59086.4 | 262° |
| maipu | 4090 | 51108.9 | 105° |
| quinta_normal | 9755.3 | 42474 | 16° |
| nunoa | 18907.7 | 45373.9 | 196° |
| la_florida | 19947.1 | 53246 | 74° |
| recoleta | 14859.2 | 40351.7 | 268° |
| san_miguel | 14524.8 | 49185.1 | 274° |
| penalolen | 22512.8 | 48304.7 | 6° |
| cerrillos | 9335.5 | 49433.2 | 50° |
| independencia | 13888.1 | 39602 | 270° |
| macul | 18581.9 | 48799.2 | 16° |
| providencia | 16885.3 | 43004.4 | 299° |
| las_condes | 21325.8 | 40479.1 | 119° |
| el_golf_sin_cables | 18447 | 40487 | 90° |
| centro_civico_sin_cables | 13534 | 43554 | 90° |
