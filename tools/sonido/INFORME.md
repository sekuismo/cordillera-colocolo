# Sonido del lugar

**Nadie lo ha escuchado todavía.** Está revisado con números y espectrogramas, no de oído: si algo suena falso o muy fuerte,
eso solo se sabe escuchando. Todo es imitación sintetizada; ninguna es grabación.

## Qué se hizo

`src/sonido/` (se carga al empezar a jugar; `?sonido=0` lo apaga y deja todo como antes):

- **Ambientes** con mezcla gradual: avenida, pasaje, feria, parque, río, Metro, autopista, obra, colegio, cerro y cordillera.
- **Fuentes con posición**: autos y micros que se ven (Doppler y frenada en el paradero), campanas, sirena, alarma, camión
  del gas, afilador, campanilla y tren, aire acondicionado, pileta, perros y palomas de la vereda.
- **Pisadas** al ritmo de las patas de la animación, con 7 suelos y peso según el animal; aterrizajes y roce de arbustos.
- **Reverberación** bajo viaductos y en calles angostas; con tormenta y con distancia todo se apaga.
- 62 sonidos generados por programa en un worker (≈10 MB en memoria). No se baja ningún archivo de audio.
- Sale por el canal de ambiente del juego: respeta "Efectos", "Silenciar" y la pausa. Música y voces no se tocaron.
- Cambios en lo que ya estaba: 5 líneas en `main.js`, 1 en `audio.js` (callar las pisadas antiguas) y 3 en
  `calle_viva*.js` (anotar dónde quedó cada aire acondicionado).

Al publicar hay que rehacer `archivos.json` (`tools/publica/archivos.mjs`), que no se tocó.

## Criterio

Se terminó trayendo `main` (animales y agua nuevos). La prueba de los 16 puntos se repitió encima; las de dibujo, huella y
carga son de justo antes.

| # | Meta | Resultado | |
| --- | --- | --- | --- |
| 1 | 11 audios ≤150 KB, pico ≤ −1 dBFS, sin saturar, RMS −45 a −12 | los 11 (más fuentes y pasos) entran; tabla abajo | cumple |
| 2 | ≤400 KB nuevos, nada antes de jugar | 57 KB de código sin comprimir; 0 pedidos antes de jugar | cumple |
| 3 | ≤24 voces | tope fijo de 24; máximo visto 19. La música sigue con las suyas aparte | cumple |
| 4 | promedio ≤0,3 ms y p99 ≤2 ms | andando: promedio ≤0,18 y p99 ≤1,2. Al partir, un cuadro de ≈10 ms (crear la reverberación) y p99 2,8 | **no cumple** al partir |
| 5 | órdenes y triángulos iguales en 12 vistas | 8 iguales, 4 distintas. Dos corridas sin sonido entre sí dan solo 7 iguales: es la carga por zonas. El sonido no crea mallas | **no cumple** como estaba escrito |
| 6 | huella sin cambios, 0 choques | 950 zonas iguales; no hay geometría nueva | cumple |
| 7 | ≥14 de 16 puntos con lo esperado | 16 en la última corrida; en las dos anteriores el 14 (tren) no sonó porque no pasó ninguno | cumple |
| 8 | consola sin errores; `?sonido=0` no pide nada | 0 pedidos. Los únicos errores son la foto satelital, bloqueada en esta máquina, también sin sonido | cumple |
| 9 | silencio, efectos en 0, pausa | 0, 0 y contexto suspendido | cumple |
| 10 | una pisada por apoyo, 7 suelos | enganchado al apoyo de cada pata (tope cada 45 ms). No se contó apoyo por apoyo ni se pisaron los 7 suelos en el juego | **a medias** |

Medidas en Chromium por software, sin dibujar la escena. Órdenes y triángulos: `dibujo.json` y `dibujo_control.json`.

## Audios

`tools/sonido/audios/`: un OGG de 20 s y su espectrograma JPG por ambiente. Niveles como salen con los Ajustes de fábrica.

| Audio | RMS dBFS | Pico dBFS | Saturadas | KB |
| --- | --- | --- | --- | --- |
| avenida | -31,8 | -17,3 | 0 | 109,5 |
| pasaje | -32,4 | -13,9 | 0 | 91,3 |
| feria | -37,6 | -19,7 | 0 | 96,3 |
| parque | -41,1 | -21,9 | 0 | 105,1 |
| rio | -36,1 | -18,9 | 0 | 107,3 |
| metro | -40,8 | -18,6 | 0 | 111,6 |
| autopista | -37,6 | -21,9 | 0 | 105,4 |
| obra | -32,3 | -18 | 0 | 81,1 |
| colegio | -39,6 | -20,9 | 0 | 83,4 |
| cerro | -38,3 | -23,1 | 0 | 104,4 |
| cordillera | -35,3 | -21,1 | 0 | 104,8 |
| fuentes | -34 | -15,7 | 0 | 60 |
| pasos | -34,7 | -13,7 | 0 | 49,8 |

