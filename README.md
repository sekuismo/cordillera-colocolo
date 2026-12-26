# Cordillera

Un juego de exploración en el navegador: eres un **gato colocolo** (*Leopardus colocola*), un **puma** (*Puma concolor*) o un **cóndor andino** (*Vultur gryphus*) y recorres, a escala real y en 3D, la cordillera de Santiago y el Cajón del Maipo, desde la ciudad hasta pasado el límite con Argentina.

**Jugar:** https://sekuismo.github.io/cordillera-colocolo/

Desarrollado por **Esteban Muñoz**.

- Relieve real (DEM de 30 m) de un área de 111 × 139 km: Santiago, Sierra de Ramón, Farellones y El Plomo, todo el Cajón del Maipo, los volcanes San José, Tupungato y Maipo, y unos 20 km de Mendoza.
- Imagen satelital Sentinel-2 como color base, con suelo y rocas procedurales de cerca.
- Vegetación según la cobertura de suelo real (ESA WorldCover + polígonos OSM): espinal, bosque esclerófilo, quiscos en solana, ciprés de la cordillera, neneo, llareta y vegas; y lo plantado: álamos en hilera, viñas, frutales, eucaliptos y árboles urbanos, con follaje caduco que cambia por estación. Glaciares, cultivos y ciudad pintados desde la misma capa.
- 2.500 nombres (cumbres, localidades, ríos, glaciares, refugios…) que se prenden y apagan por capa.
- 48 fichas explicativas que aparecen al llegar a cada lugar, más los pisos de vegetación por altitud.
- Estaciones del año: la línea de nieve sube y baja, entran frentes con su isoterma cero (nieva arriba, llueve abajo), el valle reverdece en invierno y el sol pasa más bajo.
- Sombras arrojadas por los cerros según la hora y la época.
- Calles reales de Santiago y los pueblos (110 mil vías de OSM, incluidos pasajes); las casas se ordenan paralelas a su calle y los árboles urbanos van en la vereda.
- Santiago reconocible desde los cerros: skyline por barrio e hitos a escala real (Gran Torre Costanera, Torre Entel, La Moneda, Estadio Nacional, Templo Bahá’í, Virgen del San Cristóbal…).
- Tres animales con habilidades distintas: el colocolo salta dos veces y usa el olfato para marcar el próximo lugar por descubrir; el puma salta más lejos, corre más rápido y embiste; el cóndor vuela, planea con el viento de ladera y sube en una térmica.
- Música de raíz andina generada por código (quena, zampoña, charango y bombo sintetizados) que llega por piezas, con silencios largos entre una y otra: cada pieza sortea modo (pentatónica menor, mayor o bimodal), tono, tempo, instrumentos y volumen. De vez en cuando entra en su lugar una de dos piezas grabadas propias, *Camino al Plomo* (cerro) y *Neón en la Alameda* (ciudad), que se descargan solo cuando van a sonar. Efectos y ambiente procedurales: viento, río, lluvia, pasos y aleteos, sin archivos.
- Animales a tamaño real y con física: caen, saltan en las lomas, resbalan en las laderas muy empinadas y ruedan tras una mala caída.
- **La montaña cuesta.** Subir gasta el aguante, en altura el aire rinde menos, las laderas muy empinadas hacen resbalar y una caída grande es fatal (se vuelve al último lugar seguro). Turbo e Híper solo corren por caminos: el cerro se sube a pata. Hay un modo paseo que apaga todo esto.
- **Exploración.** El mapa parte tapado y se abre con lo que se recorre; llegar a una cumbre la anota en el libro de cumbres, cuenta el desnivel subido, dice qué cerros se ven de verdad desde ahí y destapa el mapa alrededor. Hay secretos (lugares reales que no figuran en ninguna lista hasta que se llega) y solo se puede viajar por el mapa a lo que ya se conoce.
- **Pueblos como son.** Nombres reales de las calles sobre la calle misma, carteles con el nombre real de cada local y servicio en su edificio, casas distintas entre sí (alto, techo, vanos, protecciones, color), rejas y panderetas en los antejardines, postes con tendido, defensas camineras donde el camino da al barranco, y los edificios relevados uno por uno toman su color y sus pisos reales. San José de Maipo está relevado edificio por edificio (209, mirando la calle): su plaza con la pileta, la iglesia parroquial con su torre, y cada fachada del centro con su color y su cartel. Los puentes del Cajón llevan su baranda real y los distintos (el arco del río Colorado, el reticulado de El Ingenio, el mecano de San Alfonso) están modelados como son.
- **Imagen de alta resolución** por streaming (Esri World Imagery, ~0,5 m por píxel) sobre la Sentinel-2 del repo; los techos de las casas toman su color de la foto. El río lleva su lecho de piedras, sus bolones y su agua turbia.
- **Cumbres verificadas.** Las ~45 cumbres que todo andinista de Santiago conoce tienen su altitud de Andeshandbook/IGM, la etiqueta puesta en la cima real del relieve (antes el Marmolejo, el Maipo o el San José quedaban en una ladera) y un dato propio en su ficha (`src/cumbres.js`). Se agrupan en colecciones con sello: Sierra de Ramón, Primeros cuatromiles, Grupo Plomo, El Morado y Lo Valdés, Murallas del Yeso, Volcanes y Seismiles.
- **Desafío del mirador.** Al hacer cumbre el juego esconde los nombres y pregunta dónde está cada cerro que se ve desde ahí; se apunta con la mira y se marca con `F`. Puntúa por el error en grados y después muestra dónde estaba. Se puede repetir en cualquier cumbre ya subida.
- **Senderos reales.** 193 senderos con nombre de OSM (543 km), medidos sobre el relieve: al pisar uno aparece su ficha con largo, subida y cotas, y al recorrerlo casi entero queda en la bitácora.
- Piruetas: en el aire, con Truco, mortales y giros que dan puntos y un impulso si se aterriza derecho; chocar a la carrera contra una casa o un árbol bota al animal.
- Funciona en escritorio, en móvil (joystick táctil) y con control de consola; la calidad se adapta sola al equipo.

