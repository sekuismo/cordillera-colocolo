# Inventario: lo que el juego YA dibuja sobre tránsito

| Qué | Dónde | Qué hace hoy |
|---|---|---|
| Autos y micros andando | `src/vida.js` (`Rodado`) | Pistas sobre la calle dibujada, sentido de OSM, giros con curva, siguen al de adelante, luces de freno, micros por la derecha con detención en paraderos (6 de 10 veces), frenan ante el animal. Hasta 52 autos y 14 micros a 230 m |
| Semáforo que obedecen | `vida.js` `_rojo` | Reloj propio de 40 s en TODO cruce de dos direcciones, haya o no semáforo. No mira ninguna luz dibujada |
| PARE y ceda | — | No los obedecen |
| Luces de semáforo dibujadas | `src/objetos_calle.js` (Mapillary), `src/urban.js` (centro, OSM) | **Fijas**: cada poste nace rojo o verde según su posición y no cambia nunca |
| Señales PARE y ceda | `src/letreros.js` (OSM) | Poste y placa |
| Pasos de cebra y líneas de detención | `src/overlay.js` (`data/cruces.bin`, OSM) | Pintados en la calzada |
| Siluetas y colores | `src/autos2.js` | city, hatch, sedán, SUV, camioneta, furgones, camión, taxi, colectivo, 3 micros. Sin marcas ni patentes |
| Estacionados | `estacionados.js`, `estacionamientos.js`, `vida.js` | No se tocan |
| Ciclovías | `src/bordes.js` (líneas y separadores) | Sin bicicletas andando por ellas |
| Peatones | `src/gente.js`, `vida.js` | Solo por vereda, paseo y plaza: nunca cruzan la calzada |
| Motos, bicis, camión de la basura y del gas, furgón escolar | — | No hay tránsito de ninguno |
| Bocina | `src/audio.js` | No hay |

No se repite: modelos de auto y micro, postes de semáforo, señales, pintura de calzada ni estacionados.
