Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie y también se mira desde los cerros. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

Partida: ya estás en la rama que te tocó (abajo dice cuál); trabaja solo ahí, commits chicos y push seguido. Antes de diseñar, haz el inventario de lo que el juego YA dibuja sobre tu tema y anótalo en `INVENTARIO.md` de tu carpeta: no repitas ni tapes nada de eso.

TU TAREA: pruebas automáticas en GitHub, para publicar más rápido y sin cargar el computador de la casa. Rama `claude/nube-pruebas`. Usa herramientas conocidas y probadas (GitHub Actions, el corredor de pruebas que trae Node, Playwright); no inventes un sistema propio.

Hoy cada publicación revisa en el computador local: sintaxis de los módulos, `tools/empaca.mjs --comprueba`, `tools/publica/precarga.mjs`, la huella (`tools/huella/dorada.mjs`, unos 4 minutos) y una carga del juego en el navegador (sin errores de consola, de red ni de WebGL).
QUÉ HACER (en este orden)
1. `tools/pruebas/`: las mismas revisiones como programas que se corren con `node --test` o `npx playwright test`, con una sola entrada (`npm test` dentro de `tools/`), que terminen en cerca de un minuto cada una y corran en paralelo. Playwright es solo de desarrollo, en `tools/package.json`; nada llega al sitio.
2. Pruebas del juego en el navegador, con gráfica por software y calidad liviana: carga y parte; camina, salta y corre con los tres animales; viaja por el mapa a 10 puntos (centro, Maipú, Puente Alto, cordillera, los bordes) y queda sobre suelo firme y libre; abre y cierra cada panel; cambia la hora; 0 errores de consola, 0 archivos perdidos, 0 errores de WebGL; memoria que no crece al ir y volver 5 veces.
3. Pruebas en Node, sin navegador, de lo que más se rompe: `heightfield`, `player` (no atraviesa muros, no se hunde, respeta el borde), `streets.nearest`, lectura de zonas y de archivos comprimidos, `sw.js` y `archivos.json` consistentes con los archivos.
4. La huella en 4 trabajos en paralelo, con comparación contra una huella guardada y un resumen que diga en qué zonas cambió qué (casa, árbol, alto, cierro).
5. El flujo de GitHub Actions que corra todo en cada empuje a `claude/**` y a `main` y a mano, con copia guardada de dependencias, permisos mínimos (`contents: read`), sin secretos, acciones fijadas por SHA, cancelando la corrida anterior de la misma rama. Si tu sesión no puede empujar dentro de `.github/workflows/`, déjalo en `tools/pruebas/flujo.yml` y dilo en el informe.
6. Comprueba que las pruebas sirven: rompe a propósito cinco cosas (un módulo, una zona, un muro, una ruta de archivo, un sombreador) y muestra que cada una se detecta; después deshaz eso.
No cambies nada del juego (`src/`, `data/`, `index.html`): si encuentras un error, anótalo en el informe con cómo repetirlo. Las reglas de abajo sobre láminas, interruptor y 16 puntos no se aplican a ti; en vez de eso, el informe trae la tabla de pruebas con su duración.

CÓMO AVANZAR RÁPIDO: no levantes el juego completo para cada cambio. Arma en `tools/pruebas/banco.html` una escena chica que importe solo tu módulo (con un suelo, una fila de casas o cajas y la luz del juego) y trabaja ahí; las cuentas y los choques, en Node sin navegador. El juego completo, solo para las láminas finales.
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
