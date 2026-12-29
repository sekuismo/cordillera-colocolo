# Criterio de casas2 (fijado antes de medir; no se cambia después)

| # | Meta | Cómo se mide |
|---|---|---|
| 1 | Al menos 12 tipos nuevos o mejorados, cada uno puesto en alguna comuna | `inventario.mjs` (cuenta por tipo sobre las 950 zonas) |
| 2 | Fuera de villas (tramos de casas de huella igual ±10 %), ninguna casa repetida más de 3 veces seguidas: 0 tramos | `inventario.mjs` (misma casa = mismo tipo, color, variante de dueño y pisos; a lo largo de una calle y un mismo lado, corte con más de 14 m de hueco) |
| 3 | La huella de casas, cierros y árboles de las 950 zonas, idéntica | `dorada.mjs` antes y después, `compara.mjs` |
| 4 | Órdenes de dibujo nuevas: 0 | 12 vistas en el juego, `?casas2=0` contra normal |
| 5 | Triángulos de casas: a lo más +10 % en cada una de las 12 vistas | 12 vistas, instancias por malla × triángulos de su geometría |
| 6 | Armar una zona: a lo más +5 % de tiempo | `mide.mjs` en Node, 3 zonas densas, mediana de 5 pasadas |
| 7 | Memoria: a lo más +5 % | `mide.mjs`, memoria viva con las zonas armadas |
| 8 | Piezas nuevas (aleros, pilares, chimeneas) sobre calzada, vereda o dentro de otra casa: 0 en todas las zonas | `revisa.mjs` |
| 9 | Nada nuevo antes de jugar salvo código de menos de 30 KB | tamaño de `src/casas_2.js` + `src/casas_comunas.js` |
| 10 | Láminas antes y después en 24 calles, consola sin errores | `laminas.mjs` |

Relevadas a mano, galpones, casas con local, zonas rurales con reglas propias, con ficha y de 3 pisos o más: no cambian.
