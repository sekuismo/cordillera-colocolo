# Datos de partida: plazas, parques y cementerios (© colaboradores de OpenStreetMap, ODbL)

`plazas.json.gz`: `{clase: [{id, p, t}]}`. `p` son puntos `[x, z]` en metros del juego (`x = (lon + 70,8) × 92.700`, `z = (−33,05 − lat) × 110.922`; +x este, +z sur). `t` son las etiquetas útiles.
Los contornos (`parque`, `cementerio`) no repiten el primer punto; las líneas cerradas de las otras clases sí.

- `parque` (6.904): plazas, parques, jardines y áreas verdes. La mitad mide menos de 1.350 m².
- `cementerio` (55).
- Lo que cae adentro de alguno: `sendero` (11.480), `verde` (2.321: pastos, canteros, setos), `agua` (220), `mueble` (329: techos, baños, bebederos), `tumba` (48).
