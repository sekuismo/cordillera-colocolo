# Bajar solo lo que cambió

## Cómo funciona
- `tools/publica/archivos.mjs` escribe `archivos.json`: la huella (12 caracteres del SHA-1 de git) de `index.html`, `src`, `vendor`, `data` y `css`. Son 4944 archivos: 211 KB, 54 KB comprimido. Tardó 0,5 s sin cambios y 0,8 s releyendo todo.
- `precarga.mjs` lo corre al final, así que el paso de publicar no cambia.
- `sw.js` guarda cada archivo bajo su huella, en una sola caché, y comprueba la huella al bajarlo. Al salir una versión nueva no compara ni copia archivos: lo que no cambió ya tiene la misma huella. Es más simple que copiar de una caché a otra y nunca deja un contenido bajo la huella de otro.
- Cada pestaña sigue con la lista de su versión. Se borra lo que ya no usa ninguna.
- Lo guardado por el `sw.js` anterior se aprovecha si su huella calza.
- Sin conexión abre la última versión que terminó de cargar.
- Si `archivos.json` falta, está dañado o no calza con `version.json` o con `index.html`, funciona como antes.

## Fallo que ya existía
Con el `sw.js` anterior, al recargar en la misma pestaña después de publicar, Chrome seguía usando de memoria los módulos viejos (por el `max-age=600`) junto a datos nuevos. Se reprodujo en el servidor de prueba. Ahora `sw.js` entrega todo con `no-cache`.

## Antes y después
Servidor local que imita a GitHub Pages; MB salidos del servidor, con compresión. `lo` y `hi` son las calidades del juego.

| | antes `lo` | ahora `lo` | antes `hi` | ahora `hi` |
|---|---|---|---|---|
| Primera visita | 39,9 | 37,7 | 67,1 | 69,4 |
| Volver sin cambios | 0,06 | 0,07 | 0,02 | 0,14 |
| Publicar 5 archivos | 25,1 | 0,15 | 40,0 | 0,16 |
| Publicar otros 5 | 25,1 | 0,15 | 40,5 | 0,16 |

La primera visita sale inflada en las dos columnas: los dos servidores de prueba se turnan en cada pedido y la revalidación vuelve a bajar parte. No es la cifra de una primera visita real.

Quien viene del `sw.js` anterior (calidad `lo`): la publicación que trae el nuevo todavía baja 25,1 MB; las siguientes, 0,15.

Hasta el botón de jugar, procesador frenado 4 veces, calidad `lo`, 4 veces cada caso (mediana y rango, en segundos). La red es local, así que no muestra lo que se ahorra al bajar menos.

| | antes | ahora |
|---|---|---|
| Sin cambios | 14,8 (14,1–15,5) | 14,6 (13,8–15,0) |
| Cambio de 5 archivos | 14,7 (13,9–16,7) | 14,7 (13,2–15,3) |

Leer y comparar la lista con el código de `sw.js`, frenado 4 veces en la página: mediana 48 ms, máximo 81 ms.

## Qué cuidar
- **Lista vieja.** Si se edita un archivo después de `precarga.mjs` y se publica sin cambiar la versión (o sin cambiarla de nuevo), ese archivo puede quedar viejo en quien ya lo tenía, hasta publicar con la lista rehecha. Antes de publicar, `node tools/publica/precarga.mjs --comprueba` lo detecta.
- La versión se cambia **antes** de `precarga.mjs` y `archivos.json` va en el mismo commit. Si no, todo funciona pero se vuelve a bajar entero.
- `archivos.mjs` necesita `git` a mano. Sin él borra la lista.
- Después de juntar esta rama con cambios de `main`, hay que correr `precarga.mjs`.
- Con un servidor atrasado que no se pone al día, el archivo viejo se usa en esa visita (como antes), pero no se guarda.
- En la publicación que trae el `sw.js` nuevo, una pestaña que no se cerró puede mostrar módulos viejos una vez más.
- Cada visita revalida `archivos.json`; puede costar hasta unos 54 KB.
- La página espera `version.json` y `archivos.json` antes de mostrarse.
- La barra de carga avanza por archivo entero en lo que baja a través de `sw.js`.

## Pruebas
- `node --test tools/publica/prueba/pruebas.mjs`: 15 pruebas, 16 s.
- `node tools/publica/prueba/medir.mjs bytes` (unos 4 minutos) y `... tiempo 4` (unos 15): las tablas de arriba.

Las tablas se midieron antes de traer los dos últimos cambios de `main`; las pruebas se repitieron después.

## No se midió
Teléfono real, Safari, Firefox, el GitHub Pages de verdad, red lenta, disco lleno, recorrer muchas zonas, el efecto visual en la barra de carga, ni cuánto tarda en segundo plano rescatar lo guardado por el `sw.js` anterior.
