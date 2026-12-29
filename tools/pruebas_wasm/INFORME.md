# Menos cálculo, mismo juego

Medido en Node 22, sin tarjeta gráfica, con el arnés de `tools/huella`. **Huella idéntica: sí, 950 de 950 zonas** (todos los campos, incluidos lotes, torres y choques).
Las medidas son contra `7d77a2e`. `main` avanzó después hasta `fcfaee6`: la rama se une sin conflictos y la huella de la unión es idéntica a la de ese `main` (950 zonas).

## Antes y después

| Medición (12 zonas densas, salvo que se diga) | Antes | Después |
|---|---|---|
| Armar las 12 zonas | 65 s | 23 s |
| — cierros (`_cierra`) | 43,8 s | 9,3 s |
| — casas y árboles (`_step`) | 10,9 s | 6,2 s |
| Memoria pedida y desechada al armar | 101 GB | 13 GB |
| Sacar casas y árboles donde van las cuadras (`filtra`) | 3,7 s | 0,06 s |
| Rehacer choques al cargar un conjunto (232 veces) | 1,7 s (peor 36 ms) | 0,6 s (peor 6 a 26 ms) |
| Caminando, por cuadro: media / p99 | 0,30 / 7,0 ms | 0,13 / 2,8 ms |
| Caminando, basura por cuadro | 161 KB | 28 KB |
| Recibir una zona (`onBin`) | 189 ms | igual (194 a 226, con ruido) |
| Huella de las 950 zonas, 4 procesos | 93 a 97 s | 48 a 54 s |

"Caminando" = 6.000 cuadros simulados (`props.update` y choques). Las instancias dibujadas salen iguales a las de `main` en 120 puntos del recorrido.

## Los 10 puntos más caros (costo antes) y qué se hizo

| # | Punto | Costo | Qué se hizo |
|---|---|---|---|
| 1 | `cuadra.tapa`: recorría todas las cuadras por cada paño de reja | 16 s | Índice por celdas de 128 m (`cuadra.js`; también `plantado` y `deFoto`) |
| 2 | Recolector de basura | 11 s | Baja a 2,4 s con el resto |
| 3 | `streets.pisa`, `cruces`, `tramos` | 7 s | Sin `Math.hypot`; descarte rápido de cruces (`streets.js`, `dist.js`) |
| 4 | Casas pegadas y comuna (`casas_tipos.js`) | 6 s | Senos precalculados, descarte por diagonal, lados por franjas |
| 5 | `filtra`: cada árbol de ficha copiaba todos los de la zona | 3,7 s | Se suman de una vez |
| 6 | Grilla de choques de 13.533 edificios, rehecha entera | 1,7 s | Se copia la de la ciudad (`centros_ski.js`, `conjuntos.js`) |
| 7 | `_step` | 1,6 s propios | Solo lo que arrastra de los puntos 4 y 8 |
| 8 | Zonas rurales | 1,1 s | Caja del contorno antes de recorrerlo |
| 9 | Borde del camino y entradas de auto | 1,9 s | Sin `hypot` ni arreglos temporales |
| 10 | `_rebuild` al caminar (Map nuevo de hasta 24.000 celdas) | 6 ms por vez | Se conserva el Map (`props.js`, pocas líneas); queda en 2 ms |

Nuevo archivo `src/dist.js`, con su `modulepreload` en `index.html`.

## Qué corre dónde

- **Hilo principal:** armar zonas (`_step`, `_cierra`, repartido en cuadros), recibirlas (`onBin`), `_rebuild`, choques, ciclo de `main.js`.
- **Workers:** descarga y decodificación (`worker.js`), tallado de caminos (`carve-worker.js`), sombras (`shadow-worker.js`).

## Rust / WebAssembly: por ahora no conviene

Rust 1.100, `wasm32`, sin SIMD a mano. Mismas respuestas byte por byte.

| Núcleo | JS del juego | JS mejorado | WASM |
|---|---|---|---|
| Barrido de sombras (3272×4080), worker | 301 ms | 271 ms | 252 ms, con 3 ms de copiar la salida |
| `pisa`, 1,28 millones de preguntas | 1.350 ms | 903 ms (grilla plana) | 553 ms, más 7 a 10 ms de copiar 5 MB y 25 ms de aplanar |

- **Sombras: no.** WASM gana 7 % sobre JS bien escrito, fuera del hilo principal. Sin quitar las comprobaciones de límites era 37 % *más lento* que JS.
- **`pisa`: tampoco.** Es 1,6 veces más rápido que el JS con la misma grilla, pero ahorra 0,35 s de 23 s (1,5 %) y obliga a tener dos copias de las calles y un paso de compilación en un juego que no lo tiene. Si algún día se pasa `StreetIndex` entero (`pisa`, `nearest`, `tramos`) a arreglos planos, hacerlo primero en JS (1,5 veces) y volver a medir.
- **Dónde podría rendir:** `carve.window` (abajo). No se portó: es la misma función que usa la física y habría que mantenerla dos veces.

Repetir: `sh compilar.sh x.wasm`, luego `node medir_sombra.mjs <repo> x.wasm` y `node medir_pisa.mjs <repo> x.wasm`.

## No se midió

Tarjeta gráfica y navegador (los ms en un teléfono serán otros). `vida.js`, `veredas.js`, `roadside.js`, personajes, etiquetas e interfaz por cuadro. Ciudad a nivel de calle y teselas.

## Queda por hacer

1. `carve.window` en calidad alta tarda **576 ms** por ventana (138 ms en baja) y `Carve.build` 2,9 s al partir, ambos en su worker: no bajan cuadros, pero el tallado puede llegar tarde yendo rápido.
2. `_step` todavía tiene bloques de hasta 60 ms con presupuesto de 3 ms por cuadro: bajar el tamaño de bloque o ver qué elemento pesa.
3. `cierros.cuadra`, casas pegadas y `conjuntos.quad` son lo que más pesa ahora al armar.
4. Medir `vida.js` y `veredas.js` en el navegador.
