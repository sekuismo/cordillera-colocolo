// Generado desde la ficha de la cuadra: no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// foto: malla y textura propias (cuadra_foto.js); vitrinas: s de las que alumbran de noche; luzFoto: cuánto se aclara la foto.
export default {
  "id": "pio_nono_b_poniente",
  "foto": true,
  "o": [15225.758, 42517.977],
  "u": [-0.123959, -0.992287],
  "largo": 123.5,
  "fachada": 17.3,
  "calzada": 11.2,
  "hasta": 42,
  "despeja": 50,
  "cuerpos": [[3.6, 20.8, 19.0, 8.7, 2.8], [3.6, 20.8, 4.8, 2.7, -2.0], [20.8, 34.9, 12.5, 8.2, 3.5], [34.9, 50.0, 15.0, 6.35, 4.1], [50.0, 59.8, 15.0, 7.4, 4.3], [62.3, 77.0, 14.0, 4.2, 0.1], [77.0, 105.3, 0.12, 3.0, 0.9], [77.0, 90.6, 8.5, 3.2, 5.5], [92.8, 104.6, 18.0, 15.2, 2.4], [105.3, 114.4, 18.0, 5.45, 1.0], [114.4, 123.2, 15.8, 6.5, 1.2], [35.2, 59.8, 0.2, 2.25, -0.05], [20.9, 28.6, 0.1, 2.1, 0.05], [59.8, 60.3, 0.5, 2.6, -0.25], [62.0, 62.4, 0.5, 2.6, -0.25], [28.7, 34.7, 1.7, 2.36, -0.05], [23.0, 26.6, 2.5, 3.2, -5.9], [0.4, 3.2, 3.8, 0.5, -6.4], [118.5, 122.8, 2.4, 0.5, -3.6]],
  "postes": [[12.0, -7.33, 0.14], [28.0, -6.83, 0.14], [57.0, -5.87, 0.14], [71.0, -5.43, 0.14], [89.5, -4.77, 0.14], [112.0, -3.97, 0.14], [6.0, -6.88, 0.2], [20.0, -6.62, 0.2], [38.0, -5.99, 0.2], [52.0, -5.57, 0.2], [67.5, -5.0, 0.2], [82.0, -4.57, 0.2], [97.0, -3.99, 0.2], [108.0, -3.63, 0.2]],
  "pisos": [],
  "faroles": [[12.0, -7.33], [28.0, -6.83], [57.0, -5.87], [71.0, -5.43], [89.5, -4.77], [112.0, -3.97]],
  "arboles": [[6.0, -6.88, 8.5, "platano"], [20.0, -6.62, 8.5, "platano"], [38.0, -5.99, 7.5, "platano"], [52.0, -5.57, 6.0, "platano"], [67.5, -5.0, 9.0, "platano"], [82.0, -4.57, 8.5, "platano"], [97.0, -3.99, 9.0, "platano"], [108.0, -3.63, 9.0, "platano"]],
  "luzFoto": 1.05,
  "vitrinas": [7.0, 14.0, 118.0]
};
