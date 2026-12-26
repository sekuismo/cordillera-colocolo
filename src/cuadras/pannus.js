// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "pannus",
  "formato": "malla",
  "o": [41472.73, 65720],
  "u": [0.09691661, -0.99529251],
  "largo": 70,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[0, 70, 9, 6.9, 0]],
  "postes": [[2.5, -1.5, 0.2], [21.2, -1.5, 0.2], [34.5, -1.5, 0.2], [49, -1.5, 0.2], [62.5, -1.5, 0.2], [12.6, -1.4, 0.2], [56, -1.4, 0.2]],
  "pisos": [],
  "faroles": [[2.5, -1.5], [21.2, -1.5], [34.5, -1.5], [49, -1.5], [62.5, -1.5]],
  "arboles": [[36.2, -1.2, 5.2, "siempreverde_urbano"], [44.5, -1.2, 4.4, "siempreverde_urbano"]]
};
