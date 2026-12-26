// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
export default {
  "id": "comercio",
  "o": [41499.2712, 65447],
  "u": [-0.09694126, 0.9952901],
  "largo": 83.8,
  "fachada": 6,
  "calzada": 4.5,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[0, 22.8, 9, 4.45, 0], [22.8, 45.6, 0.45, 3.5, 0], [45.6, 83.8, 9, 5.2, 0]],
  "postes": [[3, -1.3, 0.2], [12.3, -1.3, 0.2], [22.5, -1.3, 0.2], [33.1, -1.3, 0.2], [43.6, -1.3, 0.2], [52, -1.3, 0.2], [61.5, -1.3, 0.2], [70.2, -1.3, 0.2], [83.3, -1.3, 0.2]],
  "pisos": [],
  "faroles": [[3, -1.3], [12.3, -1.3], [22.5, -1.3], [33.1, -1.3], [43.6, -1.3], [52, -1.3], [61.5, -1.3], [70.2, -1.3], [83.3, -1.3]]
};
