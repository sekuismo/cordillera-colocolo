"""Separa por sitio las manzanas que vienen fundidas en una sola huella (data/loteo/<zona>.bin).

Las huellas sacadas de imágenes juntan en un rectángulo una manzana entera de casas pareadas. Las direcciones (OpenAddresses,
vía Overture, CC BY 4.0) traen un punto por sitio, así que se sabe cuántas casas hay, dónde y de qué frente. Con eso se arma
cada sitio: el frente es la mitad de la distancia a los vecinos y el fondo, la mitad de la distancia a la casa de atrás.
Lo medido es el sitio. La casa dentro del sitio (fondo, ampliación, segundo piso) es una regla.

  python tools/loteo/baja.py <carpeta>     direcciones, calles y usos de suelo de Overture
  python tools/loteo/loteo.py <carpeta>    escribe data/loteo/
Si en la carpeta está sii.parquet (calle, numero, clase, pisos: el predio del SII de cada dirección), cada casa lleva la clase de
src/epoca.js y sus pisos de verdad. Al juego va solo eso: nada que diga de quién es ni cuánto vale.
"""
import gzip, json, math, os, struct, sys
import numpy as np, pyarrow.parquet as pq, shapely
from shapely import STRtree
from shapely.geometry import Polygon, Point

DE = sys.argv[1]; RAIZ = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'); Z = 4096
M = json.load(open(f'{RAIZ}/data/manifest.json')); MX, MZ, W0, N0 = M['mPerDegLon'], M['mPerDegLat'], M['core']['west'], M['core']['north']
mundo = lambda g: shapely.transform(g, lambda c: np.column_stack([(c[:, 0] - W0) * MX, (N0 - c[:, 1]) * MZ]))
lee = lambda n, campos: pq.read_table(f'{DE}/{n}.parquet', columns=campos).to_pylist()
USOS = {'park', 'school', 'college', 'university', 'hospital', 'playground', 'pitch', 'plaza', 'cemetery', 'stadium', 'retail', 'commercial', 'kindergarten', 'industrial'}

def azar(x, z, k):  # siempre lo mismo para la misma casa
    h = (round(x * 4) * 374761393 ^ round(z * 4) * 668265263 ^ k * 1597334677) & 0xFFFFFFFF
    h = ((h ^ h >> 13) * 1274126177) & 0xFFFFFFFF; return (h ^ h >> 16) / 2**32

