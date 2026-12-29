# Menos tirones al caminar, segunda vuelta

Node 22, sin tarjeta gráfica, con las clases reales del juego. **Huella idéntica: sí, 950 de 950 zonas.**
Las medidas "antes" son contra `b73a6e8`. `main` avanzó mientras tanto e incorporó casi todo (hasta las veredas);
esta rama ya lo une y solo le agrega lo de las villas (`conjuntos.js` y `centros_ski.js`).

**Las dos metas quedaron a medias:** armar 12 zonas densas baja 26 % (la meta pedía 35 %) y todavía hay trozos de más de 6 ms.

## Antes y después

| Medición | Antes | Después |
|---|---|---|
| Armar las 12 zonas densas, cálculo (3 corridas) | 9,8 s | 7,2 s |
| — cuadros que toma a 60 por segundo | 2.200 | 1.740 |
| — trozos de más de 6 ms | unos 250 | unos 30 (casi todos con pausa del recolector) |
| Llegada de 12 zonas, suma de tareas | 1.087 ms | 542 ms |
| Tallado, ventana de calidad alta (media de 9 lugares) | 326 ms | 219 ms |
| Tallado, ventana de calidad baja | 82 ms | 55 ms |
| `Carve.build` al partir | 1,7 a 1,9 s | 1,2 s |

Este equipo y este banco no son los de la primera vuelta: sus 23 s y 576 ms no se comparan directo con estos números.

## El trozo más largo del hilo principal

| Módulo | Antes | Después | Nota |
|---|---|---|---|
| `_step` (casas y árboles) | 36 a 42 ms | 15 a 16 ms | lo normal, 4 ms |
| `_cierra` (cierros) | 17 a 18 ms | 13 a 16 ms | ídem |
| Llegada de una zona | 113 ms, luego 75 | 92 ms, luego 17 | el primero es de una sola vez |
| `props.update` caminando: cuadros de más de 6 ms (centro / Maipú) | 141 / 100 | 19 / 24 | el máximo (41 / 89 ms) es el primer cuadro |
| Árboles lejanos | 25 ms | 20 ms | |
| Leer veredas (con 25 zonas cargadas) | 558 ms | 46 ms | |
| Armar una villa | 81 ms (en una corrida anterior, cientos) | 21 ms | |
| Postes y defensas (`roadside`, `postes`) | 14 ms | 14 a 19 ms | sin cambio |
| Gente y autos (`vida`, `estacionados`) | 28 ms | 36 ms | el máximo es el primer cuadro; p99 2 ms; sin cambio |
| Letreros | 3 a 4 ms | 3 a 5 ms | sin cambio |

## Qué se cambió

- `_step`, locales, rejas, casas pegadas: miran el reloj cada pocos elementos. Presupuesto: 4 ms por cuadro (5 en liviano), antes 3 con bloques de 11 a 45 ms.
- Menos cálculo y basura: `pisa`, casas pegadas, cruces de cuadra, descartes por número antes de armar textos.
- Filtros de llegada de zona repartidos en varias tareas.
- `props.update` calcula las celdas nuevas en varios cuadros (las de menos de 30 m, al tiro); árboles lejanos, a la hora.
- Veredas y villas por partes; se muestran completas al final.
- Tallado: solo los tramos que alcanzan cada celda de 16 m, cota base una vez por vértice, arreglos reutilizados.

## Comprobaciones

- Tallado: perfiles, índices, 18 ventanas y 200.000 puntos iguales byte a byte.
- Veredas: baldosas y rejilla iguales en 25 zonas. Villas: mallas, edificios, choques y sólidos iguales en las 179.
- Caminando y detenido al final: lo dibujado por `props` y los postes, iguales.
- El juego corre en Chromium sin tarjeta, sin errores de página; llega al mismo estado que antes.

## Lo que se nota

Nada cambia en la imagen, pero algunas cosas aparecen unos cuadros más tarde. En un computador, las primeras casas de una
zona densa tardan cerca de 1 s (antes 0,6 s); el total con cierros termina antes. A menos cuadros por segundo, se nota más.

## Postes: la segunda pasada

No se tocó. Por cuatro celdas, la pasada sin casas cuesta unos 330 ms y la con casas unos 650 ms, repartidos en cuadros de
2 ms: no dan tirones. Esperar a las casas atrasaría las defensas; reusar las defensas ahorraría poco.

## No se midió

Tarjeta gráfica, teléfono y cuadros reales. Las teselas de ciudad (`?teselas=1`).

## Queda

- Pausas del recolector (hasta 16 ms): falta pedir menos memoria en `cuadra`, `_step` y `jardin`.
- De una vez al partir: el primer cuadro, leer las vías interiores (`paso.js`, 90 ms) y la primera zona.
- Cada zona: decodificarla en `worker.js` (hoy en el hilo principal) y las casas corridas (`corre.js`, hasta 16 ms).
