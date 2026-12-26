# Piloto "Santiago a nivel de calle": arma data/urban/centro.json con el suelo corregido, la calzada según sus pistas,
# veredas, paseos, áreas verdes, demarcación, mobiliario y edificios con su huella completa y su altura.
# Antes: python tools/centro_datos.py · python tools/centro_alturas.py · node tools/centro_osm.mjs
import collections, json, math, pathlib, re, struct, time, zlib, gzip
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
for g, h, f, cls, sub, nom, src, rid in con.execute(f"SELECT g, height, num_floors, class, subtype, nombre, src, rid FROM '{(raw / 'overture.parquet').as_posix()}'").fetchall():
    if cls in ('roof', 'bridge_structure', 'bridge', 'carport', 'canopy'): continue
    j = json.loads(g)
    for p in ([j['coordinates']] if j['type'] == 'Polygon' else j['coordinates']):
        rings = [[XY(*c[:2]) for c in r] for r in p]; bld.append(dict(rings=rings, h=h, f=f, cls=cls, sub=sub, nom=nom, src=src, rid=rid, med=google(rings[0])))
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

# --- Tipología de fachada (1 a 8) por reglas, con lo que ya traen OSM y Overture: sirven igual fuera del centro.
# 1 templo · 2 palacio o fachada continua republicana, baja · 3 beaux arts con mansarda · 4 portal con arcada · 5 institucional
# de piedra · 6 moderno de ventana corrida · 7 bloque moderno en retícula · 8 torre de muro cortina.
# Es una DEDUCCIÓN: solo lo que está en FOTO (más abajo) se comparó con una fotografía, y es lo único que lleva v=1 en el archivo.
TPL = ('iglesia', 'catedral', 'basílica', 'templo', 'parroquia', 'capilla', 'convento')
NOBLE = MONU + ('universidad de chile', 'club de la', 'biblioteca', 'casa de ', 'posada', 'archivo')
SOBRIO = ('ministerio', 'banco', 'tesorería', 'contraloría', 'intendencia', 'gobierno', 'seguro', 'subsecretaría', 'servicio', 'instituto', 'superintendencia', 'juzgado', 'caja de', 'bolsa', 'dirección')
COMERCIO = ('galería', 'galeria', 'mall', 'centro comercial', 'pasaje', 'paseo', 'hites', 'falabella', 'ripley', 'parís', 'supermercado')
TAG = {(e['type'][0], e['id']): e.get('tags', {}) for e in edif}
def osm_tags(b):
    m = re.match(r'([wr])(\d+)', b.get('rid') or ''); return TAG.get((m[1], int(m[2])), {}) if m else {}
def tipologia(b):
    n, c, h, t = (b['nom'] or '').lower(), b['cls'] or '', b['alto'], osm_tags(b)
    an = int(t['start_date'][:4]) if t.get('start_date', '')[:4].isdigit() else None
    x, z = np.mean(b['rings'][0], 0); azar = (int(x * 20) * 73856093 ^ int(z * 20) * 19349663) % 100   # fijo por lugar, no por orden en la lista
    if c in ('church', 'cathedral', 'chapel') or n.startswith(TPL): return 1
    if t.get('roof:shape') == 'mansard': return 3
    if n.startswith('portal ') and h < 30: return 4
    if any(k in n for k in NOBLE) and h < 24: return 2
    if an and an < 1931 and 14 <= h <= 30: return 3 if an > 1889 and h < 24 else 5
    if any(k in n for k in SOBRIO) and h >= 12: return 5
    if any(k in n for k in COMERCIO) or c in ('commercial', 'retail', 'supermarket') and h < 16: return 7
    if h > 48 and c in ('office', 'commercial', '') and not (an and an < 1975): return 8
    if h < 16: return 2
    if an and 1927 < an < 1953 or h < 28 and azar < 30: return 6
    return 7

