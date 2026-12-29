# Carga y descarga: informe

**En corto:** la segunda visita mejora (otro día: 400 pedidos → 6 a 14; botón 4,3 → 3,1 s y calle 26,3 → 24,0 s en 4G liviana). **La primera visita no mejora**: en 4G la manda el peso (16 MB hasta el botón en liviana, 29 MB por defecto) y eso no lo cambié.

Medido con Chromium sin tarjeta gráfica (SwiftShader, 640×360) contra un servidor local HTTP/2 con gzip y `max-age=600`, con la red simulada en el servidor (4G: 150 ms y 9 Mbps; wifi: 20 ms y 50 Mbps). Una corrida por caso en la tabla. «Calle» = llegaron todas las zonas y cuadras de alrededor; unos 20 s de ese número son procesador sin tarjeta gráfica.

| Red, calidad, visita | Pedidos antes → después | MB antes → después | Botón (s) | Calle (s) |
|---|---|---|---|---|
| 4G lo, primera | 401 → 783 | 26,9 → 26,9 | 14,8 → 14,8 | 37,5 → 36,2 |
| 4G lo, otro día | 402 → 8 | 0 → 0 | 4,3 → 3,1 | 26,3 → 24,0 |
| 4G lo, antes de 10 min | 1 → 11 | 0 → 0 | 2,8 → 3,2 | 23,4 → 25,3 |
| 4G defecto, primera | 401 → 761 | 41,7 → 41,7 | 27,4 → 27,3 | 56,7 → 57,4 |
| 4G defecto, otro día | 401 → 14 | 0 → 0 | 4,8 → 3,7 | 33,2 → 32,0 |
| 4G defecto, antes de 10 min | 1 → 9 | 0 → 0 | 3,3 → 3,7 | 31,8 → 32,6 |
| wifi lo, primera | 401 → 787 | 26,2 → 26,9 | 4,7 → 4,8 | 25,1 → 25,4 |
| wifi lo, otro día | 400 → 6 | 0 → 0 | 2,9 → 2,9 | 24,3 → 23,6 |
| wifi lo, antes de 10 min | 2 → 7 | 0,6 → 0,6 | 2,7 → 2,9 | 23,1 → 23,5 |
| wifi defecto, primera | 402 → 767 | 42,3 → 41,7 | 7,5 → 7,6 | 35,0 → 35,4 |
| wifi defecto, otro día | 401 → 12 | 0 → 0,6 | 3,5 → 3,5 | 31,6 → 32,0 |
| wifi defecto, antes de 10 min | 1 → 15 | 0 → 0 | 3,3 → 3,4 | 31,2 → 31,7 |

Los pedidos de más en la primera visita son respuestas 304 (sin contenido) con las que se llena la caché. Antes de 10 minutos el service worker es un poco más lento que la caché del navegador (hasta 0,4 s en el botón).

## Causas de demora
1. **Peso:** 16 MB a 9 Mbps son 14 s; 29 MB, 26 s. Lo demás queda tapado por esto.
2. **Archivos sin comprimir:** `cerros.bin`, `cruces.bin` y las cuadras pesan 5,8 MB y con gzip 1,6 MB (hasta 3,7 s en 4G). No sé si GitHub Pages ya los comprime.
3. **Volver otro día:** unas 400 revalidaciones: +1,5 s al botón y +3 s a la calle en 4G (resuelto).
4. **Módulos en cadena:** 0,2 a 0,3 s con mucha latencia y enlace rápido; nada en 4G, porque three.js tarda más que la cadena (resuelto).

## Cambios (un commit cada uno; el segundo necesita el primero)
1. **Precarga de los módulos** (`index.html`, `tools/publica/precarga.mjs`).
2. **Service worker** (`sw.js`, `src/cache.js`, `src/main.js`, `src/data.js`, `index.html`).

Probé y **descarté**: precargar los datos (+0,5 s en la primera visita), no esperar a `urban` y postergar el mapa (sin efecto). No junté `src/` con esbuild: ahorra 0,15 a 0,25 MB (~0,2 s) y un archivo atrasado dejaría el juego corriendo código viejo. `core_xl`/`core_hi` ya no se bajan en teléfono (salvo `?q=hi` o tabletas grandes).

## Publicación
- Al agregar o quitar módulos: `node tools/publica/precarga.mjs` (sin instalar nada). Si se olvida, solo abre un poco más lento.
- `version.json` y `VERSION` se cambian como siempre. Para probar la caché en local: `?sw=1`.

## Cómo no queda nadie en una versión vieja
La página y `version.json` se piden siempre a la red. Cada publicación usa una caché nueva (versión + ETag de `version.json` y de `index.html`), que se llena revalidando con el servidor. Toda caché vence en 24 h. Se apaga con `?sw=0` (un equipo) o `"sw": false` en `version.json` (todos).

Probado: publicar con versión nueva y también sin subirla (llega lo nuevo), apagar y encender, `?sw=0`, abrir sin servidor, y que las claves `cordillera:*` siguen. Sin errores en consola con servidor. Huella dorada: 950 de 950 zonas idénticas.

## Riesgos
- Si el navegador de un teléfono con poco espacio botó algo de su caché, llenar la del service worker lo baja de nuevo en la primera visita.
- Ocupa unos 30 a 45 MB por publicación, y más al recorrer.
- Publicar obliga a bajar todo otra vez, aunque cambie un solo archivo.
- Doy por hecho que Pages cambia el ETag al publicar. Si no, lo cubren el cambio de versión y el plazo de 24 h.

## Sin medir
Teléfono real, tarjeta gráfica, Safari y Firefox, cabeceras, compresión y prioridades de GitHub Pages, arranque lento de TCP y la imagen satelital (bloqueada aquí).

## Lo que más rendiría después
Revisar `curl -sI -H 'Accept-Encoding: gzip' <sitio>/data/cerros.bin`. Si no dice `content-encoding: gzip`, comprimir esos archivos al generarlos y descomprimirlos al cargar.
