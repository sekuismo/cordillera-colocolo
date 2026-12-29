# Lo que el juego ya dibuja en materia de árboles (antes de tocar nada)

- **Posición y altura**: árboles de las zonas (`data/zones`, copas medidas 2026 en la zona urbana), más hileras donde no hay copas medidas. Árboles de cuadras modeladas, Plaza de Armas, Plaza Ñuñoa, cumbre y San José, con su especie.
- **Especie**: OSM o foto donde hay (`*_especies.json`, `arboles_observados.json`); en cerros, reglas GBIF; en el resto de la ciudad, mezcla fija de 8 formas (`VEREDA`).
- **Formas** (`data/arboles_formas.json`): plátano (corteza a parches), liquidámbar, parasol (melia/jacarandá), siempreverde urbano, sauce, caduco medio y alto, perenne alto, acacio, pimiento, esclerófilo, espino, peumo, arbustos, 5 palmas (palma chilena entre ellas); altos: álamo («columna»), ciprés, pino, eucalipto.
- **Dibujo**: copa de 48 matas de hojas recortadas, tronco y 3 ramas; malla liviana desde 120 m; tarjetas desde 560 m (`cerros_verde.js`); sombras con la malla liviana (`sombras.js`); estaciones (otoño, invierno, floración).
- **Matas de antejardín** (`_verdes`) y vegetación procedural fuera de las zonas.
- **De otros**: cipreses y palmeras de cementerio (`campo.js`), plazas (`plazas.js`), tazas quebradas, hojas y tocones (`nube-calle`), postes y cables (`postes.js`).

Faltaba: jacarandá, ciruelo de flor, tilo, quillay propio, tuya, aromo, ceibo, olmo y melia; tazas, encalado, tutores, raíces; podas; contraluz; reparto por comuna y ancho de calle.
