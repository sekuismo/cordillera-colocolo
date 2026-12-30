Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie y también se mira desde los cerros. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

Partida: ya estás en la rama que te tocó (abajo dice cuál); trabaja solo ahí, commits chicos y push seguido. Antes de diseñar, haz el inventario de lo que el juego YA dibuja sobre tu tema y anótalo en `INVENTARIO.md` de tu carpeta: no repitas ni tapes nada de eso.

Rama: `claude/nube-telefono`. Carpeta de herramientas: `tools/telefono/`. Interruptor: solo si cambias algo que se ve.

TEMA: que ande fluido en un teléfono de gama media y en un notebook con gráfica integrada. En un teléfono emulado va a unos 40 cuadros por segundo y lo que limita es el PROCESADOR (JavaScript), no la gráfica. Nada de lo que se ve puede cambiar.
1. Mide: Chromium con la calidad liviana (`?q=lo`), pantalla de 412x915, procesador frenado 4 veces (`Emulation.setCPUThrottlingRate`), caminando y corriendo en 6 lugares (centro, Ñuñoa, Maipú, Puente Alto, San Cristóbal, cordillera). Perfil de JavaScript con `Profiler` y tiempo por módulo (cada `update`, `renderer.render`, `props`, `player`, `npcs`, `vida`). Guarda la tabla ANTES de tocar nada. El dibujo por software no cuenta: mira solo el tiempo de JavaScript.
2. Ataca lo más caro primero, de a uno y midiendo cada uno: trabajo que se repite sin que nada cambie, módulos que pueden actualizarse cuadro por medio, recorridos de listas largas, `Map` con llaves de texto, objetos y arreglos creados por cuadro (basura que después provoca pausas), matrices recalculadas de cosas quietas (`matrixAutoUpdate`), descarte por vista hecho a mano, búsquedas del suelo repetidas, trabajo que puede ir a un hilo (`Worker`; mira cómo lo hace `src/turno.js`, `src/zona-formato.js` y lo que ya corre fuera del hilo principal) o a WebAssembly (`tools/wasm`).
3. Memoria: cuánta basura se crea por segundo caminando, y cuánto crece tras 5 minutos.
Meta: 30 % menos de tiempo de JavaScript por cuadro (mediana) y 40 % menos en el percentil 95, en 5 de los 6 lugares; la mitad de basura por segundo; huella idéntica en las 950 zonas e imagen idéntica (diferencia de 0 en 12 vistas con la hora y la semilla fijas).
Lo que no rinda al menos 3 % se deshace. En el informe, una tabla con cada cambio y cuánto aportó por separado. No hacen falta láminas ni los 16 puntos.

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
