Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie y también se mira desde los cerros. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

Partida: ya estás en la rama que te tocó (abajo dice cuál); trabaja solo ahí, commits chicos y push seguido. Antes de diseñar, haz el inventario de lo que el juego YA dibuja sobre tu tema y anótalo en `INVENTARIO.md` de tu carpeta: no repitas ni tapes nada de eso.

TU TAREA: las barandas, rejas y bordes de las avenidas. Comparando el juego con 1.200 fotos de calle, las rejas y barandas ocupan 8 % de la foto y 3 % del juego: es de lo que más falta. Rama `claude/nube-bordes`.

QUÉ FALTA (en este orden)
1. Barandas peatonales de fierro: en las esquinas con semáforo de avenidas (a lo largo de la solera, unos 8 a 20 m a cada lado, abiertas justo en el cruce), en los bandejones centrales y frente a colegios, estaciones de Metro y malls. Tipo santiaguino: tubo de 1 m a 1,1 m de alto con barrotes verticales o cruz de San Andrés, gris galvanizado, verde o amarillo gastado, con tramos chocados o faltantes.
2. Bandejones centrales de avenidas que hoy son un paño liso: solera, pasto o tierra o maicillo, árboles solo si faltan, setos bajos, bolardos y postes de protección en la nariz del bandejón, flechas y delineadores amarillos.
3. Rejas altas delante de lo que hoy queda abierto a la avenida: automotoras, bodegas, estacionamientos de locales, sitios eriazos (pandereta de placas, malla, latas) y edificios públicos sin cierro.
4. Pantallas acústicas y muros de las autopistas urbanas donde `src/autopistas.js` o `src/defensas.js` todavía no los ponen, y mallas de caída de objetos sobre los pasos peatonales.
5. Ciclovías segregadas: tachones, topellantas, bolardos plásticos, segregadores de hormigón y la franja pintada; bicicleteros (los de OpenStreetMap ya vienen en `src/monumentos.js`).
6. Cadenas y pilotes en veredas de esquinas, y rejas chicas alrededor de árboles y jardines de vereda en el oriente.

DE DÓNDE SALE LA POSICIÓN: del mapa que ya está en el repo. Calles con su clase, ancho y sentidos (`src/streets.js`, `data/zones/`), semáforos, cruces y paraderos (`data/objetos_calle/`), ciclovías (`data/interiores.bin`, `tools/calles/interiores.py`), colegios y malls (`data/equip/`), Metro (`src/metro*.js`), automotoras y bodegas (`data/estacionamientos/`, `src/galpones.js`). Las rejas y muros que OpenStreetMap trae como línea ya están (`data/rejas/`, `src/rejas.js`): no los dupliques; mide la distancia y descarta lo que caiga a menos de 2 m de uno. No le pongas reja a edificios de vivienda que hoy no la tienen: eso ya se probó y se descartó.
Lo que se inventa es si esa esquina tiene baranda o no: hazlo con una regla razonable (clase de la avenida, semáforo, colegio cerca, comuna) y dilo en el informe.
Todo lo que mida más de 40 cm detiene al jugador, pero siempre deja pasar por el cruce, por los portones y por la vereda (1,2 m libres).

Interruptor `?bordes=0`; módulo `src/bordes.js` (y los que necesites con el mismo comienzo); datos en `data/bordes/`, por zona, hasta 1,5 MB en total; herramientas en `tools/bordes/`. Láminas en 18 avenidas y esquinas de comunas distintas (Vicuña Mackenna, Gran Avenida, Pajaritos, Irarrázaval, Apoquindo, Recoleta, Independencia, San Pablo, Grecia, Departamental, La Florida, Concha y Toro, Tobalaba, Vespucio, Santa Rosa, Los Pajaritos, Providencia, Alameda).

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
