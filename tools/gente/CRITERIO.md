# Criterio de la gente nueva (escrito antes de medir; no se cambia)

Se compara `?gente=0` (la figura de antes) con la nueva, en los mismos lugares, a la misma hora y con la misma cantidad de pasos, en Chromium por software.

| # | Qué | Cómo se mide | Meta |
|---|-----|--------------|------|
| 1 | Órdenes de dibujo | `renderer.info.render.calls` de la escena en 8 vistas | en ninguna vista hay más que antes |
| 2 | Triángulos, alta | instancias × triángulos de las mallas de la gente (sin la sombra del suelo, que no cambia) en 8 vistas y en una vista armada con 180 personas | a lo más 1,60 veces los de antes |
| 3 | Triángulos, liviana | lo mismo con calidad liviana | a lo más 1,00 veces |
| 4 | CPU | mediana de `vida.update` en 200 cuadros en 3 lugares | a lo más 0,5 ms sobre antes |
| 5 | Armado | suma de ms armando mallas; momento en que ocurre | a lo más 40 ms, y después de que aparece el botón de jugar |
| 6 | Patinaje | corrimiento horizontal del tobillo en el suelo durante todo el apoyo, calculado por el mismo sombreador (transform feedback), en adultos, niños y 3 velocidades | a lo más 3 cm, y no más que antes |
| 7 | Personas distintas | en 60 personas, combinaciones distintas de cuerpo (sexo, edad, contextura), pelo y ropa (prendas y colores) | al menos 55 |
| 8 | Muros | personas fuera de la rejilla caminable, promedio de 300 cuadros en 3 lugares (sin contar las sentadas en una banca) | no más que antes |
| 9 | Unas con otras | pares a menos de 35 cm, mismo promedio (sin contar parejas o grupos que conversan a 55 cm o más) | no más que antes (margen de 10 %) |
| 10 | Huella | `tools/huella/dorada.mjs` | idéntica |
| 11 | Consola | errores y avisos de página en todas las pruebas | ninguno nuevo |
| 12 | Se ve como persona | revisión a ojo de la lámina de 24, la tira del paso y los 12 lugares | sin codos o rodillas al revés, cuellos largos, manos de pala ni ropa atravesada |
