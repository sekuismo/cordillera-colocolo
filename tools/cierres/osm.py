# Lee chile.osm.pbf y guarda lo abierto (no se tapia) y lo cerrado (colegios, industrias, eriazos). Salida: datos/osm.parquet (clase, nombre, wkb en metros del juego)
import osmium, shapely, sys, pathlib, time, pyarrow as pa, pyarrow.parquet as pq
from shapely import wkb
from comun import INV, W
(W / 'datos').mkdir(parents=True, exist_ok=True)
import os; os.chdir(INV); PBF = 'calles/osm/chile.osm.pbf'  # ruta relativa: libosmium no abre rutas con ñ en Windows
CAJA = (-70.81, -34.0, -70.0, -33.04)
def clase(t):
    g = t.get
    le, lu, na, am = g('leisure'), g('landuse'), g('natural'), g('amenity')
    # recintos que se cierran: hospital, deportivo con reja o de acceso restringido y estacionamiento con barrera
    cercado = g('barrier') in ('fence', 'wall', 'yes') or g('access') in ('private', 'customers', 'members')
    if am == 'hospital': return 'hospital'
    if le in ('sports_centre', 'stadium') and cercado: return 'deportivo'
    if am == 'parking' and g('barrier'): return 'estacionamiento_cerrado'
    if le in ('park', 'garden', 'playground', 'pitch', 'golf_course', 'dog_park', 'recreation_ground', 'common', 'nature_reserve', 'fitness_station', 'track'): return 'cancha' if le in ('pitch', 'track') else 'parque'
    if g('place') == 'square' or (g('highway') == 'pedestrian' and g('area') == 'yes') or g('area:highway'): return 'plaza'
    if lu in ('grass', 'village_green', 'recreation_ground', 'greenery', 'flowerbed'): return 'verde'
    if am == 'parking' and g('parking') not in ('underground', 'multi-storey'): return 'estacionamiento'
    if am in ('marketplace', 'fuel', 'bus_station', 'fountain') or lu in ('retail',) or g('shop') in ('mall', 'supermarket'): return 'comercio'
    if lu in ('farmland', 'meadow', 'orchard', 'vineyard', 'farmyard', 'forest', 'greenhouse_horticulture', 'quarry', 'basin', 'reservoir') or na in ('wood', 'scrub', 'grassland', 'heath', 'water', 'wetland', 'bare_rock', 'scree', 'sand') or g('waterway') == 'riverbank': return 'campo'
    if am in ('school', 'kindergarten', 'college', 'university'): return 'colegio'
    if lu in ('industrial', 'depot') or g('man_made') in ('works', 'wastewater_plant', 'water_works') or g('power') == 'substation': return 'industria'
    if lu in ('brownfield', 'construction', 'greenfield', 'military', 'cemetery') or am == 'grave_yard': return {'brownfield': 'eriazo', 'construction': 'obra', 'greenfield': 'eriazo', 'military': 'militar'}.get(lu, 'cementerio')
    return None
out = []
fab = osmium.geom.WKBFactory()
class H(osmium.SimpleHandler):
    def area(self, a):
        c = clase(a.tags)
        if not c: return
        try:
            for o in a.outer_rings():
                n = next(iter(o)); break
            if not (CAJA[0] < n.lon < CAJA[2] and CAJA[1] < n.lat < CAJA[3]): return
            g = wkb.loads(fab.create_multipolygon(a), hex=True)
        except Exception: return
        g = shapely.transform(g, lambda p: (p - [-70.8, -33.05]) * [92700, -110922])
        out.append((c, a.tags.get('name') or '', shapely.to_wkb(shapely.make_valid(g))))
t = time.time()
H().apply_file(str(PBF), locations=True)
pq.write_table(pa.table({k: [r[i] for r in out] for i, k in enumerate(['clase', 'nombre', 'wkb'])}), W / 'datos/osm.parquet')
import collections; print(collections.Counter(r[0] for r in out), round(time.time() - t))
