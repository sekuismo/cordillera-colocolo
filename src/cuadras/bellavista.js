// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
export default {
  "id": "bellavista",
  "o": [14965.048, 42412.371],
  "u": [-0.21586616, 0.97642296],
  "largo": 59.5,
  "fachada": 7.6,
  "calzada": 2.6,
  "hasta": 18.6,
  "despeja": 27.6,
  "cuerpos": [[0, 51.6, 9, 6.36, 0], [51.6, 59.5, 10, 5.72, 0]],
  "postes": [[4.6, -3.6, 0.18], [30.0, -3.7, 0.18], [52.3, -3.5, 0.18], [1.0, -3.4, 0.11], [24.2, -3.8, 0.11], [50.5, -3.6, 0.11]],
  "pisos": [],
  "faroles": [],
  "arboles": [[6.2, -3.4, 7, "caduco_medio"], [11.3, -2.9, 7.5, "caduco_medio"], [35.8, -3.1, 8, "caduco_medio"], [40.0, -3.3, 8, "caduco_medio"], [48.9, -3.1, 6, "siempreverde_urbano"]]
};
