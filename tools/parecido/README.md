# Puntaje de parecido

Compara el juego con fotos de la calle de Mapillary en unos 300 lugares y da un número de 0 a 100 por lugar, por comuna y para toda la ciudad. Sirve para saber si un cambio acercó la ciudad a la realidad sin mirar imagen por imagen.

```sh
cd tools && npm ci && cd ..
node tools/parecido/lugares.mjs                                  # elige los lugares y clasifica sus fotos (una sola vez; se guarda lugares.json)
for i in 1 2 3 4; do node tools/parecido/vista.mjs tools/parecido/lugares.json /tmp/parecido --parte $i/4 & done; wait
node tools/parecido/puntaje.mjs /tmp/parecido --antes resultados_anteriores.json
```

Queda `/tmp/parecido/resultados.json` y `/tmp/parecido/lamina.jpg`, con los 10 lugares menos parecidos y los 10 que más cambiaron.

## Cómo se calcula

Desde el punto de cada foto se mira hacia el mismo lado con una vista de 90° dividida en 80×60 celdas. Cada celda es cielo, edificio, cierro, vegetación, calzada, vereda o terreno, en la foto y en el juego. El puntaje es el promedio de dos cosas: cuánto coincide la **cantidad** de cada clase y cuántas celdas coinciden en su **lugar**. Autos, personas, postes, letreros y lo que la foto no muestra no se comparan.

## Qué no mide

Colores, materiales, texturas ni estilo de las casas. Tampoco distingue un error del juego de una foto mal ubicada: antes de corregir un lugar del final de la lista hay que mirarlo.

## Reglas

- Solo la API publicada de Mapillary. No se usan imágenes de Google Street View: sus condiciones prohíben este análisis.
- El token nunca va en un archivo ni en el repositorio. Lo agrega la red del entorno a los pedidos a `graph.mapillary.com`, o se pone en `MAPILLARY_TOKEN` en un computador propio.
- Las fotos son CC BY-SA: `lugares.json` guarda el autor de cada una y la lámina lo muestra. No se bajan las fotos, solo las detecciones que publica Mapillary.
- `comunas.json` son puntos de referencia por comuna, sacados de `src/casas_comunas.js`.
