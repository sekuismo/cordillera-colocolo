# Solera, vereda y franja (pasto o tierra) por tramo de calle, fuera del centro y de las teselas de ciudad.
# Uso: python -I -X utf8 generar_veredas.py <carpeta del juego> <carpeta de salida> <COMUNA o zona i_j> [...]
# Entradas por variable de entorno (ver README.md): MANZANAS (parquet de manzanas del Censo), VIAS (vias.parquet de OSM) y
# TESELAS (indice.json de las teselas de ciudad: donde traen suelo, ya dibujan su vereda y aquí no se repite).
import os, sys, gzip, json, math, re, struct, pathlib, time
import numpy as np, duckdb

t0 = time.time()
def log(*a): print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)
AQUI = pathlib.Path('.')
juego, salida = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
PEDIDAS = sys.argv[3:]
D = juego / 'data'
MAN = json.loads((D / 'manifest.json').read_text())
W0, N0, KX, KZ = MAN['core']['west'], MAN['core']['north'], MAN['mPerDegLon'], MAN['mPerDegLat']
def XZ(lon, lat): return (np.asarray(lon) - W0) * KX, (N0 - np.asarray(lat)) * KZ

con = duckdb.connect(); con.execute('set threads=2'); con.execute("set memory_limit='2GB'")
MZ = os.environ.get('MANZANAS', '../alturas_rm/datos/norm/censo_geo_manzana/rm.parquet').replace('\\', '/')
nombres = [r[0] for r in con.execute(f"select distinct comuna from '{MZ}'").fetchall()]
import unicodedata
norm = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.upper()) if not unicodedata.combining(c))
ZONAS = {tuple(map(int, c.split('_'))) for c in PEDIDAS if re.fullmatch(r'\d+_\d+', c)}   # zonas de 4096 m del juego
COMUNAS = [next(n for n in nombres if norm(n) == norm(c)) for c in PEDIDAS if not re.fullmatch(r'\d+_\d+', c)]
CON_SUELO = set()
if os.environ.get('TESELAS'):
    CON_SUELO = {(i, j) for i, j, s, _ in json.loads(pathlib.Path(os.environ['TESELAS']).read_text())['vereda'] if s}

def anillos(wkt):
    for r in re.findall(r'\(([^()]+)\)', wkt):
        a = np.array([p.split() for p in r.split(',')], float)
        yield np.c_[XZ(a[:, 0], a[:, 1])]

# manzanas: las de las comunas (o zonas) pedidas definen el recuadro; se cargan además las vecinas de ese recuadro
if ZONAS:
    propias = []
    for (w,) in con.execute(f"select wkt from '{MZ}' where area_c = 'URBANO'").fetchall():
        m = re.search(r'-70\.\d+ -33\.\d+', w)
        if not m: continue
        x, z = XZ(*map(float, m.group().split()))
        if any(i * 4096 - 150 < x < (i + 1) * 4096 + 150 and j * 4096 - 150 < z < (j + 1) * 4096 + 150 for i, j in ZONAS): propias.append(list(anillos(w)))
else:
    propias = [list(anillos(w)) for (w,) in con.execute(f"select wkt from '{MZ}' where comuna in ({','.join('?' * len(COMUNAS))})", COMUNAS).fetchall()]
pts = np.vstack([r for p in propias for r in p])
caja = [pts[:, 0].min() - 100, pts[:, 1].min() - 100, pts[:, 0].max() + 100, pts[:, 1].max() + 100]
lon0, lon1 = W0 + caja[0] / KX, W0 + caja[2] / KX; lat0, lat1 = N0 - caja[3] / KZ, N0 - caja[1] / KZ
todas = []
for (w,) in con.execute(f"select wkt from '{MZ}' where area_c = 'URBANO'").fetchall():
    m = re.search(r'-70\.\d+ -33\.\d+', w)
    if not m: continue
    lo, la = map(float, m.group().split())
    if lon0 - .004 < lo < lon1 + .004 and lat0 - .004 < la < lat1 + .004: todas.append(list(anillos(w)))
