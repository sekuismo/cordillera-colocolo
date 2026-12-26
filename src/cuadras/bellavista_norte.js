// Generado desde la ficha de la cuadra: no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// foto: malla y textura propias (cuadra_foto.js); vitrinas: s de las que alumbran de noche; luzFoto: cuánto se aclara la foto.
export default {
  "id": "bellavista_norte",
  "foto": true,
  "o": [15257.089, 42683.331],
  "u": [0.9718053, -0.2358247],
  "largo": 89.7,
  "fachada": 13.1,
  "calzada": 7,
  "hasta": 28,
  "despeja": 33,
  "cuerpos": [[0.45, 14.1, 12, 12.4, 0], [14.1, 22.9, 12, 6.5, 0], [22.9, 42.4, 14, 6.7, 0], [42.4, 45.75, 9, 6.7, 5], [45.75, 62.75, 14, 6.6, 0], [62.75, 68.7, 2.6, 4.5, 14], [68.7, 69.2, 14, 6.6, 0], [69.2, 77.05, 12, 6.5, 0], [77.05, 89.7, 12, 8.6, 0], [-0.2, 13.4, 0.1, 0.95, -5.8], [15.4, 21.2, 0.1, 0.95, -5.8], [69.6, 89.6, 0.1, 0.95, -5.8]],
  "postes": [[-0.1, 1.3, 1.8], [3.67, -3.4, 0.14], [17, -3.4, 0.14], [45.6, -3.4, 0.14], [71.2, -3.4, 0.14], [84.3, -3.4, 0.14], [27.5, -3.2, 0.16], [49.6, -3.2, 0.16], [86.3, -3.4, 0.16]],
  "pisos": [[62.8, 68.7, 0, 14, 0.02], [42.4, 45.75, 0, 5, 0]],
  "faroles": [[3.67, -3.4], [17, -3.4], [45.6, -3.4], [71.2, -3.4], [84.3, -3.4]],
  "arboles": [[27.5, -3.2, 6.2, "caduco_medio"], [49.6, -3.2, 3.3, "caduco_medio"], [86.3, -3.4, 7, "caduco_medio"]],
  "vitrinas": [2.6, 11.9, 26.4, 33.4, 50.8, 58.6]
};
