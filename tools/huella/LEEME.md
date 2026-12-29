# Huella de la región

Arma las 950 zonas en Node con el código y los datos reales, y guarda por zona conteos y huellas de casas, edificios altos, cierros, árboles, conjuntos y choques. Tarda cerca de un minuto con 4 procesos.

- `node dorada.mjs <repo> antes.json` y, después del cambio, `node dorada.mjs <repo> despues.json` (`--capa <carpeta>` prueba archivos nuevos sin copiarlos; `--zonas 4_12,5_15` acota; `--busqueda "?campo=0"` pone un interruptor).
- `node compara.mjs antes.json despues.json [declarados.json]` falla si cambia algo que no venga declarado.
