# Datos de partida: lugares emblemáticos (© colaboradores de OpenStreetMap, ODbL)

`hitos_osm.json.gz`: `{clase: [{id, p, t}]}`. `p` son puntos `[x, z]` en metros del juego (`x = (lon + 70,8) × 92.700`, `z = (−33,05 − lat) × 110.922`; +x este, +z sur). `t` son las etiquetas útiles. Los que en OSM son relaciones traen `anillos: [[rol, puntos], …]` en vez de `p` (los `outer` pueden venir partidos en varios tramos: hay que coserlos).

- `emblema` (2.385): con wikidata, declaración de patrimonio o etiqueta histórica con nombre. Hay de todo (plazas, calles, estatuas): filtrar por `building`.
- `estadio` (577): estadios, recintos deportivos con nombre, graderías y gimnasios.
- `publico` (784): museos, teatros, universidades, mercados, municipalidades.
- `edificio` (277): edificios con nombre y altura o pisos.
- `parte` (638): `building:part`, con `height`, `min_height`, `building:levels`, `roof:shape`, `building:colour` cuando los hay. Caen dentro del contorno de su edificio.
- `juego` (61): juegos de parques de diversiones; las montañas rusas son líneas (`roller_coaster=track`).

El extractor es `osm.py` (lee un extracto local; no hace falta correrlo).
