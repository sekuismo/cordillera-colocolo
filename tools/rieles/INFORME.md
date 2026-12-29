# Rieles y aeropuerto

## Qué se hizo
- **Vía** (365,5 km): dos rieles a 1,676 m, durmientes cada 60 cm (hormigón en la línea electrificada, madera en el resto y en patios), ripio con talud, maleza en patios, puentes con vigas y cepas.
- **Electrificación**: 2.239 postes y pórticos cada 55 m, con hilo de contacto a 5,5 m y cable sustentador.
- **Faja**: 71,5 km cerrados con pandereta rayada, reja verde o murete con reja encima, donde hay casas o una calle de barrio al lado (39,8 km dan a la calle) y no queda un cierro previo. Al principio eran 21 km, solo con casas al lado: en 3 de 4 fotos la vía está cerrada hacia la calle.
- **Cruces**: paño a ras, cruz de San Andrés, luces y barrera que baja cuando viene un tren; rejas en los peatonales.
- **Estaciones**: andenes altos con borde amarillo, techos, bancas, barandas, gradas y letrero con el nombre de OSM; nave abierta de la Estación Central (está en OSM como `wall=no`).
- **Trenes**: pasajeros de 4 a 6 coches y carga con locomotora, según la hora del juego; 283 carros detenidos en patios.
- **Aeropuerto y aeródromos**: 14 pistas con marcas, rodajes, losas, terminales, torre, hangares, mangas, 94 aviones quietos (5 anchos, 42 avionetas), un avión que despega o aterriza, mangas de viento y 99 helipuertos de suelo.

Se apaga con `?rieles=0` y `?aeropuerto=0`. Código: `src/rieles.js`, `src/trenes.js`, `src/aeropuerto.js`, `src/via_obra.js`; datos: `data/rieles/`, `data/aeropuerto/` (los arma `tools/rieles/arma.mjs`).

## Criterio
| # | Meta | Resultado | |
|---|---|---|---|
| 1 | ≥ 95 % de los km de vía | 365,5 de 365,5 km (100 %) | cumple |
| 2 | ≥ 95 % de los cruces, a ras y transitables | 101 de 101 cruces (100 con barrera; 1 es `barrier=no`) y 169 de 169 peatonales | cumple |
| 3 | 0 casas y 0 árboles sobre vía, andén, pista o losa | 0 y 0 (torres sobre vía o pista: 0) | cumple |
| 4 | Riel nunca bajo el terreno; 99 % a ≤ 1,5 m sobre él | mínimo 0,03 m; p99 1,31 m; máximo 3,69 m (x 7701, z 99352) | cumple |
| 5 | ≤ 2 órdenes por parte; ≤ 250 mil triángulos nuevos | 2 y 2 como máximo en 30 vistas; a lo más 116 mil triángulos | cumple |
| 6 | Armado: mediana ≤ 2 ms, p95 ≤ 4 ms (Node) | rieles 1,6 y 3,6 ms; aeropuerto 1,5 y 3,0 ms (peor cuadro: 8,8 ms) | cumple |
| 7 | Datos ≤ 400 KB; antes de jugar < 10 KB | 106 KB; 1,8 KB de índices | cumple |
| 8 | Consola sin errores; apagado, todo igual | sin errores del juego; 950 zonas iguales con los dos en 0 | cumple |

La consola de prueba muestra dos avisos del entorno: la foto satelital de Esri está bloqueada y falta una extensión en Chromium por software.

**Huella de las 950 zonas**: salen 466 casas (41 zonas), 291 árboles (27 zonas) y 1.356 cierros (21 zonas). No aparece ni cambia ninguna casa ni cierro; torres y conjuntos quedan iguales.

## Supuesto (no está en OSM)
- Alturas (rasante, andenes, edificios, nave, torres, hangares), fachadas y colores.
- Posición y forma de postes, cierros de la faja, gradas, techos de andén y barreras.
- Horarios, velocidad (41 a 72 km/h) y composición de los trenes; qué carros están detenidos.
- Qué avión hay en cada posición de estacionamiento; avionetas junto a hangares o pistas; carritos.
- **La torre de control de Santiago no está en los datos**: va en x 590, z 38150, puesta a ojo.

## Límites
- **Fuera del mundo caminable (x < 0) casi no se dibuja nada**: faltan Til Til, Talagante, Melipilla, Curacaví y la línea a San Antonio. Se dibuja hasta 3 km al poniente del borde.
- La pista poniente de Santiago (17R/35L) queda en x < 0: se ve, pero no se puede caminar.
- Los puentes viales que ya estaban a ras de suelo sobre la vía siguen así: el tren los atraviesa. Subirlos cambiaba puentes aprobados.
- Donde OSM dice puente ferroviario sobre una calle, la vía pasa a ras.
- Los autos y la gente del juego no se detienen ante la barrera.
- Fuera del ripio no se despeja la faja: solo sale lo que quedaba encima.
- Donde una vereda cruza la vía, las baldosas tapan un tramo corto de riel (por ejemplo en x 5846, z 50317).
- Sin pasarelas de estación, tornamesas ni cercos de alambre en el campo. De los edificios de estación solo se hizo la nave; el resto son las casas del juego.

## No se probó
- Teléfono. En gráfica Intel (calidad alta, dos pasadas, junto con los monumentos) el cuadro típico queda igual en Maipú, La Florida, Plaza de Armas y la pista (5,6 a 7,2 ms), sube de 6,2 a 7,1 ms al lado de la vía en San Bernardo, y en la Estación Central da 6,3 y 7,1 contra 6,2 y 6,3.
- Jugar con teclado: se caminó con los mismos choques y pisos del jugador (`camina.mjs`), no a mano.
- Noche, lluvia y nieve.
- Que no queden postes de calle ni autos estacionados sobre la vía: se filtran, pero no se contaron.

## Para comparar con fotos
`x` y `z` en metros del juego; rumbo en grados (0 norte, 90 este).

| # | Lugar | x | z | rumbo |
|---|---|---|---|---|
| 1 | Vía en San Bernardo | 9358 | 58900 | 176 |
| 2 | Vía en Lo Espejo | 10508 | 51886 | 190 |
| 3 | Vía en Maipú, junto al Metro | 5846 | 50317 | 202 |
| 4 | Vías en Pedro Aguirre Cerda | 11002 | 48297 | 183 |
| 5 | Cruce en Pedro Aguirre Cerda | 11380 | 47155 | 47 |
| 6 | Cruce en Buin | 6997 | 73668 | 280 |
| 7 | Cruce al sur de Maipú | 7286 | 71821 | 100 |
| 8 | Estación Central, andenes y nave | 11212 | 44700 | 4 |
| 9 | Estación San Bernardo | 9470 | 60420 | 176 |
| 10 | Puente ferroviario del Maipo | 7226 | 71104 | 333 |
| 11 | Cabecera norte de la pista 17L | 1231 | 36146 | 177 |
| 12 | Terminal desde las pistas | 420 | 38180 | 185 |
| 13 | Espigones | 520 | 39300 | 300 |
| 14 | Aeródromo de Tobalaba | 23560 | 44720 | 160 |

Láminas (antes y después) en `laminas/`; se rehacen con `node tools/rieles/vistas.mjs tools/rieles/sitios.json <carpeta> [--sin]`.
