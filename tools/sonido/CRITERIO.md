# Criterio (escrito antes de medir; no se cambia después)

1. Ambientes: 11 (avenida, pasaje, feria, parque, río, Metro, autopista, obra, colegio, cerro, cordillera), cada uno con
   audio corto de a lo más 150 KB, espectrograma JPG y medida: pico ≤ −1 dBFS, 0 muestras saturadas, RMS entre −45 y −12 dBFS.
2. Descarga nueva ≤ 400 KB en total y ningún archivo nuevo pedido antes del botón de jugar.
3. A lo más 24 voces a la vez del sonido nuevo.
4. Hilo principal: promedio ≤ 0,3 ms por cuadro y percentil 99 ≤ 2 ms.
5. Órdenes de dibujo y triángulos en 12 vistas: iguales con y sin `?sonido=0` (el sonido no dibuja nada).
6. Huella de casas, cierros y árboles (`tools/huella/dorada.mjs`): sin cambios. Choques nuevos: 0 (no se agrega geometría).
7. En 16 puntos reales, el ambiente o la fuente esperada está activa en al menos 14.
8. Consola sin errores. Con `?sonido=0` no se pide ningún archivo de `src/sonido/`.
9. Silencio de Ajustes: salida en 0. Volumen de efectos en 0: salida del sonido nuevo en 0. En pausa: contexto suspendido.
10. Pisadas: una por cada apoyo de pata de la animación (con tope de una cada 45 ms), con 7 suelos distintos.
