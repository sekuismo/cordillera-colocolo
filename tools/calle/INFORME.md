# Detalles chicos de la calle

`src/calle_viva.js` (con `calle_viva_poner.js` y `calle_viva_atlas.js`). `?calle=0` lo apaga.

## Qué se hizo
- **Cierros:** número de casa junto al portón, buzón, timbre o citófono, nicho de medidores, carteles («cuidado con el perro», «no estacionar», «se arrienda», «se vende»), malla de sombra, planchas, ligustrina asomada.
- **Muros de casas:** aire acondicionado, calefont con ducto, cañería de bajada, caja de fibra, alarma.
- **Vereda:** tapas de cámara y de agua, sumidero y baldosa podotáctil en esquinas, taza de árbol quebrada, hojas, maceteros, neumáticos pintados, bolones, conos, sacos, cartones, tocones, silla junto a locales; bolsas y contenedores solo de 19:30 a 8:00.
- **Postes:** afiches sin texto, carteles de gasfíter, fletes, clases y electricista, cajas de telecomunicaciones, zapatillas.
- **Entradas con caseta:** número grande, citófono y macetones.

## Criterio
| # | Meta | Resultado | |
|---|---|---|---|
| 1 | 950 zonas sin nada flotando, dentro de casa, en calzada ni sin paso | 0 fallas en 4,26 millones de celdas | cumple |
| 2 | 15 de 18 lugares con detalles reconocibles | 17 (juicio mío; en Colina casi no se ve) | cumple |
| 3 | A lo más 2 órdenes nuevas | 1 en las 30 vistas | cumple |
| 4 | 60 mil triángulos en alta, 20 mil en liviana | máximo 4,2 mil (18 vistas) y 1,7 mil (12 vistas) | cumple |
| 5 | Armado p95 ≤ 2 ms | 1,6 ms alta, 1,4 liviana; el peor cuadro, 8,6 ms | cumple |
| 6 | 0 KB de datos, código < 80 KB | 0 KB y 55 KB | cumple |
| 7 | `?calle=0` como antes; huella igual | sin módulo ni errores; 950 zonas iguales a main | cumple |
| 8 | Consola sin errores | solo falla de red: la foto satelital de Esri está bloqueada en este entorno | cumple |

Sobre el 2: en las láminas a 4 o 5 m lo que más se ve es el número, los carteles, el timbre y los medidores. Lo de la vereda sale salteado.

## Qué es supuesto
Todo menos dónde están los paños, casas, veredas, postes, palmeras y casetas que ya dibujaba el juego.
- **Los números de casa son inventados:** el repo no trae `addr:housenumber`. Crecen con la distancia a la Plaza de Armas, pares a un lado e impares al otro.
- Qué casa lleva qué, colores, medidas y cantidades: sorteo fijo por lugar, según el sector (grupo de `casas_vivas.js`; «comuna antigua» = a menos de 9 km del centro y no del grupo alto).

## Qué no se hizo
- Ya existía: protecciones en ventanas, púas y concertina, antenas y platos, rollos de cable, caseta y barrera.
- Falta: ropa, bicicletas y mallas en balcones; toldos de casas; canaletas; rebaje real de solera (solo la baldosa); manchas y parches de calzada (se dejó al sombreador del suelo).
- Nada en el centro a nivel de calle (`urban.js`), teselas, torres ni blocks.
- Nidos de cotorra: el código está, pero salen 2 en toda la región. En la práctica no se ven.

## Qué no se probó
- Teléfono real y gráfica Intel: todo se midió con Chromium por software, sin sombras de casas y árboles.
- Chocar caminando contra lo nuevo (el paso de 1,2 m sí lo revisa el programa).
- Zapatillas: no apareció ninguna en las vistas; no las he visto dibujadas.
- `revisa.mjs` no carga postes, casetas, canchas, ferias ni equipamiento. Los postes se revisaron en las 30 vistas (0 separados); las exclusiones de canchas, ferias y equipamiento no tienen revisión automática.
- `revisa.mjs` tarda cerca de 3 minutos con 4 procesos, no 1.

## Revisar
- `node tools/calle/revisa.mjs` (o con `--zonas 4_12`).
- `node tools/calle/capturas.mjs carpeta --antes`.

## 16 puntos para comparar con fotos
(x, z del juego; rumbo 0 = norte, creciendo al este)

| Lugar | x | z | rumbo |
|---|---|---|---|
| puente alto | 20550.8 | 61064.2 | 303° |
| la pintana | 15528 | 59088.1 | 137° |
| maipu | 4089.5 | 51110.8 | 132° |
| quinta normal | 9755.3 | 42474.4 | 44° |
| nunoa | 18908.6 | 45374 | 224° |
| providencia | 16885.3 | 43004.4 | 299° |
| las condes | 21325.8 | 40479.1 | 119° |
| la florida | 19946.7 | 53244.3 | 310° |
| yungay | 11855 | 43211.4 | 124° |
| recoleta | 14684.8 | 39530.8 | 309° |
| san bernardo | 9076.2 | 60465.7 | 325° |
| colina | 11556.4 | 16957.9 | 224° |
| penalolen | 23635.9 | 48255.9 | 334° |
| cerro navia | 6022.4 | 41398.4 | 319° |
| independencia | 12805.6 | 40469.6 | 130° |
| lo espejo | 10199.6 | 52467.2 | 347° |

## Láminas
En `laminas/`: los 18 lugares, `antes_despues.jpg`, `primeros_planos.jpg` (al atardecer) y `caseta.jpg`.
