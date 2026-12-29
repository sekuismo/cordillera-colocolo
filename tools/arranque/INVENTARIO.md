# Lo que el juego ya hacía para abrir rápido (no se repite)

- `modulepreload` de todos los módulos y `preload` de seis datos chicos (`tools/publica/precarga.mjs`).
- `.p` para el relieve (`DEM2`, rANS + WebAssembly) y las líneas (`PQL1`): `tools/empaca.mjs`, `src/worker.js`.
- Sombreadores compilados en paralelo, fachada corta primero, y lo nuevo se compila en segundo plano.
- Por zona (4 km) y después del botón: casas y árboles, imagen Sentinel, letreros, nombres, veredas, rieles,
  canchas, ferias, plazas, etc. Antes del botón solo se piden sus índices.
- Después del botón: foto grande `core_xl.webp`, calles interiores, cuadras de Blender, música, mapa Leaflet.
- Segunda visita: `sw.js` + `archivos.json` (huella por archivo; baja solo lo que cambió).
