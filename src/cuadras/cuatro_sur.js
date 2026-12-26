// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "cuatro_sur",
  "formato": "malla",
  "o": [41462.11, 65829.01],
  "u": [-0.09693391, 0.99529082],
  "largo": 79.8,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[-1, 79.8, 9, 4.6, 0]],
  "postes": [[7.7, -1.5, 0.2], [29.4, -1.5, 0.2], [40.8, -1.5, 0.2], [52.2, -1.5, 0.2], [60.9, -1.5, 0.2], [72.8, -1.5, 0.2]],
  "pisos": [],
  "faroles": [[7.7, -1.5], [29.4, -1.5], [40.8, -1.5], [52.2, -1.5], [60.9, -1.5], [72.8, -1.5]],
  "arboles": [[65.5, -1.2, 3, "caduco_medio"], [59, -1.2, 4, "caduco_medio"]]
};