# --- Lo contrastado con fotos abiertas (investigacion/fachadas). Colores aproximados: la luz de cada foto los cambia. Claves:
# T tipología · c muro · s segundo color (zócalo, antepecho) · m molduras · k carpintería · q planta baja · alto, mg altura y margen (m)
# estimados por foto · b alto de la planta baja · p pisos sobre ella · P planta baja (0 muro, 1 locales, 2 arcada, 3 institucional,
# 4 placa) · o módulo (m) · w [ancho, desde, hasta] del vano · a arcos (1 planta baja, 2 pisos, 4 último) · i pilastras · z zócalo (m)
# r: F frontón · M techo o tímpano curvo · C cúpula · P aguja · O reloj · K columnas o pilastras del frente (si parten a menos de 2,5 m llevan pedestal hasta el suelo) · A columnas en cada vértice ·
# G cornisa alrededor · D cuerpo con ventanas sobre el techo.
# e letrero [alto, cuánto sale] cuando hay pórtico; 0, sin letreros · u balaustrada · j pisos de ático · l balcones · n antepecho · x postigos cerrados · g puertas [cuántas, separación, medio ancho, alto]
# f hacia dónde mira el frente · h cubierta [clase, alto, eje o retiro] · t color de techo (con R, de teja) · r remates.
FOTO = {
  'Catedral Metropolitana de Santiago de Chile': dict(T=1, c='B7AE9C', s='55575A', m='C6BEAD', z=1.8, f='E', g=[1, 1, 2.9, 10.5]),
  'Parroquia del Sagrario': dict(T=1, c='B9B19F', s='5C6065', m='C6BEAD', z=2.6, u=1, f='E', o=7.5, w=[.17, .42, .66], g=[1, 0, 1.5, 5], r=[['F', .5, 10, 2.4]]),
  'Palacio Arzobispal de Santiago': dict(T=2, c='E0CFC0', s='4E5052', m='F0ECE4', k='B98A55', q='4E5052', b=4.6, p=1, P=1, o=3.4, w=[.46, .10, .74], a=2, i=.16, u=1, x=.7),
  'Edificio Plaza de Armas': dict(T=8, c='8FA099', m='2A302E', q='58595B', b=7, P=4, o=1.9),
  'Correo Central': dict(T=3, alto=11.5, mg=1.5, c='DEDACF', s='8E8B84', m='E8E4DA', k='4A4038', b=5.2, p=1, P=0, o=4.5, w=[.30, .20, .64], a=1, z=1.2, l=1, f='S', g=[1, 0, 2.2, 8.9], h=['m', 5.1, 1.9], t='565C68',
    r=[['M', .5, 13.4, 6.2], ['D', .5, 5.8, 3.9, .1, .25, 3, 3], ['F', .5, 6.6, 1.7, 4], ['D', .5, 7.2, 1.1, 5.9, -1.4, 1.2], ['K', .5, [-2.8, 2.8], 1.2, 9.3, .42, .6], ['K', .5, [-7.4, -3.7, 3.7, 7.4], 0, 10.4, .33, .1, 4]]),
  'Palacio de la Real Audiencia de Santiago': dict(T=2, c='D3A54F', s='5E3F37', m='DEB868', k='4A3A2A', b=5.4, p=1, P=0, o=5.2, w=[.29, .16, .62], z=1.3, l=1, u=1, i=.1, f='S'),
  'Ilustre Municipalidad de Santiago': dict(T=2, c='D6D0C0', s='54585C', m='E2DDD0', b=6, p=2, P=3, o=4.1, w=[.34, .16, .74], a=1, z=1.4, f='S', g=[3, 4.4, 1.6, 5.6], r=[['F', .5, 17, 3]]),
  # OSM dice 16,8 m, pero las fotos muestran arcada, tres pisos, ático y balaustrada; con el ancho del frente como escala (118 m) da 26,6 ± 2.
  'Portal Fernandez Concha': dict(T=4, alto=25.5, mg=2, c='B0996D', s='B0A694', m='BDA87E', k='3A6650', q='B0A694', b=7.2, p=4, P=2, o=5.7, w=[.26, .16, .74], j=1, i=.1, l=1, u=1, x=.4, f='N'),
  # altura contada en la foto (± 3 m): bajo de 7,2 m, orden gigante de dos pisos y ático. El pórtico va al centro del frente a Ahumada (deducido).
  'Casa Matriz Banco de Chile': dict(T=5, alto=22.5, mg=3, c='A39A8C', s='6E6A64', m='AFA799', k='3E4143', b=7.2, p=3, P=3, o=3.9, w=[.44, .16, .80], a=1, i=.12, z=1.2, j=1, u=1, f='O', g=[3, 3.9, 1.2, 5.2],
    r=[['K', .5, [-7.3, -5.85, -1.95, 1.95, 5.85, 7.3], 8.1, 16.6, .5, .42], ['K', .5, [-5.85, -1.95, 1.95, 5.85], .3, 6.1, .42, .55], ['D', .5, 14, .8, -16.4, 1.05, 1.1], ['D', .5, 14, .95, -15.6, 1.05, .3], ['G', 16.6, 17.4, .65]], e=[6.4, 1.15]),
  'EuroCentro': dict(T=8, c='6B695A', m='1E1F21', q='1E1F21', b=4.6, P=1, o=1.6),
  'Edificio Ariztía': dict(T=5, c='CBC1AC', s='8B8577', m='D8CFBB', b=7.4, p=12, P=3, o=3.4, w=[.40, .22, .78], z=1, j=1),
  'Edificio Ahumada Once': dict(T=7, c='B5AFA4', s='7D878C', m='A8A398', b=4.4, p=10, P=1, o=3.3, w=[.92, .36, .92], n=1),
  'Edificio Santiago Centro': dict(T=8, c='56626E', m='A8A79F', q='2C2E30', b=10, P=4, o=1.7),
  'Palacio Subercaseaux': dict(T=3, c='DCDAD2', s='C9C6BD', m='E6E4DC', k='5A6570', b=5.4, p=1, P=0, o=3.9, w=[.40, .10, .78], a=3, l=1, h=['m', 4.4, 1.9], t='5D656D'),
  'Mall Vivo Imperio': dict(T=7, c='D6D4CE', s='2B2D2F', m='B8B6B0', k='2B2D2F', q='2B2D2F', b=6.5, p=6, P=1, o=3.2, w=[.42, .10, .86], x=.25),
  'Ripley Huérfanos': dict(T=7, c='C8B493', s='5E6B75', m='D2C2A4', q='25272A', b=5, p=10, P=1, o=2.1, w=[.72, .40, .94], n=1, i=.14),
  'Edificio Oberpaur': dict(T=6, c='B5B1A1', s='9C988A', m='C2BEAF', q='232527', b=4.2, p=5, P=1, w=[1, .34, .74]),
  'Banco de Crédito e Inversiones': dict(T=5, c='CFC9BC', s='3A3C3E', m='D8D3C7', q='CFC9BC', b=7, p=6, P=1, o=3, w=[.52, .02, .98], j=1, n=1, i=.1),
  'Edificio de la ex Caja de Crédito Hipotecario': dict(T=2, alto=17, mg=2, c='9C9183', s='7C776F', m='A89E90', k='8A6238', b=6.6, p=2, P=3, o=4.4, w=[.44, .14, .76], a=3, z=1.9, i=.12, u=1, r=[['F', .5, 7, 3.2]]),
  'Palacio de La Moneda': dict(T=2, alto=19.4, mg=3, c='ECE8DE', s='D2CEC4', m='F4F1E9', k='4A4038', b=5, p=2, P=0, o=5, w=[.30, .07, .62], z=.6, l=1, u=1, i=.2),
  'Edificio del Seguro Obrero': dict(T=5, c='978E80', s='7E776B', m='A39A8B', b=8.5, p=11, P=3, o=3.6, w=[.50, .30, .82], i=.14, j=1, z=1),
  'Gobierno Regional Metropolitano de Santiago': dict(T=3, c='A5937A', s='857862', m='B3A288', b=4.6, p=2, P=3, o=4, w=[.42, .12, .80], a=3, l=1, z=1, h=['m', 3.4, 1.7], t='5A6460', r=[['C', 3.7, 5, '7C9A88', 489.6, 915.6]]),
  'Ministerio de Obras Públicas': dict(T=5, c='DCD3BE', s='B5AE9E', m='E4DCCA', b=6.4, p=9, P=3, o=3.6, w=[.48, .26, .80], a=1, z=2, j=1),
  'Casa Matriz Banco del Estado de Chile': dict(T=7, c='C07A56', s='A96A4B', m='DDD8CC', q='8A8478', b=4.4, p=10, P=3, o=3.6, w=[.46, .30, .78], j=2, y=1),
  'Club de La Unión': dict(T=2, alto=22.5, mg=3, c='B3A591', s='85807A', m='C0B39F', k='4E565A', b=7, p=3, P=3, o=4.05, w=[.32, .14, .76], a=3, z=1.2, i=.1, j=1, u=1, x=.4, f='S', g=[3, 4.08, 1.2, 5],
    r=[['K', .5, [-6.6, -5.6, -2.5, -1.6, 1.6, 2.5, 5.6, 6.6], .9, 5.9, .33, 2.5], ['D', .5, 14.8, .8, -16.6, 3, 3.05], ['K', .5, [round(-7.05 + .47 * k, 2) for k in range(31)], 6.6, 7.5, .1, 2.8, 4], ['D', .5, 14.8, .18, -15.05, 3, .4], ['K', .5, [-7.2, -2.05, 2.05, 7.2], 6.6, 7.8, .24, 2.78, 4], ['W', .13, 5.4, 1.7, -5.4, .7], ['W', .87, 5.4, 1.7, -5.4, .7], ['K', .5, [-6.12, -2.04, 2.04, 6.12], 8, 16.6, .42, .12],
      ['G', 16.7, 17.6, .55], ['K', .5, [-11, 11], 23.4, 24.8, .4, -.3, 6]]),
  # Bolsa de Comercio (fotos de Bandera, La Bolsa y Nueva York): piso bajo almohadillado con una puerta de madera en arco por módulo, dos pisos nobles, ático y
  # mansarda de pizarra. Puertas y pisos medidos en la foto de Bandera (± 0,4 m); el alto de OSM (20,6 m) se toma como el de la mansarda.
  'Bolsa de Comercio de Santiago': dict(T=3, alto=17, mg=2, c='C2B7A4', s='A2988A', m='CDC3B2', k='7A5230', b=5.1, p=3, P=5, o=3.3, w=[.40, .12, .80], a=0, z=1.35, l=1, i=.16, j=1, h=['m', 3.4, 1.5], t='4E565C', v_='NSEO', r=[['C', 5, 6.6, '5C656B', 622.9, 927.4]]),
  'Casa Central Universidad de Chile': dict(T=2, c='DDB25A', s='B9B0A0', m='EDE5D2', k='3F3A34', b=7, p=1, P=0, o=4.6, w=[.34, .14, .66], a=1, z=.9, u=1, i=.12, f='N', g=[1, 0, 1.6, 5.6], r=[['F', .5, 12, 3.6], ['F', .07, 10, 3.2], ['F', .93, 10, 3.2]]),
  'Ministerio de Vivienda y Urbanismo': dict(T=6, c='E2DBCB', s='D2CBBB', m='EAE4D6', q='4E4942', b=4, p=6, P=1, o=4.2, w=[.62, .36, .76]),
  'Iglesia de San Francisco': dict(T=1, alto=10, mg=2, c='8E403C', s='7A3532', m='CFC8BB', z=1.2, o=11, w=[.16, .42, .72], h=['g', 6, 'EO'], t='R9A6A50'),
  'Convento San Francisco': dict(T=1, t='R9A6A50'),
  'Museo de Santiago - Casa Colorada': dict(T=2, c='B75A49', s='7D6A5C', m='E8E3D8', k='7A5A3C', q='86715F', b=2.7, p=1, P=0, o=4.4, w=[.28, .12, .78], a=2, l=1, f='N', g=[1, 0, 1.4, 2.5], h=['m', 1.8, 4.2], t='R7E5544', r=[['F', .5, 6, 1.9]]),
  'Edificio Presidente Philips': dict(T=7, alto=50, mg=6, c='8F8B83', s='5C6168', m='85827B', q='2C2D2E', b=9, p=15, P=4, o=3, w=[1, .42, .98], n=1),
  # sin nombre en OSM: un punto (m, desde la esquina del rectángulo) que cae dentro
  # Santo Domingo con Puente (foto): dos esquinas ochavadas de tres pisos. La del sur, de ladrillo claro a listones y molduras blancas; la del norte, crema,
  # con arcos de tienda abajo, balcones y balaustrada. Alturas por foto, ± 1,5 m.
  (630, 270): dict(T=2, alto=13, mg=2, c='BFC2BA', s='8D8F8A', m='EFEEE8', k='5A5552', q='C6C8C0', b=4.5, p=2, P=5, o=4.2, w=[.36, .20, .82], z=.9, l=1, i=.1),
  (633, 220): dict(T=2, alto=11.6, mg=2, c='D3C7A6', s='B9AE92', m='DFD5B8', k='5E4030', q='DAD2BC', b=4.4, p=2, P=5, o=3.6, w=[.34, .16, .82], z=.5, l=1, u=1),
  (815, 370): dict(T=4, alto=24, mg=2, c='A08D6A', s='B3A78B', m='AC9B78', k='D8D4C8', q='B3A78B', b=6.8, p=5, P=2, o=4.2, w=[.32, .16, .80], j=1, l=1, u=1, f='O'),
  (822, 440): dict(T=4, alto=24, mg=2, c='A08D6A', s='B3A78B', m='AC9B78', k='D8D4C8', q='B3A78B', b=6.8, p=5, P=2, o=4.2, w=[.32, .16, .80], j=1, l=1, u=1, f='O'),
  (690, 735): dict(T=4, c='E2C08A', s='4A4D4E', m='EBCF9C', q='E0C08C', b=5.8, p=4, P=5, o=4.4, w=[.34, .12, .80], j=1, l=1, u=1, z=1.4),
}

