// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "muro_ladrillo",
  "formato": "malla",
  "o": [41453.93, 65913],
  "u": [0.09697973, -0.99528636],
  "largo": 84.5,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[34.1, 77.6, 0.3, 2.4, 0], [77.6, 84.5, 9, 4.6, 0]],
  "postes": [[35, -1.5, 0.2], [63, -1.5, 0.2], [78, -1.5, 0.2], [47, -1.4, 0.2]],
  "pisos": [],
  "faroles": [[35, -1.5], [63, -1.5], [78, -1.5]],
  "huecos": [[0, 34]]
};
