# Edificios de uso público de OpenStreetMap

Datos © colaboradores de OpenStreetMap, ODbL. `equipamiento.json.gz` es JSON comprimido: `{clase: [{id, p: [[x, z], …], t: {etiquetas}, e, b: [{id, p, t}]}]}`.
Clases: `templo`, `colegio`, `universidad`, `bomberos`, `policia`, `salud`, `tienda`, `publico`, `deporte`.
`p` en metros del juego (x al este, z al sur): `x = (lon + 70.8) * 92700`, `z = (-33.05 - lat) * 110922`. Un punto = nodo; varios = contorno abierto (no repite el primero).
`e`: 1 si el contorno es el edificio mismo; 0 si es el terreno o un punto. `b`: los edificios de OSM dentro del terreno, o el que contiene al punto.
Una misma institución puede venir dos veces (como punto y como terreno, o terreno y edificio): hay que juntarlas.
