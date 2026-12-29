# Cementerios, antenas, subestaciones, solares, invernaderos, silos, estanques, chimeneas, obras, tranques y canales

Datos © colaboradores de OpenStreetMap, ODbL. Se apaga con `?campo=0`. Quien publique tiene que sumar `src/campo.js`,
`src/campo_formas.js` y `data/campo/` (no se tocaron `version.json`, `archivos.json`, `index.html` ni `sw.js`).

## Qué se hizo

- `tools/campo/campo.mjs` arma `data/campo/` fuera de línea, contra las casas, calles, veredas y canchas reales del juego.
- `src/campo.js` lo dibuja con dos mallas: una por trozos para lo cercano (tres niveles de detalle) y una muy liviana para las
  antenas y chimeneas lejanas. También choques, casas que no se dibujan y árboles y matas que se quitan.
- Cambios mínimos en lo demás: `main.js` (conectar), `canchas.js` y `servicentros.js` (solo exportan piezas que se reusan) y
  `tools/huella/dorada.mjs` (opción `--busqueda` para probar el interruptor).

## Cuánto quedó puesto

| | hay | puestos | meta | resultado |
|---|---|---|---|---|
| cementerios | 53 | 53 (41 + 12 como patios de otro) | 95 % | cumple |
| antenas y torres de luz | 685 | 682 (100 %) | 90 % | cumple |
| subestaciones al aire libre | 110 | 110 | 80 % | cumple |
| plantas solares de suelo | 50 | 49 (98 %) | 90 % | cumple |
| invernaderos | 23 | 23 | 80 % | cumple |
| silos | 159 | 96 (60 %) | 80 % | **no cumple** |
| estanques | 149 | 134 (90 %) | 75 % | cumple |
| chimeneas | 22 | 16 (73 %) | 80 % | **no cumple** |
| tranques que no se dibujaban | 162 | 139 (86 %) | 85 % | cumple |
| canales y acequias a la vista | 775 km | 712 km (92 %) | 70 % | cumple |
| obras sin edificio encima | 252 | 252 | todas | cumple |

Las 110 subestaciones tienen cierro y ripio; las muy tapadas por casas quedan con pocos equipos. De las antenas, 55 torres de luz
cuentan como puestas porque la cancha ya tiene sus focos, 3 porque ya las dibuja `paisaje.js` y 1 porque es una torre de alta tensión.
Además: 14 antenas en azoteas de edificios conocidos (66 sin edificio no se dibujan) y 48 obras con grúa.

**Silos y chimeneas:** 36 silos y 3 chimeneas caen sobre un bloque alto que el juego ya dibuja desde la huella de edificios
(`city.js`), y 27 silos y 3 chimeneas bajo un galpón o casa que el silo no cubre en más de la mitad. No se tocaron esas torres ni
esas casas.

**Tipo de cementerio** (por nombre; los 41 que van con cierro; el Metropolitano, con reja, como se ve en su foto):
- Parque (17): los que dicen Parque, Jardín, Sendero, Prado, Recuerdo, Manantial, o son de mascotas.
- Israelita (1): Cementerio Israelita de Recoleta: lápidas paradas, sin cruces, flores ni remolinos.
- Antiguos (23): General, Metropolitano, Católico y los de cada comuna.

## Resto del criterio

| meta | medido | resultado |
|---|---|---|
| 0 sobre calzada (`revisa.mjs`) | 0 en todas las piezas | cumple |
| 0 montadas en casas | 0 (sin contar las antenas puestas a propósito en azoteas) | cumple |
| se entra por la portada | 41 de 41 | cumple |
| datos ≤ 500 KB | 480 KB; índice 1,5 KB | cumple (justo) |
| antes de jugar | solo `index.json` en la partida por defecto | cumple |
| huella: solo sale lo que queda bajo algo nuevo | ver abajo | **no cumple del todo** (3 árboles) |
| `?campo=0` | las 950 zonas idénticas | cumple |
| órdenes nuevas ≤ 2 en 12 vistas | 2 en las 31 vistas (liviana: 2) | cumple |
| triángulos ≤ +150 mil alta, +60 mil liviana | a lo más +59 mil y +52 mil | cumple |
| armado ≤ 2 ms (percentil 99) | 1,7 a 2 ms en 6 recorridos de 600 m; peor cuadro 4,3 ms; al aparecer de golpe en un lugar, hasta 16 ms | cumple (justo) |
| consola sin errores | sin errores del juego (solo la foto satelital externa, bloqueada en el equipo de prueba) | cumple |
| 24 láminas miradas | 31, en `tools/campo/laminas/` (antes y después) | cumple |

**Huella (950 zonas):** cambian 127. Salen 3.235 casas (las declaradas en `data/campo/`, zona por zona) y 8.226 paños de cierro.
Torres y sus choques iguales. Además cambian 3 árboles que no estaban declarados: en la zona 8_14 salen 2 del antejardín de una
casa que sale, y en la 3_30 aparece 1. Al dibujar se quitan 6.487 árboles de 7,8 millones (162 zonas) por quedar bajo algo nuevo,
como hacen `paso.js` y las canchas.

## Órdenes y triángulos en 12 vistas (calidad alta)

«Propias» se mide apagando solo lo nuevo con la misma cámara. La resta antes/después trae además las casas y matas que salen y
lo que se mueve en el juego, por eso a veces baja o sube más de 2.

