// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// torres: [x, z] de edificios altos de data/skyline.json que la foto y OSM desmienten en esa cuadra.
// plana: m del eje desde donde el suelo ya va parejo con la calle (veredas anchas; si falta, se empareja hasta la fachada). sin_hileras: la foto no muestra árboles, así que no van los genéricos.
export default {
  "id": "la_florida",
  "o": [18611.22, 52409.47],
  "u": [-0.74449874, -0.66762387],
  "largo": 74.05,
  "fachada": 15.6,
  "calzada": 5.2,
  "hasta": 30.8,
  "despeja": 44,
  "cuerpos": [[0.0, 38.74, 10.3, 9.4, 0], [38.74, 55.75, 13.3, 8.36, 0], [55.75, 59.29, 14, 7.45, 0], [59.29, 69.15, 14.2, 11, 0], [69.15, 74.05, 14, 7.45, 0]],
  "postes": [[15.95, -6.75, 0.25], [22.45, -7.6, 0.25], [36.85, -8.4, 0.25], [52.05, -7.6, 0.25], [64.0, -8.65, 0.25], [19.85, -1.15, 0.53], [21.35, -1.15, 0.53], [27.95, -1.15, 0.65], [58.25, -1.15, 0.75], [62.25, -1.15, 0.75], [65.85, -1.15, 0.63], [68.55, -1.15, 0.78]],
  "pisos": [],
  "faroles": [],
  "plana": 6.6,
  "sin_hileras": true
};
