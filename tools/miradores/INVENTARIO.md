# Qué dibuja YA el juego sobre la vista desde los cerros (antes de tocar nada)

## Ciudad de lejos
- Suelo (`src/shaders.js`, TERRAIN_FRAG): foto Sentinel-2 (34 m/px; 8 m/px hasta ~5 km; foto aérea hasta ~8 km si hay clave),
  trama inventada de calles lejos, patios de cemento/baldosa/pasto por lote, parques y bosque por clase de suelo, calles reales
  (`src/overlay.js`, hasta ~26 km).
- Torres: `src/city.js` (todo edificio de 5 pisos o más, sobre su huella, a cualquier distancia) e hitos (Costanera, Entel, etc.).
- Casas y árboles instanciados cerca (`src/props.js`); árboles como tarjeta hasta 4,5 km (`src/cerros_verde.js`).
- Sombras de casas y árboles solo cerca (`src/sombras.js`); sombras del relieve (`src/shadows.js`).

## Bruma y cielo
- Niebla exponencial con la altura + Rayleigh (`ATMOS_GLSL`), cielo con cirros y nubes de temporal (`src/env.js`). No hay capa de esmog.

## Cordillera y cerros isla
- Relieve real, sombreado por la normal y sombras arrojadas, estratos, verde de invierno (`uGreen`), nieve por mes
  (`uSnowLine`, baja en laderas sur), manto de matorral del San Cristóbal, árboles de dosel y satélite en los cerros.

## En los cerros
- Santa Lucía y cumbre del San Cristóbal a mano (`src/cerros.js`, `src/cumbre.js`): barandas, terrazas, santuario, antenas.
- Antenas (`src/campo.js`), senderos con nombre (`src/senderos.js`, `overlay.js`), bancas y basureros de OSM
  (`src/objetos_calle.js`), monumentos y cruces (`src/monumentos.js`), nombres de miradores (`data/labels.json`),
  desafío del mirador (`src/mirador.js`).

## Lo que faltaba o se veía pobre (láminas `laminas/antes_despues_*.jpg`)
Ojo: mis primeras capturas se tomaron antes de que terminaran de armarse las casas y mostraban la ciudad mucho más vacía.
La tabla es con todo cargado.

| distancia | qué pasaba |
|---|---|
| 500 m | Bien. Miradores del mapa sin nada (ni baranda ni banca). |
| 2 km | Manzanas peladas de color arena entre los árboles y las torres. |
| 8 km | La ciudad es una mancha pálida pareja. |
| 20 km | Cordillera rosada y lisa; no hay capa de esmog. |

No se toca: la calle a pie, las obras a mano de los cerros, antenas y monumentos ya puestos.
