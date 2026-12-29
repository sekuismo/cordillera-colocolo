# Criterio (metas del encargo; no se cambian)

Se escribió después de correr la primera medición de «antes» y antes de medir el resultado; los umbrales son los del encargo.

1. Tierra pelada visible a menos de 12 m de una calle urbana (`medir.mjs`, todas las zonas): baja a menos de la mitad en m².
2. Lo mismo en 12 vistas del juego (píxeles de tierra marcados): baja a menos de la mitad.
3. La Pintana, Lo Espejo y Bajos de Mena: su tierra baja a lo más 20 %.
4. Órdenes de dibujo nuevas en 12 vistas: 0. Triángulos: iguales.
5. Costo por cuadro: a lo más 0,2 ms más.
6. Huella de casas, cierros y árboles (`tools/huella/dorada.mjs`): idéntica en las 950 zonas.
7. Datos nuevos: hasta 400 KB. Nada nuevo antes del botón de jugar.
8. `?suelo=0` deja todo como antes (los 12 cuadros salen iguales que con el código de `main`).
9. Consola sin errores.

«Tierra pelada» es lo que se dibuja como tierra desnuda. El pasto seco y el cubresuelo cuentan como cubiertos.
