// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "casona_amarilla",
  "formato": "malla",
  "o": [41509.64, 65341],
  "u": [0.09688385, -0.99529569],
  "largo": 91.6,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[0, 57, 0.3, 2.2, 0], [57, 91.6, 9, 5.9, 0]],
  "postes": [[22, -1.5, 0.2], [49, -1.5, 0.2], [73, -1.5, 0.2], [7, -1.4, 0.2]],
  "pisos": [],
  "faroles": [[22, -1.5], [49, -1.5], [73, -1.5]],
  "arboles": [[17, -1.2, 3.6, "caduco_medio"], [34, -1.2, 4.4, "liquidambar"], [42.5, -1.2, 5.4, "liquidambar"], [53.5, -1.2, 5.6, "caduco_medio"]]
};
