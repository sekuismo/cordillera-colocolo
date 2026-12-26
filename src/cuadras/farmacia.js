// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "farmacia",
  "formato": "malla",
  "o": [41508.18, 65356],
  "u": [-0.09697665, 0.99528666],
  "largo": 81.5,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[22.3, 55.8, 9, 4.6, 0]],
  "postes": [[22.6, -1.5, 0.2], [33.4, -1.5, 0.2], [44.3, -1.5, 0.2], [55.4, -1.5, 0.2], [67.7, -1.5, 0.2], [78.3, -1.5, 0.2]],
  "pisos": [],
  "faroles": [[22.6, -1.5], [33.4, -1.5], [44.3, -1.5], [55.4, -1.5], [67.7, -1.5], [78.3, -1.5]],
  "arboles": [[48, -1.1, 3.8, "caduco_medio"], [60.5, -1.1, 3.6, "caduco_medio"]],
  "huecos": [[0, 22.2]]
};
