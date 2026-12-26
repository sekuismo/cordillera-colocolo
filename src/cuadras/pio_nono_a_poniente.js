// Generado desde la ficha de la cuadra: no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// foto: malla y textura propias (cuadra_foto.js); vitrinas: s de las que alumbran de noche; luzFoto: cuánto se aclara la foto.
export default {
  "id": "pio_nono_a_poniente",
  "foto": true,
  "o": [15243.732, 42661.859],
  "u": [-0.123959, -0.992287],
  "largo": 134.0,
  "fachada": 17.5,
  "calzada": 5.0,
  "hasta": 52,
  "despeja": 75,
  "cuerpos": [[22.0, 76.0, 33.0, 21.6, -0.6], [76.0, 131.2, 33.0, 21.6, 0.3], [5.8, 15.8, 31.0, 22.6, 1.6], [15.8, 22.0, 33.5, 22.6, -1.7], [6.4, 15.8, 0.12, 2.1, -2.62], [64.5, 69.5, 2.6, 2.9, -8.8], [95.5, 97.4, 1.9, 2.7, -7.9], [33.0, 55.0, 0.25, 1.27, -8.6], [33.0, 55.0, 0.25, 1.27, -5.4], [54.75, 55.0, 3.4, 1.27, -8.6], [76.0, 77.8, 0.6, 0.45, -3.8], [80.0, 81.8, 0.6, 0.45, -3.8], [86.0, 87.8, 0.6, 0.45, -3.8], [104.0, 105.8, 0.6, 0.45, -3.6], [118.0, 119.8, 0.6, 0.45, -3.4]],
  "postes": [[7, -12.79, 0.14], [21.5, -12.36, 0.14], [44, -11.45, 0.14], [60.5, -10.89, 0.14], [75, -10.4, 0.14], [91, -9.62, 0.14], [106, -9.16, 0.14], [121, -8.69, 0.14], [38, -3.6, 0.14], [52, -3.6, 0.14], [11, -11.83, 0.2], [17, -11.68, 0.2], [27, -11.43, 0.2], [48, -3.9, 0.2], [72, -9.75, 0.2], [83, -9.2, 0.2], [99, -8.57, 0.2], [112, -8.17, 0.2], [126, -7.7, 0.2]],
  "pisos": [],
  "faroles": [[7, -12.79], [21.5, -12.36], [44, -11.45], [60.5, -10.89], [75, -10.4], [91, -9.62], [106, -9.16], [121, -8.69], [38, -3.6], [52, -3.6]],
  "arboles": [[11, -11.83, 8, "platano"], [17, -11.68, 7.5, "platano"], [27, -11.43, 6, "platano"], [48, -3.9, 5.5, "platano"], [72, -9.75, 8, "platano"], [83, -9.2, 8.5, "platano"], [99, -8.57, 8.5, "platano"], [112, -8.17, 7, "platano"], [126, -7.7, 7.5, "platano"]],
  "luzFoto": 1.0
};
