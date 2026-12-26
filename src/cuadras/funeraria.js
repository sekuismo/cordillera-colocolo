// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "funeraria",
  "formato": "malla",
  "o": [41519.18, 65243],
  "u": [0.09703985, -0.9952805],
  "largo": 82,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 18.5,
  "despeja": 26,
  "cuerpos": [[-1, 25, 9, 5.4, 0], [25, 43.3, 9, 4.8, 2.5], [43.3, 82, 9, 6.3, 0], [25, 43.3, 0.18, 1.45, 0]],
  "postes": [[22, -1.5, 0.2], [35, -1.5, 0.2], [59, -1.5, 0.2], [70, -1.5, 0.2], [15.8, -1.4, 0.2]],
  "pisos": [],
  "faroles": [[22, -1.5], [35, -1.5], [59, -1.5], [70, -1.5]],
  "arboles": [[32.5, -1.2, 4.2, "siempreverde_urbano"], [39, -1.2, 4, "siempreverde_urbano"], [65, -1.2, 5.6, "liquidambar"], [71.5, -1.2, 3.6, "siempreverde_urbano"]]
};
