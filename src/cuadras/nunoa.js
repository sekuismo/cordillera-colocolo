// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// torres: [x, z] de edificios altos de data/skyline.json que la foto y OSM desmienten en esa cuadra.
export default {
  "id": "nunoa",
  "o": [17137.04, 44699.38],
  "u": [0.99540339, 0.09577104],
  "largo": 70,
  "fachada": 5.5,
  "calzada": 3,
  "hasta": 19.9,
  "despeja": 28,
  "cuerpos": [[2.0, 22.2, 5.0, 6.1, 0], [22.2, 70.0, 9, 7.8, 4.4]],
  "postes": [[1.5, 0, 0.2], [30.0, -0.3, 0.2], [52.0, -0.6, 0.2]],
  "pisos": [],
  "faroles": []
};
