// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "adobe_norte",
  "formato": "malla",
  "o": [41537.59, 65054],
  "u": [-0.09688894, 0.9952952],
  "largo": 61,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[3.7, 61, 9, 4.5, 0]],
  "postes": [[10.0, -1.5, 0.2], [31.3, -1.5, 0.2], [51, -1.5, 0.2]],
  "pisos": [],
  "faroles": [[10.0, -1.5], [31.3, -1.5], [51, -1.5]],
  "arboles": [[5.5, -1.2, 4.6, "caduco_medio"], [17.5, -1.2, 3.8, "caduco_medio"], [23, -1.2, 3.6, "caduco_medio"]],
  "huecos": [[0, 3.6]]
};
