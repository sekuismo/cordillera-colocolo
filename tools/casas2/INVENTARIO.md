# Lo que el juego ya dibuja de las casas (casas2 no lo repite ni lo tapa)

- `casas_tipos.js`: 6 tipos solo en Providencia, Ñuñoa, La Florida y Puente Alto; todo en el sombreador (colores, ventanas, puertas, protecciones de barrotes, zócalo, pendiente del techo). En el resto, fachada genérica.
- `epoca.js`: clase del SII (época y material) que elige tipo y paleta de fotos. `muro_color.js`: tonos vistos en foto. `materiales.js`: material y color de techo del Censo. `sat.js`: color de techo desde la foto aérea.
- `casas_fichas.js`: techos girados vistos en foto. `casas_fuera.js`: losas que no eran casas. `corre.js`: huellas corridas.
- `casas_vivas.js`: cobertizos, planchas manchadas, chimeneas, platos y antenas (con geometría y sus choques). **casas2 no pone cobertizos de auto ni antenas.**
- `frentes_local.js`: casas con local. `galpones.js`: galpones. `conjuntos.js`: blocks y casas pareadas modeladas. `pueblos.js`: relevadas a mano.
- `cierros.js`, `rejas.js`, `entradas.js`: rejas, muros, portones y plantas del antejardín. **casas2 no pone rejas en el antejardín.**
- `zocalos.js`: muro que baja hasta el suelo en pendiente.
- Otra sesión (`nube-altura`) hace techos y balcones: casas2 solo cambia pendiente y textura del techo de casas de 1 y 2 pisos.

## Antes (casas de 1 y 2 pisos por comuna; comuna aproximada fuera de Providencia, Ñuñoa, La Florida y Puente Alto)

