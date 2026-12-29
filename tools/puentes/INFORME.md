# Pasos sobre nivel: informe

## Qué se cambió
- `src/puentes.js` (nuevo): busca qué calzadas cruza cada puente y sube el tablero para dejar 5,1 m libres.
  - **Vehiculares:** pendiente de 7 %, hasta 12 % si no alcanza. El acceso sigue la calle, pasa plano sobre las que cruzan
    y después baja, con hasta 220 m de acceso.
  - **Peatonales:** 2,2 m de ancho. Rampas de 10 a 12 % si caben; si no, escaleras de pendiente 0,5, rectas o dobladas.
  - No toca los que cruzan agua, los del Cajón del Maipo ni los de `BRIDGE_STYLES`.
- `src/infra.js`: tablero, barandas con barrotes, barrera de hormigón, vigas, muros en los rellenos bajos, cabezales y
  pilares. `deckAt` cambia solo para los elevados.
- La malla de infra calcula la **profundidad por píxel** (antes por vértice): desde arriba se veía a través del tablero.
- Postes, placas de calle, semáforos y vallas no se ponen donde atravesarían un tablero. El tráfico de abajo ya no se sube.
- Al caminar sobre un tablero a más de 3,5 m del suelo no chocan los árboles ni las casas de abajo.
- `?puentes=0` deja los puentes como antes (el último punto queda activo igual).

## Criterio (`CRITERIO.md`, sin cambios)
| # | Qué pide | Antes | Después | ¿Cumple? |
|---|---|---|---|---|
| 1 | Cruces bajo 4,5 m ≤ 5 % de los de antes (≤ 95) | 1.916 de 1.922 | **157** (8,2 %) | **No** |
| 2 | Ningún pilar dentro de una calzada | — | 0 | Sí (*) |
| 3 | Ningún escalón > 0,35 m caminando | — | **24** de 801 puentes elevados | **No** |
| 4 | Puentes sobre agua sin cambios | — | 0 de 714 intocables cambiaron | Sí |
| 5a | ≤ 1 orden de dibujo nueva por trozo | máx. 2 | máx. 2 (total 584 → 577) | Sí |
| 5b | Triángulos de infra ≤ +25 % | 960.130 | 1.020.614 (+6,3 %) | Sí |

(*) No cuenta como calzada lo pintado debajo del propio puente ni debajo de otro tablero elevado.

**Punto 1:** 106 de los 157 están en puentes que cruzan agua, que el mismo criterio prohíbe tocar; solos ya pasan el tope
de 95. Varios son viaductos de autopista que hoy se ven mal sobre las calles: conviene decidir si se suben. Sin ellos
quedan 51 (2,7 %).

Peatonales bajas: 877 → 38. Vehiculares: 1.039 → 119.

## Otras comprobaciones
- **Huella dorada:** las 950 zonas dan lo mismo (casas, árboles, cierros y choques).
- **En el juego (`camina.mjs`, Chromium por software):** 12 puentes en los dos sentidos, 22 de 24 recorridos suben y
  cruzan, con el tráfico quitado. Los 2 que fallan son la misma pasarela de Vespucio sur, que topa con un pilar del Metro;
  con `?puentes=0` también topa. La vuelta de un paso vehicular de ese sector llega, pero con un salto de 1,3 m.
- El perfil no depende del orden en que se calculan los puentes (probado con tres órdenes).
- Láminas antes/después de 12 cruces en `laminas/` (abajo y arriba).

## Problemas conocidos
- 44 puentes donde, caminando, se puede pasar a otro tablero montado más abajo (calzadas gemelas superpuestas).
- 9 accesos nuevos quedan bajos sobre vías angostas (semiancho ≤ 1,75 m).
- Bajo los tableros sigue pintada la calle del propio puente en el terreno.
- Los muros, pilares y barandas nuevos no chocan: se atraviesan.
- Árboles y casas junto a los accesos pueden atravesarlos (no se movieron).
- Los pilares del viaducto del Metro pueden quedar dentro de un tablero elevado.

## No se probó
- Teléfono ni tarjeta gráfica real; no hay medición de cuadros por segundo. La profundidad por píxel puede costar algo.
- **Tirones:** en Node, el peor trozo de infra pasa de 81 a 246 ms al armarse (la mediana, de 2,3 a 2,7 ms). Habría que
  repartir ese cálculo antes de publicar si se nota.
- Sombras, noche, calidad alta y foto satelital (la red de la prueba la bloquea).
- Líneas de tren: el juego no las tiene a nivel de suelo.

## Pendientes
La lista completa, con coordenadas y motivo, está en `PENDIENTES.md`.

## Cómo unir
La rama `claude/nube-puentes` sale de `origin/main` (905d224). Si `main` no avanzó:

    git checkout main && git merge --ff-only origin/claude/nube-puentes

Si avanzó, `git merge origin/claude/nube-puentes` y volver a correr `node tools/puentes/mide.mjs` y la huella. No se
tocaron `version.json` ni `archivos.json`: hay que regenerarlos al publicar (`src/puentes.js` es un archivo nuevo).
