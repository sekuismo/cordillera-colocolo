# Pruebas automáticas

## Cómo se usa
```
cd tools && npm ci && npx playwright install chromium   # una vez
npm test                                                 # Node, huella y juego
npm run test:nodo | test:huella | test:juego             # por separado
npm run huella:guarda                                    # después de un cambio querido en casas, cierros o árboles
```
En GitHub corren en cada empuje a `main`, y a mano en cualquier rama desde Actions > pruebas > Run workflow (`.github/workflows/pruebas.yml`, 13 trabajos). Solo lectura, sin secretos, acciones fijadas por SHA, y un empuje nuevo cancela la corrida anterior. Nada llega al sitio.

## Pruebas y duración
Corrida e0c6368 en GitHub, entera en verde (segundos de prueba, sin contar la preparación de la máquina).

| Trabajo | Qué revisa | s |
|---|---|---|
| nodo | sintaxis e imports, `.p`, precargas y `archivos.json`, zonas y comprimidos, alturas, calles, muros y bordes, `sw.js` (15 pruebas que ya había) | 33 |
| huella 1 a 4 | casas, cierros, árboles y villas de las 950 zonas, con tabla de qué cambió en cuál | 17–21 |
| juego: carga | carga, parte y dibuja | 50 |
| juego: colocolo, puma, cóndor | caminar, saltar, correr; el cóndor despega | 127, 100, 147 |
| juego: viajes, ciudad y bordes | 10 puntos (ciudad, cordillera y cuatro bordes): en el suelo, libre y pudiendo andar | 261, 194 |
| juego: paneles | cada panel, pausa, mapa y «Viajar aquí», hora | 168 |
| juego: memoria | 5 idas y vueltas Maipú–centro | 218 |

Todas las pruebas del juego vigilan: errores y avisos de consola, excepciones, archivos perdidos, pedidos a internet y `getError` de WebGL.

**Corrida local** (4 núcleos, mismo código): `npm test` sale con 0 en 468 s; 38 pruebas de Node, la huella y las 8 del juego (6,5 min, de a dos).

## Criterio
| # | Meta | Resultado |
|---|---|---|
| 1 | `npm test` sale con 0 | **Cumple** |
| 2 | ≤ 90 s por programa y ≤ 6 min la corrida | **No cumple.** Node y huella sí; en el juego solo «carga» baja de 90 s (el resto, hasta 261 s). La corrida completa tomó entre 5 y 7,3 min |
| 3 | 0 errores, 0 archivos perdidos, 0 WebGL | **No cumple** estricto: el juego pide archivos que no existen (error 1). Lo demás, 0 |
| 4 | 10 de 10 puntos firmes y libres | **Cumple**, con una salvedad: en una corrida, en un punto de Maipú el juego tomó la calle por agua (error 2, ya arreglado) |
| 5 | Memoria ≤ +10 % | **Cumple**: 1175→1203 geometrías, 34→35 texturas, 736→757 MB (local) |
| 6 | Huella igual entera y en 4 partes | **Cumple**, tras fijar el reparto (ver abajo) |
| 7 | 5 de 5 roturas | **Cumple** |
| 8 | Sin cambios en el juego | **Cumple** |

## Roturas a propósito (todas deshechas)
| Rotura | La detectó |
|---|---|
| Llave de más en `src/turno.js` | sintaxis y carga |
| Zona `4_10.bin` cortada | comprimidos, lectura de zonas y huella (casas 24.320 → 0) |
| Las casas dejan de chocar (`props.collide`) | jugador: «quedó dentro de la casa» |
| `defensas.bin` pedido con otro nombre | carga: 404 |
| Error en un sombreador de `shaders.js` | carga: `Shader Error` y avisos de WebGL |

Además, al traer `main` la prueba de paneles cayó sola con el mapa nuevo (pide teselas a OpenStreetMap y cambió el lienzo). Se actualizó: las teselas se contestan en la prueba.

## Errores del juego encontrados
1. **Pide `data/corre/` de zonas que no lo tienen.** En el poniente (`-4_14` a `-3_16`) da 404. No se ve nada raro, son pedidos perdidos. Repetir: `?q=lo`, viajar al borde poniente y mirar la pestaña Red. Las pruebas lo anotan como «conocido».
2. **Suelo plano = agua, también en calles (arreglado en `main`, versión 26hm).** El agua ahora sale de los ríos y lagunas del mapa, y las pruebas de viaje ya no lo perdonan: si vuelve, salen en rojo. Era así: el gato «nada» (se hunde y va más lento) donde la pendiente del relieve da cero. Repetir: `?q=hi`, en la consola `__juego.player.teleport(3744, 43260)` (Pudahuel) y luego `__juego.player.swimming` da `true`. En Node, sobre una muestra de calzada en 3 km: Pudahuel 24 %, Maipú 6 %, centro 4 %.

Al arreglar el primero, quitar su excepción en `juego/comun.mjs` (`CONOCIDOS`).

## Cosas a saber
- **Huella**: cuántos cierros salen en una zona depende de cuáles se armaron antes en el mismo proceso (`3_8`: 42.179 sola, 42.162 después de `3_9`). Por eso las 4 partes son fijas y cada una va en un solo proceso. Un cambio en una zona puede mover unos pocos cierros en otra de su misma parte.
- En una rama que cambie casas, cierros o árboles, la huella va a salir en rojo: es el aviso. Se declara en `declarados.json` (formato de `huella/compara.mjs`) o se guarda de nuevo.
- `archivos.json` y las precargas atrasadas solo botan la corrida en `main` y en el computador; en una rama corrida a mano salen como omitidas.
- `npm test` se detiene en el primer grupo que falla. Las pruebas de `sw.js` necesitan el commit `11556dd` (un clon sin historia no lo tiene).
- En las pruebas la imagen de alta resolución va apagada. Mientras esperan una carga dejan de dibujar y apuran el armado con `props._work`: no miden fluidez.

- Cada prueba del juego tiene 8 minutos de plazo. Con 4 no quedaba margen: en una máquina lenta de GitHub, memoria y viajes por la ciudad se pasaron, aunque el juego no estaba más lento (memoria tardó 2,0 min antes y después, medida en un mismo computador).

## Supuesto
- Chromium por software y calidad liviana (`?q=lo`) representan lo que se rompe; no dicen nada de la gráfica Intel.
- Alturas de referencia: Plaza de Armas 565 m, San Cristóbal 850 m, San José de Maipo 965 m (± 25 m).

## No se probó
- Windows, teléfono, control, pantalla táctil, calidad alta en navegador.
- La huella de las 16 zonas del poniente (la herramienta solo arma `data/zones/bin`); sí se revisa que se lean.
- El buscador de direcciones del mapa (pide a internet) y la foto aérea.
- Correr a mano desde GitHub (`workflow_dispatch`): el botón aparece cuando el flujo está en `main`.

## Sobre el encargo
No hay láminas ni los 16 puntos: el encargo los cambia por la tabla. Las capturas de cada corrida quedan en `pruebas/resultados/` (no se suben).
