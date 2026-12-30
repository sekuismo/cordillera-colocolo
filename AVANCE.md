# Avance de Santiago Salvaje

Al 29 de diciembre de 2026, versión `2026-12-29e`. [Abrir el juego](https://sekuismo.github.io/cordillera-colocolo/).

El objetivo es una copia de Santiago y sus alrededores lo más parecida posible a la real, que se abra con un enlace y se reconozca a pie y desde los cerros. El trabajo queda **en pausa** en este punto.

## Cuánto va

- Último conteo completo (29-12, versión 26hi): **1.604.211 edificios y casas** en la Región Metropolitana.
- El **98,1 % tiene forma genérica**: está en su lugar, pero su fachada sale de una regla. Hay 19.897 hechos uno a uno o copiando el tipo de su villa, y 896 con algo comprobado contra una foto propia.
- Se puede viajar a cualquier punto del mapa. El mundo no se amplía: se mejora lo que ya está.
- Publicado el 29 de diciembre: viaje libre, mapa con buscador, números de casa reales donde hay dato, barandas y suelo de vereda, movimientos nuevos de los animales, menú nuevo, carga más rápida, señales de tránsito, vista desde los cerros y la entrega visual.

## La entrega visual

Publicada en la `2026-12-29e`: árboles por especie, manojos de cables, casas según la comuna, vida en altura, comercio de barrio y 38 edificios emblemáticos. Frente a las fotos se ve mejor, pero en gráfica Intel el juego bajaba la nitidez para sostener los cuadros. Medido en Intel con la rama `claude/pendiente-visual`, **antes** del arreglo de abajo:

| Ancho de imagen | Ñuñoa | Yungay |
|---|---|---|
| Publicada (26hm) | 1752 a 1765 px | 1658 a 1732 px |
| Todo menos los árboles | 1342 a 1344 px | 1054 a 1150 px |
| Solo emblemáticos y barrio | 1256 a 1429 px | 1132 a 1225 px |

**Qué pesaba y qué se corrigió** (rama `claude/project-thread-45j9mm`, reemplaza a `claude/pendiente-visual`):

- **Casas.** El programa que dibuja todas las casas creció un 34 a 37 % y se derramaba de los registros de la gráfica a la memoria, también con `?casas2=0`. Por eso pesaba aun con las capas apagadas. Ahora las casas con ficha tienen su propio programa, que queda en la mitad de instrucciones que el publicado, y las demás usan el publicado sin cambios.
- **Árboles.** Se calculaban luz y color de hojas que después se botaban. Ahora se botan primero, y se dibuja de cerca a lejos. En una calle de Providencia, dibujar los árboles cuesta 7 % menos que en la publicada; antes del arreglo costaba 66 % más.
- La imagen es la misma que la de `claude/pendiente-visual`.

Esto sale del compilador de Intel para Linux (`tools/pruebas_gpu/intel`) y de dibujar por software en la nube. **Se publicó sin medirla en un computador real**: Esteban decidió no esperar su Intel; lo que importa es que se vea nítida en un computador normal. No se sabe si recupera toda la nitidez.

## Qué sigue, en orden

1. **Medir la nitidez de la entrega visual en un computador normal** (notebook corriente, sin tarjeta gráfica aparte), en Ñuñoa y Yungay, prendiendo y apagando las capas: `?casas2=0&arbolado=0&tendido=0&hitos=0&barrio=0&altura=0`. Si alguna baja la imagen a menos del 90 % del ancho que da sin ella, aligerarla o dejarla apagada en calidad alta.
2. **Señales de tránsito reales** (publicadas, `2026-12-29c`; `?carteles=0` las apaga). 53.649 vistas en fotos y 29.093 PARE y ceda puestos por regla. Calzó con la foto en 10 de 16 lugares; los otros 6 quedan por juzgar.
3. **Carga más rápida** (publicada, `2026-12-29b`). Baja 4,1 MB menos antes de jugar (20,4 a 16,3 en alta; 13,7 a 10,1 en liviana). Queda el empaquetado de módulos (`tools/publica/paquete.mjs`), que es opcional.
4. **Pruebas automáticas** (listas, en `tools/pruebas`). Corren solas en cada empuje a `main`, y a mano en cualquier rama. Si un cambio querido mueve casas, cierros o árboles, se guarda de nuevo la huella con `npm run huella:guarda` en el mismo cambio.
5. **Vista desde los cerros** (publicada, `2026-12-29d`; `?miradores=0` la apaga). Donde hay foto aérea (unos 4 km) manda la foto; más allá, los llanos color arena se leen como ciudad. La bruma quita entre 4 y 7 % de detalle desde el San Cristóbal y Renca: afinarla es lo que queda.
6. **Sonido del lugar** (`claude/nube-sonido`). Nadie lo ha escuchado: hay que oírlo antes de prenderlo.
7. **Tránsito** (en `src/transito.js`; `?transito=0` lo apaga). Los autos obedecen semáforos, PARE y ceda, y las micros paran en los paraderos. Falta verlo en gráfica Intel y en un teléfono, oír la bocina y juzgar si pasan pocos autos junto a la cámara. Detalle en `tools/transito/INFORME.md`.
   **Teléfono** (`claude/nube-telefono`). Crea 39 % menos basura, pero no bajó el tiempo por cuadro, que era la meta. Detalle en `tools/telefono/INFORME.md` de esa rama.
8. **Bajar el 98,1 % genérico.** Identificar los tipos de casa que se repiten en cada villa y aplicarlos al conjunto, partiendo por las villas más grandes. Es lo que más acerca el juego al Santiago real.

Las ramas de la nube parten de la 26hl: hay que traerles `main` antes de unirlas. Conviene publicar de a una.

## Introducción

Una cinemática de 69 segundos, lo que dura la canción entera, sobre *Santiago Salvaje*, de Esteban Muñoz (`src/intro.js`). Sale sola la primera vez que se aprieta Jugar o Modo historia, porque los navegadores no dejan sonar nada antes de un clic; después queda en el botón Intro del menú. Se salta con el botón, Escape, Enter o espacio. `?intro=1` la muestra siempre y `?intro=0` nunca.

- **Montaje** (`src/intro_guion.js`): 19 tomas contadas en compases, que se funden una en otra durante 1,1 segundos (`FUNDE`). La cámara va a paso parejo. Salen Juan Chelo en bici, Josefina, los dos caminando y conversando en la plaza (los mismos cuerpos del modo historia), y la gente del centro.
- **Canción:** entera y una sola vez. El reloj es el de la canción.
- **Carga:** antes de partir se arma todo detrás del telón (`_ensaya`): el mapa de los sectores, sus casas y árboles, y una pasada por cada toma. En cada corte se pone lo ya armado antes de dibujar (`alCorte` en `src/main.js`). La foto satelital fina se apaga mientras dura, porque llega de a pedazos.
- **Sonido de fondo:** viento, pájaros, grillos y río, a un 30 % (`FONDO`).
- **Herramientas:** `tools/intro/mira.mjs` saca fotos de cualquier toma; `tools/intro/cortes.mjs` compara cada corte con la vista ya asentada, para encontrar cosas que aparecen de golpe.

## Casas sitio por sitio

Desde la `2026-12-30b`, a 320 m de los lugares de la historia las manzanas que venían como un solo techo se parten en casas (`tools/loteo/baja.py` y `loteo.py`; `?loteo=0` lo apaga). Salen 4.290 huellas y entran 19.200 casas. Es una regla sobre direcciones reales: el lugar de cada sitio es real, la casa es supuesta. Encima van tres datos:

- **SII, por calle y número:** 6.480 de los 12.319 sitios llevan su época, material y pisos. A otros 2.659 se les estima la época y el material por sus vecinos (menos de 60 m, y que coincidan 7 de cada 10); los pisos nunca se estiman.
- **Fotos libres** (`tools/loteo/fachadas.csv` → `src/fachadas_sector.js`): 216 casas leídas una a una en Mapillary, con su cierro, color y pisos.
- **Proporciones** contadas en esas fotos para las demás casas del sector: colores de muro (`pob`, `pobc` y `tabla` en `src/casas_fichas.js`), tipos y colores de cierro (`HISTORIA` en `src/cierros.js`), y una de cada diez sin antejardín.
- **Lugares del sector mirados en foto:** el colegio de la historia (`src/consolidada.js`: muro con un grafiti por paño, malla de cancha, vereda de adocreto hasta el muro, jardineras, pimientos y edificios de un piso; las letras de los grafitis son inventadas y el cartel del portón gris va sin texto porque en la foto no se lee), los blocks de Departamental con mural (`BLOCKS` en `src/muro_color.js`; el dibujo es propio, no copia los reales), la mediana con tachas amarillas (`CON_TACHAS` en `src/bordes_datos.js`), Avenida Central de hormigón (`tools/calles/hormigon_fotos.py`) y bermas de tierra (`src/shaders.js`).
- **Avenida Central:** 95 frentes mirados uno a uno en fotos de Mapillary (42 casas nuevas en `fachadas.csv`, con las columnas `local` y `autos`). Hay 81 locales a la calle en el sector: 27 vistos en foto y 54 que el SII registra como comercio con otros dos cerca (clase 16 en adelante en `data/loteo`). Hay 37 autos parados en la berma (`AUTOS` en `src/fachadas_sector.js`): la cantidad es la de cada foto, el lugar exacto y el modelo no.
- **Línea de la reja:** en el sector va a 2,7 m de la casa (`ANTEJARDIN` en `src/cierros.js`) y no pegada a la vereda; lo que sobra es berma. La medida es una regla, no un dato.
- **Micros:** cada una lleva en el letrero un recorrido que de verdad pasa por esa calle y en ese sentido (`src/recorridos.js`, `data/recorridos.json`, GTFS de DTPM del 26-12-2026), y el nombre Red en la carrocería. La de la historia es la H05.
- **Núcleo Ochagavía:** rehecho mirando fotos: placa de corten con locales, dos torres de hormigón y vidrio con escaleras de color, y torre de ascensores con el logo.
- **Carteles:** diez letreros de Avenida Central con el nombre y los colores leídos en foto (`tools/letreros/sector.csv`). Lo que no se lee entero no se pone.
- **Lo descuidado:** maleza, papeles, piedras y bolsas de basura en soleras y bermas, y las mallas de sombra de dos talleres (`src/descuido.js`). La cantidad se contó a ojo en 48 fotos; el punto exacto es sorteo.
- **Carteles supuestos, fuera:** en el sector de la historia ya no salen los lienzos de texto genérico ("BINGO SOLIDARIO") ni los camineros de dibujo inventado.
- **Más estaciones** (`src/hitos_historia.js`): Metro Lo Valledor con sus gradas y su pabellón, y las bocas de Departamental, Ciudad del Niño y Lo Ovalle con parapeto o reja, ascensor y barandas. El disco de los postes de Metro lleva los tres rombos en vez de la palabra METRO. La escalera es un piso pintado: no se baja. Hacia dónde baja cada boca es supuesto, salvo Lo Ovalle poniente.
- **Colegios del Mineduc sin calce:** cinco registros no se pudieron confirmar en fotos libres (en uno no hay ninguna foto cerca); no se agregaron.
- **Estaciones:** Metro Presidente Pedro Aguirre Cerda (`metropac` en `src/hitos_historia.js`) y los cierros vistos en foto de las estaciones de tren Pedro Aguirre Cerda y Lo Espejo, más la reja alta entre la caletera y la autopista frente al colegio (`VISTOS` en `src/rieles.js`).
- **Talleres:** 45 construcciones que el SII anota como galpón ya no salen como casa, tienen portón y techo de lata (`tools/calles/galpones_sector.py`). En 18 fotos al azar, 10 eran galpón, 3 casas (se sacaron) y 5 no se veían. Colores y portones son sorteo.
- **Locales junto a Ciudad del Niño y Lo Ovalle:** siete letreros leídos enteros en foto (DulcyPan, Farmabella, Santa Cebada, Brit, PedidosYa Market y otros) en `tools/letreros/sector.csv`. Donde el juego no tiene la planta del edificio, la posición sigue la línea de fachada y es aproximada.
- **Alto de los árboles:** se queda como está, porque es el dato medido de altura de dosel y subirlo sería inventar.
- **Más letreros reales:** 56 locales del sector leídos en foto (Av. Central, La Marina, Lo Ovalle, Gran Avenida) en `tools/letreros/sector.csv`. Los que tienen letrero ya no llevan reja ni muro delante (`tools/loteo/fachadas.csv` y `fachadas.py`). Lugar aproximado: entre 5 y 25 m donde la foto y el mapa no calzan. La forma de cada local es genérica.
- **Arreglo:** el Núcleo Ochagavía desaparecía al acercarse. Los lugares compartían cupo con la malla de cerca en `uOculto` (`src/hitos.js`); ahora hay 127 cupos. El índice de veredas se pide al abrir el juego, como dice su precarga.
- **Letreros iguales a la foto:** 105 locales del sector muestran su letrero real, recortado de la foto de calle y enderezado (`data/letreros_img.webp`, `tools/letreros/imagenes.py`). Ocupan hasta todo el frente con la proporción del real. Los demás siguen pintados con sus colores. La segunda tanda suma 56 locales leídos en Lo Espejo norte, el poniente y Lo Ovalle; sus frentes siguen con el cierro que traían.
- **Gran Avenida 5986** (`ga5986` en `src/hitos_historia.js`): el edificio con locales frente a la boca oriente de Ciudad del Niño, con la fachada medida en seis panorámicas de Mapillary (±1 m) y sus letreros reales. Supuesto: el fondo del cuerpo de atrás, el dibujo del grafiti y el ventanal de la tienda de la Shell de al lado.

Cuesta entre 8 y 14 % más de triángulos, sin más órdenes de dibujo, y llega a 5.825 casas a la vista de un tope de 6.000 (`src/props.js`): para extenderlo al resto de Santiago hay que revisar ese tope.

## Recomendaciones de proceso

- **Fachadas nuevas, en su propio programa.** Sumarlas al de las casas las encarece a todas, aunque estén apagadas. `tools/pruebas_gpu/intel` lo muestra sin tener la gráfica.
- **Mirar la nitidez, no solo los cuadros.** El juego baja solo la resolución para sostener 60 cuadros: una versión pesada puede marcar 60 y verse borrosa. Meta usada: 90 % del ancho de imagen de la versión publicada, 59 cuadros y ningún tirón sobre 150 ms.
- **Medir solo y alternado.** Con otras pruebas al lado, un mismo lugar dio entre 13 y 48 ms. Alternar versión actual y nueva, dos vueltas o más, y descartar las tomas sucias.
- **Comparar foto y juego desde el mismo punto** antes de publicar. Las pruebas automáticas no ven el parecido.
- **Es peor algo inventado que algo que falta.** Si va por regla, se dice.
- **La memoria es el cuello de botella**: una o dos pruebas con navegador a la vez. Lo que no necesita gráfica real, a la nube.

## Motor

Se comparó una zona real de 4 km en three.js, PlayCanvas, Babylon.js y Godot. **Se sigue con three.js**: ninguno cumplió el criterio escrito antes de medir. Leaflet ya reemplazó al mapa propio. Quedan por sumar esbuild al publicar (código de 1.108 a 754 KB), probar three r188 en una rama, y un registro único de obstáculos en vez de encadenar choques en `main.js`. Se revisa la decisión si el juego no sostiene 60 cuadros en Intel, o 30 en un teléfono real, por culpa del motor.

## Defectos conocidos

- En carrera se nota el salto del cuerpo en las gradas, y en calles muy angostas la cámara puede dar tirones.
- El cóndor puede posarse dentro de una casa, y un estero ancho puede tirar lejos al animal.
- Otra torre tapa la Torre Santa María, y un bloque vecino, parte de la Biblioteca de Santiago.
- El minimapa no tiene imagen en Peñaflor y Talagante.
- **Nada de esto se ha probado en un teléfono real ni con mando.**

Las fuentes, los autores y las licencias están en el [README](README.md).
