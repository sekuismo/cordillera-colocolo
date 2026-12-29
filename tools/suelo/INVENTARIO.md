# Lo que el juego ya dibuja en el suelo, entre la fachada y la calle

No se repite ni se tapa nada de esto.

| Qué | Dónde | Cómo |
|---|---|---|
| Solera (con amarilla), vereda en paños de 1,2 m y franja de pasto, tierra o pavimento (35 %) | `src/veredas.js`, `data/veredas/` | mallas por baldosa de 256 m |
| Bandejón angosto (pavimento, tierra o pasto) | `src/veredas.js` | mismo sombreador |
| Losas de acceso de auto y bocas de calle interior | `src/accesos.js` | sobre la vereda |
| Ciudad a nivel de calle del centro (baldosa de 40, paseos, soleras, demarcación, mobiliario) | `src/urban.js` | no se toca |
| Calzada, eje, línea de borde, parches oscuros de ruido, losas de hormigón de OSM, huellas y bermas, pasos de cebra | `src/overlay.js` y sombreador del terreno | texturas en cascada |
| Calles interiores, pasajes, ciclovías y senderos | `data/interiores.bin` en `overlay.js` | pintura |
| Patios de manzana: cemento, baldosa, pasto y un 8 % de lotes de tierra; orillas «a medio construir» en tierra | sombreador del terreno, `src/data.js` | por cobertura de suelo |
| Plazas y parques (pasto, maicillo, solerillas, muebles) | `src/plazas.js`, `data/plazas/` | mallas encima |
| Canchas, estacionamientos, ferias, equipamiento | sus módulos | mallas encima |

No había: pasto regado ni seco en la franja, maicillo ni adocreto, cámaras, hoyos, grietas ni manchas de aceite, ni veredas distintas fuera del centro.
