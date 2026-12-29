# Criterio (escrito antes de medir; no se cambia después)

Candidatos: lo que el generador puede sacar del mapa del repo, fuera del centro hecho a mano. Lo mide `tools/bordes/revisa.mjs` sobre `data/bordes/`.

| # | Meta |
|---|---|
| 1 | Esquinas de avenida con semáforo con baranda o pilotes: 50 % o más |
| 2 | Colegios con frente a avenida (o calle a menos de 14 m de su contorno) con baranda: 40 % o más |
| 3 | Automotoras, bodegas, chatarrerías y obras con frente a calle que quedan con cierro (nuevo o ya puesto): 70 % o más |
| 4 | Kilómetros de bandejón (de 1 m o más de ancho) con algo encima: 50 % o más |
| 5 | Ciclovía junto a calzada con segregador: 70 % o más |
| 6 | Choques: 0 piezas sobre calzada, casa, vía, cancha, monumento, puesto de estacionamiento, edificio de uso público o feria; 0 a menos de 2 m de una reja de OSM; 0 barreras que corten una calle, un paso peatonal o un pasillo; en vereda, 1,2 m libres |
| 7 | A lo más 2 órdenes de dibujo nuevas en 12 vistas |
| 8 | Triángulos nuevos: 60 mil o menos en calidad alta, 25 mil en liviana, en las 12 vistas |
| 9 | Armado: p95 de cada paso 2 ms o menos |
| 10 | `data/bordes/` 1,5 MB o menos; índice 5 KB o menos |
| 11 | Huella (`dorada.mjs`) igual en las 950 zonas; `?bordes=0` no pide el módulo |
| 12 | Consola sin errores del juego |
| 13 | 14 o más de 18 lugares donde lo nuevo se reconoce a la altura de los ojos (juicio mío) |
