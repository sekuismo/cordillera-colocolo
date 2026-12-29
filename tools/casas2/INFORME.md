# casas2: más variedad y más verdad en las casas

`?casas2=0` deja todo como antes. No cambia posición, huella ni alto de ninguna casa (las 950 zonas dan la misma huella).

## Qué se hizo
- 15 fichas en `src/casas_fichas.js`: adobe de fachada continua, inglesa, chalet, bungalow, CORVI/CORMU, DFL-2, villa 80/90 con mansarda, social ampliada, autoconstrucción, mediterránea, condominio, chilena de Chicureo, campo con corredor, casa de un piso arreglada y villa de los 2000.
- Puerta solo a la calle, vanos repartidos en cada muro, costados casi ciegos en las pareadas, zócalos (pintado, pizarra, ladrillo), ladrillo con aparejo, estuco rasgado, marcos según época, cuatro dibujos de reja, canaleta y bajada, textura de teja, zinc, pizarreño y teja asfáltica.
- De cerca (unos 40 m): aleros sobre la puerta, cornisas, pilares de corredor y chimeneas.
- Qué va dónde: tabla `REGLAS2` / `POR_EPOCA` (comuna, clase del SII, pegada, pisos, tamaño); `EXCEPCIONES2` para corregir a mano. En barrios de villa las casas de un cuadrado de 180 m salen del mismo molde y cambian color, reja, marcos y ampliación.
- Sin geometría nueva de lejos: todo va en el sombreador de las casas, con un número por casa en el atributo que ya usaban los galpones.
- De las 1,62 millones de casas de 1 y 2 pisos, 1,18 millones quedan con ficha (conteo por comuna en `INVENTARIO.md`).

## Criterio
| # | Meta | Resultado | |
|---|---|---|---|
| 1 | 12 tipos o más, puestos | 15, todos con más de 10 mil casas | Cumple |
| 2 | 0 tramos de más de 3 casas iguales fuera de villas | 24 (antes 141). En casas con ficha: 0. Los 24 están en casas que no cambian (fuera de comuna o con local) | **No cumple** |
| 3 | Huella idéntica | 950 zonas iguales | Cumple |
| 4 | 0 órdenes de dibujo nuevas | Sin mallas ni materiales nuevos. En 12 vistas las casas usan 2 mallas antes y después. El total de la escena cambia entre -6 y +1 según lo que alcanzan a cargar otros módulos | Cumple |
| 5 | Triángulos de casas +10 % a lo más | 12 vistas: +1,5 a +6,8 %. En las 24: hasta +9,0 % (Pirque) | Cumple |
| 6 | Armar una zona +5 % a lo más | En Node, tres zonas densas: +5,2 %, +15,0 % y +4,5 %. Varía bastante entre pasadas (se vio de -4 a +15 %) | **No cumple** |
| 7 | Memoria +5 % a lo más | +0,8 a +1,3 % | Cumple |
| 8 | Piezas sobre calzada, vereda u otra casa: 0 | 0 de 374 mil casas con piezas | Cumple |
| 9 | Menos de 30 KB de código nuevo en `casas_2.js` y `casas_comunas.js` | 34 KB (y unos 9 KB más en `casas_fichas.js`) | **No cumple** |
| 10 | 24 láminas y consola sin errores | 24 en `laminas/` (antes a la izquierda). Sin errores del juego; solo falla la foto satelital, bloqueada en esta red, igual con `?casas2=0` | Cumple |

## Qué es supuesto
- Todo el aspecto: tipos, colores, ventanas, rejas, puertas, zócalos, techos, piezas y qué tipo va en cada comuna. No es dato de cada casa.
- La comuna, fuera de las cuatro con límite, es la del punto de referencia más cercano (`casas_comunas.js`, sacado de las ferias y de puntos puestos a mano). Cerca de los límites se equivoca. A más de 3,5 km de todo punto la casa queda como antes.
- La cara de la calle es la que mira a la calle más cercana; en esquinas y pasajes interiores puede fallar.
- El color de techo sigue siendo el de antes (Censo y foto aérea), salvo la mansarda.

## Qué no se probó
- Ni gráfica Intel ni teléfono: no hay tiempo por cuadro medido. El sombreador de las casas es más largo; en Windows (Direct3D) conviene medir la fluidez y el tiempo de compilación antes de publicar.
- Las láminas son con Chromium por software, calidad liviana y sin foto satelital: el color de techo real no se ve.
- No se comparó con fotos de calle.
- `revisa.mjs` mira calzada, vereda y casas; no vía, cancha, monumento, estacionamiento ni feria (las piezas salen a lo más 1,15 m del muro).

## Cosas que se ven en las láminas
- Lo mejor: el casco antiguo (Yungay, Brasil), Franklin, Providencia, La Reina, las villas de Maipú, La Florida y Quilicura, La Pintana.
- Flojo: en Lo Barnechea los ventanales del segundo piso se ven planos; en Cerro Navia la ampliación de tabla queda muy oscura; en Independencia, Paine y San Bernardo los cierros tapan casi todo y el corredor de campo no alcanza a verse ahí.
- Los aires acondicionados y medidores de `calle_viva.js` (llegados con `main`) no saben dónde quedaron las ventanas nuevas: alguno puede caer encima.

## 16 puntos para comparar con fotos
| Lugar | x | z | Mirar (°) |
|---|---|---|---|
| yungay (adobe) | 11713.7 | 43544.8 | 44 |
| brasil (adobe) | 12443.7 | 44903.2 | 84 |
| franklin (dfl2) | 14732 | 47284.3 | 44 |
| providencia (inglesa) | 16585.5 | 43012.2 | 14 |
| nunoa (bungalow) | 18879.6 | 44364.4 | 232 |
| lascondes (bungalow) | 21724.9 | 39028.7 | 279 |
| barnechea (condominio) | 26843.4 | 34437.2 | 127 |
| lareina (mediterranea) | 22854.7 | 43867.6 | 295 |
| penalolen_alto (mediterranea) | 24355.5 | 46657.5 | 241 |
| chicureo (chilena) | 14565.4 | 25633.6 | 288 |
| recoleta (corvi) | 13645.8 | 37573.5 | 56 |
| quintanormal (dfl2) | 9037.6 | 43181.5 | 207 |
| maipu (villa80) | 1805.1 | 51313.7 | 310 |
| quilicura (villa2000) | 5210.7 | 34233.9 | 166 |
| florida (villa80) | 20308.7 | 53355.4 | 314 |
| puentealto (social) | 19053.9 | 59465.1 | 221 |

## Herramientas
`inventario.mjs`, `revisa.mjs`, `mide.mjs`, `laminas.mjs`, `sitios.mjs`, `comunas.mjs` y `banco.html` (con `banco.mjs`), en esta carpeta.
