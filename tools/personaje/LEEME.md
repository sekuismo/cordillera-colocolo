# El cuerpo de Juan Chelo

Lo dibuja `src/personaje.js`; aquí se arma lo que baja (`data/historia/juanchelo.bin`, 0,5 MB, y `juanchelo.webp`, 19 KB). Solo se baja al entrar al modo historia.

| Paso | Qué hace |
|---|---|
| `1_cuerpo.py` | mezcla las formas de MakeHuman: hombre joven, entre niño y adulto |
| `2_postura.py` | brazos abajo, piernas juntas; reduce 163 huesos a 33 |
| `3_tela.py` | cae el pantalón y la camisa sobre el cuerpo (simulación de tela) |
| `4_arma.py` | chaleco, cuello, zapatillas, mochila, pelo y luz de rincones |
| `5_movimiento.py` | pasa a sus huesos una caminata, un trote, una carrera, estar de pie y conversar, y los cierra en ciclos |
| `cara.py` | pinta cejas, labios, párpados y piel |
| `6_empaca.py` | junta todo en un archivo |

Para cambiarle la ropa o la cara: `MAKEHUMAN=… CMU=… sh tools/personaje/arma.sh /tmp/trabajo` (Python con numpy, scipy, trimesh, embreex y pillow; medio minuto). Colores, insignia y telas están en el sombreador de `src/personaje.js`.
Para mirarlo sin abrir el juego: `lamina.mjs`. Para medir el paso: `pasos.mjs`. Los dos necesitan Playwright (`NODE_PATH`).

## De dónde sale
- Cuerpo, huesos y pesos: [MakeHuman](https://github.com/makehumancommunity/makehuman), recursos CC0 1.0.
- Movimientos: base de Carnegie Mellon, [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu), en la [conversión BVH de B. Hahne](https://github.com/una-dinosauria/cmu-mocap) (tomas 35_01, 35_17, 09_01 y 18_08). De uso libre; piden esta frase: *The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.*
- La ropa, el pelo, la mochila y la cara se hicieron aquí.
