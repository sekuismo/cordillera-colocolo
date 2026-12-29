# Lo que el juego ya dibuja sobre el tendido (antes de tocar nada)

- `src/postes.js`: poste de hormigón (8,9 m; 11,4 m con media tensión) cada 36 m, brazo y luminaria con halo de noche,
  cruceta con 3 aisladores, transformador (14 % de los de media tensión), rollo de cable (13 %), farol doble en avenidas,
  farol metálico y sin cables donde hay muchas torres o junto a autopistas. Cables: 1 atado grueso, 1 haz de hilos finos,
  a veces otro atado, baja tensión (3 a 5), media tensión (3), cruces en esquinas y hasta 4 acometidas por poste.
- Tres órdenes por trozo de 512 m: postes, halos y cables (instancias).
- `src/casas_vivas.js`: antenas y platos en casas (no se toca).
- `src/urban.js`: el centro no lleva postes. `src/infra.js`: torres de alta tensión (no se toca). `src/rieles.js`: catenaria.
- `src/objetos_calle.js` y `src/monumentos.js` se corren para no quedar metidos en un poste (leen `cells[].postes`).
- Rama `claude/nube-calle` (todavía no está en `main`): pega en los postes afiches (1,2–2,0 m), carteles de oficios (2,3–2,7 m),
  cajas de telecomunicaciones con bajada (3,0–4,4 m) y zapatillas. Por eso aquí **no** se hacen afiches, y las cajas nuevas
  van a 4,5 m o más.