Los ambientes quedaron suaves a propósito, para no tapar la música. Es lo primero que conviene ajustar escuchando.

## Qué es supuesto

- Cómo suena cada cosa (perro, chincol, queltehue, campana, afilador, gas…) y todos los volúmenes.
- A qué distancia se oye cada ambiente, cada cuánto pasa cada cosa y a qué horas.
- Recreos: lunes a viernes 10:00, 11:45 y 13:15, sin vacaciones (el juego parte en verano).
- Camión del gas, afilador, sirena, alarma, parlante y bocina no están en ningún mapa: aparecen por sorteo en la calle.
- El tren del viaducto del Metro **se oye pero no se ve**: el juego no lo dibuja.
- Campanas: la hora del juego no avanza sola, así que suenan al llegar cerca de una iglesia, al cambiar la hora y cada 4 a
  6 minutos, entre las 8 y las 21.
- Con la misma semilla y el mismo lugar y hora salen los mismos sorteos, pero el momento depende de cuándo se llega.

## Qué no se probó

- Escucharlo; audífonos y dirección izquierda/derecha.
- Gráfica Intel o un teléfono real.
- En el juego: campanilla de barrera, frenada de micro, palomas que se espantan, ladrido de los perros visibles, camión del gas,
  afilador, reverberación en un pasaje angosto y tormenta.
- Al armar los sucesos (15 veces por segundo) se crean objetos chicos; no se midió la basura que dejan.

## 16 puntos (rumbo: 0 = norte, 90 = este; con `?dia=3`)

| # | Lugar | x | z | Rumbo | Hora | Qué oír |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Plaza de Armas (campanas de la Catedral) | 13859 | 43016 | 270 | 11,99 | campanas y bullicio lejano de autopista |
| 2 | Alameda | 13627 | 43737 | 90 | 18 | motores, autos con Doppler, pisadas en baldosa |
| 3 | Pasaje en Ñuñoa | 19467 | 45478 | 0 | 17 | perros, pájaros; con suerte el gas o el afilador |
| 4 | Feria Matta Oriente | 16251 | 44863 | 0 | 11 | barullo y golpes de cajones |
| 5 | Parque Forestal | 14554 | 42772 | 90 | 9 | pájaros, hojas, pisadas en pasto |
| 6 | Orilla del Mapocho | 14090 | 42483 | 0 | 16 | agua del Mapocho bajo el tránsito |
| 7 | Viaducto de la línea 5 | 17225 | 50544 | 270 | 19 | tren por el viaducto cada 45 a 110 s |
| 8 | Autopista a lo lejos | 12100 | 45300 | 270 | 8 | rumor grave hacia la autopista |
| 9 | Obra | 13985 | 42420 | 0 | 10,5 | martillo, sierra, pitido de retroceso |
| 10 | Colegio en recreo (Liceo Comercial de Ñuñoa) | 18591 | 45190 | 0 | 10,1 | timbre y griterío |
| 11 | Cerro San Cristóbal | 16037 | 41041 | 90 | 9 | viento, queltehues, tiuques |
| 12 | Cordillera (El Yeso) | 65353 | 68217 | 0 | 13 | viento, paso de cóndor, agua si hay río |
| 13 | Pileta | 16512 | 43205 | 0 | 15 | chorro de la pileta |
| 14 | Paso a nivel | 9573 | 55720 | 0 | 8 | campanilla y tren, solo cuando pasa uno |
| 15 | Tránsito en Providencia | 17150 | 41762 | 90 | 13 | autos y micros que pasan |
| 16 | Bajo el viaducto de la línea 5 (llegar caminando: el viaje deja encima) | 17202 | 50544 | 180 | 19 | tren arriba y reverberación |

## Repetir las pruebas

- `node tools/sonido/render.mjs` (12 s).
- `node tools/sonido/prueba.mjs tools/sonido/prueba.json` (casi 3 min).
- `node tools/sonido/carga.mjs` (1 min).
- `node tools/sonido/dibujo.mjs salida.json` (unos 10 min: es lenta, no cumple el minuto pedido).