## Controles

| Escritorio | Acción |
| --- | --- |
| `W A S D` / flechas | Moverse |
| Arrastrar | Mirar alrededor |
| Rueda, `V` | Acercar o alejar la cámara, primera persona |
| `1`–`5`, `Shift` | Marchas: Paseo, Trote, Carrera, Turbo, Híper |
| `Espacio`, `E` | Saltar (mantener = más alto; con el cóndor, despegar y subir), avance automático |
| `C` | Bajar en picada (cóndor) |
| `F` | Desafío del mirador (en una cumbre ya subida) y marcar la respuesta |
| `Q`, `T` | Habilidad especial, cambiar de animal |
| `M`, `N` | Mapa (viaje rápido), mostrar/ocultar nombres |
| `P`, `K` | Modo foto (oculta la interfaz), silenciar |

En móvil: joystick en el lado izquierdo, arrastrar en el derecho para mirar, pellizcar para alejar.

Con control (mapeo estándar): stick izquierdo para moverse y derecho para mirar, `A` salta o aletea, `B`/`LT` baja, `X` habilidad, `Y` mapa, `LB`/`RB` marchas, `RT` acelera, cruceta arriba/abajo acerca la cámara, `Select` cambia de animal y `Start` abre la ayuda.

## Cómo está hecho