def caja(x, z, L, W, r):  # rectángulo del juego: L a lo largo de (cos r, sin r)
    c, s = math.cos(r), math.sin(r)
    return Polygon([(x + c * a * L / 2 - s * b * W / 2, z + s * a * L / 2 + c * b * W / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])

def zona(k):
    f = f'{RAIZ}/data/zones/bin/{k}.bin'
    if not os.path.exists(f): return []
    b = gzip.decompress(open(f, 'rb').read()); i, j = map(int, k.split('_')); nt, nb = struct.unpack_from('<II', b); o = 8 + nt * 6; dim = lambda v: v / 2 if v <= 200 else 100 + (v - 200) * 4; R = []
    for n in range(nb):
        x, z, l, w, r, p = struct.unpack_from('<HHBBBB', b, o + n * 8); R.append((x / 16 + i * Z, z / 16 + j * Z, dim(l), dim(w), r / 256 * math.pi, p, x, z))
    return R

# ---------- sitios ----------
calles = [(mundo(shapely.from_wkb(r['geometry'])), (r['names'] or {}).get('primary')) for r in lee('segment', ['geometry', 'names', 'class', 'subtype']) if r['subtype'] == 'road' and r['class'] not in ('motorway', 'footway', 'steps', 'path', 'cycleway')]
AC = STRtree([g for g, _ in calles])
D = {}
for r in lee('address', ['geometry', 'street', 'number']):
    p = mundo(shapely.from_wkb(r['geometry'])); D.setdefault((round(p.x), round(p.y)), (p.x, p.y, r['street'], r['number']))
SII = {(r['calle'], r['numero']): (r['clase'], min(2, r['pisos'])) for r in pq.read_table(f'{DE}/sii.parquet', columns=['calle', 'numero', 'clase', 'pisos']).to_pylist() if r['pisos'] <= 3} if os.path.exists(f'{DE}/sii.parquet') else {}
# Pisos y cierro leídos en fotos (tools/loteo/fachadas.csv, por el punto de la dirección): mandan sobre el dato y sobre la regla.
import csv
COMERCIO = {(r['calle'], r['numero']) for r in pq.read_table(f'{DE}/comercio.parquet').to_pylist()} if os.path.exists(f'{DE}/comercio.parquet') else set()  # predios con destino comercio
FOTO = {(r['x'], r['z']): r for r in csv.DictReader(open(f'{RAIZ}/tools/loteo/fachadas.csv', encoding='utf8'))}
P = []
for x, z, calle, num in D.values():
    q = Point(x, z); c = AC.query_nearest(q); g = calles[c[0]][0]; f = g.interpolate(g.project(q)); d = math.hypot(x - f.x, z - f.y)
    if 1.5 < d < 34: P.append((x, z, (x - f.x) / d, (z - f.y) / d, d, calle, SII.get((calle, num), (0, 0)), num))
A = np.array([p[:5] for p in P]); arbol = STRtree([Point(p[0], p[1]) for p in P])
usos = [mundo(shapely.from_wkb(r['geometry'])) for r in lee('land_use', ['geometry', 'class']) if r['class'] in USOS]; usos = [g for g in usos if g.geom_type in ('Polygon', 'MultiPolygon')]; AU = STRtree(usos)
# El rumbo del frente se suaviza con los vecinos: la calle más cercana puede ser la de la esquina.
sitios = []
for i, (x, z, nx, nz, d, calle, sii, num) in enumerate(P):
    tx, tz = -nz, nx; izq = der = None; fondo = 18.0; hay = False
    for j in arbol.query(Point(x, z).buffer(46)):
        if j == i: continue
        dx, dz = A[j, 0] - x, A[j, 1] - z; u, v = dx * tx + dz * tz, dx * nx + dz * nz; op = A[j, 2] * nx + A[j, 3] * nz
        if abs(v) < 2.5 and op > 0.9:
            if u > 1.5 and (der is None or u < der): der = u
            if u < -1.5 and (izq is None or -u < izq): izq = -u
        if op < -0.8 and abs(u) < 5 and v > 8 and v / 2 < fondo: fondo = v / 2; hay = True
    if izq is None and der is None: continue
    a = min(x for x in (izq, der) if x); a, b = min(izq or a, 12) / 2, min(der or a, 12) / 2
    if a + b < 3.6: continue
    sitios.append(dict(x=x, z=z, n=(nx, nz), t=(tx, tz), a=a, b=b, f=fondo, d=d, hay=hay, sii=sii, calle=calle, num=num))
def pol(s, v0, v1, u0=None, u1=None):
    u0 = -s['a'] if u0 is None else u0; u1 = s['b'] if u1 is None else u1; (nx, nz), (tx, tz) = s['n'], s['t']
    return Polygon([(s['x'] + tx * u + nx * v, s['z'] + tz * u + nz * v) for u, v in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))])
FRENTE = float(os.environ.get('FRENTE', -2))  # m: la fachada respecto del punto de la dirección
for s in sitios: s['p'] = pol(s, FRENTE, s['f']); s['foto'] = FOTO.get((f"{s['x']:.1f}", f"{s['z']:.1f}"), {})
sitios = [s for s in sitios if not any(usos[k].contains(Point(s['x'] + s['n'][0] * 5, s['z'] + s['n'][1] * 5)) for k in AU.query(Point(s['x'], s['z']).buffer(6)))]
# Dos sitios que se pisan (las esquinas): cede fondo el que no tiene a nadie atrás.
orden = sorted(range(len(sitios)), key=lambda i: (not sitios[i]['hay'], sitios[i]['x'])); puestos = STRtree([s['p'] for s in sitios]); listo = set(); buenos = []
for i in orden:
    s = sitios[i]
    for f in (s['f'], *[v for v in (15, 12, 9, 7) if v < s['f']]):
        p = pol(s, FRENTE, f).buffer(-0.25)
        if sum(p.intersection(sitios[j]['p']).area for j in puestos.query(p) if j in listo) < (0.08 if f > 7 else 0.25) * p.area: s['f'] = f; s['p'] = pol(s, FRENTE, f); listo.add(i); buenos.append(s); break
print('direcciones', len(P), 'sitios', len(buenos), 'frente mediano', round(float(np.median([s['a'] + s['b'] for s in buenos])), 2), 'fondo', round(float(np.median([s['f'] for s in buenos])), 1))

