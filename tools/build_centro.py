# Piloto "Santiago a nivel de calle": arma data/urban/centro.json con el suelo corregido, la calzada según sus pistas,
# veredas, paseos, áreas verdes, demarcación, mobiliario y edificios con su huella completa y su altura.
# Antes: python tools/centro_datos.py · python tools/centro_alturas.py · node tools/centro_osm.mjs
import json, math, pathlib, struct, time, zlib, gzip
import duckdb, numpy as np
from PIL import Image, ImageDraw
root = pathlib.Path(__file__).resolve().parent.parent; raw = root / 'raw' / 'centro'
LON, LAT, CW, CN = 92700, 110922, -70.80, -33.05
X0, Z0, X1, Z1 = 13117, 42594, 14322, 43814        # rectángulo del piloto, en metros del juego
W, H, U = X1 - X0, Z1 - Z0, 20                      # U: unidades por metro en el archivo (5 cm)
PISTA = 3.2                                          # m por pista (el centro va de 3,0 a 3,5)
XY = lambda lon, lat: ((lon - CW) * LON - X0, (CN - lat) * LAT - Z0)
t0 = time.time(); con = duckdb.connect(); con.execute('LOAD spatial')

# --- mini álgebra de geometrías sobre DuckDB (WKB de ida y vuelta)
def q(sql, *a): return con.execute(sql, list(a)).fetchone()[0]
wkt = lambda pts: ','.join(f'{x:.3f} {z:.3f}' for x, z in pts)
def poly(rings):
    r = [list(p) if tuple(p[0]) == tuple(p[-1]) else list(p) + [p[0]] for p in rings if len(p) > 2]
    return q('SELECT ST_AsWKB(ST_MakeValid(ST_GeomFromText(?)))', 'POLYGON(' + ','.join('(' + wkt(p) + ')' for p in r) + ')')
def buf_line(pts, d, cap='CAP_FLAT'): return q(f"SELECT ST_AsWKB(ST_Buffer(ST_GeomFromText(?), ?, 6, '{cap}', 'JOIN_ROUND', 2.0))", 'LINESTRING(' + wkt(pts) + ')', d)
def buf(g, d): return q('SELECT ST_AsWKB(ST_Buffer(ST_GeomFromWKB(?), ?, 5))', g, d)
def op(f, a, b): return q(f'SELECT ST_AsWKB({f}(ST_GeomFromWKB(?), ST_GeomFromWKB(?)))', a, b)
def union(gs):
    gs = [g for g in gs if g]
    return q('SELECT ST_AsWKB(ST_Union_Agg(ST_GeomFromWKB(g))) FROM (SELECT unnest(?::BLOB[]) g)', gs) if gs else q("SELECT ST_AsWKB(ST_GeomFromText('POLYGON EMPTY'))")
def simp(g, t): return q('SELECT ST_AsWKB(ST_MakeValid(ST_SimplifyPreserveTopology(ST_GeomFromWKB(?), ?)))', g, t)
def area(g): return q('SELECT ST_Area(ST_GeomFromWKB(?))', g)
def polys(g):  # lista de polígonos [[anillo, ...], ...]
    d = json.loads(q('SELECT ST_AsGeoJSON(ST_CollectionExtract(ST_GeomFromWKB(?), 3))', g))
    return [] if not d.get('coordinates') else [d['coordinates']] if d['type'] == 'Polygon' else d['coordinates']
rect = poly([[(0, 0), (W, 0), (W, H), (0, H)]])

# --- OSM
E = lambda n: json.loads((raw / f'{n}.json').read_text(encoding='utf8'))['elements']
vias, edif, areas = E('vias'), E('edif'), E('areas')
G = lambda e: [XY(p['lon'], p['lat']) for p in e['geometry']]
def rel_polys(e):  # relación multipolígono → anillos exteriores e interiores cosidos
    out = {'outer': [], 'inner': []}
    for role in out:
        parts = [[XY(p['lon'], p['lat']) for p in m['geometry']] for m in e.get('members', []) if m.get('geometry') and (m.get('role') or 'outer') == role]
        while parts:
            r = parts.pop(0); grew = True
            while r[0] != r[-1] and grew:
                grew = False
                for i, p in enumerate(parts):
                    if p[0] == r[-1]: r += p[1:]
                    elif p[-1] == r[-1]: r += p[::-1][1:]
                    else: continue
                    parts.pop(i); grew = True; break
            if len(r) > 3: out[role].append(r)
    return out