log('manzanas', len(todas), 'comuna', len(propias))

# ¿un punto está en la comuna? (rejilla de 100 m alrededor de sus manzanas: la calle queda entre ellas)
EN = set()
for p in propias:
    for r in p:
        for x, z in r: EN.update((int(x // 40) + i, int(z // 40) + j) for i in (-1, 0, 1) for j in (-1, 0, 1))
def en_zona(x, z):
    if x < 20 or z < 20 or x > MAN['core']['sizeX'] - 20 or z > MAN['core']['sizeZ'] - 20: return False   # fuera del área jugable
    if (int(x // 512), int(z // 512)) in CON_SUELO: return False
    if ZONAS and (int(x // 4096), int(z // 4096)) not in ZONAS: return False
    # el centro de San José de Maipo (Comercio y Camino al Volcán junto a la plaza) lo dibuja plaza_san_jose.js
    if 65251 <= z <= 65729 and (abs(x - (41490.7 - .0974 * (z - 65535))) < 14 or abs(x - (41407.5 - .086 * (z - 65403))) < 14): return False
    if 41398 < x < 41499 and 65426 < z < 65542: return False
    return (int(x // 40), int(z // 40)) in EN

C = 32
def rejilla(x0, z0, x1, z1):
    g = {}
    for k, (a, b, c, d) in enumerate(zip((x0 // C).astype(int).tolist(), (z0 // C).astype(int).tolist(), (x1 // C).astype(int).tolist(), (z1 // C).astype(int).tolist())):
        for i in range(a, c + 1):
            for j in range(b, d + 1): g.setdefault((i, j), []).append(k)
    return g
def cerca(g, x0, z0, x1, z1):
    s = set()
    for i in range(int(x0 // C), int(x1 // C) + 1):
        for j in range(int(z0 // C), int(z1 // C) + 1): s.update(g.get((i, j), ()))
    return np.fromiter(s, int, len(s))

E = np.vstack([np.c_[r[:-1], r[1:]] for p in todas for r in p])
GE = rejilla(np.minimum(E[:, 0], E[:, 2]), np.minimum(E[:, 1], E[:, 3]), np.maximum(E[:, 0], E[:, 2]), np.maximum(E[:, 1], E[:, 3]))

# ---------------------------------------------------------------- calzadas del juego
def leer(path):
    b = gzip.decompress(path.read_bytes()); hl = struct.unpack_from('<I', b)[0]; h = json.loads(b[4:4 + hl]); p = 4 + hl
    def v():
        nonlocal p
        r = s = 0
        while True:
            c = b[p]; p += 1; r |= (c & 127) << s; s += 7
            if c < 128: return r
    z = lambda n: -(n + 1) // 2 if n % 2 else n // 2
    for c in h['classes']:
        for _ in range(c['count']):
            w, n = v(), v(); x = y = 0; q = []
            for _ in range(n): x += z(v()); y += z(v()); q.append((x / 2, y / 2))
            yield c['name'], w / 20, q
S, POLI = [], []
for f in ('lines', 'streets_ter', 'streets_res'):
    for name, hw, q in leer(D / f'{f}.bin'):
        if name not in ('pav', 'dirt', 'ter', 'res') or hw < 1.0: continue
        xs, zs = [p[0] for p in q], [p[1] for p in q]
        if max(xs) < caja[0] - 60 or min(xs) > caja[2] + 60 or max(zs) < caja[1] - 60 or min(zs) > caja[3] + 60: continue
        for a, b in zip(q, q[1:]): S.append((*a, *b, hw))
        if name != 'dirt': POLI.append((hw, np.array(q)))
S = np.array(S)
GS = rejilla(np.minimum(S[:, 0], S[:, 2]) - 14, np.minimum(S[:, 1], S[:, 3]) - 14, np.maximum(S[:, 0], S[:, 2]) + 14, np.maximum(S[:, 1], S[:, 3]) + 14)
log('tramos de calzada', len(S), 'polilíneas', len(POLI))

# ---------------------------------------------------------------- OSM
V = os.environ.get('VIAS', 'osm/vias.parquet').replace('\\', '/')
filas = con.execute(f"""select tags, g from '{V}' where g[1][1] between {lon0 - .01} and {lon1 + .01} and g[1][2] between {lat0 - .01} and {lat1 + .01}
    and tags['highway'] is not null""").fetchall()
OS, VIA, PS = [], [], []   # tramos de calle OSM, sus vías, y veredas dibujadas aparte
for tags, g in filas:
    a = np.array(g); q = np.c_[XZ(a[:, 0], a[:, 1])]
    if tags.get('highway') == 'footway':
        if tags.get('footway') == 'sidewalk': PS += [(*p, *r) for p, r in zip(q[:-1], q[1:])]
        continue
    if tags.get('highway') in ('path', 'steps', 'cycleway', 'pedestrian', 'track', 'bridleway', 'corridor', 'platform', 'proposed', 'construction'): continue
    k = len(VIA); VIA.append(tags); OS += [(*p, *r, k) for p, r in zip(q[:-1], q[1:])]
OS = np.array(OS); PS = np.array(PS) if PS else np.zeros((0, 4))
GO = rejilla(np.minimum(OS[:, 0], OS[:, 2]) - 6, np.minimum(OS[:, 1], OS[:, 3]) - 6, np.maximum(OS[:, 0], OS[:, 2]) + 6, np.maximum(OS[:, 1], OS[:, 3]) + 6)
GP = rejilla(np.minimum(PS[:, 0], PS[:, 2]), np.minimum(PS[:, 1], PS[:, 3]), np.maximum(PS[:, 0], PS[:, 2]), np.maximum(PS[:, 1], PS[:, 3])) if len(PS) else {}
log('vías OSM', len(VIA), 'tramos de vereda dibujada', len(PS))

# ---------------------------------------------------------------- edificios y árboles del juego
dim = lambda b: np.where(b <= 200, b / 2, 100 + 4.0 * (b - 200))
dt = np.dtype([('x', '<u2'), ('z', '<u2'), ('l', 'u1'), ('w', 'u1'), ('a', 'u1'), ('n', 'u1')])
B = [np.array([(x, z, l, w, a / 1000) for x, z, l, w, a, _ in json.loads((D / 'skyline.json').read_text())], float)]
AR = []
for i in range(int(caja[0] // 4096), int(caja[2] // 4096) + 1):
    for j in range(int(caja[1] // 4096), int(caja[3] // 4096) + 1):
        f = D / 'zones' / 'bin' / f'{i}_{j}.bin'
        if not f.exists(): continue
        buf = gzip.decompress(f.read_bytes()); nt, nb = struct.unpack_from('<II', buf)
        a = np.frombuffer(buf, np.dtype([('x', '<u2'), ('z', '<u2'), ('h', 'u1'), ('r', 'u1')]), nt, 8)
        AR.append(np.c_[i * 4096 + a['x'] / 16, j * 4096 + a['z'] / 16])
        b = np.frombuffer(buf, dt, nb, 8 + 6 * nt)
        B.append(np.c_[i * 4096 + b['x'] / 16, j * 4096 + b['z'] / 16, dim(b['l'].astype(float)), dim(b['w'].astype(float)), b['a'] * np.pi / 256])
B = np.vstack(B); AR = np.vstack(AR) if AR else np.zeros((0, 2))
B = B[(B[:, 0] > caja[0] - 200) & (B[:, 0] < caja[2] + 200) & (B[:, 1] > caja[1] - 200) & (B[:, 1] < caja[3] + 200)]
R = np.hypot(B[:, 2], B[:, 3]) / 2
GB = rejilla(B[:, 0] - R, B[:, 1] - R, B[:, 0] + R, B[:, 1] + R)
GA = rejilla(AR[:, 0], AR[:, 1], AR[:, 0], AR[:, 1])
urbano = json.loads((D / 'urban' / 'centro.json').read_text())['rect']
log('edificios', len(B), 'árboles', len(AR))

def dist_seg(P, s):  # P (k,2), s (m,4+) -> (k,m)
    ex, ez = s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]; l2 = np.maximum(ex * ex + ez * ez, 1e-6)
    dx, dz = P[:, 0:1] - s[:, 0], P[:, 1:2] - s[:, 1]
    t = np.clip((dx * ex + dz * ez) / l2, 0, 1)
    return np.hypot(dx - ex * t, dz - ez * t)

VEREDA = {'trunk': 3.5, 'primary': 3.5, 'secondary': 3.0, 'tertiary': 2.5}   # m, supuesto por clase; el resto 2,0; pasajes 1,2
SIN = ('motorway', 'motorway_link', 'trunk_link', 'service', 'raceway', 'busway', 'services', 'rest_area')
TOPE = 12.0
# m de franja entre la solera y la vereda cuando OSM no la dibuja: mediana de las que sí dibuja en Providencia y Bellavista.
FRANJA = {'trunk': 1.8, 'primary': 1.8, 'secondary': 2.0, 'tertiary': 2.5, 'living_street': 1.5, 'residential': 1.3, 'resto': 1.3}
FRANJA_MAX = 3.5   # tope cuando sale de la vereda dibujada: la calzada del juego suele ser más angosta que la real
# Comunas donde la franja es de pasto si nada dice otra cosa; en el resto, tierra (con pasto donde hay árboles).
PASTO = set()
for (w,) in con.execute(f"select wkt from '{MZ}' where comuna in ({','.join('?' * 3)})", [next(n for n in nombres if norm(n) == c) for c in ('PROVIDENCIA', 'NUNOA', 'LA FLORIDA')]).fetchall():
    for r in anillos(w):
        for x, z in r: PASTO.update((int(x // 40) + i, int(z // 40) + j) for i in (-1, 0, 1) for j in (-1, 0, 1))
huecos = {}

def via_de(x, z, ux, uz):
    ids = np.array(GO.get((int(x // C), int(z // C)), []), int)
    if not len(ids): return None
    s = OS[ids]; d = dist_seg(np.array([[x, z]]), s)[0]
    ex, ez = s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]; L = np.maximum(np.hypot(ex, ez), 1e-9)
    d = np.where(np.abs(ux * ex + uz * ez) / L > .9, d, 1e9); k = int(np.argmin(d))
    if d[k] > 5: return None
    return VIA[int(s[k, 4])], (ex[k] / L[k], ez[k] / L[k])

def borde_manzana(x, z, nx, nz, lejos):
    ids = cerca(GE, min(x, x + nx * lejos), min(z, z + nz * lejos), max(x, x + nx * lejos), max(z, z + nz * lejos))
    if not len(ids): return None
    e = E[ids]; ex, ez = e[:, 2] - e[:, 0], e[:, 3] - e[:, 1]; den = nx * ez - nz * ex
    ok = np.abs(den) > 1e-9; e, ex, ez, den = e[ok], ex[ok], ez[ok], den[ok]
    t = ((e[:, 0] - x) * ez - (e[:, 1] - z) * ex) / den; u = ((e[:, 0] - x) * nz - (e[:, 1] - z) * nx) / den
    t = t[(u >= 0) & (u <= 1) & (t > 0.3) & (t <= lejos)]
    return float(t.min()) if len(t) else None

def libre_hasta(x, z, nx, nz, hw, W):
    """Ancho desde el borde de la calzada hasta chocar con otra calzada o con un edificio."""
    k = np.arange(0.1, W + 0.01, 0.25)
    if not len(k): return 0.0
    P = np.c_[x + nx * (hw + k), z + nz * (hw + k)]
    mal = np.zeros(len(k), bool)
    ids = cerca(GS, P[:, 0].min(), P[:, 1].min(), P[:, 0].max(), P[:, 1].max())
    if len(ids): mal |= (dist_seg(P, S[ids]) < S[ids, 4] - 0.05).any(1)
    ids = cerca(GB, P[:, 0].min(), P[:, 1].min(), P[:, 0].max(), P[:, 1].max())
    if len(ids):
        b = B[ids]; ox, oz = P[:, 0:1] - b[:, 0], P[:, 1:2] - b[:, 1]; c, s = np.cos(b[:, 4]), np.sin(b[:, 4])
        mal |= ((np.abs(ox * c + oz * s) < b[:, 2] / 2 + 0.1) & (np.abs(-ox * s + oz * c) < b[:, 3] / 2 + 0.1)).any(1)
    if not mal.any(): return W
    return max(0.0, float(k[np.argmax(mal)]) - 0.2)

def vereda_dibujada(x, z, tx, tz, nx, nz, hw):
    """Distancia al eje de la línea footway=sidewalk de ese lado, si la hay."""
    if not len(PS): return None
    ids = cerca(GP, x - 18, z - 18, x + 18, z + 18)
    if not len(ids): return None
    s = PS[ids]; ex, ez = s[:, 2] - s[:, 0], s[:, 3] - s[:, 1]; den = nx * ez - nz * ex
    L = np.maximum(np.hypot(ex, ez), 1e-9); ok = (np.abs(den) > 1e-9) & (np.abs(tx * ex + tz * ez) / L > .9)
    s, ex, ez, den = s[ok], ex[ok], ez[ok], den[ok]
    t = ((s[:, 0] - x) * ez - (s[:, 1] - z) * ex) / den; u = ((s[:, 0] - x) * nz - (s[:, 1] - z) * nx) / den
    t = t[(u >= -0.02) & (u <= 1.02) & (t > hw + 0.3) & (t < hw + 14)]
    return float(t.min()) if len(t) else None

def verde(x, z):
    ids = cerca(GA, x - 7, z - 7, x + 7, z + 7)
    return bool(len(ids)) and bool((np.hypot(AR[ids, 0] - x, AR[ids, 1] - z) < 7).any())

# ---------------------------------------------------------------- estaciones cada 2 m a cada lado
PASO = 2.0
corridas = []
cuenta = dict(km_calles=0.0, estaciones=0, con_manzana=0, sin_manzana_con_vereda=0, bandejon=0, recortadas=0, con_vereda_osm=0)
medidas = []   # distancia a los bordes de manzana, para comparar
entre = []     # (nombre, ancho calzada + franjas y veredas de los dos lados), donde hay de los dos
for hw, q in POLI:
    seg = np.diff(q, axis=0); L = np.hypot(seg[:, 0], seg[:, 1]); total = L.sum()
    if total < 1: continue
    acum = np.r_[0, np.cumsum(L)]
    lado = [[], []]; rotulo = []
    for s in np.arange(min(1.0, total / 2), total, PASO):
        i = min(int(np.searchsorted(acum, s, 'right')) - 1, len(seg) - 1)
        if L[i] == 0: continue
        tx, tz = seg[i] / L[i]; x, z = q[i] + seg[i] * ((s - acum[i]) / L[i])
        fuera = not en_zona(x, z) or (urbano[0] < x < urbano[2] and urbano[1] < z < urbano[3])
        m = None if fuera else via_de(x, z, tx, tz)
        tags = m[0] if m else None
        rotulo.append(tags.get('name', '') if tags else '')
        if not tags or tags.get('highway') in SIN or tags.get('bridge', 'no') != 'no' or tags.get('tunnel', 'no') != 'no':
            lado[0].append(None); lado[1].append(None); continue
        cuenta['km_calles'] += PASO / 1000
        hiway = tags['highway']; nombre = tags.get('name', '')
        vw = 1.2 if nombre.startswith('Pasaje') else VEREDA.get(hiway, 2.0)
        # OSM va en su propio sentido: 'left'/'right' se miden respecto de él
        sentido = 1 if m[1][0] * tx + m[1][1] * tz > 0 else -1
        bordes = [borde_manzana(x, z, -tz * d, tx * d, hw + 25) for d in (1, -1)]
        if bordes[0] and bordes[1]: medidas.append((nombre, float(hw), float(bordes[0] + bordes[1]), float((bordes[0] - bordes[1]) / 2), float(-tz), float(tx), float(x), float(z)))
        for li, d in enumerate((1, -1)):
            nx, nz = -tz * d, tx * d; cuenta['estaciones'] += 1
            # derecha del sentido de OSM en este sistema (x este, z sur): normal (-tz, tx)
            es_derecha = d * sentido > 0
            sw = tags.get('sidewalk', tags.get('sidewalk:both', ''))
            sin_vereda = sw in ('no', 'none') or tags.get('sidewalk:right' if es_derecha else 'sidewalk:left') == 'no' or (sw == 'right' and not es_derecha) or (sw == 'left' and es_derecha)
            borde = bordes[li]; a = b = c = 0.0; mediana = False
            # bandejón central: en una calzada de un sentido, la pareja del mismo nombre va a su izquierda
            if tags.get('oneway') in ('yes', '-1') and nombre:
                izq = -sentido if tags.get('oneway') == 'yes' else sentido
                if d == izq:
                    for dd in np.arange(hw + 0.5, hw + 26, 1.0):
                        if borde is not None and dd > borde: break
                        px, pz = x + nx * dd, z + nz * dd
                        o = via_de(px, pz, tx, tz)
                        if o and o[0].get('name') == nombre and o[0].get('oneway') in ('yes', '-1'):
                            ids = cerca(GS, px - 3, pz - 3, px + 3, pz + 3)
                            if len(ids):
                                otro = S[ids][np.argmin(dist_seg(np.array([[px, pz]]), S[ids])[0])]
                                eje = dd + float(dist_seg(np.array([[px, pz]]), otro[None])[0, 0])
                                hueco = eje - hw - otro[4]
                                if hueco > 0.6: mediana = True; a = min(hueco / 2 + 0.05, TOPE)
                            break
            if not mediana:
                # El borde de las manzanas del INE cae casi en la solera (medido: no es la línea oficial), así que solo dice
                # que la calle es urbana. El ancho de la franja sale de las veredas dibujadas en OSM.
                if borde is not None: cuenta['con_manzana'] += 1
                elif bordes[1 - li] is not None or sw in ('both', 'yes', 'separate'): cuenta['sin_manzana_con_vereda'] += 1
                else: lado[li].append(None); continue
                franja = 0.0 if vw < 1.5 else FRANJA.get(hiway, FRANJA['resto'])
                ds = vereda_dibujada(x, z, tx, tz, nx, nz, hw)
                if sin_vereda: a = franja
                elif ds is not None and ds - hw < 10:
                    cuenta['con_vereda_osm'] += 1; huecos.setdefault(hiway, []).append(float(ds - hw - vw / 2))
                    b = vw; a = min(FRANJA_MAX, max(0.0, ds - hw - vw / 2))
                else: b = vw; a = franja
                if a + b <= 0: lado[li].append(None); continue
            else: cuenta['bandejon'] += 1
            pedido = a + b + c
            W = libre_hasta(x, z, nx, nz, hw, pedido)
            if W < pedido - 0.3: cuenta['recortadas'] += 1
            if W < 0.6: lado[li].append(None); continue
            # el recorte se come primero lo de atrás, después la franja; la vereda se conserva lo que se pueda
            falta = pedido - W
            q_c = min(c, falta); c -= q_c; falta -= q_c
            q_a = min(a, falta); a -= q_a; falta -= q_a
            b = max(0.0, b - falta)
            if 0 < a < 0.4 and b > 0: b += a; a = 0.0
            g = (int(x // 40), int(z // 40)) in PASTO or verde(x + nx * (hw + max(a, 1) / 2), z + nz * (hw + max(a, 1) / 2))
            lado[li].append((x + nx * hw, z + nz * hw, nx, nz, a, b, c, (1 if g else 0) | (2 if mediana else 0)))
    entre += [(nom, float(2 * hw + l[4] + l[5] + l[6] + r[4] + r[5] + r[6])) for l, r, nom in zip(lado[0], lado[1], rotulo) if l and r and not (l[7] & 2 or r[7] & 2)]
    for li in (0, 1):
        run = []
        for e in lado[li] + [None]:
            if e is None:
                if len(run) > 1: corridas.append((li, run))
                run = []
            elif run and (math.hypot(e[0] - run[-1][0], e[1] - run[-1][1]) > 3.5):
                if len(run) > 1: corridas.append((li, run))
                run = [e]
            else: run.append(e)
log('franja según OSM por clase', {k: [len(v), round(float(np.percentile(v, 25)), 2), round(float(np.median(v)), 2), round(float(np.percentile(v, 75)), 2)] for k, v in huecos.items()})
log('estaciones', cuenta['estaciones'], 'corridas', len(corridas))

# ---------------------------------------------------------------- ningún paño entra en una casa ni en una calzada
F = np.linspace(0, 1, 9)
def primer_choque(p, r):
    """Distancia desde la calzada al primer punto del paño p-r que cae en una casa o en otra calzada (None si ninguno)."""
    W = max(p[4] + p[5] + p[6], r[4] + r[5] + r[6]); k = np.arange(0.05, W + 0.2, 0.2)
    e = np.array([p[:4], r[:4]]); q = e[0] + (e[1] - e[0]) * F[:, None]
    w = (p[4] + p[5] + p[6]) + ((r[4] + r[5] + r[6]) - (p[4] + p[5] + p[6])) * F
    P = np.stack([q[:, 0:1] + q[:, 2:3] * k, q[:, 1:2] + q[:, 3:4] * k], 2)
    vale = k <= w[:, None] + 0.15; S_k = np.broadcast_to(k, vale.shape)[vale]; P = P[vale]
    if not len(P): return None, False
    caja_p = (P[:, 0].min(), P[:, 1].min(), P[:, 0].max(), P[:, 1].max())
    casa = np.zeros(len(P), bool); via = np.zeros(len(P), bool)
    ids = cerca(GB, *caja_p)
    if len(ids):
        b = B[ids]; ox, oz = P[:, 0:1] - b[:, 0], P[:, 1:2] - b[:, 1]; c, s = np.cos(b[:, 4]), np.sin(b[:, 4])
        casa = ((np.abs(ox * c + oz * s) < b[:, 2] / 2 + 0.25) & (np.abs(-ox * s + oz * c) < b[:, 3] / 2 + 0.25)).any(1)
    ids = cerca(GS, *caja_p)
    if len(ids): via = (dist_seg(P, S[ids]) < S[ids, 4] - 0.1).any(1)
    mal = casa | via
    if not mal.any(): return None, False
    return float(S_k[mal].min()), bool(casa[mal].any())

def angosta(e, W):
    """Recorta la estación a W m: primero lo de atrás, después la franja."""
    a, b, c = e[4:7]; falta = max(0.0, a + b + c - W)
    q = min(c, falta); c -= q; falta -= q
    q = min(a, falta); a -= q; falta -= q
    return (*e[:4], a, max(0.0, b - falta), c, e[7])

recortes = {}
def limpia(run):
    run = list(run); vivas = [True] * len(run)
    for i in range(len(run) - 1):
        if not (vivas[i] and vivas[i + 1]): continue
        s, en_casa = primer_choque(run[i], run[i + 1])
        if s is None: continue
        zona = f'{int(run[i][0] // 4096)}_{int(run[i][1] // 4096)}'
        c = recortes.setdefault(zona, dict(casa=0, calzada=0, quitados=0)); c['casa' if en_casa else 'calzada'] += 1
        W = s - 0.25
        if W < 0.6: c['quitados'] += 1; vivas[i + 1] = False; continue
        run[i] = angosta(run[i], W); run[i + 1] = angosta(run[i + 1], W)
    out, t = [], []
    for e, v in list(zip(run, vivas)) + [(None, False)]:
        if v: t.append(e)
        else:
            if len(t) > 1: out.append(t)
            t = []
    return out
corridas = [(li, t) for li, run in corridas for t in limpia(run)]
log('recortes por zona', recortes)

# ---------------------------------------------------------------- simplificar y escribir
def simplificar(run):
    """Deja las estaciones donde cambia algo; entre medio, a lo más 12 m y 12 cm de desvío."""
    out = [0]
    for k in range(2, len(run)):
        i = out[-1]; A, Z = np.array(run[i][:7]), np.array(run[k][:7])
        mid = np.array([r[:7] for r in run[i + 1:k]])
        if math.hypot(Z[0] - A[0], Z[1] - A[1]) > 12 or run[k][7] != run[i][7] or run[k - 1][7] != run[i][7]: out.append(k - 1); continue
        t = (np.arange(1, k - i) / (k - i))[:, None]
        err = np.abs(mid - (A + (Z - A) * t))
        if err[:, :2].max() > 0.12 or err[:, 2:4].max() > 0.12 or err[:, 4:].max() > 0.15: out.append(k - 1)
    out.append(len(run) - 1)
    return [run[i] for i in dict.fromkeys(out)]
# Un archivo por zona de 4096 m (las del juego): u32 nº de corridas; por corrida u16 n y luego n cortes de 14 bytes:
# x, z del borde de la calzada (u32 en cm), rumbo hacia afuera (u16), franja, vereda, resto (u8 en dm), marcas (u8).
ZONA_M = 4096
zonas = {}; n_est = 0; n_corr = 0; area = dict(franja=0.0, vereda=0.0)
for li, run in corridas:
    for p, r in zip(run, run[1:]):
        d = math.hypot(r[0] - p[0], r[1] - p[1])
        area['franja'] += d * (p[4] + r[4]) / 2; area['vereda'] += d * (p[5] + r[5]) / 2
    s = simplificar(run)
    # la corrida se parte donde cambia de zona; el corte compartido queda en las dos
    trozo = [s[0]]
    for e in s[1:]:
        k = (int(trozo[0][0] // ZONA_M), int(trozo[0][1] // ZONA_M))
        trozo.append(e)
        if (int(e[0] // ZONA_M), int(e[1] // ZONA_M)) != k: zonas.setdefault(k, []).append(trozo); trozo = [e]
    if len(trozo) > 1: zonas.setdefault((int(trozo[0][0] // ZONA_M), int(trozo[0][1] // ZONA_M)), []).append(trozo)
salida.mkdir(parents=True, exist_ok=True)
for f in salida.glob('*.bin'): f.unlink()
total = 0
for (i, j), runs in sorted(zonas.items()):
    buf = bytearray(struct.pack('<I', len(runs)))
    for s in runs:
        buf += struct.pack('<H', len(s)); n_est += len(s); n_corr += 1
        for x, z, nx, nz, a, b, c, f in s:
            ang = int(round((math.atan2(nz, nx) % (2 * math.pi)) / (2 * math.pi) * 65536)) % 65536
            buf += struct.pack('<IIHBBBB', int(round(x * 100)), int(round(z * 100)), ang, *(min(255, int(v * 10)) for v in (a, b, c)), f)
    data = gzip.compress(bytes(buf), 9, mtime=0); total += len(data)
    (salida / f'{i}_{j}.bin').write_bytes(data)
(salida / 'indice.json').write_text(json.dumps(dict(zona=ZONA_M, zonas=[f'{i}_{j}' for i, j in sorted(zonas)])), encoding='utf-8')
res = dict(comunas=COMUNAS, pedidas=PEDIDAS, recortes=recortes, teselas_excluidas=len(CON_SUELO), cuenta={k: round(v, 1) if isinstance(v, float) else v for k, v in cuenta.items()},
           zonas=len(zonas), corridas=n_corr, cortes=n_est, area_m2={k: round(v) for k, v in area.items()}, bytes=total)
pref = salida.parent / salida.name
pref.with_suffix('.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
pref.with_suffix('.medidas.json').write_text(json.dumps(medidas, ensure_ascii=False), encoding='utf-8')
pref.with_suffix('.entre.json').write_text(json.dumps(entre, ensure_ascii=False), encoding='utf-8')
log(json.dumps(res, ensure_ascii=False))
