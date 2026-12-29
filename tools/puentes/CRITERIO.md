# Criterio de los pasos sobre nivel (escrito antes de medir; no se cambia después)

## Qué se mide (`mide.mjs`)
- **Cruce**: el eje de un puente corta el eje de una calzada del juego (clases `pav`, `ter`, `res`, `dirt`) con más de 20°
  y a más de 2 m de las puntas del puente. Lo pintado que corre sobre otro puente no cuenta como calzada de suelo: ese
  cruce se mide contra el tablero de ese otro puente (arriba va la pasarela; si son del mismo tipo, el más largo).
- **Altura libre**: cara de abajo del tablero menos el piso de la calzada (el terreno tallado del juego, o la cara de
  arriba del otro tablero), en el punto del cruce.
- El juego no tiene líneas de tren a nivel de suelo (solo los viaductos de Metro, que ya se ajustan solos a los puentes),
  así que no hay cruces con tren que medir.
- **Puentes que no se tocan**: los que cruzan un río o canal del juego, los del Cajón del Maipo y los de `BRIDGE_STYLES`.
  Sus cruces con calzadas se cuentan igual en el total.

## Se cumple si
1. Cruces con menos de 4,5 m libres después ≤ 5 % del total de cruces con menos de 4,5 m libres de antes.
2. Ningún pilar dentro de una calzada.
3. Ningún escalón mayor de 0,35 m caminando por el tablero y sus accesos.
4. Puentes sobre agua sin cambios (mismo perfil, estación por estación).
5. Costo: no más de 1 orden de dibujo nueva por trozo de infra y triángulos totales de infra ≤ +25 %.
