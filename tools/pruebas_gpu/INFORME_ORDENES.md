# Menos órdenes de dibujo

**Ojo: estos cambios ya están en `main`** (commit `905d224`, publicado mientras se medía), con el armado además repartido por tiempo. **No hay que unir esta rama**; queda por el programa de medición y este informe.

`main` en `3220bb9`, medido con el mismo programa (incluye además otros cambios posteriores):

| Lugar (a pie) | Órdenes | Triángulos (mil) | render ms | render frenado |
|---|---|---|---|---|
| Centro | 131 | 687 | 1,3 | 5,4 |
| Maipú | 103 | 637 | 1,2 | 4,8 |
| Árboles | 171 | 909 | 1,7 | 6,7 |
| Barrio | 164 | 510 | 1,2 | 5,0 |
| La Florida | 127 | 858 | 1,4 | 6,7 |

Sin errores en consola. La imagen y la huella de `main` no se compararon aquí.

Lo de abajo es la rama contra su base (`9e9acb2`).

Rama `claude/nube-ordenes`. Medido sin tarjeta gráfica (Chromium + SwiftShader, 640 × 360, `?q=lo`), base = `main` en `9e9acb2`.

## Resultado

- **Órdenes:** bajan entre 46 y 67 %. A pie, 120 o menos solo en Maipú (97). Centro 129 y La Florida 124 quedan apenas por encima; Árboles (166) y Barrio (159), lejos.
- **Tiempo dentro de `renderer.render`:** baja entre 25 y 35 %, y entre 22 y 53 % con el procesador frenado 4 veces. **La meta de la mitad no se cumple** (salvo Barrio frenado).
- **Triángulos:** suben entre 5 y 24 %, porque al juntar se descarta menos fuera de la vista. Es el costo que hay que mirar en un teléfono.

## Por lugar (antes → después)

«frenado» = procesador 4 veces más lento. Milisegundos: mediana de 120 cuadros (60 frenado). Órdenes y triángulos (en miles) con gente y autos.

| Lugar | Órdenes | Triángulos (mil) | render ms | render frenado | cuadro ms | cuadro frenado |
|---|---|---|---|---|---|---|
| Centro | 252 → 129 | 581 → 703 | 2 → 1,3 (-35 %) | 7,8 → 5,3 (-32 %) | 3,7 → 3 | 14,1 → 11,8 |
| Centro (70 m) | 245 → 131 | 567 → 699 | 1,8 → 1,2 (-33 %) | 7,3 → 5,4 (-26 %) | 3,3 → 2,8 | 14 → 12,3 |
| Maipú | 258 → 97 | 608 → 665 | 1,7 → 1,1 (-35 %) | 7,2 → 5,6 (-22 %) | 3,3 → 2,7 | 13,6 → 11,9 |
| Árboles | 307 → 166 | 881 → 963 | 2 → 1,5 (-25 %) | 11,4 → 6,2 (-46 %) | 3,6 → 3,1 | 18,6 → 13,5 |
| Barrio | 312 → 159 | 560 → 586 | 1,8 → 1,2 (-33 %) | 10,3 → 4,8 (-53 %) | 3,5 → 2,8 | 17 → 10,5 |
| La Florida | 374 → 124 | 799 → 867 | 2,3 → 1,5 (-35 %) | 12,2 → 6,7 (-45 %) | 4 → 3,2 | 19,4 → 13,8 |

Cada `update`, en ms, frenado (los que no aparecen dan 0,0):

| Lugar | vida | ui | terrain | roadside | conjuntos | árboles lejanos | labels | cat |
|---|---|---|---|---|---|---|---|---|
| Centro | 0,9 → 1,2 | 1,2 → 1,5 | 0,6 → 0,6 | 0,5 → 0,2 | 0,4 → 0,1 | 0,2 → 0 | 0,1 → 0,1 | 0,2 → 0,1 |
| Centro (70 m) | 0,8 → 1 | 1,2 → 1,4 | 0,6 → 0,6 | 0,3 → 0,4 | 0,1 → 0,1 | 0,5 → 0 | 0,5 → 0,4 | 0,1 → 0,1 |
| Maipú | 0 → 0 | 1,6 → 1,6 | 0,6 → 0,7 | 0,7 → 0,9 | 0,5 → 0,6 | 0,6 → 0 | 0,2 → 0,3 | 0,1 → 0,1 |
| Árboles | 0 → 0 | 1,7 → 1,6 | 0,8 → 0,8 | 0,5 → 0,7 | 0,4 → 0,3 | 0,6 → 0 | 0,5 → 0,5 | 0,2 → 0,2 |
| Barrio | 0 → 0 | 1,3 → 1,3 | 0,8 → 0,8 | 0,7 → 0,6 | 0,1 → 0,1 | 0,2 → 0 | 0,5 → 0,3 | 0,2 → 0,2 |
| La Florida | 0,1 → 0,1 | 1,6 → 1,5 | 0,7 → 0,6 | 0,7 → 0,6 | 0,9 → 0,8 | 0,5 → 0 | 0,2 → 0,3 | 0,1 → 0,1 |

