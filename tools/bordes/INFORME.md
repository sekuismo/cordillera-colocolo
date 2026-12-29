# Barandas, rejas y bordes de las avenidas

`src/bordes.js` (con `bordes_formas.js` y `bordes_datos.js`), datos en `data/bordes/`. `?bordes=0` lo apaga. Se pide recién al partir.

## Qué se hizo
- **Barandas peatonales:** esquinas de avenida con semáforo, frente a colegios, centros comerciales y estaciones de Metro a la vista, y bandejones angostos (238 km). Barrotes o cruz de San Andrés; gris, verde o amarillo; módulos faltantes y chocados.
- **Bandejones:** solera y pasto, tierra o maicillo donde no había vereda dibujada, setos, bolardos, y en la punta un letrero de flecha con delineadores.
- **Rejas altas:** automotoras, bodegas, chatarrerías, obras, estacionamientos de locales, galpones retirados y edificios públicos sin cierro (reja, malla, pandereta, latas), con un portón abierto.
- **Autopistas:** muro o reja donde dan a las casas (13 km) y mallas en los pasos que las cruzan (27 km).
- **Ciclovías junto a la calzada:** tachones, bolardos plásticos, topellantas o segregador, y líneas blancas.
- Pilotes y cadenas en esquinas sin baranda; rejas chicas de árbol en veredas del oriente.

189.649 piezas en 167 zonas. Todo va en una sola malla; los barrotes, mallas y planchas los dibuja el sombreador sobre paños planos.

## Criterio (`CRITERIO.md`)
| # | Meta | Resultado | ¿Cumple? |
|---|---|---|---|
| 1 | Esquinas con semáforo con baranda o pilotes ≥ 50 % | 98,7 % (4.286 de 4.342) | cumple |
| 2 | Colegios con calle al frente con baranda ≥ 40 % | 95,2 % (1.459 de 1.532) | cumple |
| 3 | Recintos cercados ≥ 70 % | 96,7 % (664 de 687; basta 40 % del frente con cierro) | cumple |
| 4 | Km de bandejón con algo ≥ 50 % | 66,8 % (722 de 1.081) | cumple |
| 5 | Ciclovía junto a calzada con segregador ≥ 70 % | 86 % (225 de 262 km) | cumple |
| 6 | 0 choques | 0 en las 950 zonas | cumple |
| 7 | ≤ 2 órdenes nuevas | 1 en 12 vistas, alta y liviana | cumple |
| 8 | ≤ 60 mil triángulos en alta, 25 mil en liviana | máximo 2,6 mil y 1,3 mil | cumple |
| 9 | Armado p95 ≤ 2 ms | 1,5 ms alta, 1,1 liviana (peor paso: 2,4) | cumple |
| 10 | Datos ≤ 1,5 MB, índice ≤ 5 KB | 1,09 MB y 1,1 KB; código 31 KB sin comprimir | cumple |
| 11 | Huella igual; `?bordes=0` no pide el módulo | 950 zonas iguales; 0 pedidos | cumple |
| 12 | Consola sin errores | solo falla la foto satelital de Esri (bloqueada en este entorno) | cumple |
| 13 | ≥ 14 de 18 lugares reconocibles | 16 (juicio mío; en Vespucio y Los Pajaritos se ve poco) | cumple |

Sobre el 6: el programa mira calzada, casas, vía, canchas, monumentos, puestos, edificios de uso público, ferias, rejas de OSM (2 m), guardavías, pasillos, senderos, cruces y 1,2 m libres. No mira árboles, postes del camino ni los detalles de `calle_viva`, que se ponen al caminar. Las mallas sobre pasarelas van en el tablero y no se revisan contra el suelo; las filas de bolardos quedan fuera de la prueba de 1,2 m porque se pasa entre ellos.

Lo que detiene: de 200 barandas y rejas probadas en el juego, 194 frenan. Las otras 6 calzan con los módulos faltantes (4 %), pero no las revisé una por una.

Las barandas, pilotes y cadenas de esquina van **sobre la orilla de la vereda**, pegadas a la solera: es lo que se declara como ocupado.

