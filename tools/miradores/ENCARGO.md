Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie y también se mira desde los cerros. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

Partida: ya estás en la rama que te tocó (abajo dice cuál); trabaja solo ahí, commits chicos y push seguido. Antes de diseñar, haz el inventario de lo que el juego YA dibuja sobre tu tema y anótalo en `INVENTARIO.md` de tu carpeta: no repitas ni tapes nada de eso.

Rama: `claude/nube-cerros`. Carpeta de herramientas: `tools/miradores/`. Interruptor: `?miradores=0`.

TEMA: la vista de Santiago desde los cerros y el cielo, que es la mitad del juego. Se tiene que ver como la foto que todos conocen: la ciudad extendida, el Costanera, la bruma y la cordillera detrás.
1. Mira con capturas desde el San Cristóbal (cumbre, terraza y Pío Nono), Santa Lucía, Renca, Manquehue, Calán, Blanco, Chena y San Ramón, hacia los cuatro lados: qué falta o se ve pobre a 500 m, 2 km, 8 km y 20 km. Anótalo antes de tocar nada.
2. Ciudad de lejos: que se lean las manzanas, las avenidas arboladas, los techos (teja, zinc, losa), las torres y sus sombras, los parques y los galpones; sin que nada aparezca de golpe al acercarse.
3. Bruma de Santiago: la capa de esmog pareja y baja, más densa en invierno y al amanecer, con su borde superior visible desde los cerros altos; en primavera después de la lluvia, transparente. Con la distancia todo se va a gris azulado, no a blanco.
4. Cordillera y cerros isla: relieve con laderas en sombra, quebradas, espinos y quillayes en la ladera sur, pasto seco en verano y verde en invierno, línea de nieve según el mes. Revisa que no contradiga `src/shaders.js` ni `src/cerros_verde.js`.
5. En los cerros mismos: senderos, miradores con baranda, bancas, letreros sin marca, antenas de la cumbre, ciclistas; solo donde el mapa los trae.
Sin texturas grandes nuevas ni pasadas de más. A pie en la calle la imagen queda igual. No agregues territorio: el mundo no se amplía.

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
