# Copas medidas

Cambia los árboles de las zonas urbanas por las copas del mapa de altura de copas v2 de Meta y WRI (2026, CC BY 4.0, cerca de 1 m por punto). Las casas de cada zona quedan byte a byte iguales.

1. Bajar los `.tif` que cubren la región (quadkey de 10) de `s3://dataforgood-fb-data/forests/v2/global/dinov3_global_chm_v2_ml3/chm/` a `datos/chm2/`.
2. `python recorta.py <zona...>`: una imagen de 1 m por punto y por zona.
3. `python copas.py copas1 <zona...>`: separa copa por copa (posición, alto y radio). Usa `datos/muestras.npy`, puntos a lo largo de las calles urbanas (x, z, medio ancho).
4. `node asienta.mjs <repo> datos/copas1 <salida> <zona...>`: saca los troncos de calzadas y casas, y escribe los `.bin`. Conserva los árboles del centro, de los cerros, los de fuera de la zona urbana, los que tienen especie en OpenStreetMap y los retirados a mano. El byte de radio lleva encendido el bit alto cuando el ancho es medido (`src/props.js`).
5. `node ../huella/dorada.mjs <repo> despues.json --capa <salida>` y `compara.mjs`: solo pueden cambiar los árboles.

`juez.py` compara con fotos de calle al azar cuánta vegetación hay sobre el horizonte. Con 428 fotos, la relación con lo que se ve (Spearman) pasó de 0,38 a 0,68 y el error medio de 23,0 a 17,6 puntos.
