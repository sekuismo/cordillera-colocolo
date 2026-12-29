# Cámaras de prueba del poniente: cada una sobre la calle más cercana al punto pedido. python camaras.py RAW salida.json
import sys, json, math, pickle, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from comun import *
osm = pickle.loads((pathlib.Path(sys.argv[1]) / 'osm.pkl').read_bytes())
vias = [(t, [(X(o), Z(a)) for o, a in g]) for t, g in osm['ways'] if t.get('highway') in ('residential', 'tertiary', 'secondary', 'primary', 'unclassified', 'trunk')]
def sobre_calle(x, z):
    m = None
    for t, p in vias:
        for a, b in zip(p, p[1:]):
            d = math.dist(a, b)
            if d < 25: continue
            c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); e = math.dist(c, (x, z))
            if m is None or e < m[0]: m = (e, c, ((b[0] - a[0]) / d, (b[1] - a[1]) / d), t.get('name', ''))
    return m[1], m[2], m[3]
def cam(i, x, z, dx, dz, alto=1.7, baja=-0.06):
    n = math.hypot(dx, baja, dz); f = [dx / n, baja / n, dz / n]; r = [-f[2], 0, f[0]]; l = math.hypot(*r); r = [v / l for v in r]
    up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
    return dict(id=i, foto='', pano=False, fija=1, lon=lon(x), lat=lat(z), x=x, z=z, der=r, arriba=up, adelante=f, vfov=58.0, alto=alto, hora=13.0, anio=2026)
O = []
for i, la, lo, alto, baja in [('talagante_plaza', -33.6640, -70.9275, 1.7, -.05), ('talagante_calle', -33.6685, -70.9215, 1.7, -.05), ('talagante_alto', -33.6655, -70.9290, 90, -.45),
                              ('penaflor_plaza', -33.6075, -70.8785, 1.7, -.05), ('penaflor_villa', -33.6000, -70.8900, 1.7, -.05), ('penaflor_alto', -33.6100, -70.8750, 90, -.45)]:
    (x, z), (dx, dz), nombre = sobre_calle(X(lo), Z(la)); O.append(cam(i, x, z, dx, dz, alto, baja)); print(i, round(x), round(z), nombre)
(x, z), _, nombre = sobre_calle(-5, Z(-33.6050))
print('borde', round(x), round(z), nombre)
O.append(cam('borde_al_poniente', 60.0, z, -1, 0, 8, -.08)); O.append(cam('borde_al_oriente', -60.0, z, 1, 0, 8, -.08))
json.dump(O, open(sys.argv[2], 'w'))
