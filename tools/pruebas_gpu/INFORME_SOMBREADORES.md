# Sombreadores más livianos

Medido en Chromium sin ventana con SwiftShader, a 640×360 y `?q=lo`, comparando con `main` de antes (`9e9acb2`) en la misma página y con la cámara
quieta. Los tiempos solo sirven para comparar entre sí: **no son milisegundos de una gráfica de verdad**.

## Resultado

- Suelo: **11 % a 17 % menos** a 2 m en barrio. La meta era 35 %: **no se cumple**.
- Edificios del centro: **12 % a 15 % menos**. La meta era 25 %: **no se cumple**.
- Ciudad lejana: **52 % a 70 % menos vértices** donde hay ciudad alrededor. La meta (la mitad) se cumple.

## Por lugar (15 h; negativo = más rápido; lecturas de textura por píxel)

| Lugar | Altura | Suelo: tiempo | Suelo: lecturas | Centro: tiempo | Centro: lecturas | Ciudad lejana: tiempo | Ciudad lejana: vértices (miles) |
|---|---|---|---|---|---|---|---|
| centro | 2 m | -14 % | 13,3 → 11,6 | -15 % | 7,0 → 6,6 | -44 % | 316,3 → 95,6 |
| centro | 120 m | -12 % | 10,4 → 9,4 | -12 % | 10,7 → 10,3 | -39 % | 316,3 → 120,2 |
| Maipú | 2 m | -15 % | 13,4 → 11,6 | — | — | -12 % | 11,0 → 3,5 |
| Maipú | 120 m | -12 % | 10,3 → 9,4 | — | — | -21 % | 11,0 → 4,4 |
| barrio con árboles | 2 m | -14 % | 14,1 → 12,2 | — | — | -41 % | 257,6 → 91,9 |
| barrio con árboles | 120 m | -12 % | 10,5 → 9,6 | — | — | -39 % | 254,8 → 101,7 |
| otro barrio | 2 m | -14 % | 13,4 → 11,6 | — | — | — | — |
| otro barrio | 120 m | -12 % | 10,4 → 9,5 | — | — | — | — |
| cerro | 2 m | -11 % | 10,8 → 9,7 | — | — | -37 % | 257,6 → 103,4 |
| cerro | 120 m | -9 % | 9,8 → 9,0 | — | — | -35 % | 257,6 → 103,5 |
| Cajón del Maipo | 2 m | -15 % | 12,7 → 11,0 | — | — | — | — |
| Cajón del Maipo | 120 m | -13 % | 10,7 → 9,7 | — | — | — | — |
| nieve (invierno) | 2 m | -15 % | 13,8 → 11,9 | — | — | — | — |
| nieve (invierno) | 120 m | -9 % | 10,2 → 9,4 | — | — | — | — |
| rural | 2 m | -16 % | 13,8 → 11,9 | — | — | — | — |
| rural | 120 m | -12 % | 10,6 → 9,6 | — | — | — | — |

La foto satelital no se pudo bajar (sin red): las lecturas son sin ella. Con una textura inventada en su lugar, el suelo lee
1,9 más por píxel, antes y después, y la imagen sigue idéntica.

## Qué cambió

1. **Suelo** (`shaders.js`): donde la imagen de zona cubre del todo, ya no se lee la del core que igual reemplazaba.
2. **Suelo**: donde la capa de la calle cubre del todo, ya no se leen las otras cascadas de calles.
3. **Centro** (`urban.js`): los muros ya no leen el ruido grueso, que solo usan el suelo y los techos.
4. **Ciudad lejana** (`city.js`): los dos triángulos de cada cara comparten sus esquinas (un tercio menos de vértices).
5. **Ciudad lejana**: no se mandan las caras que miran para el otro lado. La lista se rehace cuando la cámara se mueve 25 m o
   sube o baja 2 m (unos 2 ms cada vez en esta máquina). Agregado al unir: volando, el margen crece con la velocidad
   para no rehacerla más de unas dos veces por segundo. Los centros de esquí quedan enteros porque tienen aleros abiertos.

