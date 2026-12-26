// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
export default {
  "id": "volcan_wiken",
  "formato": "malla",
  "o": [41404.77, 65428.67],
  "u": [0.08684599, -0.99622175],
  "largo": 52.5,
  "fachada": 6.5,
  "calzada": 4.5,
  "hasta": 16.5,
  "despeja": 26.5,
  "cuerpos": [[0.5, 43.5, 9, 6.9, 0], [43.5, 47.9, 0.3, 3.5, 0], [47.9, 52.5, 9, 6.2, 0]],
  "postes": [[22.3, -1.5, 0.2], [46.3, -1.5, 0.2]],
  "pisos": [],
  "faroles": [[22.3, -1.5], [46.3, -1.5]]
};
