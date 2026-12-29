# Edificios emblemáticos: informe

## Qué se hizo
38 lugares con forma propia sobre su contorno de OpenStreetMap. `?hitos=0` los apaga.
`src/hitos.js` (módulo), `src/hitos_formas.js` (piezas), `src/hitos_fichas.js` (una ficha por lugar), `data/hitos/` (15 KB).

- Estadios: Nacional (reemplaza el anillo de antes), Monumental, Santa Laura, Claro Arena, La Florida, Velódromo, Movistar Arena.
- Parques y ciencia: Fantasilandia, Planetario, Historia Natural, Artequin, MAC.
- Cultura: Bellas Artes, Museo de la Memoria, Biblioteca de Santiago, Palacio Cousiño, La Vega, Casa Central UC, Caupolicán, Escuela de Artes y Oficios, casonas de Cousiño Macul y Santa Rita.
- Templos: Sacramentinos, Lourdes, El Salvador, Los Dominicos, Recoleta Dominica y Franciscana, Gratitud Nacional, Benedictino, Santa Filomena, Catedral de San Bernardo.
- Torres y otros: Consorcio, Santa María, Marriott, CEPAL, Centro de Innovación UC, Caracol Ñuñoa.

## No se hizo
- Ya tenían modelo y no se tocan: Mercado Central, GAM, Estación Mapocho, las villas (Frei, Olímpica, Portales) y lo del centro.
- Sin contorno útil en los datos: tribunas del Club Hípico y del Hipódromo Chile, Torres de Tajamar, de Carlos Antúnez y Siamesas, Sheraton.
- No alcanzó o no hay recuerdo seguro: medialunas, MIM, Zoológico, Parque O'Higgins (elipse y pueblito), Matucana 100, Teatro Coliseo, Persa, Lo Valledor, Matadero, Casa de Moneda, hospitales y clínicas, cárcel, Escuela Militar, San Borja, Edificio de la Industria, Territoria 3000, torres de El Golf y Nueva Las Condes, parroquias de plaza (ya las dibuja el equipamiento).

## Criterio (`CRITERIO.md`)
| # | Meta | Resultado | ¿Cumple? |
|---|---|---|---|
| 1 | 25 o más, mirados de frente, escorzo y lejos | 38 | Sí |
| 2 | 0 lugares pisando calzada, vía, cancha, estacionamiento, monumento, feria o casa; vereda igual | calzada 2 (Marriott, Benedictino), vereda 4 (Biblioteca, Vega, UC, Sacramentinos), cancha 1 (Monumental), estacionamiento 2 (Monumental, Recoleta Franciscana), monumento 1 (Nacional), casa 4; vía 0, equipamiento 0, campo 0 | **No** |
| 3 | 0 lugares donde quedar encerrado | 0 | Sí |
| 4 | A lo más 2 órdenes nuevas | 2 en las 16 vistas | Sí |
| 5 | Completo ≤ 8.000; simple ≤ 600 | máximo 6.146; simple sobre 600 solo Fantasilandia (818). Varios lisos quedan bajo 800 completos | **No** (por uno) |
| 6 | Armado ≤ 2 ms típico | ver abajo | Sí |
| 7 | Datos < 400 KB; índice < 10 KB | 15 KB; 6,4 KB | Sí |
| 8 | Huella: solo lo declarado | 12 zonas del índice, 150 casas menos, árboles iguales, 12 sólidos menos de torres | Sí |
| 9 | `?hitos=0` igual que antes | 950 zonas iguales | Sí |
| 10 | Consola sin errores | solo falla la imagen satelital (la red de la prueba no la permite) | Sí |

Los choques que quedan son contornos de OSM que ya se montan sobre el ancho de calle, vereda o cancha que supone el juego, o una casa vecina corrida. Donde era posible, el contorno se metió unos metros.

El criterio 2 incluye ferias: se revisan solo como calzada, no puesto por puesto.

## Armado y peso
En Node, cada paso de armado toma 0,1 ms de mediana y 1,2 ms en el 95 %. En el juego (Chromium por software), `update` promedia 1,2 ms mientras arma y el peor cuadro fue de **5,5 ms** (un paso que no se parte más). Con todo armado y sin moverse, no hace nada.

