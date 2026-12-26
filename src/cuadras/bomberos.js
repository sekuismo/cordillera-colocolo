// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "bomberos",
  "formato": "malla",
  "o": [41517.33, 65262],
  "u": [-0.09688385, 0.99529569],
  "largo": 82,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[-2, 13, 9, 7.3, 0], [25, 82, 9, 6.0, 0]],
  "postes": [[2.4, -1.5, 0.2], [14.1, -1.5, 0.2], [35.7, -1.5, 0.2]],
  "pisos": [],
  "faroles": [[2.4, -1.5], [14.1, -1.5], [35.7, -1.5]],
  "arboles": [[18.6, -1.1, 4.2, "siempreverde_urbano"], [29.4, -1.1, 4.6, "siempreverde_urbano"], [49.5, -1.1, 4, "caduco_medio"], [79.5, -1.1, 5.5, "caduco_medio"]],
  "huecos": [[13.1, 24.9]]
};
