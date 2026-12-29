# Criterio (escrito antes de medir; no se cambia después)

"Hay" = lo de `osm.json.gz` que cae dentro del núcleo del juego (donde hay zonas con casas), fuera del rectángulo del centro
(`urban.js`), sin repetidos (punto y contorno del mismo lugar cuentan una vez) y sin lo subterráneo o entubado.

1. **Cuántos quedan puestos, sobre los que hay**
   - cementerios ≥ 95 %; antenas (`mast`/`tower` de comunicaciones e iluminación) ≥ 90 %; subestaciones (contornos al aire libre) ≥ 80 %
   - plantas solares de suelo ≥ 90 %; invernaderos ≥ 80 %; silos ≥ 80 %; estanques ≥ 75 %; chimeneas ≥ 80 %
   - tranques que hoy no se dibujan ≥ 85 %; canales y acequias (largo a la vista que hoy no se dibuja) ≥ 70 %
   - obras: todas las que no tengan edificio del juego encima
2. **0 cosas sobre la calzada** y **0 montadas en casas** (revisado por programa sobre la geometría que se dibuja, a menos de 4 m del suelo).
3. **Órdenes de dibujo:** a lo más 2 nuevas en cualquiera de 12 vistas. **Triángulos:** a lo más 150.000 más en calidad alta y 60.000 en liviana.
4. **Armado:** el percentil 99 de `campo.update` ≤ 2 ms por cuadro (CPU del equipo de prueba); se informa el peor.
5. **Datos:** ≤ 500 KB comprimidos en total; antes del botón de jugar, solo el índice (≤ 6 KB) y lo de las zonas de partida que lo necesiten.
6. **Huella:** solo salen casas (y sus cierros) y árboles que queden bajo algo nuevo; con `?campo=0` la huella es idéntica.
7. Desde la calle se entra a cada cementerio por una abertura del muro (revisado por programa).
8. Consola sin errores; 24 lugares o más con lámina antes y después, miradas una por una.