def dentro_de(p, r):
    c = False
    for (xa, za), (xb, zb) in zip(r, r[1:] + r[:1]):
        if (za > p[1]) != (zb > p[1]) and p[0] < xa + (p[1] - za) / (zb - za) * (xb - xa): c = not c
    return c
for b in E_: b['tipo'] = tipologia(b); b['F'] = dict(P=0) if b['tipo'] == 2 and any(k in (b['nom'] or '').lower() for k in NOBLE) else None
puestos = 0
for clave, F in FOTO.items():
    l = [b for b in E_ if (dentro_de(clave, [tuple(p[:2]) for p in b['rings'][0]]) if isinstance(clave, tuple) else ' '.join((b['nom'] or '').split()) == clave)]
    assert l, f'sin edificio para {clave}'
    for b in l:
        F2 = {k: v for k, v in F.items() if k not in ('T', 'alto')}; b['tipo'] = F['T']; b['F'] = dict(v=1, **F2); puestos += 1
        if 'alto' in F: b['alto'], b['fuente'] = F['alto'], 'foto'
uno = lambda nom: next(b for b in E_ if b['nom'] == nom)
def volumen(nom, ring, alto, **F): # cuerpo que se levanta dentro de otro (torres): en cada punto manda el más alto
    b = uno(nom); E_.append(dict(b, rings=[ring], alto=alto, fuente='foto', area=area(poly([ring])), tipo=F.pop('T', b['tipo']), F=dict(v=1, **{k: b['F'][k] for k in ('c', 's', 'm', 't') if k in b['F']} | F)))
