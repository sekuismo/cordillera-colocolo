# Lugares de OpenStreetMap que el juego todavía no dibuja

Datos © colaboradores de OpenStreetMap, ODbL. Cada archivo es JSON comprimido: `{clase: [{id, p: [[x, z], …], t: {etiquetas}}]}`.
`p` va en metros del juego (x al este, z al sur): `x = (lon + 70.8) * 92700`, `z = (-33.05 - lat) * 110922`. Un punto = nodo; varios = contorno (el primero se repite al final).

- `bencineras.json.gz`: `bencinera` (amenity=fuel), `techo` (building=roof: marquesinas y techos abiertos), `copa` (man_made=water_tower).
- `canchas.json.gz`: `cancha` (leisure=pitch), `juegos` (playground), `ejercicio` (fitness_station), `piscina` (swimming_pool).

## Bencineras, techos abiertos y copas (data/servicentros/)

`bencineras.mjs` arma los datos; `src/servicentros.js` los dibuja. Se coloca contra las casas finales del juego, así que el
volcado de la huella se hace **sin** `data/servicentros/` (bórrala antes). Si cambian las casas o las calles, rehacer.

    rm -rf data/servicentros && node tools/huella/dorada.mjs . antes.json --datos casas
    node tools/lugares/bencineras.mjs . casas
    node tools/huella/dorada.mjs . despues.json --datos casas2 && node tools/lugares/revisa.mjs . casas2 100000
    node tools/lugares/vistas.mjs . casas2 12 11 > vistas.json

Resultados y límites: `INFORME_BENCINERAS.md`.