| Comuna | Casas | genérica | fachada continua | pareada población | de villa | chalet | bungalow | ampliada | con local |
|---|---|---|---|---|---|---|---|---|---|
| (fuera) | 277593 | 276783 | 1 | 442 | 1 | 0 | 15 | 0 | 351 |
| Puente Alto | 124892 | 23513 | 5918 | 43401 | 19579 | 0 | 3331 | 28649 | 501 |
| Maipú | 112519 | 79270 | 9 | 28660 | 408 | 0 | 3782 | 0 | 390 |
| La Florida | 85764 | 16061 | 666 | 18091 | 25966 | 1323 | 6032 | 17209 | 416 |
| San Bernardo | 71923 | 61002 | 144 | 7758 | 318 | 0 | 2414 | 0 | 287 |
| Paine | 22800 | 21692 | 2 | 966 | 3 | 0 | 120 | 0 | 17 |
| Peñalolén | 50697 | 44166 | 3 | 4975 | 228 | 0 | 1127 | 0 | 198 |
| Las Condes | 44956 | 37845 | 1 | 88 | 1445 | 0 | 5370 | 0 | 207 |
| Buin | 44635 | 40651 | 65 | 3559 | 37 | 0 | 281 | 0 | 42 |
| Lampa | 37691 | 37028 | 0 | 639 | 0 | 0 | 5 | 0 | 19 |
| Lo Barnechea | 37172 | 36738 | 7 | 205 | 15 | 0 | 132 | 0 | 75 |
| Colina | 36472 | 34506 | 9 | 1773 | 18 | 0 | 74 | 0 | 92 |
| Quilicura | 33698 | 27568 | 3 | 5468 | 40 | 0 | 263 | 0 | 356 |
| Santiago | 30523 | 26356 | 693 | 72 | 377 | 0 | 281 | 0 | 2744 |
| La Reina | 29077 | 26051 | 7 | 110 | 756 | 0 | 1963 | 0 | 190 |
| Ñuñoa | 28111 | 4814 | 2084 | 5259 | 5553 | 4074 | 4064 | 1789 | 474 |
| El Bosque | 28088 | 23906 | 24 | 1243 | 356 | 0 | 2373 | 0 | 186 |
| Renca | 26710 | 22295 | 55 | 3035 | 203 | 0 | 1024 | 0 | 98 |
| Estación Central | 25300 | 19178 | 84 | 2231 | 560 | 0 | 3005 | 0 | 242 |
| Pudahuel | 24749 | 19621 | 24 | 3481 | 278 | 0 | 1104 | 0 | 241 |
| San Joaquín | 24227 | 19522 | 197 | 545 | 847 | 0 | 2725 | 0 | 391 |
| Pirque | 24233 | 23738 | 0 | 492 | 0 | 0 | 1 | 0 | 2 |
| Cerro Navia | 23823 | 18710 | 25 | 2624 | 403 | 0 | 1746 | 0 | 315 |
| Cerrillos | 23641 | 17844 | 2 | 4055 | 169 | 0 | 1490 | 0 | 81 |
| Recoleta | 23122 | 19068 | 104 | 810 | 604 | 0 | 2259 | 0 | 277 |
| Vitacura | 22561 | 18288 | 0 | 2 | 1110 | 0 | 2845 | 0 | 316 |
| La Cisterna | 22030 | 18468 | 84 | 520 | 462 | 0 | 2228 | 0 | 268 |
| Huechuraba | 21779 | 19868 | 6 | 1050 | 91 | 0 | 645 | 0 | 119 |
| La Pintana | 21769 | 17721 | 2 | 3176 | 156 | 0 | 596 | 0 | 118 |
| Macul | 20664 | 16631 | 1 | 962 | 398 | 0 | 2520 | 0 | 152 |
| Conchalí | 20537 | 15215 | 23 | 838 | 866 | 0 | 3375 | 0 | 220 |
| Quinta Normal | 19780 | 16837 | 100 | 426 | 448 | 0 | 1690 | 0 | 279 |
| San Miguel | 19842 | 17043 | 71 | 431 | 654 | 0 | 1473 | 0 | 170 |
| Chicureo | 19037 | 19025 | 0 | 1 | 1 | 0 | 1 | 0 | 9 |
| La Granja | 17805 | 14221 | 5 | 2100 | 207 | 0 | 1153 | 0 | 119 |
| Lo Espejo | 17442 | 15857 | 6 | 229 | 121 | 0 | 1153 | 0 | 76 |
| San Ramón | 16986 | 13463 | 44 | 1324 | 352 | 0 | 1546 | 0 | 257 |
| Providencia | 15559 | 1815 | 1572 | 2655 | 3137 | 4333 | 1027 | 0 | 1020 |
| Independencia | 15522 | 13558 | 104 | 201 | 517 | 0 | 822 | 0 | 320 |
| Pedro Aguirre Cerda | 13990 | 11268 | 19 | 302 | 880 | 0 | 1424 | 0 | 97 |
| Padre Hurtado | 12924 | 12342 | 0 | 511 | 4 | 0 | 55 | 0 | 12 |
| Lo Prado | 11002 | 8150 | 16 | 1101 | 200 | 0 | 1425 | 0 | 110 |
| Calera de Tango | 9381 | 9072 | 0 | 292 | 0 | 0 | 2 | 0 | 15 |
| San José de Maipo | 6960 | 6817 | 9 | 105 | 1 | 0 | 14 | 0 | 14 |
| Tiltil | 4354 | 4354 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

## Después (`resto` son las que quedan como antes: fuera de comuna, con local, ficha, zona rural, más de 420 m²)

