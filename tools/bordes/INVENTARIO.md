# Qué dibuja ya el juego sobre rejas, barandas y bordes

No se repite ni se tapa nada de esto.

| Qué | Dónde |
|---|---|
| Rejas, muros y cercos que OSM trae como línea | `rejas.js`, `data/rejas/` |
| Cierros inventados o vistos en foto delante de las casas | `cierros.js`, `cierros_vistos.js` |
| Rejas de edificios de uso público (colegios, etc.) | `equipamiento.js` |
| Reja en el contorno de patios de micros, con caseta | `estacionamientos.js` (`cosas.rejas`). Automotoras, bodegas y los demás estacionamientos no tienen |
| Cierros de canchas, juegos; rejas y muros de cementerios, subestaciones, obras | `canchas.js`, `campo.js` |
| Bolardos, rejas, muros y setos dentro de plazas y parques | `plazas.js` |
| Guardavías y barreras de hormigón de autopistas | `defensas.js`, `data/defensas.bin` |
| Pantallas acústicas (donde dicen OSM o las fotos) y pórticos | `autopistas.js` |
| Barreras de brazo | `barreras.js` |
| Barandas de puentes, pasarelas y viaductos | `infra.js`, `puentes.js`, `paisaje.js` |
| Cierro de la vía del tren y del aeropuerto | `rieles.js`, `aeropuerto.js` |
| Postes, tendido, guardavías de camino | `roadside.js` |
| Solera, franja, vereda y suelo de bandejón angosto | `veredas.js`, `data/veredas/` |
| Ciclovías pintadas en el suelo, pasos de cebra y cruces | `overlay.js`, `data/interiores.bin`, `data/cruces.bin` |
| Semáforos, grifos, vallas, basureros, bancas, quioscos | `objetos_calle.js` |
| Bicicleteros y mobiliario de OSM | `monumentos.js` |
| Centro (cuadrado de `urban.js`), cuadras de Blender | no se tocan |
| Rama `nube-calle` (aún no está): conos, neumáticos pintados, maceteros, bolones, tapas, sumideros | no se repiten |
| Rama `nube-hitos` (aún no está): 38 edificios con sus rejas | no se pone reja de recinto a menos de 2 m de una línea de OSM; los hitos quedan para la fusión |

## Lo que sí falta
Barandas peatonales, bolardos y setos en bandejones, rejas delante de automotoras, bodegas, chatarrerías y obras, segregadores de ciclovía, pilotes de esquina, rejas de árbol, muros donde la autopista da a las casas y mallas sobre ella.
