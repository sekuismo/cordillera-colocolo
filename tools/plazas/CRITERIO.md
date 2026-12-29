# Criterio (escrito antes de medir; no se cambia)

Universo: los 6.904 parques y plazas y los 55 cementerios de `plazas.json.gz`. Se descuentan y se declaran aparte los
que caen en el centro que dibuja `urban.js` (ahí no se pone nada, como en las canchas).

| # | Qué | Meta |
|---|---|---|
| 1 | Plazas y parques con algo puesto | ≥ 90 % |
| 2 | Plazas de 500 a 3.000 m² con al menos un farol o una banca | ≥ 75 % |
| 3 | Cementerios con algo puesto | ≥ 90 % |
| 4 | Cosas metidas en casa, calzada, vereda, cancha, juego, monumento, banca, piscina, tronco, vía, andén o edificio | 0, en todos los lugares |
| 5 | Órdenes de dibujo nuevas, en 12 vistas | ≤ 2 |
| 6 | Triángulos nuevos en el peor cementerio | ≤ 120.000 en alta, ≤ 45.000 en liviana |
| 7 | Tiempo de `update()` por cuadro (Chromium, CPU) mientras arma | percentil 95 ≤ 2,5 ms |
| 8 | Datos comprimidos | ≤ 700 KB en total; índice ≤ 5 KB; nada más antes de «jugar» |
| 9 | Huella dorada (casas, cierros, árboles) | idéntica, salvo cierros o árboles dentro de un muro o pabellón (contados) |
| 10 | Con `?plazas=0`, y lejos de plazas y cementerios | imagen igual a la de antes |
| 11 | Láminas antes y después: ≥ 16 plazas y parques, 6 cementerios, 3 de noche | consola sin errores propios |

El suelo (pasto, maicillo, senderos) es una capa pegada al terreno: para el punto 4 se revisa contra la calzada, y
las veredas y canchas quedan encima por altura y profundidad.
