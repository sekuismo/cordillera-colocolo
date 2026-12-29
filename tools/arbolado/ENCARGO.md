Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie y también se mira desde los cerros. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

Partida: ya estás en la rama que te tocó (abajo dice cuál); trabaja solo ahí, commits chicos y push seguido. Antes de diseñar, haz el inventario de lo que el juego YA dibuja sobre tu tema y anótalo en `INVENTARIO.md` de tu carpeta: no repitas ni tapes nada de eso.

TU TAREA: que los árboles de la calle se parezcan a los de Santiago y den la sombra que dan. En 1.200 fotos de calle comparadas con el juego, los árboles ocupan 20,2 % de la foto y 14,2 % del juego. Rama `claude/nube-arbolado`.

Lee primero `src/arboles.js`, la parte de árboles de `src/props.js` y `src/roadside.js`, y `tools/build_trees.py`, `tools/build_arboles.py` y `tools/copas/`. La posición y la altura ya vienen de datos: NO muevas ni agregues árboles (la huella de árboles tiene que quedar igual, salvo especie y forma).
QUÉ FALTA (en este orden)
1. Formas por especie, reconocibles de lejos: plátano oriental (tronco claro manchado, copa ancha que se junta con la del frente), acacio y robinia, liquidámbar, jacarandá, ciruelo de flor (hoja morada), tilo, pimiento (ramas colgantes), quillay, peumo, palma chilena, palmera, ciprés y tuya (columna), álamo, eucalipto, aromo, ceibo, olmo, melia. Revisa cuáles ya existen y mejora las que se vean peor.
2. Tamaño de la copa: mide en el juego el ancho de copa contra la altura y corrige lo que sea menor que lo real de cada especie en calle (el plátano oriental adulto pasa los 10 m de ancho). Las copas bajas de vereda dejan pasar a una persona.
3. Follaje: más tupido y con hojas de borde irregular, luz que pasa a contraluz, tono distinto por árbol, polvo del verano; podas brutales de la compañía eléctrica bajo los cables (copa en V o mocha).
4. Base: taza de tierra o solerilla, tronco encalado en algunas comunas, tutores en los nuevos, raíces.
5. Un defecto conocido: hay árboles tipo ciprés que muestran un tronco gris gigante (cerca de x 12100, z 44900 y de x 12640, z 45540). Encuentra la causa y arréglala.
6. Qué especie va dónde: por comuna, ancho de calle y época del barrio, con regla fija; el dato del mapa manda si trae la especie.
Meta: que lo que ocupan los árboles en 12 vistas a la altura de los ojos suba entre 1,25 y 1,5 veces, sin más órdenes de dibujo y con 10 % más de triángulos como máximo (el follaje se ve tupido por el recorte, no por más caras).
Interruptor `?arbolado=0`; módulos `src/arboles.js` y, si hace falta, `src/arbolado*.js`; herramientas en `tools/arbolado/`. Láminas en 18 calles de comunas distintas y dos desde un cerro.

CÓMO AVANZAR RÁPIDO: no levantes el juego completo para cada cambio. Arma en `tools/arbolado/banco.html` una escena chica que importe solo tu módulo (con un suelo, una fila de casas o cajas y la luz del juego) y trabaja ahí; las cuentas y los choques, en Node sin navegador. El juego completo, solo para las láminas finales.
NO SE AGRANDA EL MUNDO: ni comunas ni zonas nuevas. Todo es dentro de lo que ya existe.
Al mismo tiempo trabajan otras sesiones: `nube-bordes` (barandas y bandejones), `nube-altura` (techos y balcones), `nube-barrio` (locales), `nube-tendido` (postes y cables), `nube-suelo` (suelo entre la casa y la calle), `nube-carteles` (carteles e instituciones), `nube-arbolado` (árboles), `nube-casas` (tipos de casa) y `nube-pruebas` (pruebas automáticas). `claude/nube-calle` y `claude/nube-hitos` ya terminaron y entran pronto a `main`: mira sus informes (`git show origin/claude/nube-calle:tools/calle/INFORME.md`). No te metas en lo de ellas.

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
