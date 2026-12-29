# Canchas, juegos, máquinas y piscinas

## Criterio (escrito antes de medir)

- (a) 60 lugares al azar, con semilla, revisados por programa: 0 cosas sobre la calzada, 0 atravesando una casa, 0 flotando más de 15 cm.
- (b) 12 vistas a pie desde la calle, elegidas al azar con semilla: en 10 o más se reconoce el lugar y en ninguna algo estorba.
- (c) Huella: solo cambian los árboles declarados.
- (d) Datos por zona, menos de 900 KB en total; nada nuevo antes del botón de jugar salvo un índice chico; a lo más 4 llamadas de dibujo
  nuevas en cualquier vista; armado de a no más de 3 ms por cuadro.

## Cuánto quedó puesto

| | en OSM | puestas | primera pasada |
|---|---|---|---|
| canchas | 10.271 | 9.793 (95 %) | 8.378 |
| juegos infantiles | 1.916 | 1.819 (95 %) | 1.817 |
| zonas de ejercicio | 327 | 313 (96 %) | 313 |
| piscinas | 18.097 | 17.054 (94 %) | 16.112 |

**Segunda pasada: 3.195 casas que no eran casas.** En la primera, 1.304 canchas quedaban tapadas por una casa del juego. La huella
satelital de esas casas era la propia losa. Ahora salen (`tools/lugares/casas_fuera.py`, `src/casas_fuera.js`): 2.089 cubiertas en 60 % o más por
una cancha y 1.106 en 50 % o más por una piscina, sin contar canchas ni piscinas techadas. Mirando la foto aérea abierta de SECTRA (2012,
16 cm) en una muestra: de 47 que salen por cancha, unas 42 no eran casas; de 48 por piscina, 4 o 5 sí eran un techo. O sea, **salen
también algunas casas de verdad**, cerca de una de cada diez. Con `?canchas=0` vuelven todas.

Lo que sigue fuera, y por qué:

- Canchas: 420 caen sobre calzada, vereda, casa u otra cancha y no caben ni achicándolas hasta un 60 %; 280 de ellas tienen la mitad
  o más tapada por una casa (`tools/lugares/canchas_tapadas.csv`). Además: 21 son edificios, 13 demasiado chicas, 12 puntos sin lugar, 8 contornos
  con sus canchas dentro, 3 en azoteas, 1 en el centro.
- Piscinas: 948 bajo una casa, 67 en calzada o vereda, 13 techadas o en azotea, 11 solo un punto, 4 en el centro.
- Juegos y ejercicio: 96 y 13 sin lugar libre, 1 y 1 por otras causas.
- El rectángulo del centro (`urban.js`) queda sin nada a propósito. Las plazas y cuadras hechas a mano se respetan al dibujar.
- Muchas canchas puestas se achicaron para no pisar calle, vereda ni casa.

Las cifras de la sección siguiente son de la primera pasada. En la segunda se compararon 9 canchas nuevas al azar, antes y después, con
tarjeta NVIDIA; los datos por zona suben a 482 KB en 610 zonas. `revisa_canchas.mjs`
sobre las 45.805 cosas: 0 sobre calzada, 0 en casas, 41 rozan una vereda.

## Resultados contra el criterio

- **(a) Cumplido.** 60 lugares al azar (semilla 2026): 0 sobre calzada, 0 atravesando casa, 0 flotando más de 15 cm (máximo 14,6).
  Revisando las 43.433 cosas: 0 sobre calzada, 0 en casas, 39 rozan una vereda con algún punto. En una muestra de 1.500, 15 canchas (1 %)
  tienen algún punto del suelo pintado entre 15 y 28 cm sobre el terreno, en suelo cóncavo. Postes, juegos y piscinas: 0 flotando.
- **(b) Cumplido (11 de 12).** 12 vistas desde la calle (semilla 7, sobre canchas, juegos y ejercicio;
  las piscinas no entran porque están en patios): en 11 se reconoce el lugar. En una (la 12) un poste del juego, no de este trabajo, queda
  pegado a la cámara y el juego infantil, a 42 m, no se distingue. No vi que algo puesto aquí estorbe. Las juzgué yo mismo, en
  Chromium por software; no se compararon con fotos.
- **(c) Cumplido.** La huella de las 950 zonas sale igual: los datos de las zonas no cambian. Declarado: **2.410 árboles** de 11,7 millones
  ya no se dibujan porque caían en una cancha, una piscina o un juego (se quitan al dibujar, como en `src/paso.js`). También dejan de
  sembrarse matas y pasto ahí.
