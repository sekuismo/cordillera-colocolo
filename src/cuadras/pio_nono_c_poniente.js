// Generado desde la ficha de la cuadra: no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// foto: malla y textura propias (cuadra_foto.js); vitrinas: s de las que alumbran de noche; luzFoto: cuánto se aclara la foto.
export default {
  "id": "pio_nono_c_poniente",
  "foto": true,
  "o": [15208.403, 42379.057],
  "u": [-0.123959, -0.992287],
  "largo": 137.5,
  "fachada": 20.0,
  "calzada": 13.5,
  "hasta": 45,
  "despeja": 53,
  "cuerpos": [[0.5, 28.1, 14.6, 6.45, -0.6], [28.1, 36.0, 13.5, 5.75, 0.5], [36.0, 50.4, 13.5, 5.95, 0.5], [50.4, 65.4, 10.2, 7.25, 2.8], [65.4, 84.9, 10.0, 7.35, 3.0], [84.9, 90.8, 10.0, 5.55, 3.0], [90.8, 102.9, 10.0, 7.35, 3.0], [102.9, 114.5, 0.16, 2.8, 3.3], [114.5, 124.5, 9.5, 5.15, 3.5], [124.5, 137.4, 7.3, 6.45, 4.7], [13.4, 16.8, 2.2, 2.7, -5.0], [21.3, 23.1, 0.5, 0.46, -3.4], [24.5, 26.3, 0.5, 0.46, -3.4], [121.8, 126.6, 1.6, 0.5, -0.6], [129.4, 134.4, 1.6, 0.5, -0.6], [52.85, 53.95, 0.8, 0.74, 0.0], [56.85, 57.95, 0.8, 0.74, 0.0], [61.05, 62.15, 0.8, 0.74, 0.0]],
  "postes": [[18.8, -5.74, 0.14], [37.7, -5.67, 0.14], [54.9, -5.25, 0.14], [79.8, -5.19, 0.14], [100.8, -4.86, 0.14], [116.7, -4.69, 0.14], [134.3, -4.19, 0.14], [2.7, -5.65, 0.2], [11.8, -5.38, 0.2], [28.0, -5.21, 0.2], [33.8, -5.19, 0.2], [46.6, -5.09, 0.2], [61.7, -4.73, 0.2], [69.9, -4.71, 0.2], [88.8, -4.67, 0.2], [109.7, -4.22, 0.2], [120.6, -4.17, 0.2], [129.4, -3.93, 0.2]],
  "pisos": [],
  "faroles": [[18.8, -5.74], [37.7, -5.67], [54.9, -5.25], [79.8, -5.19], [100.8, -4.86], [116.7, -4.69], [134.3, -4.19]],
  "arboles": [[2.7, -5.65, 8.0, "platano"], [11.8, -5.38, 8.0, "platano"], [28.0, -5.21, 8.5, "platano"], [33.8, -5.19, 7.5, "platano"], [46.6, -5.09, 8.5, "platano"], [61.7, -4.73, 8.0, "platano"], [69.9, -4.71, 8.5, "platano"], [88.8, -4.67, 8.0, "platano"], [109.7, -4.22, 8.0, "platano"], [120.6, -4.17, 8.5, "platano"], [129.4, -3.93, 8.0, "platano"]],
  "luzFoto": 1.05,
  "vitrinas": [32.0, 58.0, 82.0, 88.0]
};
