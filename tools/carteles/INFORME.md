# Señales de tránsito reales: estado al 29-12

`?carteles=0` las apaga. Rama con `main` al día.

- 84.435 carteles revisados con `revisa.mjs` contra calzadas, casas, cierros, árboles y bloques: 0 fallas. Pesan 458 KB en total,
  por zona; antes de jugar solo se pide el índice (1,5 KB).
- 950 zonas iguales a `main`; 15 de 15 pruebas de publicación.
- Vistas en el juego en 4 lugares (calidad alta, por software): +2 órdenes de dibujo, a lo más 626 triángulos, armado de a lo más
  0,5 ms por cuadro. En Ñuñoa, Providencia y Maipú la señal se ve bien puesta. En el centro la cámara de prueba quedó dentro de un
  muro, así que esa no se pudo juzgar.
- El parecido con la foto real no se repitió aquí: vale lo anotado en AVANCE.md (calzó en 10 de 16 lugares; 6 sin juzgar).

**Falta en Intel** (Google Chrome, nada más abierto; unos 15 minutos). Ñuñoa, Providencia, Maipú y centro:

    node tools/mide_real.mjs --apaga carteles=0 --lugares "19546,45495,90;17491,42466,180;7964,51665,90;13924,43396,90"
