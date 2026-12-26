// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// torres: [x, z] de edificios altos de data/skyline.json que la foto y OSM desmienten en esa cuadra.
export default {
  "id": "providencia",
  "o": [18136.43, 40968.03],
  "u": [-0.91023084, 0.41410122],
  "largo": 98.4,
  "fachada": 16.2,
  "calzada": 5.5,
  "hasta": 29.7,
  "despeja": 36,
  "cuerpos": [[0, 10, 12.0, 9.9, 0], [10, 30, 12.1, 17.1, 0], [30, 57, 12.2, 7.8, 0], [57, 80, 12.3, 17.3, 0], [80, 90, 12.4, 8.4, 0], [90, 98.4, 12.5, 9.8, 0]],
  "postes": [],
  "pisos": [],
  "faroles": []
};
