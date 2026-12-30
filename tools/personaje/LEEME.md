# Los cuerpos de Juan Chelo y Josefina

Los dibuja `src/personaje.js`; aquí se arma lo que baja (`data/historia/juanchelo.bin`, 0,5 MB, `josefina.bin`, 0,7 MB, y sus caras `.webp`, 19 KB cada una). Solo se baja al entrar al modo historia.

| Paso | Qué hace |
|---|---|
| `1_cuerpo.py` | mezcla las formas de MakeHuman: adolescente, entre niño y adulto |
| `2_postura.py` | brazos abajo, piernas juntas; reduce 163 huesos a 33 |
| `3_tela.py` | cae el pantalón y la camisa sobre el cuerpo (simulación de tela) |
| `4_arma.py` | chaleco, cuello, zapatillas, mochila, pelo y luz de rincones |
| `melena.py` | el pelo largo de Josefina: 500 cintas que caen sobre los hombros y la mochila |
| `5_movimiento.py` | pasa a sus huesos una caminata, un trote, una carrera, estar de pie y conversar, y los cierra en ciclos |
| `cara.py` | pinta cejas, labios, párpados y piel |
| `6_empaca.py` | junta todo en un archivo |

Para cambiarle la ropa o la cara: `MAKEHUMAN=… CMU=… sh tools/personaje/arma.sh /tmp/trabajo`, y con `QUIEN=josefina` para ella (Python con numpy, scipy, trimesh, embreex y pillow; medio minuto). Los dos comparten postura, telas y movimientos: lo que cambia está donde dice `ELLA`. Colores, insignia y telas están en `src/personaje.js` (`CUERPOS` y el sombreador).
Para mirarlo sin abrir el juego: `lamina.mjs`. Para medir el paso: `pasos.mjs`. Los dos necesitan Playwright (`NODE_PATH`).

## De dónde sale
- Cuerpo, huesos y pesos: [MakeHuman](https://github.com/makehumancommunity/makehuman), recursos CC0 1.0.
- Movimientos: base de Carnegie Mellon, [mocap.cs.cmu.edu](http://mocap.cs.cmu.edu), en la [conversión BVH de B. Hahne](https://github.com/una-dinosauria/cmu-mocap) (tomas 35_01, 35_17, 09_01 y 18_08). De uso libre; piden esta frase: *The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.*
- La ropa, el pelo, la mochila y la cara se hicieron aquí.
