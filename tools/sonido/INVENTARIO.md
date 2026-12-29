# Inventario: lo que ya suena (antes de este trabajo)

Todo en `src/audio.js` (generado con Web Audio), más las voces.

| Qué | Cómo | Cuándo |
| --- | --- | --- |
| Música generativa (quena, zampoña, charango, bombo, chajchas) | osciladores y Karplus-Strong | por piezas, con silencios |
| Música grabada (2 mp3 en `data/musica`) | archivo | a veces, en vez de una generada |
| Voces de personajes (`src/npcs.js`, `data/voces`) | mp3 con PannerNode | al acercarse |
| Viento y silbido de altura | ruido filtrado | siempre; sube con altura, velocidad y tormenta |
| Río | ruido filtrado, sin posición | cerca de agua plana (`main.js`) |
| Lluvia y truenos | ruido | con tormenta |
| Grillos | dos osciladores | de noche, bajo 2.600 m |
| Trino genérico de pájaro | oscilador | de día, bajo 2.200 m |
| Derrumbe al resbalar | ruido | en laderas |
| Pisadas | golpe de ruido por animal; solo distingue agua y nieve | cadencia calculada, no sigue a la animación |
| Aleteo, salto, aterrizaje, chapuzón, porrazo | efectos | eventos del jugador |
| Maullido, gruñido, siseo del cóndor | efectos | habilidades |
| Interfaz (clic, hallazgo, cumbre, viaje, turbo, pirueta) | efectos | eventos |

No sonaba nada de: autos y micros, gente, perros, palomas, ferias, parques, Metro, trenes, barreras, iglesias, obras,
colegios, piletas, ni reverberación según el lugar.

Qué se hace con esto: la música, las voces, el viento, la lluvia, los grillos, el trino y los efectos quedan igual.
Lo único que se reemplaza son las **pisadas** (con `?sonido=0` vuelven las de antes).
