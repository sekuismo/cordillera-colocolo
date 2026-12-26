// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// torres: [x, z] de edificios altos de data/skyline.json que la foto y OSM desmienten en esa cuadra.
export default {
  "id": "puente_alto",
  "o": [20892.9, 62264],
  "u": [-0.18824024, -0.98212301],
  "largo": 97.7,
  "fachada": 10.4,
  "calzada": 5,
  "hasta": 24.4,
  "despeja": 30.4,
  "cuerpos": [[0, 11.5, 6, 4.1, 7], [11.5, 12.1, 0.5, 3.8, 0], [12.1, 20.4, 0.3, 3.4, 0], [20.4, 71.2, 8, 6.7, 0], [71.2, 94.3, 10, 9.7, 0], [94.3, 97.7, 8, 6.2, 0], [0, 11.5, 0.18, 2.2, 0]],
  "postes": [[26.8, -2.5, 0.2], [84.5, -2.5, 0.2], [21.2, -2.5, 0.2], [44.1, -2.5, 0.2], [72.6, -2.5, 0.2], [78.2, -2.5, 0.2]],
  "pisos": [],
  "faroles": [],
  "arboles": [[3.9, -2.5, 7.5, "platano"], [38.4, -2.5, 7.0, "platano"], [51.5, -2.5, 6.5, "platano"], [63.1, -2.5, 7.0, "platano"]],
  "torres": [[20863, 62224]]
};
