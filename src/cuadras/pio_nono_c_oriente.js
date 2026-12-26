// Generado desde la ficha de la cuadra: no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// foto: malla y textura propias (cuadra_foto.js); vitrinas: s de las que alumbran de noche; luzFoto: cuánto se aclara la foto.
export default {
  "id": "pio_nono_c_oriente",
  "foto": true,
  "o": [15193.776, 42261.967],
  "u": [0.123959, 0.992287],
  "largo": 120.5,
  "fachada": 0.5,
  "calzada": -6.7,
  "hasta": 20,
  "despeja": 28,
  "cuerpos": [[110.3, 120.2, 11.5, 8.75, 2.5], [88.4, 102.0, 15.3, 4.55, -0.3], [83.6, 88.4, 15.3, 5.95, -0.3], [74.0, 83.6, 15.5, 5.65, -0.5], [62.1, 74.0, 15.0, 5.55, 0.0], [53.0, 62.1, 2.2, 4.35, 0.0], [53.0, 62.1, 11.7, 5.2, 2.3], [40.4, 53.0, 15.5, 5.25, -0.5], [26.8, 40.4, 16.0, 7.65, -1.0], [12.3, 26.8, 6.2, 6.9, -1.7], [12.3, 26.8, 10.5, 4.1, 4.5], [0.7, 12.3, 17.6, 6.35, -2.6], [102.0, 110.3, 0.12, 2.5, -0.36], [102.0, 110.3, 0.3, 5.0, 9.0]],
  "postes": [[93.6, -6.58, 0.14], [77.9, -6.63, 0.14], [63.3, -7.04, 0.14], [52.0, -7.08, 0.14], [36.4, -7.12, 0.14], [18.8, -7.36, 0.14], [3.5, -7.6, 0.14], [105.5, -6.2, 0.2], [97.1, -6.32, 0.2], [82.7, -6.37, 0.2], [72.9, -6.4, 0.2], [59.4, -6.81, 0.2], [46.0, -6.84, 0.2], [38.8, -6.86, 0.2], [30.6, -6.88, 0.2], [11.8, -7.32, 0.2]],
  "pisos": [],
  "faroles": [[93.6, -6.58], [77.9, -6.63], [63.3, -7.04], [52.0, -7.08], [36.4, -7.12], [18.8, -7.36], [3.5, -7.6]],
  "arboles": [[105.5, -6.2, 7.5, "platano"], [97.1, -6.32, 8.0, "platano"], [82.7, -6.37, 8.5, "platano"], [72.9, -6.4, 8.0, "platano"], [59.4, -6.81, 8.0, "platano"], [46.0, -6.84, 8.5, "platano"], [38.8, -6.86, 8.0, "platano"], [30.6, -6.88, 8.0, "platano"], [11.8, -7.32, 8.5, "platano"]],
  "luzFoto": 1.15,
  "vitrinas": [86.0, 95.0, 115.0, 79.0, 68.0]
};
