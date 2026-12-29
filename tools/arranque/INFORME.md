# Que el juego abra rápido: informe

Se bajan **4,1 MB menos** antes de poder jugar (20,4 → 16,3 MB en alta; 13,7 → 10,1 en liviana) y el botón aparece
**entre 6 % y 13 % antes**. **No se llegó** a las dos metas principales: 14 MB y 40 % antes.

## Criterio

| meta | antes | ahora | ¿cumple? |
|---|---|---|---|
| MB antes del botón, alta (14 o menos) | 20,41 | 16,34 | **no** |
| Botón, alta, 20 Mbps (40 % antes) | 12,25 s | 11,26 s (−8 %); con paquete 10,64 s (−13 %) | **no** |
| Cosas a 150 m a los 10 s, 8 lugares (no menos) | base | igual o más, salvo la gente (camina al azar) | sí |
| Huella (idéntica) | base | 950 zonas iguales | sí |
| Archivos perdidos | 0 | 0 | sí |
| Binarios empaquetados con los mismos bytes | — | todos | sí |
| Errores propios en la consola | 0 | 0 | sí |

Mediana de 3 pasadas a 20 Mbps (la con paquete, sobre la versión con `main` ya traído, igual que «ahora»).

| otras medidas (1 pasada) | antes | ahora |
|---|---|---|
| Alta, 4 Mbps | 41,8 s | 37,3 s |
| Liviana, 20 Mbps | 8,6 s | 8,1 s |
| Liviana, 4 Mbps | 27,7 s | 24,0 s |

## Antes y después, por archivo grande (alta, KB en la red antes del botón)

| archivo | antes | ahora | qué se hizo |
|---|---|---|---|
| `core_hi.dem.p` (relieve) | 5.847 | 5.847 | nada |
| `core_hi.webp` | 2.819 | 2.819 | nada |
| `land_hi.bin` | 1.486 | 860 | codificador que mira los vecinos (liviana: 437 → 269) |
| `streets_res.bin.p` + `lines.bin.p` + `ctx` | 3.516 | 3.516 | nada |
| `cerros.bin` | 982 | 88 | diferencias y gzip |
| `mapa.webp` | 838 | 0 | se pide con el botón ya puesto |
| `cerros_verde.bin` | 700 | 0 | ídem, y además pesa 494 |
| `cruces.bin` | 439 | 0 | ídem, y además pesa 212 |
| defensas, autopistas, vida, locales, senderos, tendido y otros chicos | 590 | 0 | se piden con el botón ya puesto |
| módulos (`src/`, `vendor/`) | 1.300 | 1.310 | sin cambio (con paquete, unos 200 menos) |

Aporte: recodificar, 1,5 MB; pedir después, 2,6 MB.

## Qué cambia para quien juega

En los primeros instantes tras el botón, el minimapa, los pasos de cebra, las barreras de autopista y los árboles de
cerro pueden llegar una fracción de segundo después. A los 10 s está todo. No hay interruptor.

## Por qué no se llegó

- Lo que queda pesado es el relieve (5,8 MB) y la foto (2,8 MB).
  - Foto: en AVIF, para no perder calidad visible, pesa **más** que el WebP actual. No se tocó.
  - Relieve: bajarlo por zona daría unos 3 MB, pero muchas cosas calculan su altura al partir (puentes, torres,
    letreros, cierros lejanos). Habría que actualizarlas en vivo, y un error deja cosas flotando. No se hizo.
- Sin frenar la red, el botón ya tarda unos 5 s en esta máquina (gráfica por software). Para llegar a 7,55 s a
  20 Mbps habría que bajar unos 6 MB en total o recortar ese trabajo. Con una gráfica real los tiempos cambian.

## Paquete de módulos (opcional, lo decide quien publica)

`tools/publica/paquete.mjs` junta los módulos en `src/juego.paq.js` (297 pedidos → 74). Gana unos 0,6 s a 20 Mbps.
Probado: partir, mapa, barandas y cerros, en alta y liviana. No se le hizo la comparación de 8 lugares.

Se corre **sobre una copia** de lo que se va a subir, porque cambia `index.html`:

    node tools/publica/precarga.mjs          # como siempre
    node tools/publica/paquete.mjs <copia>
    node <copia>/tools/publica/archivos.mjs  # la copia necesita tools/ y git

Ese último paso, sobre la copia, no se probó. Si no se usa el paquete, basta `precarga.mjs`, que hay que correr
igual porque hay dos módulos nuevos (`boton.js`, `desempaca.js`).

## Segunda visita

`sw.js` ya lo resuelve: 7 pedidos, 0,12 MB (`archivos.json`, `index.html`, `sw.js`, `version.json`). No hay parche.

## Qué cuidar

Si se regenera `land_*.bin`, `cerros.bin`, `cruces.bin` o `cerros_verde.bin`, hay que correr `node tools/empaca.mjs`
(`--comprueba` avisa). Si no, el juego sigue leyendo el `.p` viejo.

## Cómo se midió, y qué no

- `mide.mjs`: servidor HTTP/2 local con gzip en textos. La red se frena **en el servidor** (20 o 4 Mbps compartidos,
  80 ms por pedido) y no con `Network.emulateNetworkConditions`, para que los workers queden frenados seguro.
- `primer.mjs`: 8 lugares; fotos de antes y después en `laminas/`. `segunda.mjs`: segunda visita.
- Huella: `dorada.mjs --procesos 3` en las dos versiones. Con 2 procesos la base ya difiere de sí misma en 3 zonas.
- Supuesto: que el servidor real comprime como el de prueba.
- No se probó: GitHub Pages de verdad, teléfono, Safari, Firefox ni una gráfica real.

## Al 29-12, con `main` al día (nube)

- 950 zonas iguales a `main`, paquetes al día, 15 de 15 pruebas de publicación.
- Alta, sin frenar la red, 1 pasada: 16,34 MB antes del botón contra 20,42 de `main`; 0 archivos perdidos. Los 6 avisos de
  consola son la foto aérea, que este medidor bloquea a propósito, y salen igual en `main`.

**Falta en un computador real** (Google Chrome, nada más abierto, alternando con una copia de `main` en otra carpeta):

    node tools/arranque/mide.mjs . rama.json --real --q hi --mbps 20 --veces 3
    node tools/arranque/mide.mjs <carpeta de main> main.json --real --q hi --mbps 20 --veces 3

Se publica si el botón no sale más tarde que en `main`, no hay archivos perdidos ni errores nuevos y, al partir, no se ve nada
que falte después de 10 segundos.