Las diferencias de `vida`, `ui`, `roadside` y `labels` son ruido (no se tocaron). El reloj del navegador salta de a 0,1 ms.

## Caminando 100 m (cuadro completo sin frenar, ms)

| Lugar | mediana | p99 | peor | cuadros sobre 6 ms |
|---|---|---|---|---|
| Centro | 3,7 → 3,1 | 14,3 → 15,2 | 15,1 → 18,1 | 55 → 55 |
| Maipú | 3,7 → 3,4 | 15,3 → 17 | 16 → 18,2 | 46 → 37 |
| Árboles | 4,5 → 3,4 | 15,2 → 12,7 | 53,7 → 13,4 | 39 → 15 |
| Barrio | 3,8 → 2,8 | 7,3 → 5,6 | 9,8 → 8 | 9 → 1 |
| La Florida | 5,3 → 3,1 | 18 → 13,2 | 23,8 → 13,7 | 77 → 23 |

**El criterio «nada de más de 6 ms seguidos» no se cumple ni antes ni después.** Los picos son de `render` y están también en la base. En Centro y Maipú el peor cuadro salió 2 a 3 ms más alto (una sola corrida: no sé si es ruido). La foto al final de la caminata es idéntica en los cinco lugares: no hay huecos.

## Qué cambié

1. **Árboles lejanos** (`src/cerros_verde.js`): trozos de 2 km en vez de 512 m. Eran unas 90 órdenes, ahora unas 13. La distancia a cada trozo se mide al árbol más cercano posible, para no dibujar nunca de menos.
2. **Conjuntos** (`src/juntas.js`, nuevo, y `src/conjuntos.js`): las casas repetidas van en una malla instanciada por forma; las cajas de torres sin cargar, en una; las fichas y sus versiones de lejos, en un búfer común con índice de lo que se ve. Se junta por cuadros del mapa (4 km; las cajas, 16 km).
3. **Sombras** (`src/sombras.js`): conocen el desplazamiento de las mallas juntas.

`juntas.js` no está en las precargas de `index.html` (no se tocó): lo agrega `tools/publica/precarga.mjs` al publicar.

## Comprobaciones

- **Imagen:** base contra base da 0. Base contra nuevo da 0 píxeles distintos en los cinco lugares a pie, quietos y después de caminar. Desde 70 m en el centro hay **3 píxeles** (0,001 %) con diferencia de hasta 56 de 255, donde dos superficies coinciden. Cumple el 0,1 %, **no cumple el «ninguno sobre 2»**.
- Irse a otros lugares y volver cinco veces (se sueltan y recargan conjuntos): 0 píxeles distintos de la base.
- **Huella:** las 950 zonas iguales.
- **Consola:** sin errores (salvo la foto satelital, que la red de la prueba no deja bajar).
- **Memoria:** los búferes bajan en los cinco lugares (0,1 a 4,4 MB). El heap baja o queda igual; en una de dos corridas Barrio subió 7 MB y en la otra bajó 2.

## Descartado

- Brújula (`ui.js`) y nombres (`labels.js`) sin reescribir la página si nada cambia: su costo real es 5 a 20 µs por cuadro, menos del 5 %.
- `matrixWorldAutoUpdate` / grupos vacíos: `scene.updateMatrixWorld` toma 10 µs.
- Trozos de árboles de 1 km: 50 mil triángulos menos en el centro, pero 16 órdenes más.

## Lo que queda (no se podía tocar o no rinde)

- `urban.js` (46 a 72 órdenes) y `city.js` (14 a 25) son hoy la mayor parte. Con ellos Árboles y Barrio no bajan de 120. Para `urban`, `THREE.BatchedMesh` sobre sus trozos es lo que probaría primero.
- `veredas.js` y `signs.js`: tampoco se tocaron.
- `roadside` (cables, una malla por celda) e `infra`: 6 a 15 órdenes; juntarlas rinde menos del 5 %.

## Falta comprobar en un equipo de verdad

- Cuadros por segundo en un teléfono: cuánto gana el procesador y cuánto cuestan los triángulos extra.
- Tirones al **llegar** a un barrio con muchas fichas: el búfer común crece y se vuelve a subir entero. Aquí se midió caminando, no la carga.
- Que las sombras de cerca se vean igual al moverse, con otra hora del día.
- Todo se midió a las 15:00; de noche no.

## Cómo medir

```
node tools/pruebas_gpu/ordenes.cjs <copia sin tocar> antes [--camina] [--detalle]
node tools/pruebas_gpu/ordenes.cjs . despues [--camina] [--detalle]
node tools/pruebas_gpu/compara.cjs antes despues
```

Necesita Playwright (`NODE_PATH=$(npm root -g)` si es global). `--detalle` anota cada orden con su módulo, material y geometría. No correr dos medidas de tiempo a la vez.
