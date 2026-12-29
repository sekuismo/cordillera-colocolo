# Costo en una gráfica Intel, sin tener la gráfica

Mesa, el controlador abierto de Intel, puede compilar los programas de dibujo para una gráfica que no está. Dice cuántas instrucciones quedan, si caben 16 píxeles a la vez (SIMD16) o solo 8, y si algo se derrama a la memoria. No da milisegundos ni es el compilador de Windows: sirve para comparar una versión con otra antes de medir en el equipo real.

1. Mesa (unos 5 minutos): `apt-get build-dep mesa`, bajar la fuente (`apt-get source mesa`) en `$MESA/src` y ahí
   `meson setup b -Dgallium-drivers=iris -Dvulkan-drivers= -Dplatforms= -Dglx=disabled -Dgles1=disabled -Dtools=drm-shim,intel -Dvideo-codecs= -Dbuildtype=release -Dvalgrind=disabled -Dgallium-rusticl=false`, `ninja -C b`, `meson install -C b --destdir $MESA/inst`.
   Si las herramientas de Intel piden algo que falta, basta `ninja -C b src/intel/tools/libintel_noop_drm_shim.so`.
2. `gcc -O1 -o compila compila.c -lEGL -lGLESv2`
3. `node saca.mjs <repo> /tmp/a` guarda los programas de una versión; repetir con la otra en `/tmp/b`.
4. `MESA=... python3 cuenta.py kbl /tmp/a /tmp/b` (`kbl`: UHD 620 y parecidas; `tgl`: Iris Xe). `SOLO='T0(3|5)'` deja los árboles (3) y las casas (5).

Lo que enseñó: agregar fachadas a un programa encarece **todas** las casas, aunque la capa esté apagada. Lo que no comparte píxeles va en su propio programa.