# ---------- casas ----------
x0, x1, z0, z1 = A[:, 0].min(), A[:, 0].max(), A[:, 1].min(), A[:, 1].max(); claves = [f'{i}_{j}' for i in range(int(x0 // Z), int(x1 // Z) + 1) for j in range(int(z0 // Z), int(z1 // Z) + 1)]
B = [(k, *b) for k in claves for b in zona(k)]; cajas = [caja(*b[1:6]) for b in B]; AB = STRtree(cajas); AS = STRtree([s['p'] for s in buenos]); centros = STRtree([Point(s['x'] + s['n'][0] * 4, s['z'] + s['n'][1] * 4) for s in buenos])
# Solo alrededor de donde pasa la historia: afuera quedan las huellas de siempre, que pesan menos.
RADIO, CERCA = 320, 130; RUTAS = [[c for c in v] for v in json.load(open(f'{RAIZ}/data/historia/m1.json')).values() if isinstance(v, list) and isinstance(v[0], list)]
LUGARES = [(11943, 50753), (11925, 50110), (12175, 50475), (12284, 49023), (13057, 50159), (12700, 50020), (12400, 49960)]  # torre de agua, Plaza Mario Palestro, el choque, Núcleo Ochagavía y Departamental
ruta = shapely.union_all([shapely.LineString(r) for r in RUTAS] + [Point(p) for p in LUGARES]); zonaRuta = ruta.buffer(RADIO); shapely.prepare(zonaRuta); zonaCerca = ruta.buffer(CERCA); shapely.prepare(zonaCerca)
for s in buenos: s['en'] = zonaRuta.contains(Point(s['x'], s['z'])); s['cerca'] = zonaCerca.contains(Point(s['x'], s['z']))
# Sin predio propio: la clase (nunca los pisos) de los vecinos a menos de 60 m, si 7 de cada 10 coinciden. Es un estimado de barrio.
con = [s for s in buenos if s['sii'][0]]; AV = STRtree([Point(s['x'], s['z']) for s in con]) if con else None; estimados = 0
for s in buenos:
    if not s['en'] or s['sii'][0] or not con: continue
    q = Point(s['x'], s['z']); v = sorted(AV.query(q, predicate='dwithin', distance=60), key=lambda i: math.hypot(con[i]['x'] - s['x'], con[i]['z'] - s['z']))[:9]; l = [con[i]['sii'][0] for i in v]
    if len(l) > 3 and l.count(m := max(set(l), key=l.count)) >= 0.7 * len(l): s['est'] = m
for s in buenos:
    if 'est' in s: s['sii'] = (s['est'], s['sii'][1]); estimados += 1
# Local a la calle: visto en foto, o el SII lo registra como comercio y tiene otros dos a menos de 60 m (la regla de src/frentes_local.js). Una foto manda.
com = [s for s in buenos if s['foto'].get('local') or (s['calle'], s['num']) in COMERCIO]; AL = STRtree([Point(s['x'], s['z']) for s in com])
for s in com: s['local'] = bool(s['foto'].get('local')) or (not s['foto'] and len(AL.query(Point(s['x'], s['z']), predicate='dwithin', distance=60)) > 2)
buenos = [s for s in buenos if s['en']]; AS = STRtree([s['p'] for s in buenos]); centros = STRtree([Point(s['x'] + s['n'][0] * 4, s['z'] + s['n'][1] * 4) for s in buenos])
# Una huella se queda si es de un solo sitio; la que abarca varios se cambia por las casas de esos sitios. Las de OSM no se tocan.
fuera = set(); dist = []; fundidas = 0
for i, c in enumerate(cajas):
    if B[i][6]: continue
    toca = [(buenos[j]['p'].intersection(c).area, j) for j in AS.query(c)]
    if not toca or sum(a for a, _ in toca) < 0.55 * c.area: continue
    m, j = max(toca)
    if m > 0.7 * c.area and c.area >= max(30, 0.25 * buenos[j]['p'].area): continue
    fuera.add(i)
    if c.area > 190:
        fundidas += 1
        for j in centros.query(c, predicate='contains'): q = Point(buenos[j]['x'], buenos[j]['z']); dist.append((1 if c.contains(q) else -1) * c.exterior.distance(q))
print('huellas', len(B), 'salen', len(fuera), 'de más de 190 m²', fundidas, 'de la dirección al borde de la huella (m)', np.percentile(dist, [10, 25, 50, 75, 90]).round(1))
casas = []; llenos = 0
for s in buenos:
    if sum(cajas[i].intersection(s['p']).area for i in AB.query(s['p']) if i not in fuera) > 0.15 * s['p'].area: llenos += 1; continue  # ya tiene su casa
    en = any(cajas[i].intersects(s['p']) for i in AB.query(s['p']) if i in fuera); u = lambda k: azar(s['x'], s['z'], k)
    if not en and u(1) > 0.9: continue  # sin huella alguna: casi siempre es una casa que faltaba
    w, f = s['a'] + s['b'], s['f'] - FRENTE; cierro = 'ninguno' if s.get('local') else s['foto'].get('cierro'); ret = 0 if cierro == 'ninguno' or (not cierro and u(2) < 0.1) else 3 if f > 14 else 2.6 if f > 10 else 1.6  # antejardín: en las fotos, solo una de cada diez casas llega a la línea
    fc = min(f - ret, 5.4 + 1.8 * u(3)); R = [(-s['a'], s['b'], ret, ret + fc, int(s['foto'].get('pisos') or 0) or s['sii'][1] or (2 if u(4) < 0.24 else 1))]; v = ret + fc
    if f - v > 3.2 and u(5) < 0.85:  # ampliación hacia el patio, a un lado o de lado a lado
        q = w * (1 if u(6) < 0.3 else 0.5 + 0.25 * u(7)); lado = u(8) < 0.5; g = min(f - v, 3 + 4.5 * u(9)); R.append((-s['a'] if lado else s['b'] - q, -s['a'] + q if lado else s['b'], v, v + g, 1)); v += g
    if s['cerca'] and f - v > 3 and u(10) < 0.5: q = min(w, 2.6 + 2.2 * u(11)); lado = u(12) < 0.5; R.append((-s['a'] if lado else s['b'] - q, -s['a'] + q if lado else s['b'], f - 2.6, f, 1))  # pieza al fondo
    (nx, nz), (tx, tz) = s['n'], s['t']
    for q, (a, b, v0, v1, pisos) in enumerate(R):
        um, vm = (a + b) / 2, (v0 + v1) / 2 + FRENTE; x, z = s['x'] + tx * um + nx * vm, s['z'] + tz * um + nz * vm
        r = math.atan2(tz, tx) % math.pi; clase = 16 + (2 if nx * math.sin(r) - nz * math.cos(r) > 0 else 3) if s.get('local') and not q else s['sii'][0]  # la cara que da a la calle
        casas.append((x, z, b - a - 0.04, v1 - v0 - 0.04, r, pisos, clase + 32 * (pisos if s['sii'][1] or s['foto'].get('pisos') else 0))); s.setdefault('casa', casas[-1])
print('locales a la calle', sum(bool(s.get('local')) for s in buenos), 'vistos en foto', sum(bool(s['foto'].get('local')) for s in buenos)); print('sitios con dato del SII', sum(s['sii'] != (0, 0) and 'est' not in s for s in buenos), 'y por sus vecinos', estimados, 'de', len(buenos)); print('sitios que ya tenían casa', llenos, 'casas y ampliaciones nuevas', len(casas))
os.makedirs(f'{RAIZ}/data/loteo', exist_ok=True); hechas = []
for k in claves:
    i, j = map(int, k.split('_')); C = [c for c in casas if int(c[0] // Z) == i and int(c[1] // Z) == j]; F = sorted((B[n][7], B[n][8]) for n in fuera if B[n][0] == k)
    if not C: continue
    b = struct.pack('<II', len(F), len(C)) + b''.join(struct.pack('<HH', *f) for f in F) + b''.join(struct.pack('<HHBBHBB', min(65535, round((x - i * Z) * 16)), min(65535, round((z - j * Z) * 16)), min(255, round(L * 10)), min(255, round(H * 10)), round(r / math.pi * 65536) % 65536, p, k) for x, z, L, H, r, p, k in C)
    g = gzip.compress(b, 9, mtime=0); open(f'{RAIZ}/data/loteo/{k}.bin', 'wb').write(g); hechas.append(k); print(k, 'salen', len(F), 'entran', len(C), 'bytes', len(g))
json.dump(hechas, open(f'{RAIZ}/data/loteo/indice.json', 'w'))
if os.environ.get('VER'): json.dump([{k: s[k] for k in ('x', 'z', 'n', 't', 'a', 'b', 'f', 'calle', 'num', 'sii', 'casa', 'd')} | {'local': bool(s.get('local'))} for s in buenos if 'casa' in s], open(os.environ['VER'] + '.sitios', 'w'))
if os.environ.get('VER'): json.dump([[b[1], b[2], b[3], b[4], b[5], 1] for i, b in enumerate(B) if i not in fuera] + [[*c[:5], 0] for c in casas], open(os.environ['VER'], 'w'))
