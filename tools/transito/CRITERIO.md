# Criterio (escrito antes de medir; no se cambia)

Prueba en Node: 12 cruces, 10 minutos simulados cada uno, paso de 1/30 s, hora 8:00.

| # | Meta | Cómo se mide |
|---|---|---|
| 1 | 0 choques entre vehículos | rectángulos (largo × ancho, 5 cm de holgura) que se pisan, en cada paso |
| 2 | 0 cruces en rojo | frente que pasa la línea de detención con su luz en rojo |
| 3 | 0 fuera de calzada | centro de cada vehículo motorizado a más de 0,3 m fuera de la calzada dibujada |
| 4 | 0 trabados más de 90 s | vehículo que no avanza 1 m en 90 s |
| 5 | Hay tránsito | en cada cruce pasan vehículos; 12 de 12 |
| 6 | ≤ 1 ms de procesador por cuadro con el máximo de vehículos | media en Node y en Chromium |
| 7 | Sin objetos nuevos por cuadro | memoria en Node con recolección forzada: no crece más de 2 MB en 10 min |
| 8 | A lo más 2 órdenes de dibujo nuevas | 12 vistas, antes (`?transito=0`) y después |
| 9 | Nada aparece ni desaparece a la vista a menos de 80 m | revisión en la simulación (salvo al llegar de golpe) |
| 10 | Micros detenidas en paraderos | al menos 1 detención por cruce con micro y paradero |
| 11 | Con `?transito=0` todo queda como antes | huella de casas, cierros y árboles sin cambios; el módulo no se carga |
| 12 | Nada nuevo antes de jugar salvo pocos KB; armado ≤ 2 ms por cuadro | peso del módulo y tiempos |
| 13 | Sin errores en la consola | Chromium |

Se informa además: triángulos antes y después, KB, lugares de la mezcla (hora y sector).