Antes de jugar se cargan `hitos.js` (26 KB sin comprimir, 9 KB comprimido) y el índice. Lo demás se pide al partir.

### Antes y ahora en 16 vistas
| vista | órdenes antes | ahora | triángulos antes | ahora | de ellos hitos (órdenes / triángulos) |
|---|---|---|---|---|---|
| nacional | 63 | 64 | 264511 | 276314 | 2 / 13087 |
| monumental | 70 | 82 | 344022 | 396428 | 2 / 12527 |
| fantasilandia | 101 | 103 | 411978 | 407731 | 2 / 18271 |
| planetario | 82 | 84 | 310183 | 319001 | 2 / 12546 |
| historianatural | 78 | 79 | 427174 | 437984 | 2 / 14602 |
| artequin | 81 | 82 | 401289 | 412747 | 2 / 13605 |
| bellasartes | 179 | 193 | 963818 | 1040956 | 2 / 14594 |
| memoria | 79 | 87 | 512379 | 551042 | 2 / 14252 |
| vega | 124 | 127 | 797696 | 820040 | 2 / 11435 |
| uc | 121 | 123 | 819201 | 828273 | 2 / 12640 |
| sacramentinos | 100 | 102 | 621935 | 633981 | 2 / 14515 |
| dominicos | 62 | 65 | 397883 | 411985 | 2 / 11720 |
| movistar | 82 | 82 | 415933 | 401353 | 2 / 18271 |
| filomena | 76 | 78 | 634074 | 642173 | 2 / 11176 |
| santalaura | 89 | 91 | 590518 | 602171 | 2 / 11827 |
| cepal | 69 | 75 | 500405 | 520375 | 2 / 12506 |

La última columna es exacta (la misma vista dibujada con y sin sus dos mallas). El resto de la diferencia entre "antes" y "ahora" son cosas que cambian al reemplazar y lo que alcanzó a cargar en cada corrida.

## Qué es supuesto
Posiciones, contornos, partes, trazado de las montañas rusas y nombres son de OSM. **Todo lo demás es supuesto**: formas, alturas, colores, ventanas, columnas, cúpulas, letreros, torres de luz, rejas y la altura de las montañas rusas; está hecho de memoria, sin comparar con fotos.

Dudosos (versión sobria, revisar primero): Claro Arena, La Florida, Biblioteca de Santiago, Caupolicán, Escuela de Artes y Oficios, las dos casonas, El Salvador, Recoleta Franciscana, Gratitud Nacional, Catedral de San Bernardo, Santa María, Marriott, Caracol Ñuñoa. También me fío poco del frente elegido en cada edificio.

## Qué no se probó
Gráfica Intel o teléfono real (todo con Chromium por software: no hay tiempos de cuadro), de noche, en otoño o con nieve, caminar a mano por cada lugar (se revisa con programa), las teselas fotográficas encima, ni una comparación con fotos.

## 16 puntos para comparar con fotos
(x, z en metros del juego; rumbo 0 = norte, creciendo al este)
| lugar | x | z | rumbo |
|---|---|---|---|
| nacional | 17385 | 45929 | 105 |
| monumental | 17816 | 50639 | 88 |
| fantasilandia | 12612 | 45514 | 90 |
| planetario | 10993 | 44371 | 180 |
| historianatural | 11053 | 43485 | 270 |
| artequin | 10779 | 43774 | 265 |
| bellasartes | 14553 | 42723 | 260 |
| memoria | 11177 | 43293 | 2 |
| vega | 13960 | 42010 | 98 |
| uc | 14733 | 43298 | 142 |
| sacramentinos | 14052 | 44503 | 260 |
| dominicos | 23884 | 39719 | 73 |
| movistar | 12694 | 45721 | 120 |
| filomena | 14498 | 42166 | 8 |
| santalaura | 12968 | 39349 | 75 |
| cepal | 18453 | 39132 | 20 |

## Láminas
`laminas/visor_1…6.jpg` (cada lugar: frente, escorzo, lejos) y `laminas/juego_1…4.jpg` (antes y ahora, a la altura de los ojos).