def geom(e):
    if e['type'] == 'way': return poly([G(e)]) if len(e.get('geometry', [])) > 3 else None
    r = rel_polys(e)
    if not r['outer']: return None
    g = union([poly([p]) for p in r['outer']])
    return op('ST_Difference', g, union([poly([p]) for p in r['inner']])) if r['inner'] else g

# --- Calzada: cada vía con el ancho que dan sus pistas
VEH = {'motorway': 3, 'trunk': 3, 'primary': 3, 'secondary': 2, 'tertiary': 2, 'residential': 2, 'unclassified': 2, 'living_street': 1, 'motorway_link': 1, 'primary_link': 1, 'secondary_link': 1, 'tertiary_link': 1}
num = lambda s: float(str(s).replace('m', '').replace(',', '.').split(';')[0]) if s and str(s)[0].isdigit() else None
under = lambda t: t.get('tunnel', 'no') not in ('no', 'building_passage') or (num(t['layer'].lstrip('-')) or 0) * (-1 if t.get('layer', '').startswith('-') else 1) < 0 if t.get('layer') else t.get('tunnel', 'no') not in ('no', 'building_passage')
roads, ped, peda, serv = [], [], [], []
for e in vias:
    t = e.get('tags', {}); h = t.get('highway')
    if e['type'] != 'way' or not h or under(t) or t.get('indoor') == 'yes' or len(e['geometry']) < 2: continue
    g = G(e)
    if not any(-60 < x < W + 60 and -60 < z < H + 60 for x, z in g): continue
    if h in VEH:
        n = int(num(t.get('lanes')) or VEH[h]); w = num(t.get('width')) or max(n * PISTA + 0.6, 4.0)
        roads.append(dict(id=e['id'], g=g, w=w, n=n, h=h, t=t, nodes=e['nodes']))
    elif h == 'service': serv.append(dict(g=g, w=num(t.get('width')) or 3.6, t=t))
    elif h == 'pedestrian': (peda if t.get('area') == 'yes' or g[0] == g[-1] else ped).append(dict(g=g, t=t))
print(len(roads), 'vías', len(ped), 'paseos', len(peda), 'explanadas', f'{time.time() - t0:.0f} s')

# --- Edificios (Overture: OSM + Microsoft + Google) y su altura
d = np.load(raw / 'alturas.npz'); HG, PG = d['altura'].astype('f4'), d['presencia'].astype('f4'); hx, hz, hr = float(d['x0']) - X0, float(d['z0']) - Z0, float(d['r'])
def google(ring):
    a = (np.array(ring) - (hx, hz)) / hr; l = np.floor(a.min(0)).astype(int); u = np.ceil(a.max(0)).astype(int) + 1
    l = np.maximum(l, 0); u = np.minimum(u, HG.shape[::-1])
    if (u <= l).any(): return None
    m = Image.new('L', tuple((u - l).tolist())); ImageDraw.Draw(m).polygon([tuple(p) for p in a - l], fill=1)
    s = HG[l[1]:u[1], l[0]:u[0]][np.array(m) > 0]
    return float(np.median(s)) if s.size > 12 else None
bld = []
for g, h, f, cls, sub, nom, src in con.execute(f"SELECT g, height, num_floors, class, subtype, nombre, src FROM '{(raw / 'overture.parquet').as_posix()}'").fetchall():
    if cls in ('roof', 'bridge_structure', 'bridge', 'carport', 'canopy'): continue
    j = json.loads(g)
    for p in ([j['coordinates']] if j['type'] == 'Polygon' else j['coordinates']):
        rings = [[XY(*c[:2]) for c in r] for r in p]; bld.append(dict(rings=rings, h=h, f=f, cls=cls, sub=sub, nom=nom, src=src, med=google(rings[0])))
# Calibración: las alturas de Google salen infladas; se ajustan con los edificios que sí tienen pisos o altura conocidos.
known = [(b['h'] or b['f'] * 3.1, b['med']) for b in bld if (b['h'] or b['f']) and b['med']]
K = np.array(known)
def ajuste(K):
    b, a = np.polyfit(np.log(K[:, 1].clip(3)), np.log(K[:, 0].clip(3)), 1, w=np.ones(len(K))); return lambda m: float(np.exp(a + b * math.log(max(3, m))))