def caja(cx, cz, ux, uz, a, d): return [(cx + i * a * ux - j * d * uz, cz + i * a * uz + j * d * ux) for i, j in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
def ochavo(cx, cz, ux, uz, a, k): # cuadrado de medio lado a con las esquinas cortadas k metros
    return [(cx + i * ux - j * uz, cz + i * uz + j * ux) for i, j in ((-a + k, -a), (a - k, -a), (a, -a + k), (a, a - k), (a - k, a), (-a + k, a), (-a, a - k), (-a, -a + k))]
octo = lambda cx, cz, r: [(cx + r * math.cos(math.pi * (k + .5) / 4), cz + r * math.sin(math.pi * (k + .5) / 4)) for k in range(8)]
# Catedral: OSM da el alto total de las torres (44,25 m, con la cruz) y de las cubiertas. Lo demás sale de la foto de frente, con su escala
# puesta por la separación de las torres en OSM (19,6 m): cornisa del frente a 18,6 m (OSM decía 13,75), pedestal de cada torre hasta
# 25,2, basa redonda, cuerpo de campanas ochavado con columnas hasta 34,4, tambor redondo, cúpula y linterna. Margen ± 1,5 m.
nom = 'Catedral Metropolitana de Santiago de Chile'
for b in [b for b in E_ if b['nom'] == nom][1:]:
    b['F'] = {k: v for k, v in b['F'].items() if k not in ('f', 'g') or 22 < b['alto'] < 40}
    if b['alto'] > 40:
        r = np.array(b['rings'][0][:-1] if tuple(b['rings'][0][0]) == tuple(b['rings'][0][-1]) else b['rings'][0]); x, z = map(float, (r.min(0) + r.max(0)) / 2); b['alto'], b['fuente'] = 25.2, 'foto'; b['F'] |= dict(d=18.6, o=9, w=[0, 0, 0], p=1, u=0, z=0)
        liso = dict(o=9, w=[0, 0, 0], p=1, z=0)
        volumen(nom, octo(x, z, 4.7), 27.2, d=25.2, **liso)
        volumen(nom, ochavo(x, z, .9903, -.139, 3.55, 1.75), 34.4, d=27.2, o=3.5, w=[.50, .16, .70], a=2, p=1, z=0, r=[['A', .34, 28.2, 32.6], ['G', 32.6, 34.4, .75]])
        volumen(nom, octo(x, z, 2.35), 39.2, d=34.4, o=1.8, w=[.46, .18, .70], a=2, p=1, z=0, r=[['A', .2, 35.4, 38.2], ['G', 38.2, 39.2, .5], ['C', 2, 1.8, 'C9C7BE']])
        volumen(nom, octo(x, z, .85), 42.5, d=40.7, o=.65, w=[.5, .2, .8], a=2, p=1, z=0, r=[['P', 1, .5, 'A9A79C'], ['P', .22, 1.75, '3A3A38']])
    elif b['alto'] > 22: b['alto'] = 13.75; b['F'] |= dict(h=['a', 9.15, 'EO'])
    else: b['alto'] = 13.75; b['F'] |= dict(h=['g', 7, 'EO'])
# El frente: de una esquina a la otra, 30 cm delante de la huella para que mande sobre ella.
uno(nom)['F'].pop('g'); (ax, az), (bx, bz), fx, fz = (666.45, 415.2), (662.2, 380.5), .9926, -.1216
volumen(nom, [(ax + .3 * fx, az + .3 * fz), (bx + .3 * fx, bz + .3 * fz), (bx - 5 * fx, bz - 5 * fz), (ax - 5 * fx, az - 5 * fz)], 18.6, z=1.8, o=40, w=[0, 0, 0], p=1, u=0, f='E', g=[3, 12.4, 3.1, 14.2],
  r=[['M', .5, 11.6, 9, 0, -1.2, 'B7AE9C'], ['F', .5, 18, 4.4], ['K', .5, [-16.6, -7.3, -4.9, 4.9, 7.3, 16.6], 1.8, 16.6, .75, .05, 4], ['G', 17.3, 18.6, .5]])
# Real Audiencia: OSM da 30 m a la torre del reloj; los tres cuerpos que se angostan salen de la foto (± 1 m).
nom = 'Palacio de la Real Audiencia de Santiago'; ux, uz = .9925, -.122
volumen(nom, caja(727.3, 354.4, ux, uz, 5.2, 3.3), 18, b=5.4, p=2, P=0, o=10.4, w=[.24, .16, .62], i=0, f='S', g=[1, 0, 1.7, 5.4], r=[['F', .5, 9, 2]])
volumen(nom, caja(727, 352.4, ux, uz, 3.1, 3.1), 25, d=18, b=0, p=1, P=0, o=9, w=[.3, .12, .66], a=2, z=0, l=1, u=1)
volumen(nom, caja(727, 352.4, ux, uz, 2.1, 2.1), 28.8, d=25, b=0, p=1, P=0, o=9, w=[0, 0, 0], z=0, r=[['O', 1.9, 1.1], ['C', 1.6, 1.2, 'C79A48']])
# San Francisco: nave a dos aguas, torre de cuatro cuerpos en la esquina norponiente y linterna sobre la cumbrera. Todo por foto
# (alto total 43 ± 4 m): la base roja es igual a la nave y de ahí hacia arriba es gris piedra.
nom = 'Iglesia de San Francisco'; g = dict(c='A8A294', s='A8A294', m='BDB7AA', b=0, P=0, z=0)
nx, nz = .985, -.172; X, Z = 980.4 + 4.6 * nx + 4.6 * .172, 1037.2 - 4.6 * .172 + 4.6 * .985
volumen(nom, caja(X, Z, nx, nz, 4.7, 4.7), 14, o=30, w=[.03, .5, .6], z=1.2)
volumen(nom, caja(X, Z, nx, nz, 3.9, 3.9), 24.5, d=14, p=1, o=9, w=[.28, .22, .74], a=2, i=.12, **g)
volumen(nom, caja(X, Z, nx, nz, 2.9, 2.9), 30.4, d=24.5, p=1, o=9, w=[0, 0, 0], i=.1, r=[['O', 2.9, 1.5], ['P', 3.9, 3.2, '7C7C5C']], **g)
volumen(nom, octo(X, Z, 1.7), 37, d=33, p=1, o=1.3, w=[.46, .15, .8], a=2, r=[['P', 1.7, 6, '6A6862']], **g)
volumen(nom, octo(1029, 1046.8, 2.9), 21.6, d=16.2, p=1, o=2.2, w=[.55, .12, .82], a=2, r=[['C', 3, 2.7, '9A9C9A']], **g)
# La Moneda. Norte (foto desde la Plaza de la Constitución): dos pisos con balaustrada y, solo al centro, un cuerpo de tres pisos de unos
# 26 m con columnas pareadas; coincide con el resalte de la huella en OSM. Sur (fotos desde la Plaza de la Ciudadanía): tres pisos con dos alas
# bajas de 12,6 m en las esquinas. Alturas por foto, ± 3 m: 15,5 m las partes bajas y 20,5 las altas, con balaustrada. Que lo alto del
# sur tenga el fondo de una crujía y el cuerpo norte 17 m es deducción: detrás de las alas del norte no asoma nada en la foto.
nom = 'Palacio de La Moneda'; b = uno(nom)
PORTADA = {(442.5, 1033.65): (442.04, 1033.71), (442.4, 1032.8): (441.94, 1032.86)} # costado oriente de la portada sur: estaba corrida 46 cm respecto del centro del frente
b['rings'] = [[next((v for k, v in PORTADA.items() if math.dist(k, p[:2]) < .12), tuple(p[:2])) for p in r] for r in b['rings']]
todo = grilla(poly(b['rings'])); (ax, az), (bx, bz) = (372.85, 933.05), (386.95, 1039.95); L = math.hypot(bx - ax, bz - az)
tx, tz = (bx - ax) / L, (bz - az) / L; liso = {k: v for k, v in b['F'].items() if k not in ('g', 'r', 'f')}
faja = lambda s0, s1, d0, d1: poly([[(ax + tx * s + tz * d, az + tz * s - tx * d) for s, d in ((s0, d0), (s1, d0), (s1, d1), (s0, d1))]])
sd = lambda p: ((p[0] - ax) * tx + (p[1] - az) * tz, (p[0] - ax) * tz - (p[1] - az) * tx)
SUR = max(sd(p)[0] for r in b['rings'][1:] for p in r) + .3; M = [sd(p)[1] for p in ((435.1, 921.6), (410.6, 924.9))]; D0, D1 = min(M), max(M); DM = (D0 + D1) / 2
COP = lambda alto, l: ['U', .5, l, alto + 1.05, 2.1] # copones torneados sobre los pedestales
pareadas = lambda l, y0, y1, r, sale, lados: ['K', .5, sorted([-v for v in l] + list(l)), y0, y1, r, sale, lados]
partes = [(faja(-20, 17, D0, D1), 19.4, liso | dict(f='N', o=7.8, g=[1, 0, 2, 7.6], r=[['F', .5, 11.6, 2.3, -.8], pareadas([3.5, 5, 10.6, 11.9], 0, 9.8, .5, .4, 8), pareadas([3.5, 5, 10.6, 11.9], 12.2, 18, .45, .06, 4), COP(19.4, [-11.9, -10.6, -5, 5, 10.6, 11.9])])),
  (faja(SUR, L + 20, 12.6, 88.8), 19.4, liso | dict(f='S', e=0, o=5.86, w=[.24, .07, .62], g=[1, 0, 1.75, 6.6], r=[['F', .5, 10.8, 2.4], pareadas([3, 4.2], 0, 8.6, .45, .4, 8), pareadas([3, 4.2], 10.4, 18, .42, .06, 4), COP(19.4, [-32.2, -26.4, -20.5, -14.6, -8.8, -4.2, -3, 3, 4.2, 8.8, 14.6, 20.5, 26.4, 32.2])]))]
alta = union([p[0] for p in partes])
for d0, d1 in ((-20, DM), (DM, 140)): partes.append((op('ST_Difference', faja(-20, L + 20, d0, d1), alta), 14.4, liso | dict(p=1, mg=3, f='N', o=6.5, w=[.24, .06, .50], r=[COP(14.4, [-13, -6.5, 0, 6.5, 13])])))
piezas = []
for zona, alto, F in partes:
    for p in sorted(polys(grilla(op('ST_Intersection', todo, zona))), key=lambda p: -area(poly(p))):
        if area(poly(p)) > 1: piezas.append(dict(b, rings=p, alto=alto, fuente='foto', area=area(poly(p)), F=F if area(poly(p)) > 200 else {k: v for k, v in F.items() if k not in ('g', 'r', 'f')}))
E_[next(i for i, e in enumerate(E_) if e is b)] = piezas[0]; E_ += piezas[1:] # en su mismo lugar: el orden decide los colores al azar de los demás
# Club de la Unión: la esquina surponiente es un cuerpo redondo con un piso bajo macizo y, encima, dos galerías abiertas con columnas exentas:
# cuatro grandes abajo y pares delgados arriba (foto). El centro sale de apoyar el círculo en las dos fachadas; radio 6,3 ± 1 m y fondo de la galería deducido.
nom = 'Club de La Unión'; b = uno(nom); R6, r6, (cx, cz) = 6.3, 4.6, (640.93, 1067.27)
arco = lambda r, a0=53, a1=196, n=24: [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * k / n)), cz + r * math.sin(math.radians(a0 + (a1 - a0) * k / n))) for k in range(n + 1)]
r0 = [tuple(p[:2]) for p in b['rings'][0]]; r0 = r0[:-1] if r0[0] == r0[-1] else r0; fuera = [p[0] < 640.2 and p[1] > 1066 for p in r0]
i = next(k for k in range(len(r0)) if fuera[k - 1] and not fuera[k]); r0 = r0[i:] + r0[:i]; r0 = [p for p in r0 if not (p[0] < 640.2 and p[1] > 1066)] # sin los quiebres de la esquina vieja
r0 = [p for p in r0 if not (680.6 < p[0] < 682.25 and p[1] > 1061)] # la esquina suroriente, en un solo ochavo: así el frente sur es una fachada aparte y el pórtico queda a su centro
este = r0[0][0] > r0[-1][0]; b['rings'][0] = r0 + ([arco(R6)[-1]] + arco(r6)[::-1] + [arco(R6)[0]] if este else [arco(R6)[0]] + arco(r6) + [arco(R6)[-1]]); b['area'] = area(poly(b['rings']))
volumen(nom, arco(r6 + .12) + arco(r6 - 2, n=4)[::-1], 21.9, c='8A7F70', m='978C7C', b=7, p=3, P=3, o=2.9, w=[.6, .05, .8], a=0, z=1.2, i=0, u=0, x=.45, f='S')
PC = [63, 104.5, 146, 187.5] # columnas grandes
volumen(nom, arco(R6) + arco(r6 - 1, n=4)[::-1], 7.2, b=6.9, p=1, P=3, o=3.8, w=[.34, .95, .96], a=1, z=.01, i=0, u=0, r=[['V', cx, cz, 53, 196,
  [[6.55, 7.25, 4.4, 6.65], [16.6, 17.7, 4.4, 6.75], [21.7, 22.55, 4.4, 6.7], [22.5, 22.7, 5.95, 6.4], [23.4, 23.65, 5.95, 6.4]],
  [[5.65, 7.1, 16.7, .48, PC], [5.8, 17.6, 21.8, .2, [a + d for a in PC for d in (-4, 4)]]], [6.18, 22.6, 23.5, PC]]])
