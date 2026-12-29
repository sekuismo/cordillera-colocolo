# Ferias libres: datos de partida

`ferias.json.gz` = `{ferias, calles, quioscos}`. Coordenadas del juego en metros: `x = (lon + 70,8) × 92.700` (al este), `z = (−33,05 − lat) × 110.922` (al sur).

- `ferias` (512; 415 con x ≥ 0, que es donde hoy hay mundo): `comuna, nombre, lugar, x, z` (el punto declarado, no siempre en el centro de la feria), `norte, oeste, sur, este` (calles que la limitan, texto libre: a veces dice "X entre Y y Z" en los cuatro), `dias` y `horario` (texto libre), `puestos` y `calles` (ids de `calles` que se nombran en el texto o que están a menos de 90 m).
  Fuente: Catastro de Ferias Libres 2025, Sercotec, sección Datos Abiertos de su Explorador Territorial.
- `calles`: `id → {n: nombre, h: tipo de vía, ow: sentido único, ln: pistas, p: [[x, z], …]}`. OpenStreetMap, ODbL.
- `quioscos` (482): `shop=kiosk`, `amenity=marketplace` y vendedores de calle de OpenStreetMap, ODbL.
