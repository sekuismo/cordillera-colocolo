# Carteles y letreros de la vía pública

`src/carteles.js` (con `carteles_datos.js` y `carteles_pinta.js`), datos en `data/carteles/`. `?carteles=0` lo apaga.

## Qué se hizo
95.238 carteles: 70.516 PARE, 6.793 ceda el paso, 8.507 pasos peatonales, 3.988 «no estacionar», 3.745 de zona de escuela con 30, 730 placas de instituciones que no mostraban nombre, 551 lienzos, 229 camineros y 179 carteles de obra.

## Criterio (`CRITERIO.md`)
| # | Meta | Resultado | ¿Cumple? |
|---|---|---|---|
| 1 | 90 % de las instituciones con nombre o tipo | 9.106 de 9.110 (8.376 ya lo tenían y 730 son nuevas). De las que dependen de `signs.js`, en una muestra de 30 salió el cartel en 29 | cumple |
| 2 | 60 % de los cruces sin semáforo con PARE o ceda | de 16 % a 98 % (12.815 → 77.549 de 79.229) | cumple |
| 3 | 60 % de los colegios con zona de escuela | 2.107 de 2.113 | cumple |
| 4 | 0 choques | 0 en lo que mira `revisa.mjs`. De las plazas hechas a mano solo mira las cuadras; no mira ferias ni lo de `calle_viva`; los postes de luz se esquivan recién en el juego | cumple en lo revisado |
| 5 | ≤ 2 órdenes nuevas | 2 en las 18 vistas | cumple |
| 6 | ≤ 6.000 triángulos | unos 120 como máximo (hay vistas con diferencia negativa o de 1.500 por lo demás que cambia entre cuadros) | cumple |
| 7 | Armado p95 ≤ 2 ms | 0,5 ms (peor 2,8) recorriendo 30 lugares con un navegador; con tres navegadores a la vez, p95 entre 0,6 y 7,5 ms | cumple medido solo |
| 8 | ≤ 600 KB; índice < 5 KB | 499 KB; 1,3 KB | cumple |
| 9 | `?carteles=0` y huella | sin carteles; 950 zonas iguales | cumple |
| 10 | Consola sin errores propios | solo falla la foto satelital (la red de la prueba no la permite) | cumple |
| 11 | 15 de 18 lugares reconocibles | 15, justo (juicio mío). El caminero no tiene texto: sin él serían 14 | cumple |

No se ven bien: La Florida (un cierro de madera tapa el lienzo), La Pintana (un poste de luz tapa en parte el paso peatonal) y La Cisterna (un árbol tapa el final del lienzo).

### Cruces con PARE o ceda, antes → después (comuna aproximada, por el centro más cercano)
Paine 4→97 % · Puente Alto 16→100 % · Maipú 14→99 % · La Florida 12→99 % · San Bernardo 10→99 % · Quilicura 17→99 % · La Pintana 15→99 % · El Bosque 9→99 % · La Granja 15→99 % · Pudahuel 14→98 % · Conchalí 5→99 % · Padre Hurtado 17→68 % · Cerrillos 15→100 % · Buin 21→100 % · Macul 15→99 % · Lo Prado 20→99 % · Peñalolén 6→100 % · Colina 7→99 % · Estación Central 11→99 % · Renca 13→100 % · Las Condes 34→99 % · Cerro Navia 11→99 % · San Ramón 21→99 % · San Joaquín 20→99 % · Lo Espejo 13→99 % · Ñuñoa 32→99 % · Pedro Aguirre Cerda 16→97 % · Huechuraba 13→99 % · Lo Barnechea 38→99 % · Recoleta 19→99 % · La Reina 14→99 % · Santiago 55→94 % · Providencia 43→97 % · Vitacura 43→100 % · Independencia 37→98 % · Quinta Normal 48→99 % · La Cisterna 44→100 % · Pirque 7→99 % · San Miguel 45→100 % · San José de Maipo 6→99 % · Lampa 0→16 % · Peñaflor 0→0 %