# Portal Fernández Concha: sobre el resalte del centro (22,8 m en OSM) hay un piso más. Va sobre el techo y retirado 1,6 m del frente (fotos, ± 2 m).
b = uno('Portal Fernandez Concha'); cerca = lambda p, l: any(math.dist(p[:2], q) < .35 for q in l) # el resalte, con sus dos costados derechos: los quiebres menores partían una hilera de ventanas
b['rings'][0] = [(738.85, 496.26) if cerca(p, [(737.6, 496.4)]) else (761.5, 493.47) if cerca(p, [(762.9, 492.4)]) else tuple(p[:2]) for p in b['rings'][0] if not cerca(p, [(738.7, 495.1), (737.5, 495.3), (761.4, 492.6)])]; b['area'] = area(poly(b['rings']))
volumen('Portal Fernandez Concha', caja(749.95 + 6.2 * .114, 493 + 6.2 * .9935, .9935, -.114, 11.2, 4.6), 29.4, T=4, d=25.5, p=1, P=0, o=3.7, w=[.5, .16, .72], z=0, i=.1, u=1)
# --- Vanos y piezas sueltas, ubicados con fotos libres (Mapillary y Commons). Formato de cada fila en src/urban.js, _obras.
OBRAS = []; MONUMENTO = (708, 480.2); v2 = lambda *v: [round(float(k), 3) for k in v]
def lados(b): # cada lado del contorno: punto de partida, sentido, normal hacia afuera y largo; en el mismo sentido en que lo recorre el juego
    r = [tuple(p[:2]) for p in b['rings'][0]]; r = r[:-1] if r[0] == r[-1] else r; r = [(round(x * U) / U, round(z * U) / U) for x, z in r]
    if sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(r, r[1:] + r[:1])) < 0: r = r[::-1]
    o = []
    for p, q in zip(r, r[1:] + r[:1]):
        L = math.dist(p, q); t = ((q[0] - p[0]) / L, (q[1] - p[1]) / L); o.append(dict(p=p, t=t, n=(t[1], -t[0]), L=L))
    return o
