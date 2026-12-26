// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// torres: [x, z] de edificios altos de data/skyline.json que la foto y OSM desmienten en esa cuadra.
export default {
  "id": "plaza_puente_alto",
  "o": [20848.0, 62022.0],
  "u": [0.17605556, 0.98438023],
  "largo": 85,
  "fachada": 17.5,
  "calzada": 5,
  "hasta": 30.9,
  "despeja": 38,
  "cuerpos": [[4, 12, 12.0, 10.7, 0], [12, 38.6, 12.1, 12.3, 0], [38.6, 54.5, 12.2, 11.5, 0], [54.5, 64.5, 12.3, 11.1, 0], [69.5, 85, 12.4, 16.0, 0]],
  "postes": [],
  "pisos": [],
  "faroles": [],
  "huecos": [[64.5, 69.5]]
};
