Trabajas en un juego web estático (módulos ES, three.js r170, WebGL2, sin build) que recrea Santiago de Chile y la Región Metropolitana lo más parecido posible. Se recorre a pie. Escribe todo en español de Chile, claro y corto (comentarios, informe, commits).

TU TAREA: los detalles chicos que hacen que una calle de Santiago se sienta de Santiago y que hoy faltan. La forma general (casas, rejas, árboles, postes, cables, letreros, ferias, gente) ya está; faltan las cosas que uno ve pegadas a los muros, a las rejas y en la vereda.

PARTIDA
1. `git fetch origin && git checkout -B claude/nube-calle origin/main` y empuja a `claude/nube-calle`. Trabaja solo ahí. Commits chicos y push seguido, para que no se pierda nada.
2. Antes de diseñar, haz el inventario de lo que el juego YA dibuja y anótalo en `tools/calle/INVENTARIO.md`: `src/casas_vivas.js`, `src/muros_vivos.js` (pintura, rayados, murales, púas), `src/cierros.js`, `src/rejas.js`, `src/roadside.js`, `src/postes.js`, `src/objetos_calle.js` y `src/fauna_calle.js` (semáforos, grifos, basureros, bancas, quioscos, vallas, perros), `src/detalle.js`, `src/letreros.js`, `src/letreros_estilo.js`, `src/letreros_vista.js`, `src/signs.js`, `src/comercios.js`, `src/frentes_local.js`, `src/zocalos.js`, `src/portones.js`, `src/accesos.js`, `src/veredas.js`, `src/monumentos.js`, `src/ferias.js`, `src/gente.js`, `src/estacionados.js`, `src/equipamiento_formas.js`. Lo que ya está no se repite.

CANDIDATOS (haz los que falten, en este orden)
1. En los cierros y frentes de casa: número de la casa (placa o números sueltos junto al portón, con la numeración que se pueda deducir de `addr:housenumber` o, si no hay, creciente por la calle y marcada como supuesta), nicho de medidores de agua, luz y gas con su puertita, buzón, timbre o citófono, alarma, malla de sombra, latas o ligustrina asomada, alambre de púas o serpentina solo donde el muro la llevaría, cartel chico de «CUIDADO CON EL PERRO», «NO ESTACIONAR» o «SE ARRIENDA» / «SE VENDE» (sin teléfono ni nombre, pocos).
2. En fachadas de casas y edificios: protecciones de fierro en las ventanas del primer piso, equipos de aire acondicionado, antenas de plato, calefont y ductos, ropa tendida y bicicletas en balcones, mallas de protección en balcones altos, toldos, cañerías de bajada, canaletas, cajas de fibra.
3. En la vereda y la solera: tapas de cámara redondas y cuadradas, tapas de agua potable, sumideros en la solera, rebajes de solera con baldosa podotáctil en esquinas, tocones y tazas de árbol levantadas con baldosas quebradas, hojas secas, maceteros y neumáticos pintados, piedras o bolones para que no se estacionen, conos, bolsas de basura y contenedores con ruedas (según la hora), cartones, escombros en sacos, alguna silla de cuidador de autos.
4. En postes y cables: afiches pegados y papeles rotos, carteles de plástico chicos amarrados (gasfíter, fletes, clases: solo la palabra del rubro), enredos y rollos de cable, cajas de telecomunicaciones, zapatillas colgando (muy pocas), nidos de cotorras en palmeras y antenas del sector oriente y sur.
5. Entrada de condominios y edificios: caseta de guardia con barrera, citófono en poste, macetones, número grande.
6. En la calzada: manchas de aceite, parches de asfalto, grietas selladas, eventos (hoyos) leves, demarcación gastada, si el sombreador del suelo no lo hace ya.

CÓMO
- Lo que va pegado a un muro o a una reja sale de la geometría que de verdad se dibuja (paño, fachada, portón), nunca flotando ni atravesado: busca cómo exponen su posición `casas_vivas.js`, `cierros.js`, `portones.js` y `letreros_vista.js`.
- Cambia con el sector: rejas con púas y protecciones casi en todas partes; balcones con mallas en torres nuevas; veredas quebradas y cables enredados más en comunas antiguas; caseta y número grande en el sector oriente; neumáticos, bolones y malla de sombra más en la periferia. Usa lo que el juego ya sabe del lugar (época, tipo de casa, manzana, zona) y no un sorteo parejo. Con moderación: tiene que verse vivido, no como basural.
- La mayor parte es solo dibujo dentro de una malla común con textura propia (letras hechas en un lienzo, sin fuentes externas). Lo que está en la vereda y mide más de 40 cm choca con el jugador y deja siempre 1,2 m para pasar.
- Pocas palabras y todas genéricas: ningún nombre de persona, teléfono, dirección real, partido ni marca.

El interruptor es `?calle=0`; tu módulo, `src/calle_viva.js` (y los que necesites con el mismo comienzo); datos, si hacen falta, en `data/calle/` (hasta 300 KB); tu carpeta de herramientas, `tools/calle/`. Nada de esto más allá de 60 m en calidad alta y 30 m en liviana, y a lo más 60 mil triángulos nuevos en alta y 20 mil en liviana. Láminas en 18 lugares de comunas distintas (Puente Alto, La Pintana, Maipú, Quinta Normal, Ñuñoa, Providencia, Las Condes, La Florida, Santiago Centro, Recoleta, San Bernardo, Colina…), a la altura de los ojos y a 2 a 8 m de los muros.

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
