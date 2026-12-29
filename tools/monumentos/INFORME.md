# Monumentos y mobiliario de plaza

## Qué se hizo
- 5.231 cosas donde dice OpenStreetMap: estatuas (7 siluetas), bustos, esculturas (8 formas), placas, monolitos, muros,
  obeliscos, cruces, bicicletas blancas, animitas, piletas con agua y chorros, mástiles con bandera al viento, estaciones
  de bicicletas públicas, bicicleteros, puntos limpios, teléfonos SOS, bebederos, mesas, jardineras, canteros de flores,
  techos, aviones, cañones, relojes, paneles y baños.
- El nombre de OSM se lee en la placa a menos de 20 m. Las animitas y las bicicletas blancas no llevan nombre.
- Se camina contra pedestales, piletas y estatuas. Donde cae una cosa no se dibuja el árbol ni crecen matas.
- Si queda metido un poste o un letrero, la cosa se corre hacia atrás lo justo.
- Todo va en una sola malla. `?monumentos=0` lo apaga.
- Código: `src/monumentos*.js`. Datos: `data/monumentos/` (`tools/monumentos/genera.mjs`).

Láminas: `laminas/piezas.jpg`, `laminas/antes_despues_1.jpg` y `laminas/antes_despues_2.jpg` (24 lugares).

## Criterio (`CRITERIO.md`)

| meta | resultado | |
|---|---|---|
| estatuas y bustos ≥ 70 % | 366 de 371 (99 %) | cumple |
| esculturas ≥ 70 % | 338 de 347 (97 %) | cumple |
| piletas ≥ 70 % | 394 de 417 (94 %) | cumple |
| mástiles ≥ 70 % | 369 de 369 | cumple |
| memoriales, monolitos, obeliscos y cruces ≥ 65 % | 530 de 536 (99 %) | cumple |
| animitas ≥ 70 % | 47 de 47 | cumple |
| teléfonos SOS ≥ 80 % | 697 de 697 | cumple, ver nota |
| puntos limpios y bicicletas públicas ≥ 60 % | 647 de 654 (99 %) | cumple |
| estacionamientos de bicicletas ≥ 50 % | 706 de 722 (98 %) | cumple |
| 0 sobre calzada | 0 en el generador | cumple, ver nota |
| 0 dentro de casas | 0 en el generador | cumple, ver nota |
| 0 duplicados con lo hecho a mano | 0 en las zonas excluidas | cumple, ver nota |
| órdenes de dibujo: a lo más +2 | +1 en las 24 vistas | cumple |
| triángulos: a lo más +150.000 | entre +130 y +8.604 | cumple |
| armado: 95 % ≤ 2,5 ms y ninguna llamada > 10 ms | caminando: p95 0,2 y máx 1,7 ms (liviana 3,1). Al aparecer de golpe: 5 a 11 ms en la llamada más lenta, y antes del último arreglo se vieron 19, 31 y 97 ms | **no cumple** |
| datos < 150 KB; índice < 4 KB | 80 KB; 2,8 KB | cumple |
| huella de las 950 zonas igual | igual | cumple |
| consola sin errores propios; `?monumentos=0` igual que antes | solo falla la foto satelital, bloqueada en esta máquina | cumple |

Notas:
- **1.430 de las 5.231 caen fuera del área por donde se puede caminar** (OSM cubre más que el juego) y nunca se ven.
  De los SOS son 231: contando solo los visibles serían 466 de 697 (67 %) y esa meta no se cumpliría.
- Calzada y casas se revisan al generar, no después de correr algo por un poste o letrero.
- El duplicado se evita excluyendo zonas (plazas de San José de Maipo, Ñuñoa y Puente Alto, obeliscos, cerros, Virgen
  del San Cristóbal y piletas que ya pinta el centro). No se revisó una por una.
- Además, 7 quedan bajo un puente y no se dibujan.
- El pico al aparecer viene de pintar la primera placa y de alguna pausa de memoria; una pieza no se arma por partes.

Triángulos por pieza, de cerca: a lo más 1.460 (estatua ecuestre), 1.426 (cantero) y 1.394 (estación de 20 bicicletas).
De lejos hay versión simple y nada chico pasa de 150 m; lo demás llega a 380 m, y obeliscos, cruces grandes y banderas a
1.000 m. En calidad liviana, algo más de la mitad.

Antes del botón de jugar se suman `monumentos.js`, `monumentos_datos.js` (unos 11 KB comprimidos) y el índice. Las formas
se piden al empezar a jugar.

## Qué es supuesto
- Todas las formas, colores, pedestales y casi todas las alturas. Ninguna copia una obra ni el parecido de nadie.
- La silueta de cada estatua sale del nombre o por sorteo. A caballo: Valdivia, San Martín, Baquedano y el O'Higgins de la
  Alameda.
- Las esculturas: forma y color por material y sorteo.
- Bicicletas públicas: naranjo y gris, de 5 a 20 anclajes según capacidad y espacio; cuáles tienen bicicleta, sorteo.
- Banderas: chilena si es nacional o no dice; las extranjeras y las demás, de un color liso.
- Mira cada cosa hacia la calle más cercana. El viento va al nororiente.
- Lo que caía sobre calzada o casa se corrió, hasta 7 m (SOS hasta 10,5 m). En las piletas la corrida mediana es 3,9 m.
- Aviones: sin nombre en OSM; hélice, caza o transporte por sorteo (24 de 41 cupieron).
- Las grutas de la Virgen marcadas como animita se hicieron como estatua.

## Qué no se hizo ni se probó
- Murales y rayados de OSM (129), jardines (480), graderías, parrillas, caniles, terrazas de local, casilleros, andenes de
  carga y ruinas. Baños y paneles que son edificio u oficina.
- No se probó en un teléfono ni con gráfica Intel: todo fue Chromium por software. No se midió el tiempo por cuadro de la
  tarjeta ni cuánto suma compilar el sombreador nuevo antes de jugar.
- Choques: probados en el juego con estatua, escultura, placa, muro, pileta, animita, bicicletas, bicicletero, punto limpio y
  SOS; en todos se detiene antes. Los demás tipos no se probaron.
- No se tocaron `version.json`, `archivos.json`, `index.html` ni `sw.js`: al publicar hay que rehacer la versión.
- En pendiente fuerte, el lado alto de una pileta grande queda casi a ras de suelo.

## Puntos para comparar con fotos (rumbo: 0 = norte, crece al este)

| x | z | rumbo | qué |
|---|---|---|---|
| 13890 | 42959 | 147 | Pedro de Valdivia, Plaza de Armas |
| 13509 | 43782 | 236 | General San Martín, Alameda |
| 14811 | 42865 | 28 | Rubén Darío |
| 12621 | 44016 | 139 | busto de Luis de Camões |
| 17221 | 41223 | 36 | Oda a la ciclovía |
| 14172 | 43064 | 236 | Antonia Salas de Errázuriz (Caridad) |
| 4100 | 63332 | 132 | animita |
| 24635 | 53853 | 128 | animita |
| 7044 | 48304 | 334 | pileta, Maipú |
| 13587 | 43497 | 334 | fila de banderas |
| 17291 | 41717 | 312 | bicicletas públicas |
| 18879 | 44911 | 251 | punto limpio |
| 2869 | 49237 | 138 | teléfono SOS |
| 15061 | 42884 | 334 | Monumento a los Escritores de la Independencia |

Datos de OpenStreetMap © sus colaboradores, ODbL.
