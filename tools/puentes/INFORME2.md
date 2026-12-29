# Pasos sobre nivel, segunda pasada: informe

## Qué se hizo
- **Viaductos sobre agua que además cruzan calles:** ahora suben, con pilares fuera de la calzada, del agua y de la orilla.
  Los que solo cruzan agua, los del Cajón del Maipo y los relevados a mano quedan igual.
- **Accesos:** si en un grupo no cabe todo, queda fuera solo la exigencia que no cabe (antes, el grupo entero).
  Acceso de hasta 320 m, más formas de escalera y, donde 5,1 m no caben, 4,65.
- **Rampas montadas:** dos accesos sobre la misma calle quedan a la misma cota y uno se une al otro.
- **Caminar:** entre tableros montados se elige el de eje más cercano; también dentro de una escalera doblada.
- **Choques:** muros de relleno, pilares y barandas. En los empalmes la baranda se corta.
- **Lo que atraviesa:** casas, árboles, cierros y gente no aparecen donde los corta un relleno, un pilar o un tablero bajo.
  Las pilas nuevas se corren de las del Metro (queda 1 pila del Metro dentro de un tablero).
- **Vehículos:** siguen la altura del tablero por el que van y no se suben a las pasarelas.
- **Armado:** el perfil, el dibujo de los viaductos largos y la malla van por pasos.

## Criterio (`CRITERIO2.md`, sin cambios)
| # | Meta | Antes | Después | ¿Cumple? |
|---|---|---|---|---|
| 1 | Cruces bajo 4,5 m ≤ 50 | 157 | **44** | Sí |
| 2 | Recorridos con escalón ≤ 5 | 24 | **3** | Sí |
| 3 | Recorridos que pasan a otro tablero ≤ 10 | 44 | **1** | Sí |
| 4 | Pilares en calzada o agua: 0 | 0 / sin medir | **0 / 0** | Sí |
| 5 | Solo agua o intocables con otro perfil: 0 | 0 | **0** de 678 | Sí |
| 6 | Triángulos de infra ≤ +8 %, sin más órdenes | 1.020.614; 577 | **1.013.258; 577** | Sí |
| 7 | Peor paso ≤ 15 ms | 27 (`main`) | **20** | **No** |
| 8 | Atravesar: 0; quedar atrapado: 0 | se atravesaba | muros 0, pilares 0, **barandas 5** de 3.453; **atrapado 1** | **No** |
| 9 | Se informa lo que deja de dibujarse | 0 | 129 casas, 383 árboles, 345 paños de cierro | Sí |
| 10 | No depende del orden | — | igual en 3 órdenes | Sí |

- **7:** el único paso sobre 15 ms es una pausa de recolección de basura de unos 19 ms; el resto no pasa de 12,3.
- **8:** el atrapado es el puente 804, en una escalera en lazo: se queda arriba, pero puede volver. Las barandas que
  se traspasan están en empalmes; la regla del borde impide caerse.
- **9:** además, 17 torres lejanas quedan atravesadas por un tablero; no se quitaron.

## Otras comprobaciones
- Huella de las 950 zonas: igual a `main` (el filtro actúa al armar las celdas, no en los datos de la zona).
- `?puentes=0`: mismos cruces, triángulos y órdenes que `main` con `?puentes=0`.
- En el juego (`camina.mjs`): 8 viaductos, 16 de 16 recorridos llegan. Dos vueltas tienen un salto (0,7 y 1,2 m).
- Vehículos (`autos.mjs`): 3 de 511 recorridos con un salto de más de 0,5 m; en 16 de 1.897 cruces, uno de abajo se subiría.
- Láminas antes/después de 16 lugares (desde abajo, sobre el tablero y desde el aire): `laminas/v2_*.jpg`.
  El tráfico va oculto en ellas: en la captura salía flotando, también en el "antes". En el juego no.

## Lo pintado bajo el tablero
**Se dejó como está.** La pintura se hace al cargar, antes de saber qué puentes suben; borrarla pediría calcularlos todos
al inicio.

## Supuestos
Alturas, pendientes (hasta 12 %), largo de accesos, forma de escaleras, ubicación de pilares y barandas: nada es medido.
Un acceso sigue la calle que continúa; si no hay, va recto.

## No se probó
- Teléfono ni tarjeta gráfica real; no hay cuadros por segundo ni memoria.
- Volar con el cóndor contra muros y barandas, noche, calidad alta y foto satelital (la red la bloquea).
- Si se llega a un lugar antes de que termine el armado, casas y árboles fuerzan el cálculo de esos puentes de una vez
  (en Node, hasta unos 60 ms, una sola vez).

## Queda pendiente
- **44 cruces bajos:** 18 empalman con un puente que no se toca, 9 bajadas peatonales chocarían con otro puente,
  7 accesos quedan demasiado largos, 3 tienen una calle junto a la punta y 7 no tienen motivo anotado.
  El índice de cada uno sale de `mide.mjs --salida`.
- Donde dos tableros se juntan en ángulo o con alturas distintas quedan bordes que se cruzan, y unos 85 trozos de baranda
  (de 29.000) asoman en una calzada, casi todos en escaleras dobladas.
- El interior de los tableros se ve muy oscuro desde abajo (igual que en la primera pasada).
- `PENDIENTES.md` es de la primera pasada.

## Al publicar
No se tocaron `version.json`, `archivos.json`, `index.html` ni `sw.js`: hay que regenerarlos. No hay archivos nuevos en `src/`.
