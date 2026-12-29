Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie y también se mira desde los cerros. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

Partida: ya estás en la rama que te tocó (abajo dice cuál); trabaja solo ahí, commits chicos y push seguido. Antes de diseñar, haz el inventario de lo que el juego YA dibuja sobre tu tema y anótalo en `INVENTARIO.md` de tu carpeta: no repitas ni tapes nada de eso.

Rama: `claude/nube-sonido`. Carpeta de herramientas: `tools/sonido/`. Interruptor: `?sonido=0`.

TEMA: que con los ojos cerrados se note que es Santiago. NO toques la música ni las voces que ya hay (el dueño las aprobó): esto es el sonido del lugar. Mira `src/audio.js` y todo lo que ya suena, y anótalo.
1. Ambiente según dónde y cuándo se está, con mezcla gradual: avenida (rumor de motores, micro que frena y abre puertas), pasaje residencial (perros que se contestan, palomas, tordos, chincoles, algún parlante lejano sordo), feria (murmullo y golpeteo de cajones), parque, orilla del Mapocho, Metro en viaducto, autopista de lejos, obra, colegio en recreo, cerro (viento, queltehues, tiuques), cordillera (viento, cóndor, agua).
2. Fuentes en su sitio, con posición y distancia (PannerNode): vehículos que pasan con efecto Doppler, campanas de iglesia a la hora, sirena lejana, alarma de auto, camión del gas con su golpeteo, afilador de cuchillos con su flauta, paso a nivel, aire acondicionado, pileta.
3. Pasos según suelo (baldosa, pasto, tierra, asfalto, nieve, agua, techo) y peso de cada animal, sincronizados con la animación; aterrizajes y roce de matas.
4. Reverberación corta en pasajes angostos y bajo viaductos; todo más apagado con bruma o lejos.
TODO sintetizado con Web Audio (osciladores, ruido, filtros) o generado por programa en Node a archivos chicos: nada bajado de internet, nada con derechos. A lo más 400 KB en total, cargados al jugar; a lo más 24 voces a la vez y 0,3 ms por cuadro; respeta el volumen y el silencio de Ajustes y se corta al pausar.
En vez de láminas: para cada ambiente deja un WAV u OGG corto (render con OfflineAudioContext, fuera de lo que descarga el juego y de a lo más 150 KB cada uno), su espectrograma en JPG, y la medida de nivel (RMS y pico, sin saturar). Los 16 puntos: lugares y hora donde escuchar cada cosa.

REGLAS
- El mundo NO se amplía: nada de territorio, comunas ni zonas nuevas; se mejora lo que ya está.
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
