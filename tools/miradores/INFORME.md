# Miradores: la vista de Santiago desde los cerros

`?miradores=0` deja todo como antes. Se activa solo mirando desde un cerro o en vuelo (cámara entre 22 y 45 m sobre la
mediana del terreno a 1,5 km); a pie en la ciudad vale 0.

## Qué se hizo
- **Ciudad de lejos** (sombreador del suelo): donde había manzanas color arena ahora hay techos de teja, zinc, losa y galpón,
  copas, calles de trama y barrios de distinto tono. Sin texturas nuevas.
- **Sombras de torres**: 6.941 edificios de 7 pisos o más, una sola orden de dibujo. Se notan con sol bajo o en invierno; en
  las tardes de verano son cortas y casi no se ven.
- **Esmog**: capa baja, más densa en invierno y al amanecer, con borde visible desde arriba; la lluvia la barre.
- **Cerros**: matorral en laderas sur y quebradas, filos más claros. El cambio es sutil; a 20 km casi no se nota.
- **Miradores del mapa**: baranda, banca y atril sin texto en 165 puntos (`data/miradores.json`).

Láminas en `laminas/`: `antes_despues_1.jpg`, `antes_despues_2.jpg`, `invierno_y_miradores.jpg`, `calle.jpg`.

## Criterio (`CRITERIO.md`)
| meta | resultado | |
|---|---|---|
| 1. A pie igual (≤ 0,5 % de píxeles) | ≤ 0,01 % en 4 calles; `?miradores=0` contra el original, 0,00 % | cumple |
| 2. Detalle de la ciudad lejana +25 % | +1 % en promedio (de −6 % a +28 %) | **no cumple** |
| 3. Esmog: borde visible, invierno al amanecer más denso, poco tras lluvia | 1,21e-4 contra 2,05e-5 en verano; tras lluvia 5 % | cumple |
| 4. Miradores puestos ≥ 70 % de los de cerro | 165 de 169 (194 en OSM: 5 ya hechos a mano, 20 en plano) | cumple |
| 5. Choques 0 | 0 en 676 piezas | cumple |
| 6. Órdenes +2 y triángulos +60.000 | +1 o +2; +28 a +29 mil, en 12 vistas | cumple |
| 7. Armado ≤ 2 ms por cuadro (Node) | p95 1,3 ms; máximo 3,1 ms en un cuadro | **no cumple** (por el máximo) |
| 8. Datos < 30 KB y 0 antes de jugar | 3,5 KB (1,5 comprimidos), se piden al partir | cumple |
| 9. Huella de las 950 zonas igual | igual | cumple |
| 10. Consola sin errores propios | solo falla la foto aérea (bloqueada en este entorno) | cumple |

Sobre la meta 2: la medida cuenta contraste fino, y antes había líneas de calle oscuras sobre fondo claro; además el esmog
quita contraste. A ojo se gana en 2 a 4 km (se leen techos); a 8 km o más la mejora es poca y en Renca sigue pálida.

## Qué es supuesto
- Qué techo, copa o galpón va en cada lote: sorteo fijo por lugar, teñido con la foto satelital. No son las casas reales.
- Densidad, altura y color del esmog, y cuánto dura limpio tras la lluvia.
- Dónde va el matorral (orientación y forma del relieve, no un mapa de vegetación).
- El diseño de baranda, banca y atril, y hacia dónde miran (lo más bajo). Solo la posición es de OpenStreetMap.

## Qué no se hizo o no se probó
- No se midió en una gráfica Intel ni en un teléfono. Por software, con miradores cada cuadro tarda entre 1 y 7 % más.
- No se probó volando ni caminando seguido: que nada aparezca de golpe está resuelto con transiciones, no visto en movimiento.
- Sin senderos, ciclistas ni antenas nuevas: senderos y antenas ya estaban; no tengo ciclistas de cerro en el mapa.
- Overpass está bloqueado aquí: solo se usó el OpenStreetMap que ya venía en el repositorio.
- Las bancas y barandas nuevas no chocan: se atraviesan.
- La prendida por altura alcanza 2,8 % de los puntos de calle probados (calles en cerros o junto a ellos).

## 16 puntos para comparar con fotos (x, z, rumbo)
| lugar | x | z | rumbo |
|---|---|---|---|
| Cumbre San Cristóbal, Costanera | 15540 | 41625 | 70 |
| Cumbre San Cristóbal, suroriente | 15540 | 41625 | 135 |
| Cumbre San Cristóbal, sur | 15540 | 41625 | 180 |
| Terraza Bellavista, sur | 15385 | 41732 | 180 |
| Terraza Bellavista, poniente | 15385 | 41732 | 250 |
| Santa Lucía, sur | 14501 | 43380 | 180 |
| Santa Lucía, oriente | 14501 | 43380 | 90 |
| Cerro Blanco, suroriente | 14325 | 41010 | 135 |
| Renca, suroriente | 8246 | 37780 | 135 |
| Manquehue, sur | 20193 | 33362 | 180 |
| Manquehue, oriente | 20193 | 33362 | 90 |
| Calán, poniente | 24371 | 38666 | 250 |
| Calán, oriente | 24371 | 38666 | 90 |
| Chena, norte | 6393 | 60498 | 0 |
| San Ramón, poniente | 33484 | 48339 | 270 |
| San Ramón, oriente | 33484 | 48339 | 90 |

## Programas
`capturas.mjs` (vistas), `activa.mjs` (dónde se prende), `genera.mjs` (datos de miradores), `revisa.mjs` (choques y tiempos).

## Con la foto aérea (29-12, con `main` al día)

Se comparó `?miradores=0` contra miradores con la foto en vivo de Esri en 4 vistas (cumbre 70 y 180, Renca 135, Manquehue 180).

- La foto cubre unos 4 km alrededor. Ahí ya se ven techos y calles de verdad: miradores casi no aporta, y mezclaba un 30 % de
  lotes sorteados encima. **Corregido**: donde hay foto, lotes y matorral sorteados se retiran del todo.
- Más allá de la foto es donde ayuda: los llanos color arena pasan a leerse como ciudad (Manquehue +11 % de detalle).
- El esmog aclara lo lejano. Detalle en la franja de ciudad, contra `?miradores=0`: cumbre 180 −6 %, cumbre 70 −4 %,
  Renca −7 % (antes de corregir, −12 %), Manquehue +11 %. La meta 2 (+25 %) sigue sin cumplirse.
- Armado, repetido en Node: máximo 3,4 ms en un cuadro. La meta 7 (2 ms) sigue sin cumplirse.
- 950 zonas iguales a `main`; 0 choques en 676 piezas; 15 de 15 pruebas de publicación.

**Falta en Intel** (Google Chrome, nada más abierto; unos 15 minutos). San Cristóbal, Renca y Manquehue:

    node tools/mide_real.mjs --apaga miradores=0 --lugares "15540,41625,70;15540,41625,180;8246,37780,135;20193,33362,180"
