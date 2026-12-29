# Lo que el juego ya dibuja sobre locales (no se repite ni se tapa)

| Módulo | Qué pone |
|---|---|
| `signs.js` + `letreros_estilo.js` | Letrero con el nombre real (cajón, lona, pintado, madera), toldo en ~28 % de algunos rubros, bandera con el nombre en ~27 %, poste si no hay muro, segundo letrero en esquinas. 230 m, 128 letreros. |
| `comercios.js` | Bajo el letrero: marco, zócalo, puerta, vitrina con mercadería pintada, cortina abajo en ~12 % (siempre, sin hora), afiches, toldo de los locales con foto, banderín con pictograma (farmacia, café, etc.). Letrero genérico donde no hay nombre. 170 m. |
| `frentes_local.js` | Casas con local: antetecho, colores y vanos con cortina (rayada), vitrina o puerta, pintados en el sombreador. Sin hora. |
| `ferias.js` | Ferias libres completas. |
| `equipamiento.js` | Supermercados, tiendas grandes, hospitales, colegios, etc. |
| `estacionamientos.js` | Autos al frente de strip centers, paraderos de taxi. |
| `objetos_calle.js` | Quioscos de OSM vistos en foto, refugios de paradero, bancas, basureros, vallas publicitarias (OSM). |
| `letreros.js` | Placas de calle, señales, paradero (poste y tablero), entrada de Metro (poste y rombo). |
| `autopistas.js` | Pórticos, letreros de destino, pantallas acústicas. No hay gigantografías. |
| `gente.js`, `npcs.js` | Gente caminando y detenida. |
| `claude/nube-calle` (aún fuera de main) | Maceteros, neumáticos pintados, sacos, cartones, conos, silla junto a locales, bolsas, afiches en postes. |

**No existe todavía:** nada que cambie con la hora en los locales, mercadería en la vereda, mesas, pizarras, rejas de
atención, muros pintados con el rubro, carros de comida, tótems ni letreros grandes en medianeros.
