// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "don_drinks",
  "formato": "malla",
  "o": [41471.17, 65736],
  "u": [-0.09694382, 0.99528986],
  "largo": 82,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[-1, 56, 9, 4.2, 0], [76, 82, 0.4, 2.05, 0]],
  "postes": [[10.9, -1.5, 0.2], [21.9, -1.5, 0.2], [33.9, -1.5, 0.2], [45.7, -1.5, 0.2], [53.7, -1.5, 0.2], [64.4, -1.5, 0.2], [80.4, -1.5, 0.2]],
  "pisos": [],
  "faroles": [[10.9, -1.5], [21.9, -1.5], [33.9, -1.5], [45.7, -1.5], [53.7, -1.5], [64.4, -1.5], [80.4, -1.5]],
  "arboles": [[14.6, -1.2, 3.6, "caduco_medio"], [27.4, -1.2, 4.4, "caduco_medio"], [35.6, -1.2, 3.8, "caduco_medio"], [58.5, -1.2, 5.2, "siempreverde_urbano"]],
  "huecos": [[56.1, 75.9]]
};
