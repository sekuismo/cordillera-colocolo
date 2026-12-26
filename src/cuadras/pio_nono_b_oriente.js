// Generado desde la ficha de la cuadra: no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// foto: malla y textura propias (cuadra_foto.js); vitrinas: s de las que alumbran de noche; luzFoto: cuánto se aclara la foto.
export default {
  "id": "pio_nono_b_oriente",
  "foto": true,
  "o": [15210.511, 42395.926],
  "u": [0.123959, 0.992287],
  "largo": 123.0,
  "fachada": 0.8,
  "calzada": -3.2,
  "hasta": 20,
  "despeja": 28,
  "cuerpos": [[0.0, 11.4, 10.3, 14.5, 3.0], [11.4, 24.7, 13.0, 7.6, -0.15], [24.7, 46.8, 13.0, 6.45, 0.9], [46.8, 57.0, 12.0, 4.4, 0.4], [57.0, 66.1, 12.0, 4.6, 0.45], [66.1, 89.0, 12.0, 8.9, 0.6], [88.6, 113.6, 8.7, 12.1, 3.4], [88.8, 104.0, 3.3, 3.35, 0.9], [117.6, 121.6, 1.8, 0.5, -2.2], [0.6, 5.2, 2.2, 0.5, -5.6], [14.65, 15.35, 0.7, 0.74, -2.45], [17.05, 17.75, 0.7, 0.74, -2.45], [19.85, 20.55, 0.7, 0.74, -2.45], [22.05, 22.75, 0.7, 0.74, -2.45]],
  "postes": [[13.0, -5.85, 0.14], [34.0, -5.11, 0.14], [46.5, -4.61, 0.14], [62.5, -4.17, 0.14], [77.5, -3.57, 0.14], [95.5, -3.05, 0.14], [112.0, -2.57, 0.14], [8.0, -5.8, 0.2], [19.0, -5.37, 0.2], [31.0, -4.98, 0.2], [42.0, -4.54, 0.2], [51.5, -4.23, 0.2], [60.0, -4.02, 0.2], [71.0, -3.58, 0.2], [82.5, -3.21, 0.2], [100.0, -2.63, 0.2], [107.0, -2.38, 0.2], [16.25, -2.3, 0.1], [21.25, -2.3, 0.1]],
  "pisos": [],
  "faroles": [[13.0, -5.85], [34.0, -5.11], [46.5, -4.61], [62.5, -4.17], [77.5, -3.57], [95.5, -3.05], [112.0, -2.57]],
  "arboles": [[8.0, -5.8, 8.0, "platano"], [19.0, -5.37, 8.5, "platano"], [31.0, -4.98, 9.0, "platano"], [42.0, -4.54, 9.0, "platano"], [51.5, -4.23, 8.5, "platano"], [60.0, -4.02, 7.5, "platano"], [71.0, -3.58, 7.5, "platano"], [82.5, -3.21, 8.0, "platano"], [100.0, -2.63, 8.5, "platano"], [107.0, -2.38, 7.5, "platano"]],
  "luzFoto": 1.15,
  "vitrinas": [27.5, 37.5, 44.5, 9.0, 3.5]
};
