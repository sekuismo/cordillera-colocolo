# Bencineras, techos abiertos y copas de agua

## Criterio (escrito antes de medir)

a. 40 lugares al azar con semilla, revisados por programa sobre la malla que de verdad se dibuja: 0 objetos sobre la calzada y 0 atravesando una casa que sigue en pie.
b. 12 vistas a pie desde la calle, al azar con semilla: en 10 o más se reconoce el lugar y en ninguna algo estorba o flota.
c. Huella (`tools/huella/dorada.mjs`): solo cambian las casas declaradas (menos casas, y los cierros que se abren en patios y entradas).
d. Límites: menos de 400 KB de datos comprimidos, a lo más 3 llamadas de dibujo nuevas en cualquier vista, armado de a no más de 3 ms por cuadro.

## Resultados

### Qué quedó puesto

De 709 bencineras: 685 con techo (542 con el contorno de OpenStreetMap, 143 con un techo de 10 × 16 m inventado donde cabía),
13 solo con el tótem, 6 subterráneas que no se dibujan y 5 repetidas (nodo y área del mismo lugar). 619 con tienda y 685 con tótem.
4 techos de OSM de bencineras quedaron sin apoyo posible (calle o edificio) y no se dibujan.

De 1.757 techos abiertos: 515 son de bencineras y 1.164 se dibujan como techo abierto. El resto no se dibuja: 25 sobre un edificio
grande, 21 sobre la calzada, 25 sin lugar para sus pilares, 5 de menos de 4 m², 1 que es un punto, 1 bajo tierra.

De 197 copas: 178 puestas (118 de hormigón, 60 metálicas de campo), 8 de ellas corridas unos metros; **19 no se pusieron** porque
caían en la calzada o dentro de un edificio y no había sitio a menos de 10 m.

### Criterio

a. **Cumplido.** 40 al azar (semilla 7) y también los 2.040 objetos: 0 sobre la calzada a menos de 3 m de alto y 0 casas en pie
   atravesadas. Aparte: 36 techos vuelan sobre una calle a 4,2 m o más (así está su contorno en OSM, o el ancho de la calle del
   juego no es el real). Para llegar a esto, 29 techos se subieron a 4,2 m. (`tools/lugares/revisa.mjs`)
b. **Cumplido a medias.** 12 vistas al azar (semilla 11; los lugares sin calle a la vista a menos de 64 m se cambiaron por otro:
   7 descartes): se reconoce en **10**. En 2 el techo queda escondido detrás de un cierro (t@2985,51483) o de casas
   (t@15494,43383). En la vista t@13095,44353 hay una losa que parece flotar: está igual con `?servicentros=0`, así que ya venía en
   el juego, pero la vista no queda limpia. La elección de las 12 y el juicio son míos, mirando imágenes dibujadas por software.
c. **Cumplido.** La huella de las 950 zonas cambia solo en 111: **1.621 casas menos** (153 de ellas solo porque un borde de techo
   las rozaba) y 1.181 paños de cierro menos (patios y entradas). Árboles, edificios altos, torres, conjuntos y choques, idénticos.
d. **Cumplido, medido sin tarjeta gráfica.**
   - Peso: 237 KB comprimidos en 271 zonas; la mayor, 27 KB. El índice pesa 2 KB (0,6 comprimido).
   - Llamadas de dibujo: 1 más en las vistas medidas.
   - Tiempo: armando al caminar, el peor cuadro del módulo fue 2,2 ms en Chromium de este equipo. En Node, de 190.867 tramos de
     armado uno pasó de 3 ms (22 ms, una vez).
   - La vista más cargada tiene unos 41.000 vértices del módulo (14.000 triángulos).
   - Choque: empujó en los 60, 11 y 60 sólidos probados en tres lugares.

### Supuestos (no son dato)

- Alto de los techos sin `height` (OSM casi nunca lo trae), su color y dónde van los pilares.
- En las bencineras: columnas, islas, surtidores, focos, lugar y tamaño de la tienda, del tótem y de las astas, y los precios.
- El patio es el recinto de OSM o un rectángulo hasta la solera.
- En las copas: alto (solo una trae dato), grosor, franja o damero, cuál es metálica (campo, sin operador grande).
- Qué casas son "de la propia bencinera": las de dentro del recinto o las que están encima del nodo.

### No se hizo o no se pudo probar

- No se comparó con fotos (no hay acceso desde aquí) ni se probó en un teléfono ni con tarjeta gráfica: el costo de dibujo real
  no está medido.
- No hay letrero de Entrada ni pasto con matas en el borde del patio.
- Las columnas y techos no dan sombra al sol; el patio bajo el techo se ve igual de soleado.
- Sobre los techos no se puede parar (se atraviesan volando).
- 24 techos abiertos tienen un árbol medido debajo, que puede asomar por la cubierta (los árboles no se mueven).
- En alguna bencinera de esquina queda un tramo de cierro junto a la entrada.
- Los datos de cada zona (pocos KB) se piden junto con sus casas, también antes del botón de jugar.
- `version.json`, `archivos.json`, `index.html` y `sw.js` no se tocaron: falta que quien publica los actualice.

### 12 puntos para comparar con fotos

`yaw` es el del juego (0 mira al sur, π/2 al oriente).

```json
[
 {"id": "b@6039,49908", "x": 6020.1, "z": 49932.7, "yaw": 2.487},
 {"id": "b@20426,41465", "x": 20396.4, "z": 41457.4, "yaw": 1.309},
 {"id": "b@4077,52277", "x": 4114.5, "z": 52277.1, "yaw": -1.571},
 {"id": "b@6415,83974", "x": 6437, "z": 83995.6, "yaw": -2.356},
 {"id": "b@11216,45966", "x": 11235.2, "z": 45990.4, "yaw": -2.487},
 {"id": "t@13694,42484", "x": 13712.6, "z": 42488.6, "yaw": -1.833},
 {"id": "b@12369,17466", "x": 12373.2, "z": 17496.4, "yaw": -3.011},
 {"id": "b@20358,62584", "x": 20384.6, "z": 62599.4, "yaw": -2.094},
 {"id": "w@7471,73538", "x": 7525.1, "z": 73545.2, "yaw": -1.702},
 {"id": "w@11236,24366", "x": 11281.2, "z": 24411.4, "yaw": -2.356},
 {"id": "w@3148,34218", "x": 3179.1, "z": 34230.6, "yaw": -1.963},
 {"id": "w@11103,82809", "x": 11109.5, "z": 82757.1, "yaw": -0.131}
]
```

En `id`, `b` es bencinera, `t` techo abierto y `w` copa, con su lugar.
