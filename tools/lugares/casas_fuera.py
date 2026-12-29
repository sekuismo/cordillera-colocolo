# Casas del juego que en verdad son la losa de una cancha o una piscina: la huella satelital las confundió con un techo.
# Regla: el contorno de la casa está cubierto en 60 % o más por canchas (agrandadas 1,5 m) o en 50 % o más por piscinas (1 m).
# No cuentan las canchas o piscinas techadas, de interior o sobre un edificio (ahí la casa sí es un techo).
#
#   node tools/huella/dorada.mjs . antes.json --datos <carpeta>        (con el sitio sin fuera.bin, o ?canchas=0)
#   python tools/lugares/casas_fuera.py . <carpeta> [salida]           (salida por defecto: data/canchas/fuera.bin)
#   ...y después, con las casas ya fuera: dorada.mjs otra vez, y canchas.mjs
#
# Entrada: tools/lugares/canchas.json.gz (OpenStreetMap, ODbL) y <carpeta>/*.casas.f64. Salida: pares int32 (x, z) en
# dieciseisavos de metro, el centro final de cada casa que sale. La lee src/casas_fuera.js.
import gzip, json, math, pathlib, sys
import numpy as np, shapely
from shapely import STRtree

CANCHA, PISCINA = .6, .5
repo, datos = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
salida = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else repo / 'data/canchas/fuera.bin'
osm = json.loads(gzip.open(repo / 'tools/lugares/canchas.json.gz').read())


def techada(t):
    return ('building' in t or t.get('covered') in ('yes', 'roof') or t.get('location') == 'indoor'
            or t.get('indoor') == 'yes' or int(t.get('layer', '0') or 0) > 0)


def union(lista, margen):
    g = []
    for o in lista:
        if len(o['p']) < 4 or techada(o.get('t', {})):
            continue
        p = shapely.make_valid(shapely.Polygon(o['p']))
        if p.area > 5:
            g.append(p.buffer(margen, join_style=2))
    return np.array(list(shapely.union_all(g).geoms))


casas = []
for f in sorted(datos.glob('*.casas.f64')):
    for x, z, giro, q, _ in np.fromfile(f).reshape(-1, 5):
        largo = math.floor(-q / 1000) * .1  # el cuarto número trae -(largo*10*1000 + fondo*10)
        if largo > 0:
            casas.append((x, z, giro, largo, (-q - math.floor(-q / 1000) * 1000) * .1))
casas = np.array(casas)
c, s, u, v = np.cos(casas[:, 2]), -np.sin(casas[:, 2]), casas[:, 3] / 2, casas[:, 4] / 2
contorno = shapely.polygons(np.stack([
    np.stack([casas[:, 0] + a * u * c - b * v * s, casas[:, 1] + a * u * s + b * v * c], 1)
    for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))], 1))
area = np.maximum(shapely.area(contorno), 1)


def cubierto(g):
    i, j = STRtree(g).query(contorno, predicate='intersects')
    r = np.zeros(len(contorno))
    np.add.at(r, i, shapely.area(shapely.intersection(contorno[i], g[j])))
    return r / area


por_cancha = cubierto(union(osm['cancha'], 1.5)) >= CANCHA
por_piscina = (cubierto(union(osm['piscina'], 1)) >= PISCINA) & ~por_cancha
sale = casas[por_cancha | por_piscina]
np.round(sale[:, :2] * 16).astype('<i4').tofile(salida)
print(f'{len(casas)} casas; salen {len(sale)}: {por_cancha.sum()} por cancha y {por_piscina.sum()} por piscina')
