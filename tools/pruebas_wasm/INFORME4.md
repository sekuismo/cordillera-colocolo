# Menos trabajo del procesador en cada cuadro: informe

**Las cuatro metas de `CRITERIO4.md` se cumplen** en Chromium por software con el procesador frenado 4×, calidad alta,
comparando la rama (`aa062fd`) con su punto de partida (`905d224`). No es un teléfono ni una tarjeta gráfica real.

## Antes y después

`node tools/pruebas_wasm/cuadro.mjs`, 3 corridas de cada uno, alternadas. Promedio de 4 lugares (mediana de las corridas).

| Medida | Antes | Después | Cambio | Meta | |
|---|---|---|---|---|---|
| Caminando, mediana de ms por cuadro | 29,1 | 14,9 | −49 % | −25 % | cumple |
| Caminando, percentil 95 | 64,7 | 32,7 | −49 % | −40 % | cumple |
| Quieto, KB pedidos por cuadro | 105,3 | 24,9 | −76 % | −60 % | cumple |
| Aparece todo, s | 176,5 | 146,9 | −17 % | +15 % a lo más | cumple |
| Quieto, mediana de ms | 11,3 | 7,7 | −32 % | — | |
| Quieto, percentil 95 | 24,8 | 15,2 | −39 % | — | |
| Caminando, KB por cuadro | 332 | 186 | −44 % | — | |

| Lugar | Caminando, mediana | Caminando, p95 | Quieto, KB | Aparece, s |
|---|---|---|---|---|
| centro | 27,8 → 16,5 | 76,6 → 40,7 | 129 → 29 | 209 → 176 |
| Maipú | 26,0 → 14,7 | 53,0 → 29,5 | 91 → 21 | 148 → 137 |
| Puente Alto | 34,7 → 17,2 | 76,2 → 34,6 | 105 → 29 | 180 → 141 |
| San Bernardo | 27,7 → 11,4 | 53,0 → 26,0 | 97 → 20 | 168 → 134 |

El medidor se corrigió a mitad de camino (medía la memoria «quieto» después de caminar); el criterio no se tocó y la tabla
usa el medidor corregido para los dos.

## Qué se cambió

- Celdas por armar: se repasaban unas 24.000 en cada cuadro; ahora se sigue donde quedó. Era lo que más pesaba.
- `src/turno.js`: un reloj común reparte el armado (6 ms andando, 4 en liviana; quieto, 16 y 12).
- Letreros en varios cuadros; la rejilla de la gente, con plazo.
- Quieto no se rehace lo que no cambió (rótulos, interfaz, postes, villas, cuadras, veredas, zonas, cielo).
- Textos y cotas del terreno se recuerdan; los árboles altos se redibujan cada 12 m al andar.

## Comprobado

- Huella de las 950 zonas: igual. Villas: mallas, casas, choques y sólidos iguales.
- Quieto en 4 lugares: mismos postes, cables, defensas, instancias y autos. La gente cambia sola (47 y 45 en Puente Alto).
- 6 vistas: iguales píxel a píxel, salvo una con diferencias de 1/255 que también aparecen entre dos corridas del original.
  Los triángulos contados varían un poco en Maipú (también en el original) y en La Florida (no se repitió allá).
- Sin errores de consola.

## Lo que se nota

Algunas cosas aparecen o se actualizan unos cuadros más tarde (letreros, casas y árboles lejanos, minimapa, nombres de
calles). Los colores del sol se rehacen unas 10 veces por segundo.

## No se midió

Teléfono, tarjeta gráfica, dibujo y subida de mallas (`renderer.render` solo actualiza matrices), calidad liviana con este
medidor, ni la CPU de los hilos. WebAssembly no se probó: no apareció un cálculo puro que pasara del 15 %.
Tampoco se midió el `main` actual.

## Para unir

**No hace falta unir el código: `main` ya lo tomó en `d01dfb3`.** Ahí falta solo este informe, que reemplaza al de `main`
(dice que las metas quedaron sin comprobar):

    git checkout origin/claude/nube-cuadro -- tools/pruebas_wasm/INFORME4.md

Unir la rama entera chocaría en `defensas.js`, `estacionados.js`, `roadside.js`, `signs.js` y `vida.js` con cambios
posteriores de `main`. En `main` los letreros se reescribieron y ya no está el recuerdo de anchos de texto de `signs.js`.
