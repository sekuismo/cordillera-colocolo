// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
export default {
  "id": "sanatorio",
  "o": [41490.15, 65540.6],
  "u": [-0.09691012, 0.99529314],
  "largo": 84.7,
  "fachada": 6.6,
  "calzada": 4.5,
  "hasta": 27.6,
  "despeja": 20,
  "cuerpos": [[0, 43.6, 9.5, 6.25, 0], [43.6, 76.6, 8, 4.35, 0], [76.6, 84.7, 20, 10.86, 0]],
  "postes": [[8, -1.75, 0.2], [18, -1.75, 0.2], [28.3, -1.75, 0.2], [38, -1.75, 0.2], [48.7, -1.75, 0.2], [59.3, -1.75, 0.2], [69, -1.75, 0.2], [79.8, -1.75, 0.2]],
  "pisos": [],
  "faroles": [[8, -1.75], [18, -1.75], [28.3, -1.75], [38, -1.75], [48.7, -1.75], [59.3, -1.75], [69, -1.75], [79.8, -1.75]],
  "arboles": [[46.2, -0.75, 10, "conifera_cono"]]
};
