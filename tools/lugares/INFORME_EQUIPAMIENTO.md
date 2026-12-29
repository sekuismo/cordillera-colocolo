# Edificios de uso público

## Cambios al unirlo (29-12-2026)
Comparados 48 edificios al azar con su foto de calle, los colegios salían con franjas de colores muy fuertes y sin cierro. Por eso:
- Colores de colegio apagados (paleta nueva en `equipamiento_formas.js`); 45 % lleva tapia, 15 % mural y el resto reja sobre muro bajo. Son proporciones supuestas a partir de esas fotos.
- `poda_equip.mjs` saca 523 colegios y jardines que iban sobre una casa de menos de 400 m² sin contorno en OSM, y devuelve 598 casas. La regla quedó también en el generador.
- Quedan 9.539 edificios; dejan de dibujarse 10.340 casas y 25.135 tramos de cierro. `revisa_equip.mjs`: 0 en calzada, 0 montados.

Las cifras que siguen son las de antes de esos cambios.

## Qué se hizo
10.062 edificios sobre contornos de OpenStreetMap (o sobre la casa que el juego ya tenía) para colegios, templos, tiendas grandes, bomberos, Carabineros, salud, municipales y sedes, universidades y gimnasios: ventanas corridas, pilares, hastial con cruz, torre, pináculo, franja de marca, portones, mástiles, reja y nombre. Se chocan, y se puede posar en ellos. `?equip=0` los apaga.

| Clase | Lugares | Con edificio | De ellos, sobre una casa del juego (sin contorno) |
|---|---|---|---|
| colegio | 4.677 | 2.741 | 1.349 |
| templo | 1.258 | 1.097 | 92 |
| tienda | 851 | 610 | 1 |
| salud | 629 | 434 | 78 |
| público | 852 | 474 | 78 |
| deporte | 620 | 397 | 38 |
| universidad | 359 | 228 | 16 |
| policía | 155 | 103 | 38 |
| bomberos | 152 | 122 | 23 |

El resto queda como estaba, con su letrero de siempre: sin contorno ni construcción clara, repetido, ya es torre, o está en el centro o en algo hecho a mano.

Archivos: `src/equipamiento.js`, `src/equipamiento_formas.js`, `data/equip/`, `tools/lugares/equipamiento.mjs` (generador). Cambios chicos en `main.js`, `props.js` (una línea), `comercios.js` (una línea) y `servicentros.js` (exporta sus piezas).

## Criterio

| # | Meta | Resultado | |
|---|---|---|---|
| 1 | Mínimos por clase | tabla de arriba | cumple |
| 2 | ≥ 85 % de los con contorno | 4.493 de 4.640 (97 %) | cumple |
| 3 | 0 muros y rejas en calzada | 0 | cumple |
| 4 | 0 montajes | 0 sobre otro nuevo, 0 sobre casa o torre | cumple |
| 5 | ≤ 1 orden nueva en 12 vistas, con y sin `?equip=0` | La malla propia es 1 (apagándola en el mismo cuadro, 12 vistas). Pero el total con y sin varía de −5 a +3: cambian autos, gente, cierros y letreros | **no cumple** por totales |
| 6 | Triángulos ≤ 140.000 alta, ≤ 70.000 liviana | propios a lo más 79.000 y 23.000 en las vistas; 91.000 y 42.000 en las manzanas más densas | cumple |
| 7 | Armado: mediana ≤ 2 ms, p95 ≤ 3 ms | 1,6 y 2,6 alta; 1,6 y 2,3 liviana (Node). Peor: 53 y 24 ms, por recolección de basura | cumple (el peor pasa de 2 ms) |
| 8 | Datos ≤ 700 KB, índice ≤ 5 KB | 561 KB, índice 1 KB | cumple |
| 9 | La huella solo pierde | 10.943 casas en 154 zonas y 27.359 tramos de cierro. Árboles, torres y villas iguales. El arnés varía solo en 1 casa y 11 cierros entre dos pasadas iguales; descontado | cumple |
| 10 | `?equip=0` no pide nada | 0 pedidos | cumple |
| 11 | Consola sin errores | sin errores propios; la foto satelital no carga en este entorno | cumple |
| 12 | En todos los "después" se reconoce la clase | 26 lugares mirados. No en carabineros1 (está 20 m adentro, tras otras casas) ni capilla2 (un auto la tapa); apenas en jehova1, hospital1 y gimnasio1 (reja o árboles) | **no cumple** |