Es solo frontend estático, sin build: módulos ES + [three.js](https://threejs.org) incluido en `vendor/`. Todos los datos van dentro del repo en `data/` (≈19 MB; un jugador baja unos 15 MB en calidad alta o 6 MB en móvil).

| Pieza | Enfoque |
| --- | --- |
| Terreno | CDLOD: quadtree por distancia + una sola grilla instanciada (2 draw calls). La altura se calcula en el vertex shader desde el DEM en textura; el *morph* entre niveles evita grietas y saltos. |
| Compresión del DEM | 16 bits cuantizados a 0,5 m → predictor planar → zigzag → gzip. 13,3 M de muestras en 7,6 MB (4,6 bits/muestra). Se decodifica en un Web Worker con `DecompressionStream`. |
| Precisión | Render relativo a la cámara y profundidad logarítmica por vértice: un gato de 1 m y un horizonte a 300 km en la misma escena, sin z-fighting. |
| Detalle bajo 34 m | Ruido fBm periódico compartido entre CPU y GPU: desplaza la malla cerca de la cámara y la física del gato usa exactamente la misma función. |
| Ríos, caminos, frontera | Vectores OSM rasterizados en GPU a 4 texturas en cascada centradas en la cámara (0,25 m/px cerca, 8 m/px a media distancia, 32 m/px lejos). Las rutas pavimentadas llevan berma, eje amarillo y líneas de borde. |
| Plataforma de caminos y cauce de ríos | El DEM de 34 m no tiene ni la calzada ni el cauce: a lo largo de cada camino y río de OSM se talla una plataforma plana (cota del DEM suavizada a lo largo del trazado) con taludes de corte y relleno, y un cauce de agua plana que solo baja aguas abajo. Es una función pura (`src/carve.js`) que evalúan igual la física del gato y un worker que arma la ventana de 1 km que lee el vertex shader. |
| Detalle real por zonas | El core se parte en zonas de 4 km (`data/zones/`) y solo se bajan las que rodean al jugador: imagen Sentinel-2 a 8 m/px (un anillo de 4×4 zonas en una textura con repetición, sin mover nada al avanzar), cada árbol detectado en la altura de dosel de Meta con su altura real y cada huella de edificio de Overture como rectángulo orientado con sus pisos (OSM) o un estimado. |
| Puentes, alta tensión, tuberías, andariveles | Trazados reales de OSM (`data/infra.json`); la geometría 3D se arma en el navegador por celdas de 4 km cerca de la cámara (`src/infra.js`). Los puentes se pueden cruzar caminando. |
| Nombres | Etiquetas HTML priorizadas por aislamiento topográfico de la cumbre y distancia, con oclusión por el relieve. |
| Sombras del relieve | Barrido O(N) sobre el DEM en CPU (altura de sombra por línea paralela al sol), repartido en varios cuadros y subido como textura de 1 canal. |
| Vegetación | Raster de clases de 1 byte por texel (1,5 MB) compartido por CPU y GPU: la CPU decide qué especie instanciar en cada punto y el shader pinta cultivos, dosel y hielo. |
| Estaciones | Un solo parámetro (fracción del año) mueve la declinación solar, la línea de nieve, el verdor y la probabilidad de frentes. |
| Animales | `src/animals.js` define cifras y textos; `src/cat.js` arma colocolo y puma del mismo esqueleto y `src/condor.js` el cóndor. El vuelo es una velocidad vertical que busca su equilibrio entre planeo, aleteo, pérdida por falta de velocidad y viento de ladera. |
| Física | Sin motor de física: el animal es un punto que cae con gravedad y choca contra la función de altura (`src/player.js`). De ahí salen los saltos en las lomas, el resbalón en laderas, las caídas, el aguante y las piruetas. |
| Imagen por streaming | `src/sat.js`: tres niveles (zoom 18, 16 y 15) centrados en la cámara, cada uno un anillo de 8×8 teselas en una capa de una textura de arreglo. De la foto se usa el detalle (foto dividida por su promedio de ~32 m) aplicado sobre el color de la imagen propia, para que no se vea lavada ni cambie con la fecha de captura. La clave va en `src/config.js`, restringida por dominio. Nada se guarda. |
| Calles, carteles y pueblos | `tools/build_street_names.mjs` y `tools/build_pois.mjs` sacan del extracto de OSM los nombres de las calles y de los locales, por zona de 4 km (`data/zones/names/`, `data/zones/pois/`). `src/streetnames.js` pone los letreros, `src/signs.js` pinta los carteles en un lienzo y los instancia sobre la fachada que da a la calle, `src/roadside.js` arma defensas y postes, y `src/pueblos.js` guarda los edificios relevados a mano. |
| Progreso | `src/progreso.js`: niebla de exploración (una celda cada 500 m), libro de cumbres y secretos (`src/secretos.js`), guardados en el navegador. |
| Sonido | `src/audio.js`: Web Audio. Música generativa en La menor pentatónica con instrumentos sintetizados (Karplus-Strong para el charango) y capas que entran según lo que hace el animal. Dos piezas grabadas en `data/musica/` comparten turno con las generadas. |
| Color | Tone mapping AgX más un ajuste propio de saturación y contraste (`CustomToneMapping` en `src/main.js`): ACES teñía de morado el cielo y saturaba los cerros. |
| Resolución adaptativa | Con `EXT_disjoint_timer_query_webgl2` se mide el tiempo real de GPU por cuadro y se ajustan la resolución interna y la densidad de la malla del relieve para caber en 12,5 ms; sin esa extensión, se estima por fps detectando si el navegador limita los cuadros. |

`src/heightfield.js` (CPU) y `HEIGHT_GLSL` en `src/shaders.js` (GPU) son la misma función escrita dos veces: si se cambia una, hay que cambiar la otra.

## Correr en local

```bash
python tools/serve.py 8123
```

y abrir http://localhost:8123. Parámetro opcional `?q=hi` o `?q=lo` para forzar la calidad.

## Medir rendimiento

`tools/bench.js` se pega en la consola del navegador con el juego cargado: dibuja a 1280×720 fijo en cinco lugares y espera a la GPU en cada cuadro, así que mide el costo real aunque la pestaña esté en segundo plano (donde el navegador frena `requestAnimationFrame` y los fps no dicen nada). Separa terreno y vegetación, y vértices de píxeles. Para comparar dos versiones hay que intercalarlas en la misma sesión: entre corridas el equipo cambia de carga y los números absolutos se mueven fácil un 40 %.

## Regenerar los datos

```bash
cd tools && npm install
node download.mjs          # ~250 MB a /raw (ignorado por git)
node build_dem.mjs && node build_albedo.mjs && node build_osm.mjs && node build_landcover.mjs && node build_manifest.mjs
node check_lugares.mjs     # valida las coordenadas de las fichas contra OSM

# Calles menores: salen de un extracto PBF, porque Overpass no entrega una ciudad completa.
# Bajar https://download.geofabrik.de/south-america/chile-latest.osm.pbf a raw/pbf/chile.osm.pbf y luego:
node extract_streets.mjs && node build_streets.mjs
node extract_infra.mjs && node build_infra.mjs   # puentes, torres, tuberías, andariveles y etiquetas de rutas
node build_aguas.mjs canales_osm.json           # cauce del Mapocho central y canal San Carlos (consulta en el encabezado)
node build_street_names.mjs && node build_pois.mjs  # nombres de calles y de locales por zona (del mismo PBF)
node build_senderos.mjs                             # senderos con nombre, medidos sobre el DEM → data/senderos.json
node build_pueblos.mjs                              # edificios relevados a mano (tools/relevamientos/*.txt) → src/pueblos_data.js
node download.mjs sat14 && python extract_buildings.py && python build_buildings.py && python build_trees.py
node build_zones.mjs                                # imagen, árboles y edificios por zona → data/zones/
node build_manifest.mjs

# Centro de Santiago a nivel de calle (piloto, 1,5 km²) → data/urban/centro.json, que dibuja src/urban.js
node centro_osm.mjs && python centro_datos.py && python centro_alturas.py && python build_centro.py   # pip install duckdb numpy pillow requests
```

El área y las resoluciones se definen en `tools/config.mjs`.

## Datos y licencias

- **Relieve:** Copernicus DEM GLO-30 © DLR e.V. 2010-2014 y © Airbus Defence and Space GmbH 2014-2018, provisto bajo COPERNICUS por la Unión Europea y la ESA. Horizonte lejano: Terrain Tiles (Mapzen/AWS Open Data).
- **Imagen:** [Sentinel-2 cloudless 2016](https://s2maps.eu) por EOX IT Services GmbH (contiene datos Copernicus Sentinel modificados 2016), CC BY 4.0.
- **Música grabada:** *Camino al Plomo* y *Neón en la Alameda*, composiciones originales para este juego, © 2026 sekuismo, hechas con asistencia de IA (Claude, de Anthropic): notas, arreglo e interpretación programados, y producidas en FL Studio 2026 (Image-Line) con instrumentos y efectos de fábrica (FLEX, Sakura, Harmor, DirectWave, FPC, Fruity Convolver y Parametric EQ 2). No están bajo la licencia del código (ver `data/musica/LICENCIA.md`).
- **Cobertura de suelo:** © ESA WorldCover project 2021 / contiene datos Copernicus Sentinel modificados (2021) procesados por el consorcio ESA WorldCover, CC BY 4.0.
- **Nombres, caminos, ríos, límite y especie de los árboles que la tienen:** © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL.
- **Letreros de calle, señales de tránsito, paraderos y accesos de Metro:** © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL. Los paraderos (código, nombre y recorridos) llegaron a OpenStreetMap desde la Coordinación de Transportes de Santiago, hoy Red Metropolitana de Movilidad ([red.cl](https://www.red.cl/) y transantiago.cl), según sus etiquetas `source` y `attribution`. Numeración de las placas: OpenAddresses, vía [Overture Maps Foundation](https://overturemaps.org), CC BY 4.0, resumida por cuadra.
- **Árboles:** [High Resolution Canopy Height Maps](https://sustainability.atmeta.com/blog/2024/04/22/using-artificial-intelligence-to-map-the-earths-forests/) © World Resources Institute y Meta, CC BY 4.0 (cada árbol es una copa detectada en la altura de dosel de ~1 m).
- **San José de Maipo, fachadas, letreros y plaza:** leídos en fotos de [Mapillary](https://www.mapillary.com) © ariellopez, CC BY-SA 4.0, y de Wikimedia Commons: Marco Antonio Correa Flor, Furanshitsuko y Anna-Kim Pagé Cornforth (CC BY-SA 3.0), y José Joaquín Cortes (CC BY-SA 4.0). No se incluye ninguna foto.
- **Veredas, soleras y franjas:** deducidas de © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL (vías, veredas dibujadas y paraderos) y de las manzanas de la cartografía del Censo 2024 (INE, [CC BY-SA 4.0](https://www.ine.gob.cl/terminos-de-uso-y-licencia-de-datos-abiertos)), modificados (`data/veredas/`, que se rehace con `tools/calles/`). Los anchos son en parte supuestos.
- **Rejas y panderetas vistas en foto (`src/cierros_vistos.js`):** tipo de cierro leído en fotos de [Mapillary](https://www.mapillary.com) (CC BY-SA 4.0), que no se incluyen; el resto se deduce por cuadra.
- **Edificios:** [Overture Maps Foundation](https://overturemaps.org), ODbL; fusiona OpenStreetMap, Microsoft ML Buildings y Google Open Buildings.
- **Materiales de casas y departamentos:** INE, Censo de Población y Vivienda 2024, agregado en celdas de 128 m (`data/materiales.bin`); es una mezcla por zona, no un dato de cada casa. Datos del INE bajo [CC BY-SA 4.0](https://www.ine.gob.cl/terminos-de-uso-y-licencia-de-datos-abiertos), modificados; el archivo usa además huellas de OpenStreetMap y Overture (ODbL).
- **Centro de Santiago (La Moneda, Club de la Unión, Bolsa de Comercio, Ahumada y Plaza de Armas):** modelos propios con formas y colores leídos en fotos de [Mapillary](https://www.mapillary.com) de ariellopez, kaart_1, kaart_3 y kaart_360 ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)) y de [Wikimedia Commons](https://commons.wikimedia.org): Rodrigo Fernández y Carlos Figueroa (CC BY-SA 4.0) y Marca Chile ([CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)). Sin textos ni logotipos de marcas en las fachadas.
- **Color de muro:** en 107 edificios, el tono leído en fotos de [Mapillary](https://www.mapillary.com), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es), de ariellopez, kaart_1, kaart_3, kaart_360, kaartcam, uribarri; cada foto, con su autor y su enlace, está en `tools/relevamientos/muros_observados.csv`. Las casas sin foto llevan un tono neutro inventado: blanco, crema, ocre claro, café claro, gris o piedra.
- **Alturas estimadas del centro:** [Google Open Buildings 2.5D Temporal](https://sites.research.google/gr/open-buildings/temporal/) (2023), CC BY 4.0, calibradas con los edificios que tienen altura o pisos en OpenStreetMap.
- **Imagen de alta resolución (streaming):** Esri World Imagery, vía ArcGIS Location Platform. Fuente: Esri, Vantor, Earthstar Geographics y la comunidad de usuarios GIS. No se almacena ni se redistribuye.
- **Mezcla de especies silvestres (deducida por zona):** registros CC0 y CC BY 4.0 de [GBIF.org](https://www.gbif.org), consultados el 25-12-2026, de estos conjuntos de datos: Levantamiento florístico en área del Proyecto GEF Corredores Biológicos de Montaña, Zona Central de Chile ([10.15468/ezyu58](https://doi.org/10.15468/ezyu58)); iNaturalist Research-grade Observations ([10.15468/ab3s5x](https://doi.org/10.15468/ab3s5x)); Pl@ntNet automatically identified occurrences ([10.15468/mma2ec](https://doi.org/10.15468/mma2ec)); Pl@ntNet observations ([10.15468/gtebaa](https://doi.org/10.15468/gtebaa)); Tropicos MO Specimen Data ([10.15468/hja69f](https://doi.org/10.15468/hja69f)); Edinburgh (E) Herbarium Specimens ([10.15468/ypoair](https://doi.org/10.15468/ypoair)); Arizona State University Vascular Plant Herbarium ([10.15468/a2o8vy](https://doi.org/10.15468/a2o8vy)); SPF - Herbário da Universidade de São Paulo ([10.15468/hnlkxx](https://doi.org/10.15468/hnlkxx)); SPF herbarium - Universidade de são Paulo - Herbário Virtual REFLORA ([10.15468/nt6dng](https://doi.org/10.15468/nt6dng)); Eventos de monitoreo de flora altoandina en sitio GLORIA- Andes (CH – MEA), ubicado en el Parque Nacional Río Clarillo, Chile ([10.15468/ez29jp](https://doi.org/10.15468/ez29jp)); The vascular plants collection (P) at the Herbarium of the Muséum national d'Histoire Naturelle (MNHN - Paris) ([10.15468/nc6rxy](https://doi.org/10.15468/nc6rxy)); Plantas Vasculares de Chile – Herbario VALPL - Universidad de Playa Ancha ([10.15468/88k2x6](https://doi.org/10.15468/88k2x6)); Tropicos Specimens Non-MO ([10.15468/rxbp4w](https://doi.org/10.15468/rxbp4w)); Herbarium Senckenbergianum (FR) ([10.15468/ucmdjy](https://doi.org/10.15468/ucmdjy)); NMNH Extant Specimen Records (USNM, US) ([10.15468/hnhrg3](https://doi.org/10.15468/hnhrg3)); Herbarium Horti Botanici Pisani (PI), Sistema Museale di Ateneo, Università di Pisa ([10.15468/soyil7](https://doi.org/10.15468/soyil7)); Instituto de Botánica Darwinion ([10.15468/vtfbe3](https://doi.org/10.15468/vtfbe3)); The New York Botanical Garden Herbarium (NY) ([10.15468/6e8nje](https://doi.org/10.15468/6e8nje)); Naturalis Biodiversity Center (NL) - Botany ([10.15468/ib5ypt](https://doi.org/10.15468/ib5ypt)); Miami University Turrell Herbarium - Vascular Plants ([10.15468/vzkvuf](https://doi.org/10.15468/vzkvuf)); Herbario Federico Johow (UMCE) ([10.15468/79mn3s](https://doi.org/10.15468/79mn3s)); Royal Botanic Gardens, Kew - Herbarium Specimens ([10.15468/ly60bx](https://doi.org/10.15468/ly60bx)); JOIw - Xiloteca Joinvillea ([10.15468/dgbx1n](https://doi.org/10.15468/dgbx1n)); Plantas vasculares y no vasculares. Herbario JBN del Jardín Botánico Nacional, Viña del Mar, Chile ([10.15468/uzzfxz](https://doi.org/10.15468/uzzfxz)); Allan Herbarium (CHR) ([10.15468/x5ucvh](https://doi.org/10.15468/x5ucvh)); Herbarium Berolinense, Berlin (B) ([10.15468/dlwwhz](https://doi.org/10.15468/dlwwhz)).
- **Plazas y parques de Las Condes:** [Municipalidad de Las Condes](https://datos.lascondes.cl), capa de áreas verdes, CC BY 4.0. Con `tools/build_plazas.py` se agregan los árboles que muestra la altura de dosel y sus nombres, y se sacan las huellas de casa sin respaldo en otra fuente.
- **Metro (viaductos de las líneas 4 y 5), antenas del San Cristóbal y Teleférico de Santiago:** © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL (`data/paisaje.json`, que se rehace con `tools/build_paisaje.py` y `tools/pilas_paisaje.mjs`). Del mapa salen el trazado y la altura de las antenas; la altura del viaducto, las pilas, los andenes, las torres y los cables son supuestos; las formas y colores se miraron en fotos libres de Wikimedia Commons, que no se incluyen.
- **Cuadras de calle Comercio, San José de Maipo, entre ellas la del ex Sanatorio (`data/cuadras/`):** modelos y texturas propios, hechos en Blender con medidas y colores leídos en fotos de ariellopez en [Mapillary](https://www.mapillary.com), 2025 ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)). Los avisos de marcas van genéricos. Se carga con GLTFLoader, de three.js 0.170 (MIT).
- **Costados de la Plaza de Armas de San José de Maipo (`data/cuadras/plaza_*.glb`):** modelos y texturas propios, hechos en Blender con medidas y colores leídos en fotos libres, que no se incluyen: ariellopez en [Mapillary](https://www.mapillary.com), 2025 ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)); Awo en [Panoramax](https://panoramax.mapcomplete.org) ([foto 1](https://panoramax.mapcomplete.org/permanent/c9/a2/d8/ca/f997-455c-b77c-aac13935ad6e.jpg), [foto 2](https://panoramax.mapcomplete.org/permanent/42/1c/03/eb/ff9c-426d-8ca7-10d263386391.jpg)), 2020 ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)); [Escuela Mixta Superior](https://commons.wikimedia.org/wiki/File:Escuela_Mixta_Superior_-_San_Jose_de_Maipo.jpg), Gonzalo Orellana Hidalgo, 2014 ([CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/)); [WP 000126](https://commons.wikimedia.org/wiki/File:WP_000126.jpg) y [WP 000128](https://commons.wikimedia.org/wiki/File:WP_000128.jpg), Furanshitsuko, 2012, [Iglesia de San José de Maipo 003](https://commons.wikimedia.org/wiki/File:Iglesia_de_San_José_de_Maipo_003.jpg), Marco Antonio Correa Flores, 2013, y [Vista frontal](https://commons.wikimedia.org/wiki/File:Vista_frontal_Iglesia_de_San_José_de_Maipo.JPG), Angel Labra Castillo, 2013 ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)).
- **Interior de la Plaza de Armas de San José de Maipo (`src/plaza_armas.js`):** plano, senderos, prados y sitio de cada árbol, © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright), ODbL. Formas y colores mirados en fotos libres, que no se incluyen: las de los costados y, en Wikimedia Commons, [Plaza de San José de Maipo](https://commons.wikimedia.org/wiki/File:Plaza_de_San_José_de_Maipo.jpg), Andyjavi, 2012, e [Iglesia vista desde la plaza](https://commons.wikimedia.org/wiki/File:Iglesia_de_San_José_de_Maipo_vista_desde_la_plaza.JPG), Angel Labra Castillo, 2013 ([CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/)), y seis de José Joaquín Cortes, 2009 ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)).
- **Cuadra de calle Purísima, Bellavista (`data/cuadras/bellavista*.glb`):** modelo y texturas propios, hechos en Blender con medidas y colores leídos en fotos de ariellopez en [Mapillary](https://www.mapillary.com), marzo de 2026 ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), que no se incluyen. Los avisos de marcas van como paños de color y los murales como manchas.
- **Cuadra de José Manuel Balmaceda, Puente Alto (`data/cuadras/puente_alto*.glb`):** modelo y texturas propios, hechos en Blender con medidas y colores leídos en fotos de ariellopez en [Mapillary](https://www.mapillary.com), 2025 ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), que no se incluyen.
- **Frente sur de calle Bellavista, entre Constitución y Pío Nono (`data/cuadras/bellavista_sur*.glb`):** modelo y texturas propios, hechos en Blender con medidas y colores leídos en fotos de kaart_360 en [Mapillary](https://www.mapillary.com), noviembre de 2024 ([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)), que no se incluyen, y con huellas de © colaboradores de [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL). Sin logotipos ni afiches.
- **Voces de los personajes:** sintéticas, hechas con [Chatterbox Multilingual](https://github.com/resemble-ai/chatterbox) (Resemble AI, MIT) usando como referencia grabaciones de *Crowdsourced high-quality Chilean Spanish speech data set* ([OpenSLR 71](https://openslr.org/71/)), © Google, Inc., [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es). Los audios de `data/voces/` tienen esa misma licencia, no la del código (ver `data/voces/LICENCIA.md`).
- **Código:** MIT (ver `LICENSE`); no cubre los audios de `data/voces/`.

Los textos de las fichas son divulgativos; el límite internacional dibujado es referencial. Viñas, frutales, parques, plantaciones y glaciares salen de sus polígonos OSM; en el campo abierto restante, WorldCover indica que hay cultivo pero no cuál, así que el color de cada parcela es sorteado.