- **(d)**
  - Datos: 456 KB en total (607 zonas; la mayor 11 KB; índice 4,7 KB). Antes del botón de jugar solo se baja el índice (comprobado).
  - Llamadas de dibujo: **3** nuevas como máximo (suelo, fierros y mallas, piscinas), en todas las vistas medidas.
  - Armado: mediana 0 ms y 99 % de los cuadros bajo 2,7 ms caminando 2.000 cuadros. **No se cumple en todos:** 5 pasaron de 3 ms
    (el peor, 15 ms, una vez; en la pasada anterior el peor fue 6 ms). No se separó cuánto es del juego y cuánto del equipo de prueba.

## Cómo se comprobó que nadie queda encerrado

Cada cancha cerrada tiene una entrada de 1,5 m. Fuera de línea se rellena desde afuera con casas, cierros y mallas como paredes; se quitó
1 cierro. Dentro del juego, con los choques de verdad, se probó llegar al centro de las 7.241 canchas cerradas: se llega a
todas (en 7.155 derecho por la entrada, en 86 rodeando un arco, un poste o una red).
La malla detuvo al jugador en 1.406 de 1.406 paños probados, también con un paso largo.

## Lo que es supuesto

- Suelo y color cuando OSM no lo dice (la mayoría): sorteo fijo. Tierra en 45 % de las canchas de fútbol del poniente y sur, 15 % en el resto.
- Deporte sin dato (3.333 canchas): por tamaño; 55 × 30 m o más, fútbol; 17 × 9 m o más, multicancha; el resto, losa.
- Rejas, su alto y color, murete, focos (60 % de las multicanchas sin dato), y dónde va la entrada.
- Qué juegos y aparatos hay en cada lugar, sus colores, la malla de sombra, la baranda y el suelo.
- Las piscinas son rectángulos u óvalos. En ladera el agua se inclina lo necesario para que el canto no pase de 1 m: en la realidad habría
  una terraza.
- Donde ya hay un cierro del juego (6.728 paños) no se pone otro, aunque el que hay sea de otro tipo y no una malla alta.

## Lo que no se pudo probar

- Ningún teléfono ni gráfica real: todo en Chromium por software. No hay medición de cuadros por segundo ni del costo de la tarjeta.
- No hay comparación con fotos ni mapas. Los 12 puntos de abajo son para eso.
- El teclado y el mando no se probaron a mano; la entrada y los choques se probaron por programa.
- Las piscinas se ven bien desde el aire en una vista; desde un cerro lejano (más de 2,2 km en calidad alta, 900 m en liviana) quedan
  las de la foto satelital.
- No se cambió `version.json`, `archivos.json`, `index.html` ni `sw.js`: quien publique tiene que sumar los archivos nuevos.

## Cómo rehacer

    node tools/huella/dorada.mjs . antes.json --datos <carpeta>
    python tools/lugares/casas_fuera.py . <carpeta>          (con las casas todavía puestas)
    node tools/huella/dorada.mjs . despues.json --datos <carpeta2>
    node tools/lugares/canchas.mjs . <carpeta2>
    node tools/lugares/revisa_canchas.mjs . <carpeta2> 2026 --todo

## 12 puntos para comparar con fotos

`yaw` como el del juego: 0 mira al sur (+z) y π/2 al este (+x).

```json
[
 {"id":1,"x":22964.8,"z":45823,"yaw":2.839},
 {"id":2,"x":3547.5,"z":55281.5,"yaw":1.17},
 {"id":3,"x":25242.6,"z":33799.4,"yaw":2.878},
 {"id":4,"x":9358,"z":47052.6,"yaw":-2.901},
 {"id":5,"x":12111.1,"z":50217.5,"yaw":1.167},
 {"id":6,"x":18975,"z":55995.3,"yaw":1.738},
 {"id":7,"x":20078.7,"z":56417.6,"yaw":-2.995},
 {"id":8,"x":7507.3,"z":46821.5,"yaw":0.658},
 {"id":9,"x":5067,"z":32044.7,"yaw":0.747},
 {"id":10,"x":21792,"z":46119.2,"yaw":1.251},
 {"id":11,"x":5371.4,"z":33003.7,"yaw":1.843},
 {"id":12,"x":19412.3,"z":46070.8,"yaw":-0.179}
]
```