err = np.array([abs(ajuste(np.delete(K, i, 0))(K[i, 1]) - K[i, 0]) for i in range(len(K))]); crudo = abs(K[:, 1] - K[:, 0])
cal = ajuste(K)
print(f'alturas: {len(K)} conocidas; error típico (validación cruzada) {np.median(err):.1f} m, medio {err.mean():.1f} m; sin calibrar {np.median(crudo):.1f} / {crudo.mean():.1f}; el juego actual (1 piso si no hay dato) {np.median(abs(3.2 - K[:, 0])):.1f}')
MONU = ('palacio', 'moneda', 'museo', 'correo', 'tribunales', 'congreso', 'biblioteca', 'teatro municipal', 'municipalidad', 'bolsa')
monumental = lambda b: b['f'] and b['f'] <= 4 and any(m in (b['nom'] or '').lower() for m in MONU) # pisos de 5 m, no de 3
fuente = {'real': 0, 'estimada': 0, 'supuesta': 0}; E_ = []
for b in bld:
    x, z = np.mean(b['rings'][0], 0)
    if not (0 < x < W and 0 < z < H): continue
    if b['h'] and not (monumental(b) and b['h'] < b['f'] * 4): hh, s = b['h'], 'real'
    elif b['f']: hh, s = b['f'] * (5.0 if monumental(b) else 3.1) + 0.6, 'estimada' if monumental(b) else 'real'
    elif b['med']: hh, s = min(95, max(3.2, cal(b['med']))), 'estimada'
    else: hh, s = 4.5, 'supuesta'
    g = simp(poly(b['rings']), 0.25)
    for p in polys(g):
        a = area(poly(p))
        if a < 8: continue
        E_.append(dict(b, rings=p, alto=hh, fuente=s, area=a)); fuente[s] += 1
print(len(E_), 'edificios', fuente, f'{time.time() - t0:.0f} s')
B = union([poly(b['rings']) for b in E_])

# --- Monumentos con sus partes (building:part de OSM). Cada parte con altura es un volumen; el resto del contorno sigue como
# cuerpo bajo. Una parte SIN altura no se inventa: queda a la altura del volumen que la contiene (en la Catedral, el
# cimborrio y la linterna sobre la nave, y el corredor norte y poniente). Los techos son planos, a la altura total de OSM.
# El suelo se recorta con B, que es la huella entera de antes. El cuerpo conserva su lugar en la lista y lo demás va al final:
# la semilla de color de cada edificio sale de su posición.
PARTES = {'Catedral Metropolitana de Santiago de Chile': (1153267171, 1153267172, 1153267173, 1153267174, 1153267175, 1153267176, 1153267177, 1153267178),
  'Teatro Municipal de Santiago': (1473256199, 1473256200, 1473256201, 1473256202, 1473256203, 1473256204)}
osm = {e['id']: e for e in edif if 'building:part' in e.get('tags', {})}
grilla = lambda g: q(f'SELECT ST_AsWKB(ST_ReducePrecision(ST_CollectionExtract(ST_GeomFromWKB(?), 3), {1 / U}))', g) # la de 5 cm del archivo
for nom, ids in PARTES.items():
    i, = [k for k, b in enumerate(E_) if b['nom'] == nom]; cuerpo = E_[i]; todo = grilla(poly(cuerpo['rings'])); usado = None; vol = []; sin = []
    for e in sorted((osm[k] for k in ids), key=lambda e: (-(num(e['tags'].get('height')) or 0), e['id'])): # si dos se pisan, manda la más alta
        h = num(e['tags'].get('height'))
        if not h: sin.append(e['id']); continue
        g = op('ST_Intersection', grilla(geom(e)), todo)
        if usado: g = op('ST_Difference', g, usado)
        g = grilla(g); usado = union([usado, g]); vol += [(h, p) for p in polys(g) if area(poly(p)) > 0.5]
    resto = sorted((p for p in polys(grilla(op('ST_Difference', todo, usado))) if area(poly(p)) > 0.5), key=lambda p: -area(poly(p)))
    nuevos = [dict(cuerpo, rings=p, alto=h, fuente='real', area=area(poly(p))) for h, p in [(cuerpo['alto'], p) for p in resto] + vol]
    E_[i] = nuevos[0]; E_ += nuevos[1:]
    print(f"{nom}: {len(resto)} cuerpo(s) de {cuerpo['alto']} m y {len(vol)} partes de {sorted(h for h, _ in vol)} m; sin altura en OSM: {sin}; huella {area(todo):.1f} m2, volúmenes {sum(b['area'] for b in nuevos):.1f} m2")