en_ = lambda e, s, d=0: (e['p'][0] + e['t'][0] * s + e['n'][0] * d, e['p'][1] + e['t'][1] * s + e['n'][1] * d) # a s metros del comienzo del lado y d hacia afuera
def lado(b, x, z): # el lado que pasa más cerca de ese punto
    return min(lados(b), key=lambda e: math.dist((x, z), en_(e, min(e['L'], max(0, (x - e['p'][0]) * e['t'][0] + (z - e['p'][1]) * e['t'][1])))))
def vano(e, s, ancho, alto, clase, color, y0=0, sale=.06): x, z = en_(e, s); OBRAS.append(['V', *v2(x, z), *v2(*e['n']), ancho, y0, alto, clase, color, sale])
def faja_(e, s0, s1, y0, y1, sale, color, o=0): OBRAS.append(['B', *v2(*en_(e, s0), *en_(e, s1)), y0, y1, sale, color, o])
def reja(a, b, alto, porton=0): OBRAS.append(['R', *v2(*a, *b), alto, porton])
# Bolsa: una puerta por módulo, al centro del módulo de ventanas, salvo donde el lado de la esquina es más angosto que la puerta.
b = uno('Bolsa de Comercio de Santiago'); LB = lados(b); k = next(i for i, e in enumerate(LB) if e['L'] < 1); LB = LB[k + 1:] + LB[:k]; an = sum(e['L'] for e in LB); an /= math.floor(an / 3.3 + .5); u = 0; PB = []
for e in LB:
    if e['L'] > 5:
        for nq in range(math.ceil(u / an - .5), math.floor((u + e['L']) / an - .5) + 1):
            s = (nq + .5) * an - u
            if 1.15 < s < e['L'] - 1.15: PB.append((en_(e, 0), s))
            if nq % 5 == 2 and s + an / 2 < e['L']: faja_(e, s + an / 2 - .08, s + an / 2 + .08, 0, 16.4, .2, '3A3A3C') # bajada de aguas
    elif round(u / 2.2) % 2 == 0 and e['L'] > 1.75: vano(e, e['L'] / 2, 1.45, 3.95, 0, 'C2B7A4')
    u += e['L']
bol, ban = lado(b, 650, 950), lado(b, 623, 965)
for e in LB: # la puerta principal de La Bolsa es más ancha y no tiene otra a su lado
    ps = [s for p, s in PB if p == e['p']]; sp = min(ps, key=lambda s: abs(s - 5)) if e['p'] == bol['p'] else None
    for s in ps:
        if sp is None or abs(s - sp) < .1 or abs(s - sp) > 4: vano(e, s, 2.3 if s == sp else 2, 4.1 if s == sp else 3.95, 0, 'C2B7A4')
sp = min((s for p, s in PB if p == bol['p']), key=lambda s: abs(s - 5)); print('puerta de La Bolsa a', round(sp, 2), 'm de la esquina curva', v2(*en_(bol, sp)))
for s in (sp - 1.95, sp + 1.95): # placas de bronce con marco de piedra a los lados de la puerta de la calle La Bolsa
    faja_(bol, s - .52, s + .52, 1.5, 3.55, .1, 'D2C8B7'); faja_(bol, s - .62, s + .62, 3.55, 3.72, .2, 'D2C8B7'); OBRAS.append(['W', *v2(*en_(bol, s)), *v2(*bol['n']), 1.2, 3.72, .5, .2, 'D2C8B7']); faja_(bol, s - .34, s + .34, 1.75, 3.2, .14, '6A6A60')
faja_(bol, sp + 3.2, sp + 3.38, 0, 16.4, .22, '3A3A3C')
for s0, s1 in ((3, 12.9), (19.9, 42), (48.5, 63)): reja(en_(ban, s0, 3.4), en_(ban, s1, 3.4), 1.05) # baranda en la solera de Bandera, con los pasos que se ven
reja(en_(bol, .3, .1), en_(bol, .1, 5.1), 2.1, 1) # portón de la calle La Bolsa: la hoja del otro lado está abierta
# BancoEstado, piso bajo a Bandera (foto): machones de piedra ocre veteada, frentes de vidrio y una franja amarilla lisa. Módulo de 7 m medido en la foto (± 0,5).
e = lado(uno('Casa Matriz Banco del Estado de Chile'), 615, 1048); nm = round(e['L'] / 7); an = e['L'] / nm
vano(e, e['L'] / 2, e['L'] - .1, 4.3, 7, 'E0B676', 0, .05)
for i in range(nm):
    s = (i + .5) * an; vano(e, s, an - 1.55, 2.25, 1, 'E0B676', .12, .1); faja_(e, s - an / 2 + .77, s + an / 2 - .77, 2.72, 3.95, .3, '!FFC800'); faja_(e, s - an / 2 + .77, s + an / 2 - .77, 2.42, 2.6, .24, 'D0A262')
