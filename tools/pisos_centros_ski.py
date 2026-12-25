"""Pisos de los centros de esquí (Valle Nevado, El Colorado, La Parva, Farellones).
OpenStreetMap trae la huella pero no los pisos, y sin dato el juego dibuja un piso. Aquí van contados en fotos libres
(Wikimedia Commons y Flickr, ver informe) o, donde ninguna foto muestra el edificio, supuestos según sus vecinos.
Escribe en data/zones/bin (los de 5 o más pasan a data/skyline.json, que se ve a cualquier distancia).
Se puede correr de nuevo: el resultado es el mismo. Uso: python tools/pisos_centros_ski.py"""
import gzip, json, math, os, struct
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
# (lat, lon, pisos): contados en foto, ± 2 pisos según por qué lado del cerro se cuente
VISTO = [
    (-33.35365, -70.24892, 6), (-33.35456, -70.24888, 8), (-33.35488, -70.24948, 7), (-33.35521, -70.24880, 5),   # Valle Nevado
    (-33.35541, -70.24953, 7), (-33.35593, -70.24870, 7), (-33.35623, -70.24952, 7), (-33.35679, -70.24903, 2),
    (-33.35738, -70.24951, 5), (-33.35806, -70.24978, 8), (-33.35841, -70.25000, 8), (-33.35321, -70.24866, 2), (-33.35451, -70.24941, 1),
    (-33.34606, -70.29116, 9), (-33.34651, -70.29118, 9), (-33.34702, -70.29115, 8), (-33.34742, -70.29105, 8),   # El Colorado
    (-33.34826, -70.29113, 6), (-33.35068, -70.29207, 9), (-33.34580, -70.29161, 8), (-33.34612, -70.29184, 8),
    (-33.34634, -70.29186, 9), (-33.34658, -70.29187, 9), (-33.34684, -70.29193, 8), (-33.34712, -70.29190, 8), (-33.34935, -70.29174, 2),
    (-33.33823, -70.29190, 8), (-33.33653, -70.28938, 9), (-33.33562, -70.28643, 6), (-33.33713, -70.29190, 6),   # La Parva
    (-33.33306, -70.28746, 5), (-33.33296, -70.28714, 5), (-33.33342, -70.28756, 5), (-33.33752, -70.29103, 5), (-33.33754, -70.29085, 5),
]
# caja (sur, norte, oeste, este) y pisos supuestos según el área de la huella: [(área mínima, pisos)]
SUPUESTO = [
    ((-33.3600, -33.3575, -70.2510, -70.2490), [(700, 7), (200, 3), (90, 2)]),    # Valle Nevado, extremo sur
    ((-33.3625, -33.3495, -70.2580, -70.2440), [(200, 3), (90, 2)]),
    ((-33.3490, -33.3450, -70.2940, -70.2908), [(200, 6), (90, 3)]),              # El Colorado, sobre el camino
    ((-33.3535, -33.3420, -70.2990, -70.2850), [(200, 3), (90, 2)]),
    ((-33.3385, -33.3270, -70.2960, -70.2820), [(250, 5), (200, 4), (90, 3)]),    # La Parva
    ((-33.3625, -33.3425, -70.3250, -70.3000), [(90, 2)]),                        # Farellones
]
met = lambda v: v * 0.5 if v <= 200 else 100 + (v - 200) * 4
def pisos(lat, lon, area):
    for a, b, p in VISTO:
        if math.hypot((a - lat) * 110922, (b - lon) * 92700) < 2.5: return p, 'visto'
    for (s, n, w, e), T in SUPUESTO:
        if s < lat < n and w < lon < e: return next((p for m, p in T if area >= m), 0), 'supuesto'
    return 0, ''
ruta = os.path.join(R, 'skyline.json'); texto = open(ruta, encoding='utf8').read(); sky = json.loads(texto)
hay = {(round(s[0]), round(s[1])): i for i, s in enumerate(sky)}; cuenta = {}; nuevos = []
for zi, zj in ((10, 8), (11, 7), (11, 8), (12, 8)):
    f = os.path.join(R, 'zones', 'bin', f'{zi}_{zj}.bin'); d = bytearray(gzip.open(f).read()); nt, nb = struct.unpack('<II', d[:8]); cambio = False
    for k in range(nb):
        o = 8 + 6 * nt + 8 * k; x, z, l, w, h, p0 = struct.unpack('<HHBBBB', d[o:o + 8]); X, Z, L, W = zi * 4096 + x / 16, zj * 4096 + z / 16, met(l), met(w)
        p, tipo = pisos(-33.05 - Z / 110922, X / 92700 - 70.8, L * W); viejo = (round(X), round(Z)) in hay
        if not p or (p0 and not (viejo and p0 == p) and p0 != p): continue            # el dato de OSM manda
        cuenta[tipo] = cuenta.get(tipo, 0) + 1
        if p0 != p: d[o + 7] = p; cambio = True
        if p >= 5 and not viejo: nuevos.append([round(X), round(Z), round(L), round(W), round(h * math.pi / 256 * 1000), p])
    if cambio: open(f, 'wb').write(gzip.compress(bytes(d), 9, mtime=0))
if nuevos: open(ruta, 'w', encoding='utf8', newline='').write(texto.rstrip()[:-1] + ',' + json.dumps(nuevos, separators=(',', ':'))[1:])
print(cuenta, 'nuevos en skyline:', len(nuevos), 'total', len(sky) + len(nuevos))