# --- Capas del suelo. La calzada se une y se cierra 4 m: así las esquinas quedan con su radio de giro.
R = union([buf_line(r['g'], r['w'] / 2, 'CAP_ROUND') for r in roads if r['h'] != 'living_street'])
R = buf(buf(R, 4), -4)
SV = union([buf_line(s['g'], s['w'] / 2) for s in serv])
clip = lambda g: op('ST_Intersection', g, rect)
# La calzada nunca se mete en un edificio: se deja al menos una vereda angosta junto al muro.
R = simp(clip(op('ST_Difference', R, buf(B, 1.0))), 0.08)
R = union([poly(p) for p in polys(R) if area(poly(p)) > 25])
grass, parks, water = [], [], []
for e in areas:
    t = e.get('tags', {}); k = t.get('leisure') or t.get('landuse') or t.get('natural') or t.get('amenity')
    if e['type'] == 'node' or t.get('indoor') == 'yes': continue
    if k in ('grass', 'garden', 'village_green', 'park', 'water', 'fountain') or t.get('landuse') == 'grass':
        g = geom(e)
        if g: (water if k in ('water', 'fountain') else parks if k == 'park' else grass).append(g)
    elif t.get('place') == 'square' or t.get('highway') == 'pedestrian':
        g = geom(e); peda.append(dict(poly=g)) if g else None
for e in vias:
    if e['type'] == 'way' and e.get('tags', {}).get('natural') == 'water' and len(e['geometry']) > 3: water.append(geom(e))
GR = union(grass)
hard = []
for p in parks:  # un parque con jardineras mapeadas es una plaza dura; uno sin nada adentro es pasto
    (hard if area(op('ST_Intersection', p, GR)) > 0.04 * area(p) else grass).append(p)
P = union([buf_line(p['g'], 9) for p in ped] + [poly([p['g']]) if 'g' in p else p['poly'] for p in peda if 'poly' in p or len(p['g']) > 3] + [buf_line(r['g'], 5) for r in roads if r['h'] == 'living_street'] + hard)
libre = op('ST_Difference', rect, R)
def toma(g):  # reparte el suelo libre por prioridad, sin traslapes
    global libre
    r = op('ST_Intersection', g, libre); libre = op('ST_Difference', libre, r); return r
capa = {'calzada': R, 'agua': toma(union(water)), 'verde': toma(union(grass)), 'paseo': toma(P), 'servicio': toma(SV)}
capa['vereda'] = toma(buf(R, 6)); capa['interior'] = libre
print({k: round(area(g)) for k, g in capa.items()}, f'{time.time() - t0:.0f} s')
# Se corta en celdas de 48 m para que cada trozo siga la pendiente del suelo; bajo los edificios no se dibuja nada.
# Cada trozo se lleva aquí a la grilla de 5 cm del archivo: redondear después, vértice a vértice, cruzaba anillos.
CELDA = 48; suelo = {}
Bi = buf(B, -0.4)
for k, g in capa.items():
    g = op('ST_Difference', g, Bi)
    r = con.execute(f"""WITH p AS (SELECT (unnest(ST_Dump(ST_CollectionExtract(ST_GeomFromWKB(?), 3)))).geom g),
      c AS (SELECT i.range i, j.range j FROM range({W // CELDA + 1}) i, range({H // CELDA + 1}) j),
      x AS (SELECT ST_Intersection(g, ST_MakeEnvelope(i * {CELDA}, j * {CELDA}, (i + 1) * {CELDA}, (j + 1) * {CELDA})) g FROM p, c
        WHERE ST_XMax(g) > i * {CELDA} AND ST_XMin(g) < (i + 1) * {CELDA} AND ST_YMax(g) > j * {CELDA} AND ST_YMin(g) < (j + 1) * {CELDA}),
      y AS (SELECT ST_ReducePrecision(ST_CollectionExtract(g, 3), {1 / U}) g FROM x WHERE NOT ST_IsEmpty(g) AND ST_Area(g) > 0.05)
      SELECT ST_AsGeoJSON(g) FROM y WHERE NOT ST_IsEmpty(g)""", [g]).fetchall()
    out = []
    for (s,) in r:
        j = json.loads(s)
        if j.get('coordinates'): out += [j['coordinates']] if j['type'] == 'Polygon' else j['coordinates']
    suelo[k] = out
