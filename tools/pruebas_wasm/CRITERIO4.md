# Criterio: menos trabajo del procesador en cada cuadro

Escrito antes de medir y de cambiar nada. No se modifica después.

**Qué se mide** (`node tools/pruebas_wasm/cuadro.mjs`): el juego real en Chromium por software, con el procesador
frenado 4×, en 4 lugares (centro, Maipú, Puente Alto, San Bernardo). No se dibuja: `renderer.render` solo actualiza las
matrices de la escena, como haría three.js.

- **ms de JavaScript por cuadro:** lo que dura el cuadro del juego más las tareas propias que corren entre dos cuadros.
  Mediana y percentil 95, quieto y caminando 300 m.
- **Bytes pedidos por cuadro**, quieto y caminando (muestreo del montículo, contando lo ya recogido).
- **Tiempo hasta que termina de aparecer todo** desde que se llega al lugar.

Cada medición se corre 3 veces alternando antes y después. De cada lugar se toma la mediana de las 3, y el resultado es
el promedio de los 4 lugares.

**Se cumple si:**

| Medida | Meta |
|---|---|
| Caminando, mediana de ms por cuadro | al menos 25 % menos |
| Caminando, percentil 95 | al menos 40 % menos |
| Quieto, bytes por cuadro | al menos 60 % menos |
| Tiempo hasta que aparece todo | sube a lo más 15 % |

**Además, sin excepción:** huella dorada idéntica; al quedarse quieto, las mismas mallas y conteos; las mismas capturas en
al menos 6 vistas (salvo hojas, nubes y gente); sin errores en consola.
