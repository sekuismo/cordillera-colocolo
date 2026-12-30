# Criterio (se escribe antes de medir y no se cambia)

Medición: `medir.mjs`, `?q=lo`, 412x915, teléfono emulado, procesador frenado 4 veces, 15 s caminando y 15 s corriendo
en 6 lugares. Cuenta el tiempo de `frame()` con las órdenes de dibujo anuladas. El valor de un lugar es el promedio de
caminando y corriendo; se usan 3 pasadas de antes y 3 de después, alternadas, y de ellas la del medio.

| # | Qué | Meta |
|---|---|---|
| 1 | Mediana de ms de JavaScript por cuadro | 30 % menos en 5 de 6 lugares |
| 2 | Percentil 95 | 40 % menos en 5 de 6 lugares |
| 3 | Basura creada por segundo caminando (suma de los 6 lugares) | la mitad o menos |
| 4 | Memoria tras 5 minutos caminando y corriendo | no crece más que antes (+10 % de margen) |
| 5 | Huella de casas, cierros, árboles, conjuntos y choques en las 950 zonas | idéntica |
| 6 | Imagen en 12 vistas con hora y semilla fijas | 0 píxeles distintos |
| 7 | Órdenes de dibujo y triángulos en las 12 vistas | iguales |
| 8 | Consola | sin errores nuevos |
| 9 | Cada cambio que se queda | aporta 3 % o más en algo medido (1 a 4, o el tiempo de su módulo) |

No se pone nada nuevo en el mundo: no hay lugares puestos ni choques que contar.
