# Calles y veredas: cómo se rehacen los datos

Entradas que no están en el repo:

| Qué | De dónde | Licencia |
|---|---|---|
| `chile-latest.osm.pbf` | Geofabrik | ODbL |
| Manzanas del Censo (parquet con `comuna`, `area_c`, `wkt`) | cartografía censal del INE | pública |
| `teselas/indice.json` | las teselas de ciudad, si ya están | — |

Python con `numpy` y `duckdb` (con su extensión `spatial`). Todo desde una carpeta de trabajo fuera del repo.

```sh
# 1. vías y paraderos de OSM
python -I extraer.py chile.osm.pbf osm 1 && python -I extraer.py chile.osm.pbf osm 2 && python -I extraer.py chile.osm.pbf osm 3
python -I paraderos_osm.py chile.osm.pbf osm/paraderos.parquet
# 2. anchos (parte siempre de los datos de 0d9b555 y del relieve de da865aa, que lee con git show)
python -I generar.py <repo> osm/vias.parquet salida
python -I pintura.py salida/data salida/viejo.json osm/vias.parquet salida/data/pistas.json
git -C <repo> show 0d9b555:data/infra.json > infra_antes.json
python -I puentes.py infra_antes.json salida/data salida/data/infra.json
#    copiar salida/data/{lines,streets_ter,streets_res}.bin, pistas.json e infra.json a <repo>/data
# 2b. solo cambiar anchos (28-12-2026): conserva cada línea de hoy, porque aguas, pistas, superficie y rasante van por índice
python -I -B ancho_foto.py <repo> osm/vias.parquet salida/data nuevos      # copiar nuevos/*.bin a <repo>/data
node tools/calles/cruces.mjs <repo> cruces_osm.json data/cruces.bin && node tools/build_terraplenes.mjs hi lo
# 2c. calles de hormigón (surface=concrete): un bit por línea; rehacer si cambia la cantidad o el orden de las líneas
python -B tools/calles/hormigon.py <repo> osm/vias.parquet data/hormigon.bin
# 2d. calles interiores, estacionamientos, ciclovías y senderos: solo se pintan, no entran al índice de calles
python -B tools/calles/interiores.py osm/vias.parquet data/interiores.bin
# 2e. portones de pasaje (barrier=gate de OSM); rehacer si cambian las calles, las veredas o el lugar de las casas
node tools/huella/dorada.mjs . h.json --procesos 2 --datos casas && python -B tools/calles/portones.py chile.osm.pbf data/portones.bin casas
# entradas de calles interiores: el volcado de la huella se hace sin data/entradas.bin; barreras.parquet = nodos barrier=* de OSM (id, lat, lon, b)
python -B tools/calles/entradas.py casas barreras.parquet data/entradas.bin
# barreras de brazo, portones de calles interiores y pasos de senderos: con otro volcado de la huella, ya con el entradas.bin recién hecho
python -B tools/calles/barreras.py chile.osm.pbf casas data/barreras.bin data/portones_int.bin tools/calles/barreras_vistas.json
python -B tools/calles/pasos.py casas data/entradas.bin data/barreras.bin data/portones_int.bin entradas_nuevo.bin   # y copiarlo a data/entradas.bin
# guardavías y barreras de hormigón de autopistas y enlaces: ver la cabecera de tools/calles/defensas.py
# 3. veredas, por comunas
MANZANAS=manzanas.parquet VIAS=osm/vias.parquet TESELAS=<repo>/data/teselas/indice.json \
  python -I generar_veredas.py <repo> veredas MAIPU "LA CISTERNA"
#    copiar veredas/ a <repo>/data/veredas
```

`data/infra.json` cambia también por otros trabajos: antes de reemplazarlo, comparar con el del repo.

Toda la región (28-12-2026): `generar_veredas.py` por grupos de comunas en paralelo y `funde_veredas.py <salida> <carpeta> <carpeta>...` para unirlos sin repetir bordes. 119 zonas, 26 MB; el juego suelta las lejanas.

Anchos (28-12-2026): las calles de barrio y colectoras de hasta dos pistas llevan el ancho entre soleras medido en 334 lugares con foto de 360° de Mapillary (6,5 y 7,0 m de mediana). El ancho de cada calle por separado no es dato, salvo donde OSM trae `width`.

Pavimento (28-12-2026): qué calle es de hormigón es dato de OpenStreetMap. En 31 fotos leídas sin saber la etiqueta coincidió en 22; la proporción (cerca de un tercio) es más firme que cada calle. Las juntas, cada 4 m y entre pistas, son supuestas.

Calles interiores (28-12-2026): 74.274 líneas, 5.700 km. El trazado y la clase son de OpenStreetMap; el ancho es supuesto donde OSM no lo trae, que es casi siempre. No se pinta donde el eje pasa a menos de 1 m de una casa del juego: si cambian las casas, rehacer. `?interiores=0` los apaga.

Portones de pasaje (28-12-2026): 14.546. El lugar es de OpenStreetMap, corrido hasta 9 m para librar la esquina. Que esté cerrado (6 de cada 10, como en 28 fotos), el color y el ancho de cada hoja no son dato. En calles donde circulan los autos del juego van siempre abiertos.