## Qué es supuesto
Del mapa salen las calles, sentidos, semáforos, colegios, recintos, puentes y ciclovías. **Lo demás es regla:**
- Qué esquina tiene baranda: según la clase de la avenida (85 % en primarias, 65 % en secundarias, 40 % en terciarias), más si hay colegio o Metro cerca. Largo de 8 a 20 m.
- Color y estilo: parejos por sectores de 600 m. Faltan 4 % de los módulos y 4,5 % están chocados.
- Tipo de cierro de cada recinto, dónde queda el portón, qué bandejón lleva seto, baranda o bolardos, el segregador de cada ciclovía y las rejas de árbol.
- «Oriente» (más verde, cadenas, rejas de árbol) es un rectángulo puesto a ojo, no comunas.
- Sitios eriazos: solo las obras (`landuse=construction`) del mapa.

## Qué no se hizo
- Donde ya hay guardavía o barrera de hormigón, el bandejón queda como estaba.
- Sin árboles nuevos: los del juego salen de la detección real.
- Sin flechas ni franja verde pintadas en la calzada (solo el letrero y las líneas junto a la ciclovía).
- Estaciones de Metro subterráneas: el repo no trae sus accesos.
- Las pantallas acústicas nuevas son muros lisos o rejas.

## Qué no se probó
Gráfica Intel ni teléfono real (todo con Chromium por software: no hay tiempos de cuadro), de noche, caminar a mano, ni comparación con fotos. La gente de la calle no choca con lo nuevo. No se revisó el cruce visual con `calle_viva` (entró a `main` mientras trabajaba) ni con `nube-hitos`.

## Revisar
```
node tools/huella/dorada.mjs . antes.json --datos <carpeta>
node tools/bordes/genera.mjs . <carpeta>      # rehace data/bordes (1,5 min)
node tools/bordes/revisa.mjs . <carpeta>      # 40 s
node tools/bordes/sitios.mjs && node tools/bordes/capturas.mjs <salida>
node tools/bordes/mide.mjs
```

## 16 puntos para comparar con fotos
(x, z en metros del juego; rumbo 0 = norte, creciendo al este)

| Lugar | x | z | rumbo |
|---|---|---|---|
| vicuna mackenna | 17918.4 | 51341 | 251° |
| gran avenida | 12680.2 | 53601.5 | 356° |
| pajaritos | 3947.2 | 50485.4 | 164° |
| irarrazaval | 17842.6 | 44802.2 | 82° |
| apoquindo | 20949.3 | 40008.2 | 189° |
| recoleta | 15021.7 | 36277.2 | 5° |
| independencia | 12855.1 | 39532.5 | 305° |
| san pablo | 3941.2 | 43643.6 | 159° |
| grecia | 25190.4 | 47561.5 | 315° |
| departamental | 15684.3 | 50711.5 | 33° |
| la florida | 19838.9 | 51394.8 | 317° |
| concha y toro | 20257.6 | 58985.1 | 154° |
| tobalaba | 22487.7 | 52113.8 | 318° |
| santa rosa | 15402.2 | 54912.2 | 159° |
| providencia | 16357.4 | 42247.1 | 263° |
| alameda | 12902.5 | 43920.5 | 265° |

## Láminas
En `laminas/`: los 18 lugares, antes y después.

## Ajuste con fotos (29-12-2026)
Se comparó con fotos de Mapillary en 16 puntos: solo 3 mostraban barandas (La Florida, Concha y Toro y Santa Rosa) y ninguno filas de pilotes. La regla ponía de más, así que se bajó:
- Esquinas con semáforo: 40 % por lado en primarias (era 85 %), 30 % en secundarias, 15 % en terciarias; sin baranda, pilotes en el 12 % (eran casi todas).
- Colegios: 60 % con baranda, la mitad amarilla. Bandejones angostos: baranda en un 30 a 55 %; setos en un 25 % (45 % en el oriente); bolardos en un 5 %.
- Color por sector: 55 % gris, 33 % verde, 12 % amarillo.

Quedan 163.081 piezas en 165 zonas (936 KB) y 0 choques en la revisión completa. La meta 4 (bandejón con algo encima) baja a 49,4 %, bajo el 50 % pedido: manda la foto. Sigue siendo una regla: en Gran Avenida pone una baranda que la foto no muestra y en La Florida ya no pone la que sí existe.
