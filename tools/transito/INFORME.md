# Tránsito (`?transito=0` lo apaga)

## Qué se hizo
`src/transito.js` usa la red, las pistas y los giros que ya había en `vida.js` y reemplaza cómo avanzan los vehículos y quién nace.

- **Semáforo** con fase de 60 s por eje donde el mapa marca uno (paso con semáforo, poste de Mapillary o del centro). Las luces dibujadas estaban **fijas**: ahora se pintan encima con el color que toca, y los autos obedecen esa misma luz. Sin semáforo ya no hay reloj oculto.
- **PARE y ceda**, distancia al de adelante, frenado con luces, prioridad en el cruce y sin bloquearlo.
- **Micros** paran en los paraderos con las puertas abiertas.
- **Mezcla** por hora y lugar: autos, camionetas, taxis, colectivos, motos de reparto, bicicletas en la ciclovía, camión del gas, camión de la basura de noche y furgón escolar. Taco a las 8 y 18:30.
- **Animal:** frenan, se corren si cabe y tocan la bocina (sonido sintetizado nuevo en `audio.js`).
- **Peatones:** quien anda cerca de un paso cruza; con semáforo, cuando los autos tienen roja.

Fuera del módulo: 3 líneas en `main.js`, 1 en `overlay.js` (guarda el tipo de paso), la bocina en `audio.js` y la malla nueva en `src/transito_formas.js`.

## Criterio
Simulación en Node (`node tools/transito/simula.mjs`), 12 cruces × 10 min, 8:00. Repetida después de juntar `origin/main`: mismo resultado.

| # | Meta | Resultado | |
|---|---|---|---|
| 1 | 0 choques | 0 (el tránsito anterior: 5 solo en la Alameda) | cumple |
| 2 | 0 cruces en rojo | 0 | cumple |
| 3 | 0 fuera de calzada | 0 (centro del vehículo, 0,3 m de holgura) | cumple |
| 4 | 0 trabados > 90 s | 0 (antes: 44 solo en la Alameda) | cumple |
| 5 | Tránsito en 12 de 12 | 12 de 12 | cumple |
| 6 | ≤ 1 ms por cuadro | Node 0,35–0,97 ms; Chromium 0,30 ms de media, 0,53 la peor vista (12 vistas, antes de la segunda vuelta; después se repitieron dos: 0,33 y 0,35) | cumple en la media |
| 7 | Memoria ≤ +2 MB | +0,2 a +0,6 MB | cumple |
| 8 | ≤ 2 órdenes de dibujo nuevas | 0 a 2 (mismo cuadro con y sin las mallas nuevas) | cumple |
| 9 | Nada aparece ni desaparece a < 80 m | 0 y 0 | cumple, con la salvedad de abajo |
| 10 | Micros detenidas en paradero | en 11 de 12; en San José de Maipo casi no pasan micros (1) y no paró | cumple donde hay micro y paradero |
| 11 | Con `?transito=0` igual que antes | huella: 950 zonas iguales; el módulo no se baja | cumple |
| 12 | Nada antes de jugar; armado ≤ 2 ms | se pide al partir (16 + 4 KB comprimidos); juntar semáforos 0,25 ms cada 2 s; cruces en tandas | cumple (las tandas no se midieron en el navegador) |
| 13 | Sin errores en consola | ninguno propio; solo la foto satelital bloqueada por la red de la prueba | cumple |

## 12 vistas, antes → ahora
| vista | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| órdenes | 69→75 | 68→71 | 67→69 | 59→61 | 53→56 | 145→144 | 153→150 | 46→55 | 91→97 | 118→118 | 47→53 | 42→43 |
| miles de triángulos | 651→792 | 639→674 | 594→610 | 554→606 | 606→616 | 761→740 | 828→823 | 454→525 | 589→625 | 646→654 | 523→541 | 463→480 |
| órdenes de las mallas nuevas | 2 | 2 | 0 | 1 | 2 | 2 | 1 | 1 | 2 | 1 | 2 | 1 |
| triángulos de las mallas nuevas | 4792 | 3558 | 0 | 504 | 4410 | 1606 | 936 | 1162 | 2768 | 1162 | 3810 | 2324 |

Antes y ahora son corridas distintas y el mapa no carga igual cada vez: lo atribuible al cambio son las dos últimas filas.

**Salvedades**
- "Aparecer" se mide contra la cámara quieta. Al llegar a un lugar (3 s, o hasta 15 s si el mapa aún baja) sí nacen cerca. A la espalda de la cámara también, así que al girar pueden estar ahí.
- El resultado es sensible: con las 8:00 da todo cero, a las 3:00, 7:30, 12:00, 13:00 y 19:00 también, y a las 18:30 quedaban 8 trabados, ya corregidos (ver «Segunda vuelta»). Cambiar cuánto se repone cerca de la cámara (ajusté 0,22 del cupo mirando esta misma prueba) daba, antes de la segunda vuelta, entre 0 y 6 salidas de calzada y entre 0 y 10 trabados.
- Cuando dos se trancan, uno retrocede un poco, y si pasan 45 s se retira solo donde no se ve.
- Con el animal parado delante 23–27 veces por cruce (`--animal`, dos cruces): 0 atropellos.

