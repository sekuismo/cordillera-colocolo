# Plazas y parques por dentro

**Cementerios: no se hicieron aquí**, por `AVISO.md` (ya vienen en `claude/nube-campo`). Dentro de sus contornos no se pone nada.

## Qué se hizo
Hay 6.880 plazas y parques con suelo de pasto a medio secar y peladeros de tierra (a veces explanada de maicillo), senderos de
maicillo, pastelón, adocreto o asfalto con solerillas, círculo central, bancas de hormigón o de fierro y madera, faroles que
se encienden de noche, basureros, arbustos, setos, bolardos, rejas y muros donde lo dice el mapa, letrero con el nombre, y los
baños, techos, bebederos y mesas del mapa. `?plazas=0` lo apaga.

- `src/plazas.js` (juego), `plazas_formas.js` (formas), `plazas_armado.js` (qué va dónde; lo usan juego y generador), `plazas_datos.js`.
- `tools/plazas/arma.mjs` escribe `data/plazas/`. `revisa.mjs` revisa todo (≈1 min), `mide.mjs` mide, `sitios.mjs` + `capturas.mjs` sacan las vistas.
- El archivo guarda contornos, senderos y **un bit por cada propuesta** (cabe o no cabe), no posiciones: por eso pesa poco.
- En `main.js`, 6 líneas. Además: `obstaculos.mjs` exporta `lineas` y `dorada.mjs` guarda también los árboles con `--datos`.

Para rehacer: `node tools/huella/dorada.mjs . h.json --datos <carpeta>`, después `arma.mjs . <carpeta>`, `python verdor.py .` y `revisa.mjs . <carpeta>`.
Hay que rehacerlo si cambian casas, árboles, veredas, canchas, edificios o estacionamientos.

## Criterio
| # | Meta | Resultado | |
|---|---|---|---|
| 1 | ≥ 90 % de plazas y parques con algo | 6.878 de 6.882 (99,9 %); con muebles, setos o rejas, 6.843 (99,4 %). Aparte: 22 en el centro | cumple |
| 2 | ≥ 75 % de las de 500 a 3.000 m² con farol o banca | 4.037 de 4.050 (99,7 %) | cumple |
| 3 | Nada dentro de un cementerio | 0 | cumple |
| 4 | 0 choques | 0 (222.749 cosas, 2 millones de muestras de líneas, 19 millones de triángulos de suelo) | cumple, ver abajo |
| 5 | ≤ 2 órdenes nuevas | +1 de día en 12 vistas; +2 de noche (medido en 1) | cumple |
| 6 | ≤ 120.000 / 45.000 triángulos | máximo visto 32.072 alta y 21.774 liviana; la malla no admite más que el tope | cumple |
| 7 | `update()` p95 ≤ 2,5 ms | 1,6 alta, 1,8 liviana | cumple. Peor cuadro: 3,3 y 6,8 ms (sobre los 2 ms pedidos) |
| 8 | Datos ≤ 700 KB; índice ≤ 5 KB | 578 KB + 1 KB. Antes de «jugar»: `plazas.js`, `plazas_datos.js` y el índice | cumple |
| 9 | Huella igual | 950 zonas iguales; no se quitó ningún árbol ni cierro | cumple |
| 10 | `?plazas=0` y lejos, igual que antes | igual dentro del ruido de `main` contra sí mismo (0,3 % de píxeles) | cumple |
| 11 | Láminas y consola | `laminas/`: 22 lugares antes y después, 3 de noche. Único error: la foto satelital bloqueada en esta máquina | cumple |

Límites del punto 4: a los senderos se les revisa el eje contra casas, calzada, canchas, monumentos, vías y cementerios; no
contra troncos (ya estaban pintados así), y lo que sobra sobre la vereda se recorta en el juego. El suelo se revisa solo
contra la calzada.

## Qué es supuesto
- Del mapa son los contornos, los senderos que existen, los nombres y los muebles que OSM marca. **Todo lo demás es supuesto**:
  formas, colores, cuántas cosas, cada cuánto y dónde.
- **2.510 plazas no tienen ningún sendero en el mapa y se les inventó uno o dos** (`arma.mjs --sin-supuestos` lo apaga).
- Lo verde o seco de cada plaza sale de la foto satelital (`verdor.py`, 4 niveles; el corte entre niveles es a ojo). Dónde caen los
  peladeros es sorteo. En la primera versión era igual en toda la región y en Las Condes quedaba tierra donde la foto muestra pasto.
- El pasto va sobre todo el contorno del mapa, aunque en la realidad esa plaza pueda ser de tierra o pavimento.
- Sin suelo: 199 en cerro y 1 recinto enorme.

## Qué no se probó
- Ni notebook con gráfica Intel ni teléfono: solo Chromium por software. No se midió el costo en la gráfica; el sombreador
  calcula la profundidad en cada píxel y el suelo cubre harta pantalla.
- Con la foto satelital (bloqueada aquí): el pasto la va a tapar dentro de las plazas.
- No se comparó con fotos.
- Choques en el juego: solo las 23 bancas de una plaza. Que los 33 lugares con reja o muro tengan entrada se revisó por programa.
- Las mediciones de órdenes, triángulos y tiempo son de antes de sumar las ferias, la gente y el poniente (Peñaflor, Talagante) de `main`.

## 14 puntos para comparar (rumbo: 0 = norte, crece hacia el este)
| vista | nombre en el mapa | x | z | rumbo |
|---|---|---|---|---|
| Maipú | Plaza del Abrazo | 2234 | 50921 | 267 |
| La Florida | — | 19364 | 51534 | 305 |
| Puente Alto | Plaza Mozart | 21365 | 61318 | 77 |
| Ñuñoa | Plaza Melvin Jones | 19155 | 44589 | 278 |
| San Bernardo | — | 11238 | 60778 | 288 |
| Independencia | — | 13579 | 40999 | 187 |
| Peñalolén | — | 21512 | 47900 | 51 |
| La Pintana | — | 18219 | 58217 | 42 |
| Recoleta | — | 13633 | 40987 | 5 |
| San Miguel | Plaza Manuela Errázuriz | 13091 | 47983 | 188 |
| Las Condes | Plaza Pakistán | 21048 | 39576 | 72 |
| Providencia | Plaza Centenario | 17697 | 42401 | 52 |
| Quinta Normal | Parque Quinta Normal | 10885 | 43624 | 175 |
| Las Condes | Parque Araucano | 20930 | 39177 | 18 |

Las comunas son aproximadas (por coordenadas).
