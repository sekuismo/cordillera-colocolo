# Lo que el juego ya dibuja en edificios y techos

| Dónde | Qué trae | Qué no trae |
|---|---|---|
| `city.js` + `fachadas_tipos.js` (torres de 5 pisos o más) | balcones, vanos, cortinas y luces de noche calculados en el sombreador sobre muro plano; caja de sala de máquinas desde 9 pisos | antepecho, equipos, estanques, cosas en los balcones, acceso |
| `conjuntos.js`, fichas (torres una a una) | balcones con volumen, zócalo, marquesina en algunas, parapeto, cuerpos sobre el techo, algunos toldos | equipos, cosas en los balcones |
| `conjuntos.js`, villas (Frei, Olímpica) | pasillos, balcones, escaleras exteriores, caja de escala en torres | ropa, plantas, estanques |
| `urban.js` (centro) | ventanas, balcones de fierro, locales, marquesinas, sala de máquinas sobre 18 m | equipos de clima, carteles, antenas |
| `props.js` (blocks de 3 y 4 pisos) | mismo sombreador de fachadas, techo plano liso | todo lo demás |
| `galpones.js` | portones, ventanas altas, planchas traslúcidas pintadas en el techo | equipos, extractores |
| `equipamiento.js` (supermercados y tiendas) | volumen, franja, letrero, techo liso | equipos en el techo |
| `casas_vivas.js`, `calle_viva` (rama aparte) | antenas, platos, aire y detalles de **casas** | nada en blocks ni torres |

No se repite: sala de máquinas de las torres de 9 pisos o más y del centro, parapetos de fichas y centro, escaleras de las villas, hitos (`nube-hitos`), locales (`nube-barrio`), barandas de calle (`nube-bordes`).
