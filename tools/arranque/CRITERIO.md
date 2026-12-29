# Criterio del arranque (metas del encargo; no se cambian)

Línea base medida sobre `3440a66`, caché vacía, Chromium por software, `tools/arranque/mide.mjs`
(servidor HTTP/2 local, gzip en textos, ancho de banda compartido y 80 ms por pedido). MB = 10⁶ bytes en la red.

| meta | base | se pide |
|---|---|---|
| MB pedidos antes del botón, calidad alta | 20,41 | 14 o menos |
| Segundos hasta el botón, calidad alta, 20 Mbps | 12,59 | 40 % antes (7,55 o menos) |
| Cosas a 150 m, 10 s después de partir, en 8 lugares (calidad alta) | la base de cada lugar | no menos |
| Huella de casas, cierros y árboles (`tools/huella/dorada.mjs`) | la base | idéntica |
| Archivos pedidos que no están (404) | 0 | 0 |
| Binarios empaquetados: mismos bytes que el original | — | todos (`node tools/empaca.mjs --comprueba`) |
| Errores propios en la consola | 0 | 0 |

Los 28,5 MB del encargo suman la foto grande (`core_xl.webp`, 8 MB), que se pide cuando el botón ya está.
Aquí se cuenta lo pedido hasta que el botón aparece.

No se agrega nada al dibujo (0 órdenes y 0 triángulos nuevos), así que no hay tabla de vistas ni ms de armado.
