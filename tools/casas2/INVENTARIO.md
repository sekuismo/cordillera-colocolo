# Lo que el juego ya dibuja de las casas (casas2 no lo repite ni lo tapa)

- `casas_tipos.js`: 6 tipos solo en Providencia, Ñuñoa, La Florida y Puente Alto; todo en el sombreador (colores, ventanas, puertas, protecciones de barrotes, zócalo, pendiente del techo). En el resto, fachada genérica.
- `epoca.js`: clase del SII (época y material) que elige tipo y paleta de fotos. `muro_color.js`: tonos vistos en foto. `materiales.js`: material y color de techo del Censo. `sat.js`: color de techo desde la foto aérea.
- `casas_fichas.js`: techos girados vistos en foto. `casas_fuera.js`: losas que no eran casas. `corre.js`: huellas corridas.
- `casas_vivas.js`: cobertizos, planchas manchadas, chimeneas, platos y antenas (con geometría y sus choques). **casas2 no pone cobertizos de auto ni antenas.**
- `frentes_local.js`: casas con local. `galpones.js`: galpones. `conjuntos.js`: blocks y casas pareadas modeladas. `pueblos.js`: relevadas a mano.
- `cierros.js`, `rejas.js`, `entradas.js`: rejas, muros, portones y plantas del antejardín. **casas2 no pone rejas en el antejardín.**
- `zocalos.js`: muro que baja hasta el suelo en pendiente.
- Otra sesión (`nube-altura`) hace techos y balcones: casas2 solo cambia pendiente y textura del techo de casas de 1 y 2 pisos.
