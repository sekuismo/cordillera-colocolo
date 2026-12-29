# Llegar a una zona sin tirones

**La meta no se cumplió:** quedan bloques de más de 6 ms. Los más largos bajaron a menos de la mitad y, con el procesador
frenado 4 veces, el tiempo en bloques bajó a la mitad.

**Resultado idéntico:** las 950 zonas de la huella; al quedarse quieto en 4 lugares, postes, cables, defensas, lo que
dibuja `props` y los autos estacionados; las villas (mallas, casas y choques); 338 baldosas de veredas; la sombra del
centro y las casas corridas de las 950 zonas. La gente cambia sola de una corrida a otra (50 o 51): no se comparó una a una.

## Cómo se midió

`medir.mjs`: el juego real en Chromium sin tarjeta gráfica, sin dibujar, con perfil de CPU. 4 lugares (centro, Maipú,
Puente Alto, San Bernardo), 8 s quieto y 600 m caminando. Antes = `main` (5222b63).

    node tools/pruebas_wasm/medir.mjs <repo> todos salida.json [--freno 4] [--asignaciones]

## Antes y después

Cada casilla: bloques de más de 6 ms / suma en ms / el más largo en ms.

| | Antes | Después | Antes, frenado 4× | Después, frenado 4× |
|---|---|---|---|---|
| **Todos** | 683 / 7938 / 90 | 705 / 6813 / 55 | 8872 / 96309 / 298 | 5106 / 46787 / 153 |
| `props.update` | 172 / 1548 / 68 | 171 / 1361 / 28 | 6377 / 61721 / 116 | 3099 / 23943 / 93 |
| Villas | 60 / 1250 / 90 | 109 / 1029 / 33 | 224 / 6244 / 298 | 408 / 3816 / 45 |
| Postes, defensas y veredas | 126 / 1059 / 27 | 105 / 900 / 34 | 1017 / 9610 / 110 | 384 / 3747 / 58 |
| Llegada de zona | 35 / 589 / 75 | 37 / 412 / 28 | 129 / 3409 / 258 | 142 / 2074 / 73 |
| Sombra del centro | 18 / 348 / 50 | 3 / 27 / 12 | 17 / 1529 / 273 | 13 / 117 / 13 |
| Árboles lejanos | 47 / 486 / 17 | 49 / 529 / 27 | 102 / 1538 / 86 | 37 / 936 / 65 |
| Gente y autos | 36 / 358 / 37 | 33 / 359 / 29 | 343 / 3760 / 104 | 333 / 3788 / 94 |
| Recolector suelto | 71 / 793 / 50 | 77 / 796 / 55 | 172 / 1960 / 111 | 185 / 2186 / 54 |
| Hilo principal, total ms | 65600 | 68157 | 240619 | 229793 |

El total sin freno sale 4 % más alto y frenado 4 % más bajo. Dos corridas del mismo `main` dieron 76 y 66 s, así que esa
diferencia está dentro del ruido; no se puede asegurar que el total no subió.

## Qué se cambió

- Zonas y casas corridas: se bajan y decodifican en un hilo nuevo (`zona-worker.js`).
- Villas: se arman de a pocos ms; sus choques se agregan sin rehacer la grilla; mallas en listas tipadas (`lista.js`).
- Llegada de zona: un filtro por tarea; los de villas y cuadras, por partes; salidas en listas tipadas.
- `props.update`: al aparecer lejos también reparte las celdas; menos presupuesto por cuadro; `buildingNear` con menos basura.
- Postes, defensas y veredas: casas grandes, tramos largos, mallas y zonas que se sueltan, en varios cuadros.
- Sombra del centro, vías interiores, árboles lejanos, cumbre y piso de Plaza Italia: por partes o con menos cuentas.

## Lo que se nota

- Al aparecer lejos, el pasto, árboles y casas del lugar nuevo salen unos cuadros después, no todos en el primero.
- Las villas aparecen por partes. El armado de casas tiene 3,5 ms por cuadro en vez de 4 (4 en vez de 5 en liviano).

## Qué no sirvió

- La cantidad de bloques sin freno no bajó (683 → 705): muchos quedaron entre 6 y 10 ms porque en un mismo cuadro se
  suman varios presupuestos, y la villa ahora son más bloques chicos.
- El recolector suelto quedó igual.
- Mirar el reloj más seguido en los árboles lejanos no mejoró sin freno.

## Queda

- `props.update`: repartir un solo presupuesto entre armado, celdas y `_rebuild`.
- Recolector: `cuadra` (cierros.js), `_step` y `push` (props.js), las listas de `cerros_verde.js`.
- `_paso` de `cerros_verde.js`, `_query` de `carve.js`, `quad` de `infra.js`.
- Gente y autos (`vida.js`, `estacionados.js`): no se tocaron.

## No se midió

Teléfono, tarjeta gráfica, cuadros reales ni subir mallas (no se dibujó). La CPU de los hilos aparte. Cuánto más demora
ahora en aparecer todo. La primera carga. WebAssembly no se probó: en el perfil no apareció un cálculo puro que pese la
mitad del total.

## Para unir

- Los commits van en orden; algunos dependen de los anteriores.
- Archivos nuevos: `lista.js`, `zona-formato.js`, `zona-worker.js`. Si entra `claude/nube-cambios`, hay que regenerar su
  `archivos.json`.
- `claude/nube-ordenes` no estaba publicada: puede chocar en `props.js` y `conjuntos.js`. `claude/nube-memoria` toca
  `props.js`, `paso.js`, `postes.js`, `urban.js` y `veredas.js`.
- En `tools/huella/arnes.mjs` se agregaron dos líneas para que la huella haga la decodificación en su propio hilo.
