# Datos de OpenStreetMap (© colaboradores de OpenStreetMap, ODbL)

`osm.json.gz`: `{clase: [{id, p, t}]}`. `id` parte con `n` (punto) o `w` (línea o contorno); `p` es la lista de puntos `[x, z]` en metros del juego
(`x = (lon + 70,8) × 92.700`, `z = (−33,05 − lat) × 110.922`; +x es este, +z es sur); un contorno cerrado repite el primer punto al final. `t` son las
etiquetas originales. Hay lugares repetidos como punto y como contorno: hay que juntarlos.
