# Lo que ya había para revisar (se usa, no se repite)

| Qué | Dónde | Cómo queda en las pruebas |
|---|---|---|
| Huella de casas, cierros y árboles por zona | `tools/huella/{arnes,dorada,compara}.mjs` | se usan tal cual; falta una huella guardada y partirla en 4 |
| Paquetes `.p` al día | `tools/empaca.mjs --comprueba` | se llama desde `nodo/publica.test.mjs` |
| Precargas y `archivos.json` al día | `tools/publica/precarga.mjs --comprueba` | se llama desde `nodo/publica.test.mjs` |
| `sw.js` con un juego de mentira (15 pruebas, `node --test`) | `tools/publica/prueba/` | se corre tal cual, dentro de `npm test` |
| Lector de `data/` en cualquier formato | `tools/lector.mjs` | se usa en las pruebas de Node |
| Medidas de gráfica y de WASM | `tools/pruebas_gpu/`, `tools/pruebas_wasm/` | son mediciones a mano; no entran |

El juego no dibuja nada sobre este tema: las pruebas no llegan al sitio. No hace falta `banco.html` (no hay nada que dibujar).