La huella dorada (`dorada.mjs`, 950 zonas) sale idéntica antes y después: los edificios se cargan recién al jugar, así que lo que quitan se mide aparte con `huella_equip.mjs`.

## Supuesto
- Colores, materiales, ventanas, rejas, murales, cubiertas, puertas, mástiles, banderas, antena, sirena, bolardos, calzada amarilla, carros, rampas y tótems.
- Alturas sin `building:levels` ni `height`: la mayoría.
- Colores de cada marca (tabla `MARCAS` en `equipamiento_formas.js`): de memoria, sin fotos.
- Cuál es el frente (el lado hacia la calle más cercana) y por dónde va la reja.
- Que la casa que contiene un punto de OSM es la institución (solo si su tamaño calza).
- El pináculo mormón va sobre el techo cuando no hay sitio al costado.
- Delante de bomberos, tiendas, parroquias, mercados y donde hay reja nueva se quitan los cierros hasta la calle.

## No se probó o falta
- Tarjeta gráfica real y teléfono. Las capturas son por software.
- De noche (hay ventanas encendidas, no se miraron).
- Choque de autos y gente contra los muros; árboles que se quitan (no se contaron).
- Los edificios nuevos no proyectan sombra.
- No hay patios techados, graderías, estacionamientos ni campanil aparte.
- Algunos cierros de vecinos siguen tapando fachadas retiradas de la calle.
- Los hospitales que ya eran torres siguen como torres (sin letrero nuevo).
- La malla calcula la profundidad por píxel (sin eso los vidrios se cruzaban con el muro); cuesta algo más de relleno.

En calidad liviana se ve completo hasta 150 m y simple hasta 800 (alta: 280 y 1.600).

## 14 puntos para comparar con fotos
(0 = norte, crece hacia el este)

| Lugar | x | z | mirar |
|---|---|---|---|
| Colegio San Francisco Javier de Huechuraba | 10910 | 33454 | 296 |
| Escuela Especial Mistral | 9703 | 59974 | 112 |
| Escuela Andrés Rey | 18420 | 52240 | 246 |
| Jardín Infantil Sargento Candelaria | 15709 | 34768 | 326 |
| Templo Iglesia Evangélica Pentecostal | 3406 | 50068 | 22 |
| Parroquia Jesús de Nazaret | 9400 | 45822 | 206 |
| Iglesia de Jesucristo SUD | 16448 | 47900 | 101 |
| Salón del Reino | 4527 | 34891 | 35 |
| Lider Express | 27241 | 34408 | 9 |
| Yolito Centro Ferretero | 22463 | 39323 | 259 |
| Segunda Compañía de Bomberos Conchalí-Huechuraba | 14524 | 38612 | 33 |
| Asociación Chilena de Seguridad Quilicura | 8439 | 32057 | 3 |
| Fundación Santa Ana | 15471 | 59080 | 209 |
| Municipalidad de Lo Espejo | 9716 | 52658 | 240 |

## Rehacer
```
node tools/huella/dorada.mjs . antes.json --procesos 3 --datos casas
node tools/lugares/equipamiento.mjs . casas resumen.json
node tools/lugares/revisa_equip.mjs . casas
node tools/lugares/huella_equip.mjs .
node tools/lugares/mide_equip.mjs . [--lo]
node tools/lugares/sitios_equip.mjs resumen.json > sitios.jsonl
node tools/lugares/capturas_equip.mjs sitios.jsonl carpeta [--sin] [--lo]
node tools/lugares/prueba_equip.mjs sitios.jsonl
```
