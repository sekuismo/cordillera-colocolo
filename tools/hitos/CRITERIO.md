# Metas, escritas antes de medir (no se cambian después)

1. **Lugares puestos**: al menos 25 de la lista con forma propia y contorno de OpenStreetMap, cada uno mirado de frente, en escorzo y de lejos. Los que no tienen contorno en los datos se anotan.
2. **Choques con lo que ya había** (`revisa.mjs`, en todos los lugares): 0 lugares con geometría a menos de 2,5 m de altura sobre calzada de autos, vía férrea, cancha, piscina, estacionamiento, monumento o feria; 0 casas dibujadas dentro de una planta despejada. La vereda se revisa igual, como parte de la franja de la calle.
3. **Nadie queda encerrado** (`revisa.mjs`): 0 lugares con una zona caminable de más de 40 m² sin salida.
4. **Órdenes de dibujo**: a lo más 2 nuevas en 12 vistas.
5. **Triángulos**: cada lugar completo, a lo más 8.000; simple, a lo más 600 (se buscan 800 o más completos donde el edificio lo pide; uno ciego o liso puede quedar bajo eso). Se informan antes y después en las 12 vistas.
6. **Armado**: `update` de `hitos.js` a lo más 2 ms típico por cuadro (se informa el peor).
7. **Peso**: `data/hitos/` bajo 400 KB; antes de jugar, solo el índice (bajo 10 KB).
8. **Huella** (`dorada.mjs`): solo cambian casas y torres en las zonas que aparecen en el índice; árboles y cierros iguales.
9. **Con `?hitos=0`** la huella es idéntica a la de antes.
10. **Consola** sin errores.
