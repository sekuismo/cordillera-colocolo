# El suelo entre la fachada y la calle

Interruptor: `?suelo=0` deja todo como antes. Sin mallas, texturas ni datos nuevos: son reglas en los sombreadores.

## Qué se hizo
- **Franja junto a la vereda** que era de tierra: pasto regado en el oriente; en el resto, pasto seco, cubresuelo, maicillo o adocreto, y algo de tierra. El bandejón angosto igual.
- **Borde de calles sin vereda** (hasta unos 3,5 m, y las bermas anchas): maicillo, losa de hormigón o asfalto; hormigón en las calles angostas. Las calles se marcan en un canal libre de las texturas que ya pintaban (`overlay.js`).
- **Resto de la tierra urbana** (patios de tierra y orillas «a medio construir»): pasto seco, o regado en el oriente.
- **Calzada:** parches, grietas transversales, tapas de cámara, hoyos chicos, manchas de aceite y pintura gastada.
- **Veredas:** baldosa de 40 en el centro, paños de 60 cm en barrios antiguos, hormigón en el resto; paños reparados y raíces (dibujadas).
- La Pintana, Lo Espejo y Bajos de Mena conservan su tierra (sí reciben el desgaste de calzada y las veredas).

Código: `src/suelo_calle.js`, con líneas sueltas en `shaders.js`, `veredas.js` y `overlay.js`. No se tocó `main.js` ni `props.js`.

## Criterio
| # | Meta | Resultado | |
|---|---|---|---|
| 1 | Tierra a menos de 12 m: menos de la mitad | ver `TABLA.md`: baja 90 % (de 6.238 a unas 640 ha) | cumple |
| 2 | Lo mismo en vistas | 16 vistas: de 3,3 % a 0,23 % de la imagen (−93 %) | cumple |
| 3 | La Pintana, Lo Espejo, Bajos de Mena: baja a lo más 20 % | 13 %, 6 % y 0 % | cumple |
| 4 | 0 órdenes nuevas, triángulos iguales | 0: no hay mallas nuevas; entre corridas varían igual con el mismo código, según lo que alcance a cargar | cumple |
| 5 | A lo más 0,2 ms por cuadro | **no medido en gráfica real.** Por software, +1,1 % en 8 vistas (−1,9 a +3,5 %) | sin verificar |
| 6 | Huella idéntica | 950 zonas iguales a `main` | cumple |
| 7 | Datos ≤ 400 KB, nada antes de jugar | 0 KB de datos | cumple |
| 8 | `?suelo=0` como antes | 15 de 16 cuadros difieren de `main` en 0,08 % de píxeles o menos; en Buin 2,7 %, por los cables que cargan tarde | cumple |
| 9 | Consola sin errores | solo falla de red: la foto satelital de Esri está bloqueada aquí | cumple |

## Cómo leer el 90 %
- El pasto seco y el cubresuelo cuentan como cubiertos. De lejos el pasto seco sigue siendo café amarillento: en una foto podría leerse en parte como tierra.
- El «antes» y el «después» salen de un programa que imita al sombreador; no sabe de plazas, canchas ni estacionamientos, que tapan su suelo.
- La comuna es la de la feria libre más cercana. Las tres zonas de tierra real son rectángulos a ojo, así que también dejan con tierra algo de las comunas vecinas.
- No se repitió la comparación con las 1.200 fotos (tierra 4,8 % contra 0,9 %).

## Qué es supuesto
Todo lo nuevo: qué material va en cada tramo, colores, proporciones, límites del oriente, el centro y los barrios antiguos, y dónde hay parches, grietas, tapas, hoyos y manchas. No sale de fotos ni de OpenStreetMap.

## Qué no se hizo o no se probó
- **Rebajes en las esquinas y rejillas:** no se hicieron (piden saber dónde está la esquina o el borde).
- Las raíces no levantan la geometría.
- Las grietas y tapas van en una grilla, no siguen el eje de la calle: alguna puede quedar al borde.
- Sin la foto satelital por streaming: no se vio cómo se mezcla con ella (con foto, el efecto se apaga a partir de unos 40 m).
- Sin gráfica Intel ni teléfono; de noche o con nieve tampoco. No se hizo `banco.html`.

## Herramientas
    node tools/huella/dorada.mjs . h.json --datos datos --procesos 4
    node tools/suelo/medir.mjs datos antes.json            # y con --nuevo
    python3 tools/suelo/tabla.py antes.json despues.json
    python3 tools/serve.py 8123 &
    node tools/suelo/capturas.mjs salida '' nombre1,nombre2 # '&suelo=0', '&marcatierra'; 16 vistas: unos 5 min

## 16 puntos para comparar con fotos
| lugar | x | z | rumbo (°) |
|---|---|---|---|
| maipu | 4323 | 49622 | 1 |
| puente_alto | 24060 | 57705 | 92 |
| san_bernardo | 9050 | 60167 | 16 |
| estacion_central | 10554 | 45101 | 59 |
| recoleta | 15538 | 40392 | 236 |
| quinta_normal | 8432 | 42999 | 0 |
| la_granja | 16644 | 52174 | 117 |
| las_condes | 28307 | 37891 | 358 |
| colina | 11018 | 25968 | 7 |
| buin | 2538 | 79262 | 218 |
| nunoa | 17655 | 46742 | 267 |
| la_pintana | 15457 | 56914 | 9 |
| lo_espejo | 11617 | 51016 | 28 |
| santiago | 12515 | 45593 | 180 |
| quilicura | 9477 | 31475 | 245 |
| penalolen | 20673 | 49684 | 11 |

## Láminas (antes | después)
`laminas/vistas_1.jpg` a `vistas_4.jpg` (los 16 puntos, en orden), `pasajes_y_veredas_1.jpg` y `_2.jpg`, y `tierra_marcada.jpg` (en magenta, lo que se cuenta como tierra).
