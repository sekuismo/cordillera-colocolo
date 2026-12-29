Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie y también se mira desde los cerros. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

Partida: ya estás en la rama que te tocó (abajo dice cuál); trabaja solo ahí, commits chicos y push seguido. Antes de diseñar, haz el inventario de lo que el juego YA dibuja sobre tu tema y anótalo en `INVENTARIO.md` de tu carpeta: no repitas ni tapes nada de eso.

TU TAREA: que los locales de barrio y las calles comerciales se sientan de Santiago. Los nombres reales de los locales ya están (OpenStreetMap, `src/signs.js`, `src/letreros_estilo.js`), también los frentes con antetecho y cortina (`src/frentes_local.js`, `src/comercios.js`), las ferias y los supermercados. Falta la vida de alrededor. Rama `claude/nube-barrio`.

QUÉ FALTA (en este orden)
1. En cada local que existe en el mapa, según su rubro (`data/letreros_rubro.bin`, `data/zones/pois/`) y la hora: cortina metálica a medio subir, abajo de noche y con rayados; vitrina iluminada; toldo a rayas o liso; mercadería a la calle (cajones de fruta en la verdulería, balones de gas, sacos, ropa colgada, neumáticos en la vulcanización, plantas, colchones, bicicletas en el taller), mesas y sillas de la picada o fuente de soda, heladera de bebidas o helados sin marca, pizarra o paloma en la vereda con palabras del rubro («HOY CAZUELA», «PAN AMASADO», «COLACIONES»), cajas de luz perpendiculares al muro, tubos LED y letreros «ABIERTO».
2. Almacenes y botillerías de esquina: reja de atención con ventanilla, muro pintado con el rubro («ALMACÉN», «BEBIDAS», «HELADOS», «PAN», «RECARGA»), banca y basurero afuera.
3. Kioscos de diarios y flores, carros de comida (sopaipillas, mote con huesillo, completos), lustrabotas y vendedores con paño, donde hay mucha gente a pie: bocas de Metro, paraderos grandes, paseos y frente a hospitales. Pocos y según la hora.
4. Caracoles, galerías y strip centers: tótem con los rubros, estacionamiento al frente ya hecho, iluminación.
5. Letreros grandes de barrio pintados en muro medianero, viejos y gastados, y gigantografías vacías o con dibujos genéricos en avenidas (revisa antes lo que ya ponen `src/letreros.js` y `src/autopistas.js`).

DE DÓNDE SALE: ningún local inventado ni nombre inventado; todo va donde el mapa dice que hay un local, un paradero o una boca de Metro. Las palabras son solo de rubro, sin marcas, teléfonos ni nombres de persona. Lo pegado al muro sale de la fachada que de verdad se dibuja, bajo el letrero que ya está y sin taparlo (mira cómo los coloca `signs.js` y `letreros_vista.js`). Lo que va en la vereda deja 1,2 m para pasar y, si mide más de 40 cm, detiene al jugador. Lo que cambia con la hora usa el mismo reloj que `src/ferias.js` y `src/estacionamientos.js`.

Interruptor `?barrio=0`; módulo `src/barrio.js` (y los que necesites con el mismo comienzo); datos solo si hacen falta, en `data/barrio/`, hasta 400 KB; herramientas en `tools/barrio/`. Nada de esto más allá de 90 m en calidad alta y 45 m en liviana. Láminas en 18 calles comerciales de comunas distintas, de día y seis también de noche (Franklin, San Diego, Diez de Julio, Bandera, Meiggs, Patronato, Irarrázaval, Manuel Montt, Gran Avenida, Puente Alto centro, San Bernardo centro, Maipú centro, La Cisterna, Recoleta, Independencia, San Pablo, Quilín, Apoquindo).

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
