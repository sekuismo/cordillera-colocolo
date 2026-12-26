// Generado desde la ficha de la cuadra (instala.py): no editar a mano.
// o: punto del eje de la calle en s = 0; u: dirección de s [x, z]. s: m por la calle, de izquierda a derecha mirando la cuadra; d: m hacia las casas.
// fachada, calzada, hasta, despeja: m del eje a la línea de casas, al borde de la calzada, al fondo de la cuadra y a la última casa que se quita.
// cuerpos: [s0, s1, fondo, alto, retiro] de lo que choca; postes: [s, d, radio]; pisos: [s0, s1, d0, d1, alto]; faroles: [s, d]; arboles: [s, d, alto, forma]. Esas d parten en la fachada.
export default {
  "id": "volcan_adobe",
  "formato": "malla",
  "o": [41421.53, 65241.86],
  "u": [0.08822053, -0.99610097],
  "largo": 48.2,
  "fachada": 6.5,
  "calzada": 4.5,
  "hasta": 16.5,
  "despeja": 26.5,
  "cuerpos": [[0.2, 9.2, 0.3, 2.9, 0], [9.2, 48.2, 9, 4.8, 0]],
  "postes": [[29.4, -1.5, 0.2], [45.2, -1.5, 0.2]],
  "pisos": [],
  "faroles": [[29.4, -1.5], [45.2, -1.5]],
  "arboles": [[3.7, -1.4, 4.6, "caduco_medio"], [9.1, -1.4, 5.6, "caduco_medio"], [18.0, -1.4, 4.4, "caduco_medio"], [22.7, -1.4, 5, "caduco_medio"], [33.4, -1.4, 5.4, "caduco_medio"], [41.8, -1.4, 5.2, "caduco_medio"]]
};
