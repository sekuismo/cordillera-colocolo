# Árboles de la calle

`src/arbolado.js` (formas, reparto, ancho, taza y poda) y `src/arbolado_glsl.js` (lo que se dibuja). `?arbolado=0` deja todo como antes.

## Qué se hizo
- **Formas nuevas:** jacarandá, ciruelo de flor, tilo, melia, olmo, aromo, ceibo, quillay, tuya y eucalipto con hojas. Pimiento y sauce ahora cuelgan.
- **Qué va dónde:** mezcla fija por grupo de comunas, ancho de calle y edad del barrio. Donde el mapa o una foto traen la especie, mandan.
- **Copas:** ancho mínimo por especie, más hondas, matas más grandes y con hojas de borde irregular, polvo del verano, contraluz y paso libre por debajo.
- **Base:** taza con solerilla, tronco encalado en algunas cuadras, raíces, tutores en los árboles chicos y troncos de a lo más unos 65 cm.
- **Poda** en V (o mocha) al lado de los cables.
- **Ciprés gigante:** era el eucalipto (y el álamo en la ciudad): un huso liso sobre un tronco gris de más de 1 m. El eucalipto pasó a copa con hojas y el tronco quedó a escala.
- Donde `calle_viva` dibuja su taza quebrada no se pone otra.

## Criterio
| # | Meta | Resultado | |
|---|---|---|---|
| 1 | Mismos árboles (x, z, alto); casas y cierros iguales | 950 zonas, 11.366.578 árboles, 0 distintos; 0 zonas con casas o cierros distintos | cumple |
| 2 | Árboles en la foto: 1,25 a 1,5 veces | 1,28 en promedio (por vista, 1,14 a 1,44) | cumple |
| 3 | 0 órdenes de dibujo nuevas | en las 12 vistas, igual o menos | cumple |
| 4 | Triángulos +10 % como máximo | a lo más +4 % (Peñalolén) | cumple |
| 5 | Ancho de copa; plátano ≥ 0,85 y > 10 m | plátano 0,99 de mediana; de 12 m o más, 15,2 m de ancho | cumple |
| 6 | Copa a 2 m o más del suelo | por la fórmula del sombreador; no medido en la imagen, y alguna hoja suelta baja más | cumple por cálculo |
| 7 | Ninguna taza en calzada ni en casa | 312.160 tazas en 950 zonas, 0 y 0 (sin el corrimiento de veredas) | cumple |
| 8 | p95 por celda ≤ 2 ms | 0,011 ms; elegir especie, 5 µs por árbol. La peor celda suelta, 22 ms (no se aisló la causa) | cumple |
| 9 | 0 KB de datos, código < 30 KB | 0 KB; 14 KB en los dos módulos, más cambios chicos en `props.js` | cumple |
| 10 | Troncos < 1 m y consola sin errores | a lo más unos 65 cm; solo un aviso del Chromium por software | cumple |
| 11 | 15 de 18 calles reconocibles | 13 (juicio mío): La Reina, Las Condes, Quilicura, Independencia y San Bernardo se ven con árboles genéricos | **no cumple** |

## Qué es supuesto
Solo la posición y la altura vienen de datos (y la especie donde la trae el mapa o una foto).
- La mezcla de especies, los anchos, los colores y las formas: a ojo, sin conteos.
- La comuna es el grupo de `casas_vivas.js` (alto, medio, popular, pueblo); la edad del barrio, la distancia a la Plaza de Armas.
- La poda supone que el tendido va por el costado en que parte `postes.js`; no mira dónde quedó cada poste.
- Qué árbol lleva cal, taza o poda: sorteo fijo por lugar.

## Qué no se probó
- **Gráfica Intel y teléfono: el costo por cuadro no se midió.** Es el riesgo principal: no hay más triángulos, pero las matas son más grandes y se pintan más píxeles. Conviene medirlo antes de publicar.
- Tutores y poda mocha: no los vi en ninguna vista. La poda en V se ve poco.
- Otoño, invierno y primavera (solo diciembre).
- La huella se revisó con `revisa.mjs` (usa el arnés de `tools/huella`), no con `dorada.mjs`.

## Para quien integre
- Hay dos módulos nuevos; no se tocaron `archivos.json`, `index.html` ni `sw.js`.
- `data/casas_vivas.bin` (587 bytes, ya se pedía) ahora se espera antes del botón de jugar.
- OSM aún manda jacarandá y melia a «parasol» y ciruelo y tilo a «caduco medio» (`build_arboles.py`, no se cambió).

## Puntos para comparar con fotos
0° = norte, crece hacia el este.

| # | Comuna | x | z | rumbo |
|---|---|---|---|---|
| 1 | providencia | 17590.5 | 42078.1 | 343 |
| 2 | nunoa | 18770.2 | 44586.3 | 279 |
| 3 | santiago | 12509 | 44737.3 | 179 |
| 4 | lascondes | 21098 | 40772.6 | 339 |
| 5 | vitacura | 19828.2 | 37819.9 | 209 |
| 6 | lareina | 23413.3 | 43514.5 | 187 |
| 7 | penalolen | 23354.4 | 47893.3 | 120 |
| 8 | laflorida | 19988.8 | 52823.3 | 268 |
| 9 | puentealto | 21132.3 | 60722.8 | 84 |
| 10 | sanmiguel | 13845.7 | 49369 | 286 |
| 11 | maipu | 3457.2 | 50693.4 | 89 |
| 12 | pudahuel | 5015.6 | 43766.8 | 90 |
| 13 | quilicura | 6603.7 | 34613.4 | 284 |
| 14 | recoleta | 14810.8 | 39445.3 | 268 |
| 15 | independencia | 12666.3 | 40469.5 | 269 |
| 16 | estacioncentral | 9881.7 | 45609 | 178 |

## Láminas
En `laminas/`: izquierda `?arbolado=0`, derecha ahora. 18 calles y dos cerros.

![](laminas/lamina_1.jpg)
![](laminas/lamina_2.jpg)
![](laminas/lamina_3.jpg)
![](laminas/lamina_4.jpg)

Para repetir: `node tools/arbolado/capturas.mjs vistas.json carpeta [--sin] [--mide]` y `node tools/arbolado/revisa.mjs` (ver su encabezado).