| vista | órdenes antes → después | propias | miles de triángulos antes → después | propios | propios en liviana |
|---|---|---|---|---|---|
| cem_antiguo_general | 53 → 49 | +2 | 600 → 577 | +35 | +19 |
| cem_antiguo_general_dentro | 67 → 68 | +2 | 541 → 610 | +49 | +29 |
| cem_antiguo_metropolitano | 119 → 112 | +2 | 573 → 561 | +34 | +21 |
| cem_parque_recuerdo_dentro | 132 → 138 | +2 | 672 → 715 | +31 | +20 |
| cem_parque_prado | 58 → 59 | +2 | 513 → 524 | +14 | +11 |
| antena_celosia_2 | 103 → 92 | +2 | 913 → 815 | +11 | +7 |
| antena_monoposte_1 | 78 → 71 | +2 | 931 → 887 | +17 | +9 |
| subestacion_1 | 137 → 135 | +2 | 833 → 837 | +56 | +52 |
| solar_2 | 18 → 23 | +2 | 284 → 296 | +23 | +17 |
| silo | 53 → 57 | +2 | 498 → 504 | +6 | +6 |
| obra_grua | 64 → 66 | +2 | 654 → 663 | +9 | +8 |
| canal_2 | 34 → 37 | +2 | 547 → 586 | +34 | +18 |

## Qué es supuesto

- Todo lo que no es posición, contorno o nombre: alturas (salvo cuando OSM trae `height`), colores, materiales y detalles.
- Cementerios antiguos: los techos que la foto satelital mostraba como casas se usan como pabellones de nichos (los largos) y
  mausoleos (los chicos); lo libre se rellena en damero con patios de tumbas, mausoleos, nichos y cipreses. **Qué va en cada
  cuartel es sorteo fijo.** 219 techos se quedan como estaban porque no cabía su reemplazo, y los edificios de 250 m² o más se respetan. La portada va donde un camino cruza el
  muro cerca de una calle y con el frente despejado; puede no ser la entrada principal real, y su forma es genérica.
- Parques: la disposición de las placas en filas y las flores. Los árboles son los que el juego ya tenía.
- Antenas: celosía o monoposte según la etiqueta, o por la altura y sorteo; paneles, parábolas, caseta y reja.
- Subestaciones y solares: el orden de los equipos y de las filas. Los paneles con seguimiento miran fijos al oriente.
- Invernaderos: naves de unos 8 m a lo largo del contorno. Canales: 1 a 4 m según `width`, o por tipo.
- Obras: qué hay adentro. Muchas pueden haber terminado; solo se ponen donde el juego no tiene nada construido.

## Qué no se hizo o no se probó

- Paneles solares de techo (34): no se dibujan.
- Viveros, hileras de árboles, setos, canteras, rellenos y plantas de agua del archivo de datos: fuera de este trabajo.
- Canales: cinta a ras con bordes, no se talla el terreno; en ladera el borde de abajo queda alto. Las matas se ven angulosas.
- Nada se probó en una gráfica real ni en un teléfono: todo en Chromium por software, así que no hay cuadros por segundo ni costo
  de la tarjeta. No se comparó con fotos.
- Los choques se revisaron por programa (la entrada a los cementerios), no jugando con teclado.
- Las placas de los parques son chicas y a la altura de los ojos se notan poco.
- En calidad liviana, en un recorrido de Maipú quedaron 2 piezas lejanas sin armar por el tope de vértices.
- Frente al Parque del Recuerdo quedan rejas negras que ya estaban en el juego y tapan en parte la portada.
- Las láminas se sacaron sin autos ni peatones, y sin la foto satelital externa (bloqueada en el equipo de prueba).

## 14 puntos para comparar con fotos

`rumbo` en grados: 0 mira al norte y crece hacia el este.

| n.º | lámina | x | z | rumbo |
|---|---|---|---|---|
| 1 | cem_antiguo_general | 14066 | 40823 | 313 |
| 2 | cem_antiguo_general_dentro | 13654 | 39915 | 123 |
| 3 | cem_antiguo_metropolitano | 10828 | 53356 | 17 |
| 4 | cem_antiguo_catolico | 14648 | 40387 | 348 |
| 5 | cem_parque_recuerdo | 15633 | 36818 | 161 |
| 6 | cem_parque_sendero | 4021 | 123263 | 8 |
| 7 | antena_celosia_2 | 15884 | 41047 | 270 |
| 8 | antena_monoposte_1 | 15534 | 41610 | 270 |
| 9 | torre_de_luz | 13217 | 45511 | 270 |
| 10 | subestacion_1 | 16040 | 48269 | 349 |
| 11 | solar_2 | 1139 | 34936 | 270 |
| 12 | silo | 11572 | 41752 | 270 |
| 13 | estanque | 15189 | 43610 | 34 |
| 14 | obra_grua | 16144 | 46488 | 34 |

## Cómo rehacer

    node tools/huella/dorada.mjs . antes.json --datos <carpeta>      (sin data/campo)
    node tools/campo/campo.mjs . <carpeta>
    node tools/huella/dorada.mjs . despues.json --datos <carpeta2>
    node tools/campo/revisa.mjs . <carpeta2> <carpeta>
    node tools/campo/huella.mjs . antes.json despues.json
    python3 tools/campo/sitios.py <carpeta> sitios.json && node tools/campo/capturas.mjs sitios.json laminas_despues
    node tools/campo/medir.mjs
