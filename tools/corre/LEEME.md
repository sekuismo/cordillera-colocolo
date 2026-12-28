# Casas en su lugar (`data/corre/`)

Las huellas de casas vienen de tres fuentes y dos están corridas respecto de las calles, los árboles, el Censo y el GPS de las fotos:
las de Microsoft (la mitad de la región), 1,3 m en promedio, casi siempre hacia el oeste; las de Google, unos 0,8 m. Las de OpenStreetMap calzan.

Se corrigen al dibujar (`src/corre.js`), sin tocar `data/zones/bin`: época, pisos, materiales y fichas se buscan por el centro original.

Orden, con un Python que tenga duckdb, numpy, shapely y pyarrow:

1. `baja.py`: huellas abiertas (Overture, Microsoft, Google), unos 500 MB en `CORRE_TRABAJO/datos`.
2. `mismas.py`: la misma casa en dos fuentes, ~520 mil pares.
3. `fuente.py`: distancia del eje de cada calle a las casas de ambos lados.
4. `campo2.py`: prueba el ajuste con la mitad de las cuadras y mide en la otra mitad.
5. `escribe.py [carpeta]`: escribe `data/corre/<zona>.bin`. Hay que repetirlo si cambia `data/zones/bin`.

Resultado (28-12-2026): casas que entran más de 1 m a la calzada, de 15.519 a 6.933; diferencia con las manzanas del Censo, que no se
usaron para ajustar, de 1,56 a 0,73 m. No se mueve la casa que al hacerlo entraría más a la calzada o a la vereda (39.766).
Con eso quedan más vecinas que se tocan: pares que se enciman más de 1 m², de 158 a 197 mil.