## Qué es supuesto
- Posiciones, contornos y nombres de instituciones son de OpenStreetMap. **Qué cruce lleva PARE o ceda, y en qué calle, es inventado**: la más angosta o la que no es avenida. OSM no lo dice.
- Dónde van las señales de escuela, cebra y «no estacionar» (esta, donde el juego ya pinta la solera amarilla).
- Los lienzos y sus textos, los camineros (lugar y dibujo), el cartel de obra, los colores y la forma de las placas.
- La palabra cuando falta el nombre: «COLEGIO», «TEMPLO», «DEPORTIVO», «SERVICIO PÚBLICO», «EDUCACIÓN SUPERIOR», etc.
- Excepción declarada: el poste de las señales va en la orilla de la vereda, junto a la solera.

## No se hizo
- Lomo de toro: los datos del juego no traen ninguno.
- Metro y paraderos: el juego ya tiene tótem en cada acceso mapeado y paraderos con código y recorridos; no se buscaron estaciones sin acceso mapeado.
- Pasacalles, carteles en medianeros, carteles municipales de plazas (ya tienen nombre) y de ciclovías.
- «Se arrienda» y «se vende»: ya los trae `calle_viva`.
- Nombre de calle en los dos sentidos: ya lo hacían las placas del juego.
- Zonas del poniente: sin señales nuevas (no se puede revisar contra sus casas).
- Los letreros que ya escribe `equipamiento_formas.js` siguen sin tildes y no se tocaron.
- `banco.html`: no hizo falta.

## No se probó
- Teléfono real ni gráfica Intel: todo con Chromium por software. No se midió lo que cuesta subir la lámina de textos a una gráfica real.
- Que se lea a 15 m en cada caso; las láminas son de 4 a 22 m.
- Los carteles contra `calle_viva` (llegó con `main` durante el trabajo) ni contra las ramas que aún no entran.
- El letrero de `equipamiento.js` en los 8.376 «ya lo tenían» no se miró uno por uno; alguno puede quedar tapado por su reja.

## Revisar
```
node tools/carteles/mundo.mjs <carpeta>          # unos 45 s, 700 MB
node tools/carteles/arma.mjs <carpeta>           # rehace data/carteles/
node tools/carteles/revisa.mjs <carpeta>         # 1 min, 4 GB de RAM
node tools/carteles/sitios.mjs sitios.json
node tools/carteles/capturas.mjs sitios.json <salida> [--desde 0 --hasta 6]
node tools/carteles/mide.mjs 30
```

## Láminas (antes, después y detalle)
`laminas/laminas_1.jpg`, `_2.jpg` y `_3.jpg`.

## 16 puntos para comparar con fotos
(x, z del juego; rumbo 0 = norte, creciendo al este)

| Comuna | x | z | rumbo | qué hay |
|---|---|---|---|---|
| Santiago | 13920.2 | 46448.6 | 345° | placa «COLEGIO» |
| Providencia | 17721.0 | 40892.0 | 295° | PARE |
| Ñuñoa | 19343.4 | 44520.5 | 77° | zona de escuela |
| Maipú | 2967.0 | 48675.3 | 139° | placa «SERVICIO PÚBLICO» |
| La Florida | 20409.8 | 55173.7 | 156° | lienzo «BINGO SOLIDARIO» |
| Puente Alto | 20782.8 | 59514.2 | 171° | placa «TEMPLO» |
| San Bernardo | 8160.8 | 60484.2 | 7° | obra |
| La Pintana | 16359.4 | 64008.9 | 17° | paso de cebra |
| Estación Central | 9084.2 | 46612.7 | 9° | placa «TEMPLO» |
| Quinta Normal | 10215.9 | 43735.5 | 255° | no estacionar |
| Renca | 8374.5 | 39158.0 | 338° | placa «Colegio de Adultos Laura Vicuña de Renca» |
| Recoleta | 14589.5 | 38659.0 | 359° | caminero |
| Independencia | 12997.9 | 39879.0 | 66° | placa «DEPORTIVO» |
| Peñalolén | 23275.1 | 47983.2 | 190° | ceda el paso |
| La Cisterna | 13359.0 | 51639.4 | 276° | lienzo «FERIA DE LAS PULGAS» |
| Pudahuel | 4346.8 | 46126.7 | 185° | placa «DEPORTIVO» |