**Ojo:** mientras se hacía este trabajo, `main` recibió (commit `5222b63`, no lo hizo esta sesión) los cambios 1, 2 y 3 y el
programa de medición. Ya están publicados. Los de la ciudad lejana (4 y 5) están solo en esta rama. Al unirla con `main` chocan
solo `en_pagina.js` y `medir.mjs` (vale la versión de esta rama).

No se tocaron `patio`, `vera`, `veredas.js` ni los archivos de la otra sesión.

## Diferencia de imagen

8 lugares × 2 alturas × 15 h, 19,5 h y 22 h; además en calidad alta (Maipú, 2 m).

- Suelo y centro: idénticos, salvo 1 píxel en 1 (cerro, 120 m, de noche).
- Ciudad lejana: entre 0 y 8 píxeles distintos por vista (menos de 0,004 %), algunos con mucha diferencia. Son caras de
  **espaldas** que hoy ganan a la de frente (empate de profundidad entre edificios pegados). Ahora se ve la correcta.
- Muy cerca de un edificio lejano (`node tools/pruebas_gpu/caras.mjs`, 198 puntos) la diferencia puede ser de media pantalla:
  hoy, con la profundidad logarítmica calculada por vértice, la pared de atrás **se cuela por encima** de la de adelante.
  Ahora casi no pasa. De 312 mil píxeles distintos, 20 no son de caras de espaldas.
- Con la cámara **dentro** de un edificio lejano (el juego no la deja ahí) antes se veían las paredes por dentro; ahora no todas.

## Descartado (menos de 5 %, o cambia la imagen)

| Idea | Medido |
|---|---|
| Meter en `if` los bloques que se multiplican por cero (cerro, estratos, ripio, nieve, rurales…) | 527 → 533 ms: nada |
| Programa aparte con `#define` para ciudad plana | solo ahorraría esos mismos cálculos: nada |
| Camino corto para calzada completa | lo de abajo pesa 8 %: saltarlo cambia la imagen (calculado, no medido) |
| Ruido con `textureLod` en vez de `textureGrad` | la mitad del tiempo, pero cambia 47 mil píxeles |
| Pendiente del relieve desde el vértice | una lectura menos, solo 2 % |
| `textureGrad` dentro de `if` para el ruido del centro | más lento (164 → 310 ms); se usó `texture2D` |
| Leer las 11 fichas solo cuando se usan | a lo más 3 % |
| Saltar marcos y balcones con `lejos` | `lejos` llega a 1 recién a más de 1 km: casi ningún píxel |
| No leer el chorreo donde se tapa | a lo más 2 % |
| Dibujar los trozos del centro de cerca a lejos | 4,9 % menos píxeles calculados en 16 vistas |

**Para las metas** falta otra cosa, con un costo que no correspondía decidir aquí. El centro calcula entre 1,2 y 1,7 veces cada
píxel: una pasada previa de profundidad lo evitaría, pero agrega órdenes de dibujo y hay que repetir los recortes de rejas y
arcos. En el suelo, lo que queda son sobre todo las 6 lecturas de ruido, y bajarlas cambia la imagen.

## Falta comprobar en una gráfica de verdad

- Los milisegundos. SwiftShader exagera el peso de las lecturas de textura y casi no muestra el de los cálculos, así que
  las ideas de los `if` conviene volver a medirlas ahí.
- En Windows (Direct3D), el `if` del ruido del centro puede quedar aplanado: la imagen es la misma, pero sin ganancia.
- La foto satelital real.
- Tirones al volar, cuando se rehacen las listas de la ciudad lejana.
- `?teselas=1` no se probó.

## Cómo repetir

Sin `--ref` se compara con `origin/main`, que ya trae los cambios 1 a 3.

```
node tools/pruebas_gpu/medir.mjs --ref 9e9acb2 --salida medidas.json   # todo, unos 10 minutos
node tools/pruebas_gpu/medir.mjs --lugares maipu --horas 15 --alturas 2 --solo terreno
node tools/pruebas_gpu/medir.mjs --foto-falsa --calidad hi
node tools/pruebas_gpu/caras.mjs                            # caras de la ciudad lejana
```
