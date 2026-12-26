// Generado desde la ficha de la cuadra: no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// foto: malla y textura propias (cuadra_foto.js); vitrinas: s de las que alumbran de noche; luzFoto: cuánto se aclara la foto.
export default {
  "id": "pio_nono_derecho",
  "foto": true,
  "o": [15250.847, 42718.816],
  "u": [0.123959, 0.992287],
  "largo": 50.6,
  "fachada": 8.5,
  "calzada": 5.2,
  "hasta": 65,
  "despeja": 62,
  "cuerpos": [[0.0, 50.6, 0.6, 2.2, 0], [50.6, 50.95, 17, 2.4, 0], [0, 3.9, 41.6, 17, 14.9], [3.9, 8.1, 40.3, 17, 16.2], [8.1, 12.3, 39.23, 17, 17.27], [12.3, 16.5, 38.38, 17, 18.12], [16.5, 20.7, 37.76, 17, 18.74], [20.7, 24.9, 37.35, 17, 19.15], [24.9, 29.1, 37.15, 17, 19.35], [29.1, 33.3, 37.37, 17, 19.13], [33.3, 37.5, 37.8, 17, 18.7]],
  "postes": [[3.96, 13.92, 0.45], [8.03, 14.96, 0.45], [12.14, 15.79, 0.45], [16.3, 16.42, 0.45], [20.48, 16.84, 0.45], [24.67, 17.05, 0.45], [28.87, 17.05, 0.45], [33.06, 16.85, 0.45], [11.6, -2.5, 0.14], [27.1, -2.5, 0.14], [42.6, -2.5, 0.14], [2.6, -2.45, 0.22], [7.6, -2.45, 0.22], [15.6, -2.45, 0.22], [23.1, -2.45, 0.22], [31.1, -2.45, 0.22], [38.1, -2.45, 0.22], [46.1, -2.45, 0.22]],
  "pisos": [[0, 37.4, 13.3, 19.5, 0.6], [0.0, 50.6, 0.6, 17.3, 0.01]],
  "faroles": [[11.6, -2.5], [27.1, -2.5], [42.6, -2.5]],
  "arboles": [[2.6, -2.45, 9.5, "siempreverde_urbano"], [7.6, -2.45, 9, "siempreverde_urbano"], [15.6, -2.45, 9.5, "siempreverde_urbano"], [23.1, -2.45, 9, "siempreverde_urbano"], [31.1, -2.45, 9.5, "siempreverde_urbano"], [38.1, -2.45, 9, "siempreverde_urbano"], [46.1, -2.45, 9.5, "siempreverde_urbano"]],
  "luzFoto": 1.25
};
