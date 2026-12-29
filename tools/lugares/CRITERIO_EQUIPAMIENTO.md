# Criterio: edificios de uso público (escrito antes de medir; no se cambia)

"Lugar" es una institución ya juntada (punto, terreno y edificio repetidos cuentan una vez), dentro de las zonas del juego.

| # | Meta | Cómo se mide |
|---|---|---|
| 1 | Lugares con edificio propio, a lo menos: colegio 1.200, templo 900, tienda 350, salud 200, bomberos 90, policía 30, público 150, universidad 150, deporte 100 | cuenta del generador |
| 2 | De los lugares con contorno OSM que no son torre, villa, centro ni algo hecho a mano, ≥ 85 % con edificio propio | cuenta del generador |
| 3 | 0 muros ni rejas nuevas sobre calzadas (muestra cada 0,5 m) | `revisa_equip.mjs` |
| 4 | 0 edificios nuevos montados sobre otro nuevo (más de 3 m²) y 0 sobre una casa, torre o villa que quede en pie (más del 20 % de ella) | `revisa_equip.mjs` |
| 5 | A lo más 1 orden de dibujo nueva en cada una de 12 vistas (el tope pedido es 2) | navegador, con y sin `?equip=0` |
| 6 | Triángulos nuevos por cuadro ≤ 140.000 en calidad alta y ≤ 70.000 en liviana, en las 12 vistas | navegador |
| 7 | Armado: mediana ≤ 2 ms y percentil 95 ≤ 3 ms por cuadro con trabajo (Node, sin tarjeta gráfica); el peor se informa | `mide_equip.mjs` |
| 8 | Datos nuevos ≤ 700 KB comprimidos en total; antes de jugar solo el índice, ≤ 5 KB | tamaño de `data/equip/` |
| 9 | La huella solo pierde casas y cierros que quedan bajo un edificio nuevo, su acceso o su reja nueva; nada más cambia | `huella_equip.mjs` |
| 10 | Con `?equip=0` no se pide ningún dato nuevo y no hay órdenes nuevas | navegador |
| 11 | Consola sin errores | navegador |
| 12 | ≥ 24 lugares mirados antes y después (6 colegios, 5 templos, 4 tiendas, 3 bomberos, 3 de salud, 3 otros) y en todos los "después" se reconoce la clase | láminas, juicio propio |
