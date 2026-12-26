// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "jardin_maipo",
  "formato": "malla",
  "o": [41463.67, 65813],
  "u": [0.09694382, -0.99528986],
  "largo": 82,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[0, 82, 9, 5.7, 0]],
  "postes": [[14.5, -1.5, 0.2], [40.5, -1.5, 0.2], [8, -1.4, 0.2], [30.6, -1.4, 0.2]],
  "pisos": [],
  "faroles": [[14.5, -1.5], [40.5, -1.5]],
  "arboles": [[20.4, -1.2, 5.4, "siempreverde_urbano"], [45.8, -1.2, 5.2, "siempreverde_urbano"], [52.4, -1.2, 5.2, "siempreverde_urbano"], [67.8, -1.2, 5.4, "siempreverde_urbano"], [76.5, -1.2, 4.8, "siempreverde_urbano"]]
};
