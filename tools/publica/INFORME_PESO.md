# Peso de la primera visita

Rama `claude/nube-peso`. **La meta de 40 % no se alcanzó.** Nada se pierde: cada archivo nuevo (`.p`) devuelve los mismos bytes que el original descomprimido. Los originales siguen en el repositorio.

## Antes y después, hasta el botón de jugar

Bytes de `data/` (más `dem2.wasm`). "Solo texto" supone que el servidor comprime json y js; "todo" supone que comprime además `.bin` y `.glb`. No pude consultar GitHub Pages desde aquí: **no está comprobado cuál de los dos es**.

| | liviana antes | después | | normal antes | después | |
|---|---|---|---|---|---|---|
| `.dem`, MB | 3,49 | 2,95 | −15 % | 8,64 | 6,69 | −22 % |
| datos sin imagen, solo texto | 10,84 | 8,26 | −24 % | 17,09 | 13,11 | −23 % |
| datos sin imagen, todo | 10,01 | 8,26 | −17 % | 16,26 | 13,11 | −19 % |
| datos con imágenes, solo texto | 12,51 | 9,93 | −21 % | 25,88 | 21,90 | −15 % |

Segundos hasta el botón, servidor local limitado a 9 Mbit/s, Chromium sin tarjeta gráfica, **una sola corrida de cada uno**:

| | liviana antes | después | normal antes | después |
|---|---|---|---|---|
| procesador normal | 13,8 | 11,7 | 26,4 | 23,0 |
| hilo principal 4 veces más lento | 18,2 | 16,0 | 31,6 | 28,4 |

## Tiempo de lectura (ms, Chromium, mediana de 3, sin red)

| archivo | kB antes → después | antes ×1 / ×4 | después ×1 / ×4 |
|---|---|---|---|
| core_lo.dem | 2450 → 2107 | 47 / 195 | 68 / 295 (JS: 115 / 491) |
| core_hi.dem | 7592 → 5847 | 172 / 740 | 223 / 1046 (JS: 392 / 1778) |
| ctx.dem | 1044 → 847 | 18 / 77 | 23 / 100 (JS: 38 / 171) |
| lines.bin | 1101 → 889 | 30 / 122 | 47 / 231 |
| streets_res.bin | 1569 → 1032 | 39 / 177 | 68 / 258 |
| cerros.bin | 982 → 123 | 0 / 1 | 3 / 20 |
| cerros_verde.bin | 700 → 502 | 4 / 17 | 6 / 29 |
| cruces.bin | 439 → 208 | 0 / 1 | 5 / 18 |
| 8 mallas de cuadra `.bin` | 3013 → 300 | 1 / 6 | 11 / 52 |
| 34 `.glb` de teléfono | 11675 → 2253 | 5 / 23 | 80 / 364 |

El procesador gasta más, pero menos de lo que ahorra la red a 9 Mbit/s. Con una red bastante más rápida y un equipo lento, el relieve puede salir a mano o peor.

Las cuadras se bajan después del botón, al acercarse, así que no están en la primera tabla. Si el servidor ya comprimiera todo, su ahorro sería menor: mallas `.bin` 564 → 300 kB, `.glb` de teléfono 2815 → 2253, `.glb` normales 5329 → 4591.

**WebAssembly (1,7 kB, `tools/wasm/`)**: vale la pena. Lee el relieve en 55 a 60 % del tiempo del JavaScript. Si falla, se usa JavaScript.

## Relieve: combinaciones probadas

kB y ms de lectura en Node (salvo rANS, ver tabla anterior).

| predictor | codificador | core_lo | ms | core_hi | ms |
|---|---|---|---|---|---|
| plano (el de antes) | gzip | 2450 | 23 | 7592 | 92 |
| plano | brotli | 2352 | 33 | 7102 | 141 |
| MED | gzip / brotli | 2674 / 2504 | 49 / 64 | 8712 / 7842 | 194 / 247 |
| Paeth | gzip / brotli | 2773 / 2623 | 51 / 67 | 9221 / 8532 | 201 / 256 |
| gradiente | gzip / brotli | 2741 / 2576 | 75 / 91 | 8742 / 8055 | 318 / 359 |
| planos por bloque 8×8 | gzip | 3350 | — | 11149 | — |
| lineal 10 vecinos (2 filas) | gzip | 2277 | 65 | 6820 | 257 |
| lineal 10 | brotli | 2180 | 79 | 6155 | 308 |
| lineal 10 | binario adaptativo | 2129 | 376 | 5903 | 1119 |
| lineal 3 | rANS con contexto | 2269 | — | 6708 | — |
| **lineal 10** | **rANS con contexto** | **2107** | | **5847** | |
| lineal 16 | rANS con contexto | 2090 | — | 5729 | — |

## Qué no sirvió

- MED, Paeth, gradiente y planos por bloque son peores que el predictor de antes: el relieve es suave y ruidoso.
- Con 16 vecinos se gana 1 a 2 % más que con 10, y es más lento. Coeficientes por bloque o por clase de terreno (medidos solo como entropía) ganan muy poco.
- El 40 % en `.dem` no apareció con ninguna combinación: lo mejor fue 15 % (liviana) y 25 % (core_hi). Parece el ruido propio de los datos.
- brotli no sirve: el navegador no trae con qué descomprimirlo desde JavaScript en todas partes.
- Postergar archivos: no encontré ninguno que pudiera demostrar que no cambia la vista inicial. `mapa.webp` (838 kB) solo lo usan los mapas, pero el minimapa aparece al apretar el botón y podría verse vacío.
- `interiores.bin` por columnas ahorra justo 100 kB y se lee después del botón: no se hizo. `materiales.bin` no mejora.

## Lo que queda por ganar (estimado, no hecho)

- `land_lo.bin` / `land_hi.bin`: un modelo con contexto los dejaría cerca de 250 / 795 kB (hoy 437 / 1486). Es solo entropía calculada; falta el lector y medir su tiempo.

## Cómo se comprobó

- `dorada.mjs` antes y después: las 950 zonas iguales (usa el lector JavaScript).
- `node tools/empaca.mjs --comprueba`: cada `.p` da los mismos bytes que su original. El lector WebAssembly dio las mismas celdas que el de JavaScript en los tres relieves.
- El juego abre en Chromium sin errores propios, también sin los `.p` (con avisos 404) y sin el `.wasm`.

## Riesgos

- **Si se cambia un original y no se corre `node tools/empaca.mjs`, el juego sigue leyendo el `.p` viejo.** Los generadores de relieve, líneas, calles y cerros ya lo llaman (no los pude ejecutar: faltan los datos crudos). `tools/calles/cruces.mjs` y lo que arme las cuadras no: correr `--comprueba` antes de publicar.
- No borrar los originales todavía: son el respaldo y lo que leen los generadores. `tools/lector.mjs` lee ambos formatos.
- El repositorio crece 18,7 MB mientras convivan los dos.
- No se cambió `version.json`; hacerlo al publicar, como siempre.

## No se midió

Teléfono real, memoria, tarjeta gráfica, latencia de 4G, el sitio publicado, la mezcla de código viejo en caché con datos nuevos, ni una comparación de imágenes (los datos que llegan al dibujo son los mismos bytes).