print('trozos', {k: len(v) for k, v in suelo.items()}, f'{time.time() - t0:.0f} s')

# --- Demarcación: líneas de pista (cortadas en los cruces), pasos de cebra y líneas de detención
use = {}
for r in roads:
    for k, n in enumerate(r['nodes']): use.setdefault(n, []).append((r, k))
junction = {}
for n, l in use.items():
    grado = sum(1 if k in (0, len(r['nodes']) - 1) else 2 for r, k in l)
    if grado > 2: r, k = l[0]; junction[n] = (r['g'][k], max(a['w'] for a, _ in l) / 2 + 3)
J = np.array([[*p, w] for p, w in junction.values()])
marcas = []  # x, z, dirección x, z, largo, ancho, tipo (0 blanca, 1 amarilla)
for r in roads:
    if r['n'] < 2 or r['h'] == 'living_street': continue
    one = r['t'].get('oneway') in ('yes', '1', '-1')
    for k in range(1, r['n']):
        off = (k - r['n'] / 2) * (r['w'] - 0.6) / r['n']; eje = not one and k == r['n'] // 2 and r['n'] % 2 == 0; s = 0
        for (ax, az), (bx, bz) in zip(r['g'], r['g'][1:]):
            L = math.hypot(bx - ax, bz - az)
            if L < 1e-3: continue
            tx, tz = (bx - ax) / L, (bz - az) / L; paso, largo = (3.0, 3.0) if eje else (8.0, 3.0); p = (-s) % paso
            while p < L:
                m = p + largo / 2; x, z = ax + tx * m - tz * off, az + tz * m + tx * off
                if m < L + 1 and 2 < x < W - 2 and 2 < z < H - 2 and not (np.hypot(J[:, 0] - x, J[:, 1] - z) < J[:, 2] + 2).any(): marcas.append((x, z, tx, tz, largo, 0.12, 1 if eje else 0))
                p += paso
            s += L
