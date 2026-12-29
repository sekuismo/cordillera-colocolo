# Criterio de la segunda pasada (escrito antes de tocar el código; no se cambia después)

Valen las definiciones de `CRITERIO.md` (cruce, altura libre, calzada). "Antes" es `origin/main` (50d56a4).

- **Solo agua:** puente que cruza río o canal y en el que `mide.mjs` no encuentra ningún cruce con calzada ni con otro
  puente por debajo. También cuentan como intocables los del Cajón del Maipo y los de `BRIDGE_STYLES`.
- **Recorrido malo:** caminando por un paso elevado, en cualquiera de los dos sentidos, hay un salto de más de 0,35 m
  (escalón) o se termina más de 1 m bajo el eje (se pasó a otro tablero). Regla del jugador y `deckAt` del juego.
- **Peor paso:** el `next()` más largo del generador de armado (`Infra._arma`) de todas las celdas, en Node, en un
  proceso nuevo; se toma la menor de 3 pasadas para sacar el ruido del equipo.

| # | Meta | Antes |
|---|---|---|
| 1 | Cruces con menos de 4,5 m libres ≤ 50 | 157 |
| 2 | Recorridos con escalón ≤ 5 | 24 |
| 3 | Recorridos que pasan a otro tablero ≤ 10 | 44 |
| 4 | Pilares en una calzada o en el agua: 0 | calzada 0; agua sin medir |
| 5 | Puentes solo agua o intocables con otro perfil que con `?puentes=0`: 0 | 0 |
| 6 | Triángulos de infra ≤ +8 % (≤ 1.102.000) y no más órdenes de dibujo por celda | 1.020.614; máx. 2 |
| 7 | Peor paso ≤ 15 ms | sin medir |
| 8 | Choques: se informa. Atravesar un muro, pilar o baranda a pie: 0 en las pruebas; quedar atrapado subiendo: 0 | se atraviesan |
| 9 | Casas, árboles y cierros que dejan de dibujarse: se informan, y solo los que corta un tablero o un relleno | 0 |
| 10 | El resultado no depende del orden en que se calculan los puentes (3 órdenes) | cumple |