## Segunda vuelta (autos pegados y señales nuevas)
Trabados más de 90 s, sumando los 12 cruces de 10 minutos. En las corridas de «ahora» hubo 0 choques, 0 rojos y 0 salidas de calzada.

| Hora | 3:00 | 7:30 | 8:00 | 9:30 | 12:00 | 13:00 | 17:00 | 18:30 | 19:00 |
|---|---|---|---|---|---|---|---|---|---|
| Antes | 0 | 5 | 0 | sin medir | 0 | 0 | sin medir | 8 | 0 (y 1 fuera de calzada) |
| Ahora | 0 | 0 | 0 | 3 | 0 | 0 | 0 | 0 | 0 |

Las 9:30 y las 17:00 se corrieron al final, sin ajustar nada después: los 3 de las 9:30 están en Irarrázaval con Pedro de Valdivia, donde las pistas opuestas quedan muy juntas en el mapa. Siguen siendo posibles tacos así.

- Al retroceder, el eje trasero se quedaba quieto y el auto terminaba girado, tapando la calle. Ahora vuelve por su camino.
- Nadie nace con el cuerpo fuera de la calzada, y ningún giro hunde un vehículo más en otro.
- Si uno no puede retroceder, lo hace el otro; de frente, los dos se arriman a su derecha; detrás de quien da la vuelta en U se espera.
- **PARE y ceda:** se obedecen también los de `carteles.js`, y cada señal vale solo para la calle a la que mira (antes frenaba a todas las del cruce). En el ceda solo se para si viene alguien.
- Con el animal delante (`--animal`; cruces 0 y 3 a las 8:00, 0 y 5 a las 18:30): 0 atropellos; 2 trabados en Irarrázaval a las 8:00 y 0 en los otros tres.
- Procesador en Node, a las 8:00: entre 0,35 y 0,97 ms por cuadro (antes 0,28 a 0,75).
- Se probó con más autos junto a la cámara (0,35 y 0,5 del cupo en vez de 0,22), antes de los últimos arreglos: sumaba 1 o 2 por cruce y trancaba Independencia. Se dejó en 0,22.

## Supuestos
Del mapa (OpenStreetMap, Mapillary): calles, sentido, pistas, paraderos, PARE, pasos y dónde hay semáforo. **Todo lo demás es supuesto:** fase y tiempos, eje de cada luz, cantidad por hora, proporción de cada vehículo, velocidades, qué peatón cruza, bicis por el lado contrario a la calle. El furgón escolar sale por hora, no por cercanía a un colegio.

## Qué no se probó o falta
- **Junto a la cámara a veces hay menos autos que antes.** En varias láminas (la 02 de Providencia es la más clara) la pista de al lado sale vacía donde antes había fila. En la simulación, a menos de 60 m hay en promedio igual o más que antes, pero un cuadro suelto puede salir vacío. Conviene mirarlo jugando.
- No se probó en un notebook Intel ni en teléfono; Chromium fue por software.
- No se jugó en tiempo real: las capturas son cuadros sueltos tras simular. Fluidez de giros, puertas, corrimiento ante el animal y sonido de la bocina (solo que no da error) están sin ver ni oír.
- Las micros articuladas ya no circulan (rígidas de 18 m, barrían la esquina).
- Las lentes del centro miran solo al eje norte-sur (esos postes no tienen orientación).
- La basura y el escolar se ven como una carga sobre modelos que ya existían; las láminas de cerca son en fila y a una hora.
- Las láminas 8 (Maipú) y 9 (San Miguel) no sirven: la cámara quedó contra un galpón y en un sitio sin calle a la vista.

## 16 puntos para comparar con fotos (x, z, rumbo)
| | | |
|---|---|---|
| 14228, 43584, 75° | 13556, 43000, 263° | 17452, 41610, 161° |
| 18054, 44828, 98° | 19062, 44944, 92° | 18506, 52070, 328° |
| 20849, 62046, 349° | 41292, 65688, 186° | 3919, 51059, 90° |
| 13762, 49662, 0° | 18518, 40794, 70° | 12559, 40497, 334° |
| 14245, 43555, 165° | 18081, 44808, 188° | 19087, 44921, 182° |
| 20821, 62027, 79° | | |

## Láminas
`tools/transito/laminas/`: `00`–`11` antes y ahora por cruce; `catalogo.jpg` (moto, bici, gas, basura, escolar) y `semaforo.jpg`.
