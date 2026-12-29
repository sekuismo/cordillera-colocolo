# Criterio de rieles y aeropuerto (escrito antes de medir; no se cambia después)

Se mide con `tools/rieles/mide.mjs` (datos y geometría, en Node) y `tools/rieles/vistas.mjs` (juego real, Chromium por software).

1. **Vía puesta**: ≥ 95 % de los km de `railway=rail` de OSM que no van en túnel y caen dentro del mundo del juego.
2. **Cruces a nivel**: ≥ 95 % de los `level_crossing` de OSM sobre vía puesta quedan con paño a ras, cruz de San Andrés,
   luces y barrera; 100 % de los `crossing` peatonales quedan a ras y con rejas. La calle se puede cruzar a pie.
3. **Nada encima**: 0 casas cuyo contorno toque el ripio (2,5 m a cada lado del eje), andén, pista, rodaje o losa; 0 árboles
   a menos de 3 m del eje de una vía o sobre pista, rodaje o losa. (Torres de `skyline.json` y villas no se sacan: se cuentan aparte.)
4. **Rasante**: el riel nunca queda bajo el terreno; fuera de puentes, el 99 % de los puntos queda a ≤ 1,5 m sobre él.
   Se informa el máximo.
5. **Órdenes de dibujo**: en 12 vistas, ≤ 2 órdenes nuevas por los rieles y ≤ 2 por el aeropuerto. Triángulos antes y después
   informados; lo nuevo ≤ 250 mil triángulos en calidad normal.
6. **Armado**: trabajo repartido; la mediana del cuadro en que se arma algo ≤ 2 ms y el percentil 95 ≤ 4 ms (Node).
7. **Datos**: lo nuevo en `data/` ≤ 400 KB comprimido; antes del botón de jugar solo índices (< 10 KB).
8. **Consola sin errores** y `?rieles=0&aeropuerto=0` deja las zonas igual que antes (misma huella).