# Compañía, entrada del pasaje Agustín Edwards (foto): enchape claro, un local cerrado bajo ventanas altas y tres vanos del pasaje con portón de fierro.
e = lado(uno('Subdirección de Administración y Finanzas Gendarmería'), 610, 514)
vano(e, e['L'] / 2, e['L'] - .1, 6.4, 7, 'E4DED0', 0, .05)
for s in (3.2, e['L'] - 4.2): vano(e, s, 5.4, 4.85, 2, '2B2A2D', 0, .1)
for s in (9.4, 13.1, 16.8): vano(e, e['L'] - s, 3.1, 4.85, 3, 'D6CFC0', 0, .1)
faja_(e, .1, e['L'] - .1, 6.4, 6.62, .22, 'C3BBAA')
# Edificio Parlamento, frente a Bandera (foto): locales con cortina bajo toldos burdeos, losa clara que vuela y un piso de ventanal corrido.
b = uno('Edificio Parlamento')
for e, L in ((lado(b, 566, 490), 29.81), (lado(b, 577, 505), 17.72)):
    vano(e, e['L'] / 2, e['L'] - .05, 4.3, 7, '6F6A66', 0, .04); nv = round(e['L'] / 4.9); an = e['L'] / nv
    for i in range(nv): vano(e, (i + .5) * an, an - .7, 3.1, 2, '45403F', 0, .08)
    faja_(e, 0, e['L'], 4.3, 4.75, 1.7, 'D3D0C6'); vano(e, e['L'] / 2, e['L'] - .1, 2.6, 6, 'D3D0C6', 4.75, 1.5); faja_(e, 0, e['L'], 4.75, 7.5, 1.45, 'C9C6BC'); faja_(e, 0, e['L'], 7.35, 7.75, 1.7, 'D3D0C6')
    for i in range(nv): OBRAS.append(['T', *v2(*en_(e, i * an + .12), *en_(e, (i + 1) * an - .12)), 4.25, 3.0, 1.35, '!6E2A30'])
# Jardín del ex Congreso: reja oscura entre pilares claros, al borde de la vereda poniente de Bandera (foto).
A, B_ = (543.2, 458), (547.6, 505); L = math.dist(A, B_); t = ((B_[0] - A[0]) / L, (B_[1] - A[1]) / L); nv = round(L / 4.7)
for i in range(nv + 1):
    x, z = A[0] + t[0] * L * i / nv, A[1] + t[1] * L * i / nv
    for h0, h1, w in ((-.3, .55, .62), (.55, 2.25, .46), (2.25, 2.42, .66), (2.42, 2.78, .34)): OBRAS.append(['B', *v2(x - t[0] * w / 2 - t[1] * w / 2, z - t[1] * w / 2 + t[0] * w / 2, x + t[0] * w / 2 - t[1] * w / 2, z + t[1] * w / 2 + t[0] * w / 2), h0, h1, w, 'E6E3DA', 0])
    if i < nv: reja((x + t[0] * .25, z + t[1] * .25), (x + t[0] * (L / nv - .25), z + t[1] * (L / nv - .25)), 2.0)
# Santo Domingo con Puente: un vano por módulo de ventanas, y en el ochavo la puerta del local.
b = next(b for b in E_ if dentro_de((633, 220), [tuple(p[:2]) for p in b['rings'][0]]))
for e in (lado(b, 645, 220), lado(b, 634, 239.5), lado(b, 644.2, 236.3)):
    nv = max(1, math.floor(e['L'] / 3.6 + .5)); an = e['L'] / nv
    for i in range(nv): vano(e, (i + .5) * an, 2.7, 3.75, 4, 'E3DAC2')
    faja_(e, 0, e['L'], 4.35, 4.62, .5, 'DFD5B8'); faja_(e, 0, e['L'], 11.3, 11.6, .55, 'DFD5B8')
b = next(b for b in E_ if dentro_de((630, 270), [tuple(p[:2]) for p in b['rings'][0]]))
for e in (lado(b, 650, 266), lado(b, 630, 254), lado(b, 646.7, 253.3)):
    nv = max(1, math.floor(e['L'] / 4.2 + .5)); an = e['L'] / nv
    for i in range(nv): vano(e, (i + .5) * an, 2.6, 3.5, 2, '3A3C3B')
    faja_(e, 0, e['L'], 4.4, 4.7, .45, 'EFEEE8'); faja_(e, 0, e['L'], 8.6, 8.8, .3, 'EFEEE8'); faja_(e, 0, e['L'], 12.6, 13, .6, 'EFEEE8')
    for i in range(nv):
        for y0 in (8.0, 12.25): faja_(e, (i + .5) * an - 1.05, (i + .5) * an + 1.05, y0, y0 + .22, .32, 'EFEEE8')
# Agustinas con Ahumada, edificio crema (foto): arcos rebajados de tienda con tímpano negro y cortina entre los resaltes, y un portal con marquesina de vidrio
# y frontón curvo. El portal ocupa el resalte ochavado de la huella, que en la foto es recto.
b = next(b for b in E_ if dentro_de((690, 735), [tuple(p[:2]) for p in b['rings'][0]])); CR = {(677.25, 748.85): (675.95, 749.2), (678.9, 748.95): (678.8, 748.85), (681.1, 747.95): (681.85, 748.45)}
b['rings'] = [[next((v for k, v in CR.items() if math.dist(k, p[:2]) < .1), tuple(p[:2])) for p in r] for r in b['rings']]; b['area'] = area(poly(b['rings']))
for e in lados(b):
    if e['n'][1] > .8 and e['L'] > 3.3 or e['n'][0] > .8 and e['L'] > 5 and e['p'][0] > 690:
        nv = max(1, math.floor(e['L'] / 4.4)); an = e['L'] / nv
        for i in range(nv): vano(e, (i + .5) * an, min(3.35, an - .5), 4.7, 4, 'EBCF9C')
