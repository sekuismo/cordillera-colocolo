Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie y también se mira desde los cerros. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

Partida: ya estás en la rama que te tocó (abajo dice cuál); trabaja solo ahí, commits chicos y push seguido. Antes de diseñar, haz el inventario de lo que el juego YA dibuja sobre tu tema y anótalo en `INVENTARIO.md` de tu carpeta: no repitas ni tapes nada de eso.

TU TAREA: más variedad y más verdad en las casas, que son lo que más se ve. Rama `claude/nube-casas`.

Lee primero `src/casas_tipos.js`, `src/casas_fichas.js`, `src/casas_vivas.js`, `src/casas_fuera.js`, `src/corre.js` (villas), `src/entradas.js`, `src/cierros.js` y `src/conjuntos.js`. El programa es común y cada tipo es una ficha: suma fichas y piezas, no hagas otro sistema. Posición, tamaño y altura de cada casa no cambian (la huella de casas queda igual salvo el tipo).
QUÉ FALTA (en este orden)
1. Inventario con números: cuántas casas usa cada tipo por comuna, y cuáles se repiten tanto que se nota (la misma casa más de tres veces seguidas donde no es una villa de casas iguales).
2. Tipos santiaguinos que falten o estén pobres: fachada continua de adobe del casco antiguo (zócalo, cornisa, ventanas altas con reja, puerta con mampara), casa inglesa y chalet de Ñuñoa y Providencia, bungalow de los 40 y 50, casas CORVI y CORMU pareadas de un piso, casa DFL-2 con antejardín y techo de dos aguas de pizarreño, villa de los 80 y 90 pareada de dos pisos con mansarda, vivienda social de los 90 y 2000 con ampliación, autoconstrucción de dos pisos (primer piso de ladrillo y segundo de madera, zinc o internit), casa mediterránea y condominio del oriente (Lo Barnechea, La Reina, Peñalolén alto), chilena de Chicureo, casa de campo con corredor en Paine, Buin y Pirque.
3. Detalles que delatan la época: ladrillo a la vista con su aparejo, estuco rasgado o liso, piedra pizarra en zócalo, ventanas de fierro, aluminio o PVC, protecciones de fierro con dibujos de su década, aleros, canaletas y bajadas, techo de teja, zinc, pizarreño o teja asfáltica, chimenea, cobertizo del auto, segundo piso a medio hacer.
4. En una villa las casas salen del mismo molde y después cada dueño la cambió: mismo tipo a lo largo de la villa, con ampliación, color y reja distintos.
5. Qué tipo va dónde: por comuna, año del barrio, tamaño del sitio y altura, con regla fija, escrita y fácil de corregir a mano.
Meta: al menos 12 tipos nuevos o mejorados; ninguna casa repetida más de tres veces seguidas fuera de villas; sin más órdenes de dibujo; hasta 10 % más de triángulos en casas; memoria y tiempo de armar una zona, iguales (5 % de tolerancia).
Interruptor `?casas2=0`; fichas en `src/casas_fichas.js` y piezas en `src/casas_*.js`; herramientas en `tools/casas2/`. Láminas en 24 calles de comunas y épocas distintas.

CÓMO AVANZAR RÁPIDO: no levantes el juego completo para cada cambio. Arma en `tools/casas2/banco.html` una escena chica que importe solo tu módulo (con un suelo, una fila de casas o cajas y la luz del juego) y trabaja ahí; las cuentas y los choques, en Node sin navegador. El juego completo, solo para las láminas finales.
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