cebras = 0
for e in vias:
    t = e.get('tags', {})
    if e['type'] != 'node' or t.get('highway') != 'crossing' or t.get('crossing:markings') == 'no' or t.get('crossing') == 'unmarked' or e['id'] not in use: continue
    r, k = use[e['id']][0]; x, z = XY(e['lon'], e['lat']); a, b = r['g'][max(0, k - 1)], r['g'][min(len(r['g']) - 1, k + 1)]; L = math.hypot(b[0] - a[0], b[1] - a[1])
    if L < .1 or not (2 < x < W - 2 and 2 < z < H - 2): continue
    tx, tz = (b[0] - a[0]) / L, (b[1] - a[1]) / L; n = int(r['w'] // 1.0); cebras += 1
    for i in range(n):
        o = (i - (n - 1) / 2) * 1.0; marcas.append((x - tz * o, z + tx * o, tx, tz, 3.4, 0.5, 0))
print(len(marcas), 'marcas', cebras, 'pasos de cebra')

# --- Mobiliario y árboles que OSM trae uno por uno
nod = lambda f: [XY(e['lon'], e['lat']) for e in vias if e['type'] == 'node' and f(e.get('tags', {}))]
dentro = lambda l: [p for p in l if 1 < p[0] < W - 1 and 1 < p[1] < H - 1]
mob = dict(arboles=dentro(nod(lambda t: t.get('natural') == 'tree')), faroles=dentro(nod(lambda t: t.get('highway') == 'street_lamp')), semaforos=dentro(nod(lambda t: t.get('highway') == 'traffic_signals')), bancos=dentro(nod(lambda t: t.get('amenity') == 'bench')))

# --- Suelo: el Copernicus mide techos. Se ajusta DEM = superficie suave + k · altura media de edificios, dando más peso a
# lo bajo (calles, plazas), y se usa solo la superficie. El parche va en la grilla del DEM y se funde en 70 m con el resto.
w, h = 3272, 4080; tx, tz = 111240 / w, 138652.5 / h
D = np.fromfile(root / 'raw' / 'dem_hi.u16', '<u2').reshape(h, w) * 0.5
Hb = np.where(PG > .4, HG, 0).astype('f8'); I = np.cumsum(np.cumsum(np.pad(Hb, ((1, 0), (1, 0))), 0), 1)
i0, i1, j0, j1 = int(X0 / tx) - 4, int(X1 / tx) + 5, int(Z0 / tz) - 4, int(Z1 / tz) + 5
gx, gz = np.meshgrid((np.arange(i0, i1) + .5) * tx - X0, (np.arange(j0, j1) + .5) * tz - Z0); Y = D[j0:j1, i0:i1]
def media(x, z, s):
    a, b = [np.clip(((v - hx) / hr).astype(int), 0, Hb.shape[1]) for v in (x - s, x + s)]; c, e = [np.clip(((v - hz) / hr).astype(int), 0, Hb.shape[0]) for v in (z - s, z + s)]
    return (I[e, b] - I[c, b] - I[e, a] + I[c, a]) / np.maximum((e - c) * (b - a), 1)
u, v = gx / 1000 - .6, gz / 1000 - .6
A = np.stack([u**a * v**c for a in range(3) for c in range(3 - a)] + [media(gx, gz, 35)], -1).reshape(-1, 7); y = Y.ravel(); wt = np.ones(len(y))
for _ in range(60):
    k = np.linalg.lstsq(A * wt[:, None], y * wt, rcond=None)[0]; e = y - A @ k; wt = np.sqrt(np.where(e > 0, .2, .8) / np.maximum(abs(e), .5))
S = (A[:, :6] @ k[:6]).reshape(Y.shape)
fuera = np.hypot(np.maximum(np.maximum(-gx, gx - W), 0), np.maximum(np.maximum(-gz, gz - H), 0)); wS = 1 - np.clip((fuera - tx) / 70, 0, 1); wS = wS * wS * (3 - 2 * wS)
print(f'suelo: k={k[6]:.2f}, cota {S.min():.0f}–{S.max():.0f} m; el DEM quedaba en promedio {np.mean((Y - S)[fuera == 0]):.1f} m sobre el suelo, máx {np.max((Y - S)[fuera == 0]):.1f}')

ent = lambda r: [int(round(c * U)) for p in (r[:-1] if tuple(r[0]) == tuple(r[-1]) else r) for c in p[:2]]
def estilo(b):
    n, c, h, a = (b['nom'] or '').lower(), b['cls'] or '', b['alto'], b['area']
    if c in ('church', 'cathedral', 'chapel') or n.startswith(('iglesia', 'catedral', 'basílica', 'templo', 'parroquia', 'capilla')): return 3
    if any(s in n for s in MONU) and h < 30: return 2
    return 1 if h > 48 and c in ('office', 'commercial', '') else 0
out = dict(rect=[X0, Z0, X1, Z1], u=U, solera=0.15,
  suelo=dict(x=(i0 + .5) * tx, z=(j0 + .5) * tz, dx=tx, dz=tz, nx=i1 - i0, nz=j1 - j0, cota=[round(float(c), 2) for c in S.ravel()], peso=[round(float(c), 3) for c in wS.ravel()]),
  edificios=[[round(b['alto'], 1), estilo(b), {'real': 0, 'estimada': 1, 'supuesta': 2}[b['fuente']], b['nom'] or '', [ent(r) for r in b['rings']]] for b in E_],
  capas={k: [[ent(r) for r in p] for p in v] for k, v in suelo.items()},
  soleras=[ent(r + [r[0]]) for p in polys(op('ST_Difference', R, Bi)) for r in p],
  marcas=[[int(round(x * U)), int(round(z * U)), round(math.atan2(b, a), 3), int(round(l * U)), int(round(an * U)), k] for x, z, a, b, l, an, k in marcas],
  **{k: [int(round(c * U)) for p in v for c in p] for k, v in mob.items()})
f = root / 'data' / 'urban' / 'centro.json'; f.parent.mkdir(exist_ok=True)
s = json.dumps(out, ensure_ascii=False, separators=(',', ':')); f.write_text(s, encoding='utf8')
print(f'{f.name}: {len(s) / 1e6:.2f} MB, {len(gzip.compress(s.encode())) / 1e6:.2f} MB comprimido; {time.time() - t0:.0f} s')
