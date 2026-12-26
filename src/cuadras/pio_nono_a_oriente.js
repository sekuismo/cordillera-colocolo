// Generado desde la ficha de la cuadra: no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// foto: malla y textura propias (cuadra_foto.js); vitrinas: s de las que alumbran de noche; luzFoto: cuánto se aclara la foto.
export default {
  "id": "pio_nono_a_oriente",
  "foto": true,
  "o": [15226.625, 42524.923],
  "u": [0.123959, 0.992287],
  "largo": 139.2,
  "fachada": 4.4,
  "calzada": 1.0,
  "hasta": 24,
  "despeja": 30,
  "cuerpos": [[2.0, 13.6, 12, 9.8, 0], [13.6, 28.7, 18, 14.4, 0], [28.7, 40.6, 14.7, 13.9, 3.3], [40.6, 48.6, 18, 9.3, 0], [48.6, 73.5, 18, 9.4, 0], [73.5, 81.8, 17, 8.5, 0], [81.8, 97.9, 17, 8.5, 0], [97.9, 106.1, 17, 5, 0], [106.1, 115.7, 16.75, 6.5, 0.25], [115.7, 139.2, 16, 9.6, 1.0], [0.15, 2.0, 10, 9.8, 2], [33.84, 40.6, 0.3, 3.2, 0.7]],
  "postes": [[121.35, -0.87, 0.14], [105.09, -1.34, 0.14], [73.2, -2.56, 0.14], [59.47, -3.13, 0.14], [44.04, -3.82, 0.14], [29.21, -4.25, 0.14], [10.0, -4.89, 0.14], [137.59, -0.31, 0.14], [126.19, -0.75, 0.2], [109.78, -0.905, 0.2], [114.47, -0.788, 0.1], [100.23, -1.319, 0.2], [78.66, -2.157, 0.2], [69.03, -2.422, 0.2], [63.13, -2.694, 0.2], [55.51, -3.075, 0.2], [47.69, -3.4589999999999996, 0.2], [36.53, -3.787, 0.1], [24.31, -4.147, 0.2], [16.56, -4.375, 0.2], [4.7, -4.882, 0.2]],
  "pisos": [[28.7, 40.6, 0, 3.3, 0.01]],
  "faroles": [[121.35, -0.87], [105.09, -1.34], [73.2, -2.56], [59.47, -3.13], [44.04, -3.82], [29.21, -4.25], [10.0, -4.89], [137.59, -0.31]],
  "arboles": [[126.19, -0.75, 6.5, "platano"], [109.78, -0.91, 6.5, "platano"], [114.47, -0.79, 3.4, "platano"], [100.23, -1.32, 6.5, "platano"], [78.66, -2.16, 8, "platano"], [69.03, -2.42, 6.6, "platano"], [63.13, -2.69, 6.8, "platano"], [55.51, -3.08, 8, "platano"], [47.69, -3.46, 7.4, "platano"], [36.53, -3.79, 4, "platano"], [24.31, -4.15, 8.4, "platano"], [16.56, -4.38, 6, "platano"], [4.7, -4.88, 9, "platano"]],
  "vitrinas": [118.02, 124.37, 133.15, 56.32, 65.88],
  "luzFoto": 1.12
};
