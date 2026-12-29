# Inventario: lo que el juego ya hacía por la fluidez (no se repite ni se tapa)

- `src/turno.js`: un solo reloj reparte por cuadro el tiempo de armar lo nuevo (4 ms caminando en calidad liviana, 12 quieto).
- `src/quietos.js`: no recalcula la matriz de lo que no se movió. Muchas mallas ya van con `matrixAutoUpdate = false`.
- Fuera del hilo principal: decodificar datos (`worker.js`), zonas (`zona-worker.js`), tallado (`carve-worker.js`), sombras
  del relieve (`shadow-worker.js`); el relieve tiene `dem2.wasm`.
- Compilación en segundo plano (`renderer.espera`), imágenes subidas sin esperar a la gráfica (`sube.js`).
- Resolución y malla adaptativas según el costo de la gráfica (`main.js`).
- Gente actualizada por turnos según distancia; listas reusadas en rótulos; cotas del terreno guardadas; celdas de
  vegetación rehechas de a pocas; HUD y minimapa cada 0,1 a 0,3 s.
- `src/dist.js` (`menosDe`): comparar distancias sin `Math.hypot`, que deja basura.
