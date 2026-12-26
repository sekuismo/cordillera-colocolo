// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
// formato malla: el GLB trae una sola malla y la arma cuadra_malla.js.
export default {
  "id": "donde_ramos",
  "formato": "malla",
  "o": [41480.52, 65640],
  "u": [-0.09691661, 0.99529251],
  "largo": 82,
  "fachada": 6,
  "calzada": 4.2,
  "hasta": 16,
  "despeja": 26,
  "cuerpos": [[32, 82, 9, 6.85, 0]],
  "postes": [[35.2, -1.5, 0.2], [61.2, -1.5, 0.2], [72.2, -1.5, 0.2]],
  "pisos": [],
  "faroles": [[35.2, -1.5], [61.2, -1.5], [72.2, -1.5]],
  "arboles": [[37.6, -1.2, 4.2, "caduco_medio"], [43.2, -1.2, 4.8, "caduco_medio"], [66.5, -1.2, 3.6, "caduco_medio"]],
  "huecos": [[0, 31.9]]
};
