# Lugares de OpenStreetMap que el juego todavía no dibuja

Datos © colaboradores de OpenStreetMap, ODbL. Cada archivo es JSON comprimido: `{clase: [{id, p: [[x, z], …], t: {etiquetas}}]}`.
`p` va en metros del juego (x al este, z al sur): `x = (lon + 70.8) * 92700`, `z = (-33.05 - lat) * 110922`. Un punto = nodo; varios = contorno (el primero se repite al final).

- `bencineras.json.gz`: `bencinera` (amenity=fuel), `techo` (building=roof: marquesinas y techos abiertos), `copa` (man_made=water_tower).
- `canchas.json.gz`: `cancha` (leisure=pitch), `juegos` (playground), `ejercicio` (fitness_station), `piscina` (swimming_pool).