| Comuna | adobe | inglesa | chalet | bungalow | corvi | dfl2 | villa80 | social | auto | mediterranea | condominio | chilena | campo | solida | villa2000 | resto |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| (fuera) | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 245281 |
| Puente Alto | 0 | 9 | 19 | 123 | 12535 | 3610 | 15974 | 31673 | 15791 | 0 | 0 | 0 | 0 | 20578 | 7772 | 16814 |
| Maipú | 0 | 1 | 700 | 3056 | 19183 | 19307 | 9456 | 19287 | 1243 | 0 | 0 | 0 | 0 | 20962 | 6252 | 13101 |
| La Florida | 0 | 2 | 1573 | 2165 | 7151 | 17556 | 11627 | 7097 | 3419 | 0 | 0 | 0 | 0 | 14551 | 9197 | 11429 |
| San Bernardo | 0 | 17 | 26 | 215 | 12291 | 3946 | 3666 | 15020 | 3218 | 0 | 0 | 0 | 0 | 18224 | 3639 | 11481 |
| Paine | 0 | 0 | 362 | 4 | 2633 | 60 | 103 | 315 | 462 | 0 | 0 | 3696 | 26531 | 12617 | 496 | 7716 |
| Peñalolén | 0 | 1 | 1732 | 8094 | 3399 | 7170 | 1534 | 2776 | 396 | 4992 | 4599 | 1820 | 0 | 6606 | 1167 | 6413 |
| Las Condes | 0 | 1 | 3027 | 11746 | 1 | 2535 | 0 | 0 | 0 | 9511 | 8993 | 3553 | 0 | 0 | 0 | 5583 |
| Buin | 0 | 1 | 455 | 10 | 2446 | 185 | 187 | 621 | 897 | 0 | 0 | 3091 | 19037 | 9364 | 2598 | 5856 |
| Lampa | 0 | 0 | 595 | 1 | 2066 | 2 | 0 | 318 | 1691 | 0 | 0 | 2912 | 15398 | 7710 | 909 | 6304 |
| Lo Barnechea | 0 | 0 | 2131 | 12095 | 1 | 2240 | 0 | 0 | 0 | 6709 | 6238 | 2500 | 0 | 0 | 0 | 5265 |
| Colina | 0 | 1 | 373 | 4 | 1996 | 51 | 83 | 357 | 789 | 0 | 0 | 2615 | 16377 | 7982 | 1273 | 4573 |
| Quilicura | 0 | 1 | 0 | 2 | 4743 | 1430 | 1786 | 7114 | 2132 | 0 | 0 | 0 | 0 | 7490 | 3368 | 5631 |
| Santiago | 9190 | 1005 | 1413 | 1422 | 1275 | 5701 | 0 | 0 | 405 | 0 | 0 | 0 | 0 | 3481 | 0 | 6617 |
| La Reina | 0 | 4 | 1909 | 7811 | 8 | 1738 | 0 | 0 | 0 | 6099 | 5698 | 2219 | 0 | 0 | 0 | 3611 |
| Ñuñoa | 1762 | 4138 | 4547 | 6453 | 24 | 7084 | 0 | 0 | 0 | 521 | 0 | 0 | 0 | 0 | 0 | 3563 |
| El Bosque | 0 | 9 | 12 | 100 | 4907 | 2624 | 719 | 6083 | 761 | 0 | 0 | 0 | 0 | 7511 | 321 | 5029 |
| Renca | 0 | 17 | 19 | 88 | 5216 | 1688 | 760 | 6554 | 775 | 0 | 0 | 0 | 0 | 6823 | 1011 | 3747 |
| Estación Central | 5076 | 453 | 1518 | 2788 | 856 | 5648 | 0 | 0 | 317 | 0 | 0 | 0 | 0 | 4164 | 0 | 4443 |
| Pudahuel | 0 | 3 | 5 | 31 | 3929 | 1664 | 1261 | 5540 | 944 | 0 | 0 | 0 | 0 | 6425 | 1125 | 3797 |
| San Joaquín | 0 | 93 | 180 | 1104 | 4275 | 5860 | 895 | 1589 | 137 | 0 | 0 | 0 | 0 | 5225 | 688 | 4202 |
| Pirque | 0 | 0 | 237 | 0 | 901 | 1 | 0 | 264 | 444 | 0 | 0 | 1814 | 11583 | 5504 | 80 | 3396 |
| Cerro Navia | 0 | 14 | 25 | 154 | 4310 | 2042 | 640 | 5471 | 520 | 0 | 0 | 0 | 0 | 6872 | 347 | 3477 |
| Cerrillos | 0 | 2 | 105 | 734 | 3878 | 4920 | 1036 | 2910 | 190 | 0 | 0 | 0 | 0 | 6318 | 697 | 2849 |
| Recoleta | 3781 | 448 | 1472 | 3197 | 700 | 5574 | 0 | 0 | 387 | 0 | 0 | 0 | 0 | 4172 | 0 | 3402 |
| Vitacura | 0 | 1 | 1474 | 5753 | 0 | 1076 | 0 | 0 | 0 | 4793 | 4557 | 1766 | 0 | 0 | 0 | 3145 |
| La Cisterna | 0 | 25 | 149 | 1141 | 3181 | 5700 | 628 | 1213 | 212 | 0 | 0 | 0 | 0 | 5689 | 653 | 3411 |
| Huechuraba | 0 | 1 | 368 | 830 | 2872 | 5135 | 1844 | 1408 | 589 | 0 | 0 | 0 | 0 | 4742 | 1556 | 2438 |
| La Pintana | 0 | 0 | 0 | 4 | 3414 | 1154 | 1128 | 5125 | 631 | 0 | 0 | 0 | 0 | 5388 | 437 | 4484 |
| Macul | 0 | 9 | 150 | 1106 | 2714 | 5644 | 763 | 1311 | 230 | 0 | 0 | 0 | 0 | 5288 | 662 | 2794 |
| Conchalí | 0 | 16 | 24 | 210 | 3744 | 3045 | 470 | 3673 | 491 | 0 | 0 | 0 | 0 | 5403 | 231 | 3223 |
| Quinta Normal | 3465 | 376 | 1177 | 2559 | 589 | 4466 | 0 | 0 | 266 | 0 | 0 | 0 | 0 | 3322 | 0 | 3588 |
| San Miguel | 3279 | 521 | 1488 | 2394 | 532 | 4658 | 0 | 0 | 368 | 0 | 0 | 0 | 0 | 3498 | 0 | 3061 |
| Chicureo | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 2242 | 4839 | 9476 | 0 | 0 | 0 | 2480 |
| La Granja | 0 | 1 | 4 | 50 | 3157 | 1423 | 859 | 4227 | 513 | 0 | 0 | 0 | 0 | 4939 | 115 | 2517 |
| Lo Espejo | 0 | 0 | 1 | 6 | 3273 | 1219 | 391 | 3715 | 554 | 0 | 0 | 0 | 0 | 4076 | 166 | 4024 |
| San Ramón | 0 | 7 | 9 | 125 | 3016 | 1634 | 519 | 3440 | 416 | 0 | 0 | 0 | 0 | 4819 | 207 | 2806 |
| Providencia | 896 | 2661 | 2897 | 2931 | 9 | 3469 | 0 | 0 | 0 | 395 | 0 | 0 | 0 | 0 | 0 | 2300 |
| Independencia | 2924 | 395 | 973 | 1550 | 449 | 3487 | 0 | 0 | 240 | 0 | 0 | 0 | 0 | 2351 | 0 | 3153 |
| Pedro Aguirre Cerda | 0 | 64 | 143 | 110 | 2545 | 1704 | 228 | 2673 | 281 | 0 | 0 | 0 | 0 | 3309 | 94 | 2831 |
| Padre Hurtado | 0 | 0 | 0 | 0 | 2427 | 685 | 449 | 2638 | 844 | 0 | 0 | 0 | 0 | 3566 | 381 | 1926 |
| Lo Prado | 0 | 4 | 17 | 62 | 1889 | 1178 | 513 | 2327 | 315 | 0 | 0 | 0 | 0 | 2832 | 113 | 1764 |
| Calera de Tango | 0 | 0 | 157 | 0 | 405 | 2 | 41 | 93 | 308 | 0 | 0 | 798 | 4106 | 1898 | 169 | 1409 |
| San José de Maipo | 0 | 0 | 4 | 4 | 390 | 6 | 5 | 27 | 20 | 0 | 0 | 366 | 3639 | 1718 | 56 | 721 |
| Tiltil | 0 | 0 | 0 | 0 | 882 | 306 | 53 | 918 | 124 | 0 | 0 | 0 | 0 | 1560 | 32 | 483 |

## Repeticiones

Tramos de 4 o más casas iguales seguidas en una calle, fuera de villas: **antes 141**, después 24 (todos en casas que no cambian).
