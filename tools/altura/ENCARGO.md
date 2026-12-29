Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie y también se mira desde los cerros. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

Partida: ya estás en la rama que te tocó (abajo dice cuál); trabaja solo ahí, commits chicos y push seguido. Antes de diseñar, haz el inventario de lo que el juego YA dibuja sobre tu tema y anótalo en `INVENTARIO.md` de tu carpeta: no repitas ni tapes nada de eso.

TU TAREA: lo que se ve en los edificios de departamentos y en los techos, de cerca y desde los cerros. Las fachadas ya están (`src/fachadas_tipos.js`, `src/conjuntos.js`, `src/city.js`, `src/urban.js`, `src/equipamiento.js`), pero se ven deshabitadas y los techos, pelados. Rama `claude/nube-altura`.

QUÉ FALTA (en este orden)
1. Techos de edificios de 3 pisos o más, que es lo que más se ve desde el San Cristóbal, el Santa Lucía y los pasos sobre nivel: sala de máquinas del ascensor, estanque de agua, ductos y extractores, equipos de clima, antenas de celular en azoteas (pocas y solo en edificios altos), baranda o antepecho, quinchos y piscina en torres nuevas, paneles solares, tendederos en blocks viejos, balizas rojas de noche en las torres más altas. En galpones y malls: equipos de clima, lucarnas y extractores eólicos.
2. Balcones y ventanas de blocks y torres: mallas de seguridad, ropa tendida, bicicletas, plantas, cierres de vidrio o aluminio puestos por el dueño, toldos, cortinas de distinto color, equipos de aire acondicionado colgados, antenas de plato, carteles de «SE VENDE» o «SE ARRIENDA», banderas (pocas; muchas solo en septiembre). De noche, ventanas encendidas dispares si no están ya.
3. Blocks de vivienda social de 3 y 4 pisos: ampliaciones y cierros del primer piso, escaleras exteriores, rejas en los pasillos, medidores, murales y pintura distinta por paño, estanques.
4. Primeros pisos de edificios: marquesina de acceso, conserjería iluminada, número grande, jardinera, portón de estacionamiento subterráneo.

DE DÓNDE SALE: la posición sale de la geometría que de verdad se dibuja (la misma planta, altura, fachada y ritmo de ventanas y balcones que usa el juego), nunca flotando ni atravesado. Si un tipo de edificio no expone dónde están sus balcones, agrega la función que lo diga sin cambiar lo que dibuja. Qué lleva cada edificio cambia con la época, los pisos y la comuna; con moderación.
De lejos (más de 250 m) los techos tienen que seguir viéndose con una versión simple: hasta 1,5 km en calidad alta y 600 m en liviana. Los balcones, solo hasta 120 m en alta y 60 m en liviana.

Interruptor `?altura=0`; módulo `src/altura_viva.js` (y los que necesites con el mismo comienzo); idealmente sin datos nuevos (si hacen falta, `data/altura/`, hasta 300 KB); herramientas en `tools/altura/`. Láminas en 18 lugares: seis desde cerros o altura (San Cristóbal, Santa Lucía, Renca, Cerro Blanco, un paso sobre nivel, Calán) y doce a la altura de los ojos en comunas y tipos distintos (blocks de La Pintana, Puente Alto y Pudahuel; torres de Santiago Centro, Estación Central, San Miguel, Ñuñoa y La Florida; edificios de Providencia, Las Condes y Vitacura; remodelaciones viejas).

OJO: `claude/nube-calle` (detalles chicos de casas y vereda, `src/calle_viva*.js`) y `claude/nube-hitos` (38 edificios emblemáticos, `src/hitos*.js`) ya terminaron y van a entrar pronto a `main`. Mira qué ponen (`git show origin/claude/nube-calle:tools/calle/INFORME.md`, `git show origin/claude/nube-hitos:tools/hitos/INFORME.md`) y no lo repitas. Al mismo tiempo que tú trabajan otras sesiones en `nube-bordes` (barandas y bandejones), `nube-altura` (techos y balcones) y `nube-barrio` (locales): no te metas en lo de ellas.


REGLAS
- Trabajo aditivo: no rehagas ni muevas lo aprobado. Un interruptor en la dirección (abajo dice cuál) deja todo como antes. Lejos de lo nuevo, el juego queda igual.
- Es peor algo inventado que algo que falta: posiciones, contornos y nombres son de OpenStreetMap; lo demás es supuesto y se dice en el informe. Sin logos ni marcas.
- Lo mismo da siempre el mismo resultado (semilla fija por lugar).
- Nada sobre calzada, vereda, vía, cancha, monumento, estacionamiento, edificio de `equipamiento.js`, feria ni dentro de una casa, salvo lo que se reemplaza y se declara. Lo revisa un programa en TODOS los lugares.
- RENDIMIENTO, tan importante como el parecido (tiene que andar bien en un notebook con gráfica Intel): a lo más 2 órdenes de dibujo nuevas; versión simple de lejos; armado repartido con `src/turno.js`, tope 2 ms por cuadro; nada de objetos nuevos por cuadro; nada nuevo antes del botón de jugar salvo un índice de pocos KB. Nunca `gl.getParameter`, `renderer.copyTextureToTexture` ni lecturas de la gráfica en pleno juego: para subir una imagen a una textura usa `src/sube.js`. En el vértice escribe `gl_Position.z = 0.0` si el píxel pone `gl_FragDepth` (mira `PROFUNDO_FRAG` en `src/shaders.js` y cómo lo usa `src/monumentos.js`).
- No toques `version.json`, `archivos.json`, `index.html` ni `sw.js`. Sin dependencias nuevas. Sin datos personales, correos ni rutas de tu máquina en los archivos. En los programas de Node usa `pathToFileURL(...).href` para los `import()` con ruta: también se corren en Windows.
- La rama principal cambia seguido: `git merge origin/main` antes de terminar, resuelve lo que choque y deja tus cambios en `main.js` y `props.js` lo más chicos posible.

PRUEBAS
- Antes de medir, escribe `CRITERIO.md` en tu carpeta de `tools/` con metas objetivas y no las cambies después: lugares puestos sobre el total, choques (0), órdenes y triángulos antes y después en 12 vistas, ms de armado, KB.
- `node tools/huella/dorada.mjs . salida.json --procesos 3` calcula la huella de casas, cierros y árboles de todas las zonas: solo puede cambiar lo que declares.
- Con Chromium por software (Playwright, `--use-angle=swiftshader --enable-unsafe-swiftshader`; mira `tools/puentes/capturas.mjs`) saca láminas antes y después a la altura de los ojos y MÍRALAS una por una; corrige lo que se vea raro antes de terminar. Es lo que más importa: tiene que reconocerse altiro. La consola, sin errores.
- Que cada programa de revisión termine en cerca de un minuto: parte lo lento en pedazos que corran al mismo tiempo.

AL TERMINAR deja `INFORME.md` (corto) en tu carpeta de `tools/`: qué se hizo, tabla del criterio con cumple o no cumple sin adornos, qué es supuesto, qué no se probó, 16 puntos (x, z, hacia dónde mirar en grados, 0 = norte y creciendo hacia el este) para comparar con fotos, y las láminas en JPG liviano. Commit y push. Los mensajes de commit terminan con la línea `Co-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>`.
