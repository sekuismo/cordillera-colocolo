// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "pollos_pio",
  "formato": "malla",
  "o": [41528.05, 65152],
  "u": [0.09688894, -0.9952952],
  "largo": 100,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[-1, 28.3, 9, 5.2, 0], [28.3, 37.6, 0.3, 2.6, 0], [37.6, 79, 9, 4.7, 0], [88, 100, 9, 6.8, 0]],
  "postes": [[23.6, -1.5, 0.2], [45.5, -1.5, 0.2], [87, -1.5, 0.2]],
  "pisos": [],
  "faroles": [[23.6, -1.5], [45.5, -1.5], [87, -1.5]],
  "arboles": [[31.5, -1.2, 3.6, "siempreverde_urbano"], [40, -1.2, 4.8, "liquidambar"], [58, -1.2, 5.4, "liquidambar"], [73, -1.2, 5, "liquidambar"]],
  "huecos": [[79.1, 87.9]]
};
