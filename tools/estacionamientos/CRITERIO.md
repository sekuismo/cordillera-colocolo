# Criterio (escrito antes de medir; no se cambia después)

Se mide contra los datos de `osm.json.gz`. "De superficie" = contorno de `parking` sin `parking=underground|multi-storey|rooftop|garage|lane|sheds|carports|garage_boxes`, sin `building` ni `covered`, fuera del centro hecho a mano.

| # | Meta | Cómo se mide |
|---|------|--------------|
| 1 | Al menos 80 % de los contornos de superficie de 300 m² o más quedan con puestos pintados. Los que no, con su motivo contado (casa encima, calle, forma angosta, etc.). | `generar.mjs` |
| 2 | 0 vehículos montados en casa, edificio, muro o reja, árbol, poste, cancha, portón, pasillo, calle u otro vehículo, en todos los puestos de toda la región. | `revisa.mjs`, programa aparte que no usa las pruebas del generador |
| 3 | 0 puestos fuera de su contorno (se perdona 0,3 m). | `revisa.mjs` |
| 4 | Órdenes de dibujo: a lo más 1 más que antes en cada una de 12 vistas. | `mide.mjs` |
| 5 | Triángulos: informados antes y después en las 12 vistas; suben a lo más 400.000 en alta y 160.000 en liviana. | `mide.mjs` |
| 6 | Armado repartido: tope de 2 ms por cuadro; mediana bajo 2 ms y percentil 95 bajo 3 ms medido en Node o en el navegador. | `mide.mjs` |
| 7 | Datos nuevos: menos de 250 KB comprimidos en total, y antes del botón de jugar solo un índice de menos de 5 KB. | tamaño de `data/estacionamientos/` |
| 8 | Con `?estac=0` todo queda como antes (mismas órdenes y triángulos, y sin pedir datos nuevos). | `mide.mjs` |
| 9 | La huella dorada de las 950 zonas sale igual. | `tools/huella/` |
| 10 | Al menos 20 láminas antes y después, miradas, y la consola sin errores. | `laminas.mjs` |
