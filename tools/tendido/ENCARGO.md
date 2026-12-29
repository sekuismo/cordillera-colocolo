Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie y también se mira desde los cerros. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

Partida: ya estás en la rama que te tocó (abajo dice cuál); trabaja solo ahí, commits chicos y push seguido. Antes de diseñar, haz el inventario de lo que el juego YA dibuja sobre tu tema y anótalo en `INVENTARIO.md` de tu carpeta: no repitas ni tapes nada de eso.

TU TAREA: postes y cables como en Santiago. En 1.200 fotos de calle comparadas con el juego, los cables ocupan 3,8 % de la foto y 1,9 % del juego: falta la mitad. Rama `claude/nube-tendido`.

Ya existe `src/postes.js` (postes cada 36 m, media y baja tensión, atado de telecomunicaciones, acometidas, rollos y cruces, dibujados con instancias y cintas) y datos de líneas en `src/infra.js`. Léelos enteros primero: tu trabajo es mejorarlos, no hacer otro tendido.
QUÉ FALTA (en este orden)
1. Grosor y cantidad: el atado de telecomunicaciones santiaguino es un manojo negro grueso, desordenado y con catenarias distintas entre sí, 5 a 7 m sobre la vereda; con cables sueltos que cuelgan más que el resto y colas cortadas. Que a 10-40 m se vea ese manojo y no un hilo.
2. Lo que cuelga: rollos de fibra, mufas negras alargadas, cajas de distribución, amplificadores; abrazaderas y ferretería en el poste.
3. En los postes: transformador (uno o dos por manzana; en calle ancha, sobre dos postes), crucetas con aisladores, medidor o caja, tirantes, postes inclinados, el poste viejo junto al nuevo, números pintados, restos de afiches.
4. Acometidas: más casas con su cable del poste al alero, en ángulos distintos; cruces de calle de lado a lado.
5. Menos donde corresponde: soterrado en el centro cívico, Vitacura, El Golf y barrios nuevos del oriente.
Nada atraviesa casas, copas grandes, letreros ni pasos sobre nivel. Poste a menos de 0,6 m de la solera y sin tapar portones ni la pasada (0,9 m libres).
Meta: que lo que ocupan los cables en 12 vistas a la altura de los ojos suba entre 1,7 y 2,3 veces, sin más órdenes de dibujo y con 15 % más de triángulos del tendido como máximo.
Interruptor `?tendido=0`; módulos `src/postes.js` y, si hace falta, `src/tendido*.js`; herramientas en `tools/tendido/`.

CÓMO AVANZAR RÁPIDO: no levantes el juego completo para cada cambio. Arma en `tools/tendido/banco.html` una escena chica que importe solo tu módulo (con un suelo, una fila de casas o cajas y la luz del juego) y trabaja ahí; las cuentas y los choques, en Node sin navegador. El juego completo, solo para las láminas finales.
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
