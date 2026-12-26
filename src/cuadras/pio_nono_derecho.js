// Generado desde la ficha de la cuadra: no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// foto: malla y textura propias (cuadra_foto.js); vitrinas: s de las que alumbran de noche; luzFoto: cuánto se aclara la foto.
export default {
  "id": "pio_nono_derecho",
  "foto": true,
  "o": [15247.946, 42695.596],
  "u": [0.123959, 0.992287],
  "largo": 74.0,
  "fachada": 8.5,
  "calzada": 5.2,
  "hasta": 65,
  "despeja": 62,
  "cuerpos": [[18.4, 23.4, 56, 17, 0.45], [23.4, 74.0, 0.6, 2.2, 0], [74.0, 74.35, 17, 2.4, 0], [23.1, 27.3, 41.6, 17, 14.9], [27.3, 31.5, 40.3, 17, 16.2], [31.5, 35.7, 39.23, 17, 17.27], [35.7, 39.9, 38.38, 17, 18.12], [39.9, 44.1, 37.76, 17, 18.74], [44.1, 48.3, 37.35, 17, 19.15], [48.3, 52.5, 37.15, 17, 19.35], [52.5, 56.7, 37.37, 17, 19.13], [56.7, 60.9, 37.8, 17, 18.7]],
  "postes": [[27.36, 13.92, 0.45], [31.43, 14.96, 0.45], [35.54, 15.79, 0.45], [39.7, 16.42, 0.45], [43.88, 16.84, 0.45], [48.07, 17.05, 0.45], [52.27, 17.05, 0.45], [56.46, 16.85, 0.45], [4.5, -2.5, 0.14], [19.5, -2.5, 0.14], [35.0, -2.5, 0.14], [50.5, -2.5, 0.14], [66.0, -2.5, 0.14], [10.0, -2.45, 0.22], [15.0, -2.45, 0.22], [26.0, -2.45, 0.22], [31.0, -2.45, 0.22], [39.0, -2.45, 0.22], [46.5, -2.45, 0.22], [54.5, -2.45, 0.22], [61.5, -2.45, 0.22], [69.5, -2.45, 0.22]],
  "pisos": [[23.2, 60.8, 13.3, 19.5, 0.6], [23.4, 74.0, 0.6, 17.3, 0.01]],
  "faroles": [[4.5, -2.5], [19.5, -2.5], [35.0, -2.5], [50.5, -2.5], [66.0, -2.5]],
  "arboles": [[10.0, -2.45, 8.5, "siempreverde_urbano"], [15.0, -2.45, 9, "siempreverde_urbano"], [26.0, -2.45, 9.5, "siempreverde_urbano"], [31.0, -2.45, 9, "siempreverde_urbano"], [39.0, -2.45, 9.5, "siempreverde_urbano"], [46.5, -2.45, 9, "siempreverde_urbano"], [54.5, -2.45, 9.5, "siempreverde_urbano"], [61.5, -2.45, 9, "siempreverde_urbano"], [69.5, -2.45, 9.5, "siempreverde_urbano"]],
  "luzFoto": 1.25
};