e = dict(p=(675.95, 749.2), t=(.992, -.1261), n=(.1261, .992), L=5.95); s = 2.97
vano(e, s, 2.7, 4.75, 5, 'EBCF9C', 0, .08); x, z = en_(e, s, .1); OBRAS.append(['Q', *v2(x, z, *e['n']), 1.85, 3.35, 1.5])
for d in (-2.3, 2.3): faja_(e, s + d - .42, s + d + .42, 0, 1.7, .2, '4A4D4E'); faja_(e, s + d - .36, s + d + .36, 1.7, 5.7, .16, 'EBCF9C')
OBRAS.append(['W', *v2(x, z, *e['n']), 6.0, 5.75, 1.6, .6, 'EBCF9C'])
print('tipologías', dict(sorted(collections.Counter(b['tipo'] for b in E_).items())), '·', puestos, 'volúmenes contrastados con foto;', len(E_), 'en total')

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
# Ahumada y Huérfanos llevan pastelones burdeos con franjas claras en diagonal (se ve en las fotos; en Estado, solo en su cruce con
# Huérfanos): esos paseos van aparte, con la dirección de la calle. La plaza queda con su baldosa gris.
FRANJAS = ('Ahumada', 'Huérfanos'); franja = {}; plazas = union([poly([p['g']]) if 'g' in p else p['poly'] for p in peda if 'poly' in p or len(p['g']) > 3])
for n in FRANJAS:
    l = [p['g'] for p in ped if p['t'].get('name') == n]; (ax, az), (bx, bz) = min(l[0][0], l[0][-1]), max(l[0][0], l[0][-1])
    franja[n] = (round(math.atan2(bz - az, bx - ax), 3), op('ST_Intersection', op('ST_Difference', union([buf_line(g, 13) for g in l]), plazas), union([capa['paseo'], capa['vereda'], capa['interior']])))
    for k in ('paseo', 'vereda', 'interior'): capa[k] = op('ST_Difference', capa[k], franja[n][1])
# El dibujo llega hasta las fachadas y, donde topa con una vereda o la calzada, termina en una guarda lisa de medio metro.
otra = buf(union([capa['vereda'], capa['interior'], capa['calzada']]), .5)
for n, (eje, g) in franja.items(): capa['paseo'] = union([capa['paseo'], op('ST_Intersection', g, otra)]); franja[n] = (eje, op('ST_Difference', g, otra))
# Quiosco: sin nombre, de un piso, de menos de 40 m2 y en medio de una explanada. Es solo mostrador bajo un letrero liso; color deducido.
for b in E_:
    if not b['nom'] and b['alto'] < 5 and b['area'] < 40 and any(dentro_de(np.mean(b['rings'][0], 0), p[0]) for p in polys(plazas)):
        b['tipo'], b['F'] = 2, dict(P=1, l=0, u=0, c='5F655E'); print('quiosco', np.mean(b['rings'][0], 0).round(), b['alto'], round(b['area']))
# Se corta en celdas de 48 m para que cada trozo siga la pendiente del suelo; bajo los edificios no se dibuja nada.
# Cada trozo se lleva aquí a la grilla de 5 cm del archivo: redondear después, vértice a vértice, cruzaba anillos.
CELDA = 48; suelo = {}
Bi = buf(B, -0.4)
for k, g in [*capa.items(), *((n, g) for n, (_, g) in franja.items())]:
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
ejes = [0] * len(suelo['paseo'])     # por cada polígono de paseo, la dirección de la calle si lleva franjas; 0 si no
for n in FRANJAS: suelo['paseo'] += suelo[n]; ejes += [franja[n][0]] * len(suelo.pop(n))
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
# Plaza de Armas: los asientos de OSM son escaños largos de listones, de cuatro cuerpos (foto). Siguen la hilera, que corre con la plaza.
largo = lambda p: 715 < p[0] < 790 and 385 < p[1] < 470
for x, z in filter(largo, mob['bancos']): OBRAS.append(['E', *v2(x, z), .122, 4])
for x, z in ((755.9, 460), (766.4, 458.6), (745.6, 461.3)): # faroles negros de brazo corto entre los escaños (foto)
    OBRAS.append(['B', *v2(x + .11, z, x - .11, z), 0, 5.1, .22, '2A2B2D', 0]); OBRAS.append(['B', *v2(x + .45, z - .1, x - .45, z - .1), 5.1, 5.35, .42, '2A2B2D', 0])
mob['bancos'] = [p for p in mob['bancos'] if not largo(p)]
# Monumento a los Pueblos Indígenas: bloques de granito sobre un plinto, 6,9 m (± 0,7) por foto. El punto de OSM cae sobre un árbol; aquí va 3 m al poniente, como se ven los dos en la foto.
OBRAS.append(['M', *v2(*MONUMENTO), .12])
for q_ in ((708, 470), (706, 464.4), (704, 458.8), (702, 453.2)): OBRAS.append(['S', *v2(*q_), 4, 'E9E2D2']) # terraza con quitasoles crema (foto); el lugar exacto es deducido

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
out = dict(formato=2, rect=[X0, Z0, X1, Z1], u=U, # formato 2: `tipo` va de 1 a 8; sin este campo, urban.js lee los códigos anteriores (0 a 3)
  solera=0.15,
  suelo=dict(x=(i0 + .5) * tx, z=(j0 + .5) * tz, dx=tx, dz=tz, nx=i1 - i0, nz=j1 - j0, cota=[round(float(c), 2) for c in S.ravel()], peso=[round(float(c), 3) for c in wS.ravel()]),
  edificios=[[round(b['alto'], 1), b['tipo'], {'real': 0, 'estimada': 1, 'supuesta': 2, 'foto': 3}[b['fuente']], b['nom'] or '', [ent(r) for r in b['rings']]] + ([b['F']] if b['F'] else []) for b in E_],
  capas={k: [[ent(r) for r in p] for p in v] for k, v in suelo.items()}, paseo_eje=ejes,
  soleras=[ent(r + [r[0]]) for p in polys(op('ST_Difference', R, Bi)) for r in p],
  marcas=[[int(round(x * U)), int(round(z * U)), round(math.atan2(b, a), 3), int(round(l * U)), int(round(an * U)), k] for x, z, a, b, l, an, k in marcas],
  **{k: [int(round(c * U)) for p in v for c in p] for k, v in mob.items()}, obras=OBRAS)
f = root / 'data' / 'urban' / 'centro.json'; f.parent.mkdir(exist_ok=True)
s = json.dumps(out, ensure_ascii=False, separators=(',', ':')); f.write_text(s, encoding='utf8')
print(f'{f.name}: {len(s) / 1e6:.2f} MB, {len(gzip.compress(s.encode())) / 1e6:.2f} MB comprimido; {time.time() - t0:.0f} s')
