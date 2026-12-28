"""Anchos y corredores de calles para toda el área del juego.

Uso:  python -I generar.py <copia_del_repo> <vias.parquet> <carpeta_salida> [rev]   (ver README.md)
Lee los datos del juego con `git show <rev>:ruta` (no toca el árbol de trabajo). Conserva la geometría de las
vías del juego, cambia su ancho (partiendo la línea solo donde cambia) y agrega busway y enlaces que faltan.

Etiqueta de cada ancho:
  medido   = etiqueta width de OSM (declarada por quien mapeó; no es un levantamiento)
  deducido = pistas (lanes) x ancho de pista calibrado, o tope por calzada paralela / fachadas
  supuesto = valor típico por tipo y sentido, o la vía no se pudo emparejar y queda como estaba
"""
import csv, gzip, hashlib, json, math, os, pathlib, struct, subprocess, sys, time
import duckdb
import numpy as np

repo, parquet, out = sys.argv[1], sys.argv[2], pathlib.Path(sys.argv[3])
REV = sys.argv[4] if len(sys.argv) > 4 else '0d9b555'   # los datos de antes de las calles
(out / 'data').mkdir(parents=True, exist_ok=True)
t0 = time.time()
def log(*a): print(f'[{time.time() - t0:5.0f}s]', *a, flush=True)
def git(path): return subprocess.run(['git', '-C', repo, 'show', f'{REV}:{path}'], capture_output=True, check=True).stdout

man = json.loads(git('data/manifest.json'))
KX, KZ, CW, CN = man['mPerDegLon'], man['mPerDegLat'], man['core']['west'], man['core']['north']
PILOTO = json.loads(git('data/urban/centro.json'))['rect']

# ---------------------------------------------------------------- formato binario de líneas
def leer_bin(raw):
    buf = gzip.decompress(raw); hl = struct.unpack_from('<I', buf)[0]; head = json.loads(buf[4:4 + hl]); o = 4 + hl
    def u():
        nonlocal o
        v = s = 0
        while True:
            b = buf[o]; o += 1; v |= (b & 127) << s; s += 7
            if b < 128: return v
    def sg():
        v = u(); return -((v + 1) >> 1) if v & 1 else v >> 1
    classes = []
    for c in head['classes']:
        L = []
        for _ in range(c['count']):
            w = u(); n = u(); p = np.empty((n, 2), np.int64); x = z = 0
            for i in range(n):
                x += sg(); z += sg(); p[i] = x, z
            L.append((w, p))
        classes.append((c['name'], L))
    assert o == len(buf)
    return head['unit'], classes

def escribir_cabecera(classes, marcas):
    out = []
    for n, L in classes:
        d = dict(name=n, count=len(L))
        if marcas.get(n):
            ant = 0; d['sigue'] = []
            for i, f in marcas[n]: d['sigue'].append((i - ant) * 4 + f); ant = i    # f: 1 = continúa; 3 = en un vértice nuevo
        out.append(d)
    return out

def escribir_bin(unit, classes, marcas={}):
    b = bytearray()
    def u(v):
        while v > 127: b.append((v & 127) | 128); v >>= 7
        b.append(v)
    def sg(v): u(v * 2 if v >= 0 else -v * 2 - 1)
    for _, L in classes:
        for w, p in L:
            u(int(w)); u(len(p)); px = pz = 0
            for x, z in p.tolist(): sg(x - px); sg(z - pz); px, pz = x, z
    head = json.dumps({'unit': unit, 'classes': escribir_cabecera(classes, marcas)}, separators=(',', ':')).encode()
    return gzip.compress(struct.pack('<I', len(head)) + head + bytes(b), 9, mtime=0)

# ---------------------------------------------------------------- unión espacial punto -> objetos (vectorizada)
class Grid:
    def __init__(self, x0, z0, x1, z1, cell, pad):
        """Cada objeto (caja x0..x1, z0..z1) se anota en las celdas que toca ampliado en `pad` metros."""
        self.c = cell
        i0 = np.floor((x0 - pad) / cell).astype(np.int64); i1 = np.floor((x1 + pad) / cell).astype(np.int64)
        j0 = np.floor((z0 - pad) / cell).astype(np.int64); j1 = np.floor((z1 + pad) / cell).astype(np.int64)
        nx = i1 - i0 + 1; n = nx * (j1 - j0 + 1)
        ids = np.repeat(np.arange(len(n)), n); k = np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n)
        key = (i0[ids] + k % nx[ids]) * 1_000_003 + j0[ids] + k // nx[ids]
        order = np.argsort(key, kind='stable'); self.key, self.ids = key[order], ids[order]
    def pares(self, px, pz):
        key = np.floor(px / self.c).astype(np.int64) * 1_000_003 + np.floor(pz / self.c).astype(np.int64)
        a = np.searchsorted(self.key, key, 'left'); n = np.searchsorted(self.key, key, 'right') - a
        p = np.repeat(np.arange(len(px)), n); k = np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n)
        return p, self.ids[a[p] + k]

def mejor(n, p, score):
    """Para cada punto, el índice (dentro de los pares) de menor score; -1 si no tiene."""
    r = np.full(n, -1); o = np.lexsort((score, p)); first = np.r_[True, p[o][1:] != p[o][:-1]] if len(o) else np.zeros(0, bool)
    r[p[o][first]] = o[first]
    return r

# ---------------------------------------------------------------- OSM
VEH = r'(motorway|trunk|primary|secondary|tertiary)(_link)?|residential|unclassified|living_street|busway'
con = duckdb.connect(config={'threads': 2, 'memory_limit': '1GB'})
rows = con.execute(f"""select id, tags['highway'], tags['name'], tags['width'], tags['lanes'], tags['oneway'], tags['junction'],
    tags['tunnel'], tags['area'], tags['cycleway'], tags['cycleway:both'], tags['cycleway:left'], tags['cycleway:right'], g
    from read_parquet('{pathlib.Path(parquet).as_posix()}') where regexp_full_match(tags['highway'], '{VEH}') order by id""").fetchall()

def num(s):
    if not s: return None
    try: return float(str(s).split(';')[0].replace(',', '.').replace('m', '').strip())
    except ValueError: return None

ways = []
for (i, h, name, w, lanes, ow, junc, tun, area, cy, cyb, cyl, cyr, g) in rows:
    if (tun and tun != 'no') or area == 'yes': continue
    p = np.array(g, float); p = np.c_[(p[:, 0] - CW) * KX, (CN - p[:, 1]) * KZ]
    if len(p) < 2: continue
    w, lanes = num(w), num(lanes)
    ciclo = 2 * (cyb == 'lane' or cy == 'lane') or (cyl == 'lane') + (cyr == 'lane')
    ways.append(dict(id=i, h=h, name=name or '', width=w if w and 2 <= w <= 45 else None, lanes=int(lanes) if lanes and 1 <= lanes <= 10 else None,
                     oneway=ow in ('yes', '-1', '1') or junc == 'roundabout' or (h in ('motorway', 'motorway_link') and ow != 'no'), ciclo=int(ciclo), p=p))
log(len(ways), 'vías OSM vehiculares')

# Muestra reservada: bloques de 500 m completos (~30 %). Sus width no se usan para calibrar ni se le entregan al estimar.
def reservada(p):
    m = p[len(p) // 2]; key = f'{int(m[0] // 500)},{int(m[1] // 500)}'
    return hashlib.sha1(key.encode()).digest()[0] < 77
for w in ways: w['test'] = w['width'] is not None and reservada(w['p'])

GRUPO = lambda h: 'autopista' if h.startswith(('motorway', 'trunk')) else 'enlace' if h.endswith('_link') else 'avenida' if h in ('primary', 'secondary') else 'bus' if h == 'busway' else 'calle'
train = [w for w in ways if w['width'] and not w['test']]
# Ancho por (grupo, pistas, sentido): mediana de las vías con width y lanes. "lanes" no cuenta estacionamiento,
# así que un ancho de pista fijo se queda corto en las calles de una pista.
LW = {'autopista': 3.5, 'enlace': 3.5, 'avenida': 3.4, 'bus': 3.5, 'calle': 3.2}
PISTAS = {}
for g, n, ow in {(GRUPO(w['h']), w['lanes'], w['oneway']) for w in train if w['lanes']}:
    r = [w['width'] for w in train if w['lanes'] == n and GRUPO(w['h']) == g and w['oneway'] == ow]
    if len(r) >= 15: PISTAS[g, n, ow] = float(np.median(r))
# Sin pistas ni width: se conserva el ancho que ya trae el juego para ese tipo (mismos valores de build_osm/build_streets).
JUEGO = {'motorway': 16, 'trunk': 12, 'primary': 9, 'secondary': 8, 'tertiary': 7, 'unclassified': 6, 'residential': 5.5, 'living_street': 4.5, 'tertiary_link': 6}
TIPICO = {}
for h in {w['h'] for w in ways}:
    for ow in (False, True):
        TIPICO[h, ow] = JUEGO.get(h, (1 if ow else 2) * 3.5)

# Calles de barrio y colectoras de hasta dos pistas: ancho entre soleras medido en 334 lugares con foto de 360° de Mapillary (34 comunas, 28-12-2026).
# Las vías con `width` en OSM son más anchas que el resto: su mediana (8,5 m) y el valor supuesto (5,5 m) erraban 1,5 m; esto, 0,6 m.
ANCHO_FOTO = {'residential': 6.5, 'tertiary': 7.0}

# Ancho mínimo absoluto de una pista normal a 50 km/h: REDEVU (MINVU), tabla 5.02.202 (4) A. Solo donde OSM declara las pistas.
PISTA_MIN = 2.75
# Camino de cerro sin fuente de ancho: queda como está en el juego.
SIN_FUENTE = {'Avenida Pedro Bannen', 'Cerro San Cristóbal'}

def estimar(w, ocultar):
    if w['width'] and not (ocultar and w['test']): return w['width'], 'medido', 'width'
    extra = 1.5 * w['ciclo']
    if w['h'] in ANCHO_FOTO and (w['lanes'] or 2) <= 2: return ANCHO_FOTO[w['h']] + extra, 'deducido', 'foto'
    if w['lanes']:
        g = GRUPO(w['h']); v = PISTAS.get((g, w['lanes'], w['oneway']))
        if v is not None and v < w['lanes'] * PISTA_MIN:
            # mediana que no cabe en sus propias pistas: la muestra no sirve y se conserva el ancho de hoy, con el mínimo
            v = max(TIPICO[w['h'], w['oneway']], w['lanes'] * PISTA_MIN)
        elif v is None:
            v = w['lanes'] * LW[g] + 0.6
            if g == 'calle': v = max(v, TIPICO[w['h'], w['oneway']])   # sin muestra suficiente no se angosta una calle
        return v + extra, 'deducido', 'lanes'
    return TIPICO[w['h'], w['oneway']] + extra, 'supuesto', 'tipo'

def minimo(w): return max(3.0, 2.5 * (w['lanes'] or 1))

# Segmentos OSM
S = np.array([(*a, *b, k) for k, w in enumerate(ways) for a, b in zip(w['p'][:-1], w['p'][1:])])
sx0, sz0, sx1, sz1 = S[:, 0], S[:, 1], S[:, 2], S[:, 3]; sway = S[:, 4].astype(np.int64)
slen = np.hypot(sx1 - sx0, sz1 - sz0); slen[slen == 0] = 1e-9
sdx, sdz = (sx1 - sx0) / slen, (sz1 - sz0) / slen
G = Grid(np.minimum(sx0, sx1), np.minimum(sz0, sz1), np.maximum(sx0, sx1), np.maximum(sz0, sz1), 64, 32)

def a_segmentos(px, pz, ids):
    t = np.clip((px - sx0[ids]) * sdx[ids] + (pz - sz0[ids]) * sdz[ids], 0, slen[ids])
    return np.hypot(px - sx0[ids] - sdx[ids] * t, pz - sz0[ids] - sdz[ids] * t)

# Calzadas paralelas (mismo nombre, o corredor de buses): la suma de semianchos no puede superar la separación.
def tope_paralelo():
    cap = np.full(len(ways), np.inf)
    name_id = {}; nid = np.array([name_id.setdefault(w['name'], len(name_id) + 1) if w['name'] else -k - 1 for k, w in enumerate(ways)])
    own = np.array([w['oneway'] for w in ways]); bus = np.array([w['h'] == 'busway' for w in ways]); est = np.array([estimar(w, True)[0] for w in ways])
    sel = np.flatnonzero((own | bus)[sway] & (slen > 3))
    mx, mz = (sx0[sel] + sx1[sel]) / 2, (sz0[sel] + sz1[sel]) / 2
    found = [[] for _ in ways]
    for a in range(0, len(sel), 20000):
        p, ids = G.pares(mx[a:a + 20000], mz[a:a + 20000]); me = sel[a:a + 20000][p]; qx, qz = mx[a:a + 20000][p], mz[a:a + 20000][p]
        wa, wb = sway[me], sway[ids]
        t = (qx - sx0[ids]) * sdx[ids] + (qz - sz0[ids]) * sdz[ids]
        lat = np.abs((qx - sx0[ids]) * -sdz[ids] + (qz - sz0[ids]) * sdx[ids])
        ok = (wa != wb) & (t >= 0) & (t <= slen[ids]) & (lat > 3) & (lat < 30) & (np.abs(sdx[me] * sdx[ids] + sdz[me] * sdz[ids]) > .97) \
            & (((nid[wa] == nid[wb]) & own[wa] & own[wb]) | bus[wa] | bus[wb])
        for i in np.flatnonzero(ok):
            k, j = wa[i], wb[i]; found[k].append((lat[i] - .5) * est[k] / (est[k] + est[j]) * 2)
    for k, v in enumerate(found):
        if v: cap[k] = max(float(np.percentile(v, 25)), minimo(ways[k]))
    return cap
PAR = tope_paralelo()
log('paralelas: tope en', int(np.isfinite(PAR).sum()), 'vías')

def ancho_final(k, ocultar):
    w = ways[k]; a, et, fuente = estimar(w, ocultar)
    if et != 'medido' and PAR[k] < a: a, et, fuente = float(PAR[k]), 'deducido', fuente + '+paralela'
    return a, et, fuente
EST = [ancho_final(k, False) for k in range(len(ways))]
EST_T = [ancho_final(k, True) for k in range(len(ways))]

# ---------------------------------------------------------------- edificios del juego (cajas)
def dim(b): return np.where(b <= 200, b / 2, 100 + 4.0 * (b - 200))
boxes = [np.array([(x, z, l, w, a / 1000) for x, z, l, w, a, _ in json.loads(git('data/skyline.json'))], float)]
ls = subprocess.run(['git', '-C', repo, 'ls-tree', '--name-only', REV, 'data/zones/bin/'], capture_output=True, text=True, check=True).stdout.split()
blobs = subprocess.run(['git', '-C', repo, 'cat-file', '--batch'], input=''.join(f'{REV}:{f}\n' for f in ls).encode(), capture_output=True, check=True).stdout
pos = 0
dt = np.dtype([('x', '<u2'), ('z', '<u2'), ('l', 'u1'), ('w', 'u1'), ('a', 'u1'), ('n', 'u1')])
for f in ls:
    e = blobs.index(b'\n', pos); size = int(blobs[pos:e].split()[2]); raw = blobs[e + 1:e + 1 + size]; pos = e + 2 + size
    i, j = map(int, pathlib.Path(f).stem.split('_')); buf = gzip.decompress(raw); nt, nb = struct.unpack_from('<II', buf)
    b = np.frombuffer(buf, dt, nb, 8 + 6 * nt)
    boxes.append(np.c_[i * 4096 + b['x'] / 16, j * 4096 + b['z'] / 16, dim(b['l'].astype(float)), dim(b['w'].astype(float)), b['a'] * math.pi / 256])
B = np.vstack(boxes); bx, bz, hl, hw_, ca, sa = B[:, 0], B[:, 1], B[:, 2] / 2, B[:, 3] / 2, np.cos(B[:, 4]), np.sin(B[:, 4])
R = np.hypot(hl, hw_)
LIBRE_MAX = 30.0
GB = Grid(bx - R, bz - R, bx + R, bz + R, 32, LIBRE_MAX)
log(len(B), 'cajas de edificios')

def libre(px, pz):
    """Distancia de cada punto al edificio más cercano (tope LIBRE_MAX)."""
    d = np.full(len(px), LIBRE_MAX)
    for a in range(0, len(px), 60000):
        p, ids = GB.pares(px[a:a + 60000], pz[a:a + 60000]); dx, dz = px[a:a + 60000][p] - bx[ids], pz[a:a + 60000][p] - bz[ids]
        u = np.abs(dx * ca[ids] + dz * sa[ids]) - hl[ids]; v = np.abs(-dx * sa[ids] + dz * ca[ids]) - hw_[ids]
        np.minimum.at(d, p + a, np.hypot(np.maximum(u, 0), np.maximum(v, 0)))
    return d

# El juego pinta berma de 1,5 m a cada lado cuando el semiancho llega a 3,4 m (overlay.js): cuenta como huella.
def huella(hw): return hw + np.where(hw >= 3.4, 1.5, 0.0)
def cabe(L): return np.where(L >= 4.9, L - 1.5, np.minimum(L, 3.35))  # mayor semiancho cuya huella es <= L

# ---------------------------------------------------------------- líneas del juego -> tramos de <= 25 m
FILES = ['lines', 'streets_ter', 'streets_res']
base = {f: leer_bin(git(f'data/{f}.bin')) for f in FILES}
ROAD = {'pav', 'dirt', 'ter', 'res'}
P = []      # (archivo, clase, polilínea, segmento, ax, az, bx, bz, hw_viejo)
for fi, f in enumerate(FILES):
    unit, classes = base[f]
    for ci, (cname, L) in enumerate(classes):
        if cname not in ROAD: continue
        for li, (w10, p) in enumerate(L):
            q = p * unit
            for s in range(len(q) - 1):
                a, b = q[s], q[s + 1]; n = max(1, math.ceil(math.dist(a, b) / 25))
                for m in range(n):
                    A, C = a + (b - a) * m / n, a + (b - a) * (m + 1) / n
                    P.append((fi, ci, li, s, A[0], A[1], C[0], C[1], w10 / 20))
P = np.array(P); n_old = len(P)
log(n_old, 'tramos del juego,', round(np.hypot(P[:, 6] - P[:, 4], P[:, 7] - P[:, 5]).sum() / 1000), 'km')

def emparejar(P):
    """Vía OSM de cada tramo: a <= 4 m del punto medio y rumbo a <= 25 grados."""
    mx, mz = (P[:, 4] + P[:, 6]) / 2, (P[:, 5] + P[:, 7]) / 2
    ux, uz = P[:, 6] - P[:, 4], P[:, 7] - P[:, 5]; n = np.hypot(ux, uz); n[n == 0] = 1; ux /= n; uz /= n
    m = np.full(len(P), -1)
    for a in range(0, len(P), 50000):
        p, ids = G.pares(mx[a:a + 50000], mz[a:a + 50000]); q = p + a
        d = a_segmentos(mx[q], mz[q], ids); ok = (d <= 4) & (np.abs(ux[q] * sdx[ids] + uz[q] * sdz[ids]) > .906)
        p, ids, d = p[ok], ids[ok], d[ok]
        b = mejor(len(mx[a:a + 50000]), p, d); has = b >= 0
        m[a:a + 50000][has] = sway[ids[b[has]]]
    return m
M = emparejar(P)
log('emparejados', f'{(M >= 0).mean():.1%}')

# Corredores de buses y enlaces que el juego no dibuja
cubierto = {}
Gp = Grid(np.minimum(P[:, 4], P[:, 6]), np.minimum(P[:, 5], P[:, 7]), np.maximum(P[:, 4], P[:, 6]), np.maximum(P[:, 5], P[:, 7]), 32, 6)
def distancia_a_juego(px, pz, ux, uz):
    d = np.full(len(px), np.inf)
    for a in range(0, len(px), 50000):
        p, ids = Gp.pares(px[a:a + 50000], pz[a:a + 50000]); q = p + a
        ex, ez = P[ids, 6] - P[ids, 4], P[ids, 7] - P[ids, 5]; L = np.hypot(ex, ez); L[L == 0] = 1; ex /= L; ez /= L
        t = np.clip((px[q] - P[ids, 4]) * ex + (pz[q] - P[ids, 5]) * ez, 0, L)
        dd = np.hypot(px[q] - P[ids, 4] - ex * t, pz[q] - P[ids, 5] - ez * t)
        ok = np.abs(ux[q] * ex + uz[q] * ez) > .906
        np.minimum.at(d, q[ok], dd[ok])
    return d
FALT = [k for k, w in enumerate(ways) if w['h'] == 'busway' or w['h'].endswith('_link')]
C = []
for k in FALT:
    q = np.round(ways[k]['p'] * 2) / 2
    for s in range(len(q) - 1):
        a, b = q[s], q[s + 1]; n = max(1, math.ceil(math.dist(a, b) / 25))
        for m in range(n):
            A, Bb = a + (b - a) * m / n, a + (b - a) * (m + 1) / n
            C.append((0, -1, k, s, A[0], A[1], Bb[0], Bb[1], 0.0))
C = np.array(C)
ux, uz = C[:, 6] - C[:, 4], C[:, 7] - C[:, 5]; n = np.hypot(ux, uz); n[n == 0] = 1
dj = distancia_a_juego((C[:, 4] + C[:, 6]) / 2, (C[:, 5] + C[:, 7]) / 2, ux / n, uz / n)
falta = dj > 4
pav = [c for c, _ in base['lines'][1]].index('pav')
C = C[falta]; C[:, 1] = pav
lc = np.hypot(C[:, 6] - C[:, 4], C[:, 7] - C[:, 5])
es_bus = np.array([ways[int(k)]['h'] == 'busway' for k in C[:, 2]])
corredores = dict(busway_faltante_km=lc[es_bus].sum() / 1000, enlace_faltante_km=lc[~es_bus].sum() / 1000)

# ---------------------------------------------------------------- fachadas: distancia libre por tramo (muestras cada 2 m)
def libre_tramos(T):
    ln = np.hypot(T[:, 6] - T[:, 4], T[:, 7] - T[:, 5]); n = np.ceil(ln / 2).astype(int) + 1
    i = np.repeat(np.arange(len(T)), n); k = np.arange(n.sum()) - np.repeat(np.cumsum(n) - n, n); t = k / np.maximum(n[i] - 1, 1)
    res = np.full(len(T), LIBRE_MAX)
    for a in range(0, len(i), 1_000_000):
        j, tt = i[a:a + 1_000_000], t[a:a + 1_000_000]
        d = libre(T[j, 4] + (T[j, 6] - T[j, 4]) * tt, T[j, 5] + (T[j, 7] - T[j, 5]) * tt)
        np.minimum.at(res, j, d)
    return res
D = libre_tramos(P); log('fachadas medidas en tramos existentes')
DC = libre_tramos(C); log('fachadas medidas en corredores nuevos')

def en_piloto(T):
    mx, mz = (T[:, 4] + T[:, 6]) / 2, (T[:, 5] + T[:, 7]) / 2
    return (mx > PILOTO[0]) & (mx < PILOTO[2]) & (mz > PILOTO[1]) & (mz < PILOTO[3])

def resolver(T, m, d, est, nuevo):
    old = T[:, 8]; new = old.copy(); et = np.full(len(T), 'supuesto', 'U8'); fu = np.full(len(T), 'sin_match', 'U96'); tope = np.zeros(len(T), bool)
    has = m >= 0
    e = np.array([x[0] for x in est]) / 2; lab = np.array([x[1] for x in est]); src = np.array([x[2] for x in est], 'U96'); mn = np.array([minimo(w) for w in ways]) / 2
    k = m[has]; want = e[k]; lim = cabe(d[has] - .4)
    if nuevo: h = np.minimum(want, lim)
    else: h = np.minimum(want, np.maximum(lim, np.minimum(old[has], mn[k])))
    cut = h < want - .05
    h = np.where(cut, np.floor(h * 4) / 4, np.round(h * 4) / 4)     # ancho en pasos de 0,5 m
    new[has] = h; et[has] = lab[k]; fu[has] = src[k]; tope[has] = cut
    medido = et == 'medido'
    et[tope] = 'deducido'; fu[tope] = np.char.add(fu[tope], '+fachada')
    pil = en_piloto(T)
    new[pil] = old[pil]; et[pil] = 'supuesto'; fu[pil] = 'piloto_sin_cambio'; tope[pil] = False
    w10 = np.floor(new * 20 + 1e-6).astype(int)
    if not nuevo: w10[has & ~pil & (w10 < 30)] = np.minimum(np.round(old * 20).astype(int), 30)[has & ~pil & (w10 < 30)]   # streets.js ignora semiancho < 1,5
    return w10, et, fu, tope

# tramos con el tope aplicado sobre todo el segmento corto: no hay tramos de menos de 40 m más anchos que su vecino
def alisar(T, w10):
    ln = np.hypot(T[:, 6] - T[:, 4], T[:, 7] - T[:, 5])
    key = T[:, 0] * 1e12 + T[:, 1] * 1e10 + T[:, 2]
    cuts = np.flatnonzero(np.r_[True, key[1:] != key[:-1], True])
    for a, b in zip(cuts[:-1], cuts[1:]):
        for _ in range(3):
            r = np.r_[a, a + 1 + np.flatnonzero(np.diff(w10[a:b]) != 0), b]
            changed = False
            for i in range(len(r) - 1):
                s, e = r[i], r[i + 1]
                if ln[s:e].sum() >= 40: continue
                nb = ([w10[s - 1]] if s > a else []) + ([w10[e]] if e < b else [])
                low = [v for v in nb if v < w10[s]]
                if low: w10[s:e] = max(low); changed = True
            if not changed: break
    return w10

W10, ET, FU, TOPE = resolver(P, M, D, EST, False)
MC = C[:, 2].astype(int); C2 = C.copy()
W10C, ETC, FUC, TOPEC = resolver(C2, MC, DC, EST, True)

# ---------------------------------------------------------------- tope por paraderos (OSM)
# Un paradero no puede quedar dentro de la calzada: semiancho <= distancia del eje al paradero + 0,5 m, con la mediana
# por vía OSM. Son los nodos highway=bus_stop (ODbL; los saca paraderos_osm.py). Se usa ~70 % (por id); el resto se
# reserva para comprobar. Un paradero a < 1,5 m del eje no dice nada (nodo sobre la vía) y no se usa.
def XZg(lon, lat): return np.c_[(np.asarray(lon, float) - CW) * KX, (CN - np.asarray(lat, float)) * KZ]
reserva_paradero = lambda i: hashlib.sha1(i.encode()).digest()[0] < 77
PARADEROS = os.environ.get('PARADEROS') or str(pathlib.Path(parquet).with_name('paraderos.parquet'))
stops = [(str(i), lon, lat) for i, lat, lon in duckdb.connect().execute(f"select id, lat, lon from read_parquet('{pathlib.Path(PARADEROS).as_posix()}') order by id").fetchall()]
Q = XZg([p[1] for p in stops], [p[2] for p in stops])
ajuste = np.array([not reserva_paradero(p[0]) for p in stops])
def cercano(puntos, A, B, r, rumbo=None):
    G_ = Grid(np.minimum(A[:, 0], B[:, 0]), np.minimum(A[:, 1], B[:, 1]), np.maximum(A[:, 0], B[:, 0]), np.maximum(A[:, 1], B[:, 1]), 64, r)
    p, ids = G_.pares(puntos[:, 0], puntos[:, 1])
    e = B[ids] - A[ids]; L = np.maximum(np.hypot(*e.T), 1e-6); u = e / L[:, None]; v = puntos[p] - A[ids]
    t = np.clip((v * u).sum(1), 0, L); d = np.hypot(*(v - u * t[:, None]).T)
    good = d <= r
    if rumbo is not None: good &= np.abs((u * rumbo[p]).sum(1)) >= .866
    p, ids, d = p[good], ids[good], d[good]
    b = mejor(len(puntos), p, d)
    return np.where(b >= 0, ids[b], -1), np.where(b >= 0, d[b], np.inf)
todo = np.vstack([P, C[(W10C >= 30)]]); vias = np.r_[M, MC[W10C >= 30]]
pi, dist = cercano(Q, todo[:, 4:6], todo[:, 6:8], 20)
usa = ajuste & (pi >= 0) & (dist >= 1.5)
por_via = {}
for i in np.flatnonzero(usa):
    if vias[pi[i]] >= 0: por_via.setdefault(int(vias[pi[i]]), []).append(dist[i] + .5)
tope_via = np.full(len(ways), np.inf)
for k, v in por_via.items(): tope_via[k] = max(float(np.median(v)), 1.5, minimo(ways[k]) / 2)
def tope_paraderos(T, m, w10, et, fu):
    lim = np.where(m >= 0, tope_via[m], np.inf); w = w10.copy()
    cut = (w / 20 > lim) & (et != 'medido') & ~en_piloto(T)
    w[cut] = np.floor(lim[cut] * 4) * 5                        # pasos de 0,5 m de ancho
    w[cut] = np.maximum(w[cut], 30)
    et[cut] = 'deducido'; fu[cut] = np.char.add(fu[cut], '+paradero')
    return w
# En ladera, cambiar el ancho mueve el terreno a los costados (y las defensas): sin un ancho declarado, queda el de hoy.
def leer_dem(raw):
    b = np.frombuffer(gzip.decompress(raw), np.uint8); assert bytes(b[:4]) == b'DEM1'
    w, h, step = struct.unpack_from('<IIf', b.tobytes()[:16], 4)
    d = b[16:]; n = w * h; val = np.empty(n, np.int64); o = k = 0
    esc = np.flatnonzero(d >= 254)
    for e in esc.tolist():
        if e < o: continue                                   # byte que es parte de un escape anterior
        m = e - o; val[k:k + m] = d[o:e]; k += m
        L = 2 if d[e] == 254 else 3
        val[k] = sum(int(d[e + 1 + i]) << (8 * i) for i in range(L)); k += 1; o = e + 1 + L
    val[k:] = d[o:o + n - k]
    r = np.where(val & 1, -((val + 1) >> 1), val >> 1).reshape(h, w)
    return (np.cumsum(np.cumsum(r, 0), 1) & 0xffff) * step
# DEM_JUEGO: el relieve con el suelo corregido, cuando aún no está en la revisión leída.
DEM = leer_dem(pathlib.Path(os.environ['DEM_JUEGO']).read_bytes() if os.environ.get('DEM_JUEGO') else subprocess.run(['git', '-C', repo, 'show', 'da865aa:data/core_hi.dem'], capture_output=True, check=True).stdout)
TX, TZ = man['core']['sizeX'] / DEM.shape[1], man['core']['sizeZ'] / DEM.shape[0]
def cota(x, z):
    fx = np.clip(x / TX - .5, 0, DEM.shape[1] - 1.001); fz = np.clip(z / TZ - .5, 0, DEM.shape[0] - 1.001)
    i, j = fx.astype(int), fz.astype(int); u, v = fx - i, fz - j
    return (DEM[j, i] * (1 - u) + DEM[j, i + 1] * u) * (1 - v) + (DEM[j + 1, i] * (1 - u) + DEM[j + 1, i + 1] * u) * v
PENDIENTE = 0.15
def ladera(T):
    mx, mz = (T[:, 4] + T[:, 6]) / 2, (T[:, 5] + T[:, 7]) / 2
    nx, nz = -(T[:, 7] - T[:, 5]), T[:, 6] - T[:, 4]; n = np.maximum(np.hypot(nx, nz), 1e-9); nx, nz = nx / n * 17, nz / n * 17
    return np.abs(cota(mx + nx, mz + nz) - cota(mx - nx, mz - nz)) / 34 > PENDIENTE
LADERA = ladera(P)
SF = np.array([w['name'] in SIN_FUENTE for w in ways])
def congelar(w10, et, fu):
    hoy = np.round(P[:, 8] * 20).astype(int)
    for mask, nombre in ((LADERA, 'ladera'), ((M >= 0) & SF[M], 'sin_fuente')):
        m = mask & (et != 'medido') & (w10 != hoy)
        w10[m] = hoy[m]; et[m] = 'supuesto'; fu[m] = nombre + '_sin_cambio'
    return w10
# ---------------------------------------------------------------- calzadas casi paralelas, tengan o no el mismo nombre
# Dos tramos de vías OSM distintas, casi paralelos (<= 14°), sin nodo común a menos de 40 m, sin puentes ni niveles distintos
# y que no sean enlaces, dejan SEPARA metros de separación entre sus bordes de asfalto. Nadie baja de 2,75 m por pista; si no
# cabe, se reparte el espacio en proporción a esos mínimos y queda marcado. Solo angosta.
SEPARA = 1.0
NIVEL = dict((i, (b, l)) for i, b, l in duckdb.connect().execute(f"select id, coalesce(tags['bridge'],'no'), coalesce(tags['layer'],'0') from read_parquet('{pathlib.Path(parquet).as_posix()}') where tags['highway'] is not null").fetchall())
PUENTE = np.array([NIVEL[w['id']][0] != 'no' for w in ways]); CAPA = np.array([NIVEL[w['id']][1] for w in ways])
ENLACE = np.array([w['h'].endswith('_link') for w in ways])
NMIN = np.array([w['lanes'] or (1 if w['oneway'] else 2) for w in ways])
_nodo = {}
for k, w in enumerate(ways):
    for x, z in np.round(w['p'], 1).tolist(): _nodo.setdefault((x, z), set()).add(k)
UNION = {}
for xz, v in _nodo.items():
    if len(v) > 1:
        for a in v:
            for b in v:
                if a != b: UNION.setdefault((a, b), []).append(xz)

def paralelas(T, m, w10, et, fu, activo):
    idx = np.flatnonzero(activo & (m >= 0) & (w10 >= 30) & ~en_piloto(T))
    Q = T[idx]; way = m[idx]; hw = w10[idx] / 20
    ax, az, bx_, bz_ = Q[:, 4], Q[:, 5], Q[:, 6], Q[:, 7]
    L = np.maximum(np.hypot(bx_ - ax, bz_ - az), 1e-9); ux, uz = (bx_ - ax) / L, (bz_ - az) / L
    mx, mz = (ax + bx_) / 2, (az + bz_) / 2
    G_ = Grid(np.minimum(ax, bx_), np.minimum(az, bz_), np.maximum(ax, bx_), np.maximum(az, bz_), 32, 32)
    ok_way = ~(ENLACE | PUENTE)
    lim = np.full(len(idx), np.inf); estrecho = np.zeros(len(idx), bool)
    mina = np.minimum(hw, np.maximum(1.5, NMIN[way] * PISTA_MIN / 2))
    fijo = et[idx] == 'medido'
    for c in range(0, len(idx), 40000):
        p_, j = G_.pares(mx[c:c + 40000], mz[c:c + 40000]); i = p_ + c
        a, b = way[i], way[j]
        t = (mx[i] - ax[j]) * ux[j] + (mz[i] - az[j]) * uz[j]
        d = np.abs((mx[i] - ax[j]) * -uz[j] + (mz[i] - az[j]) * ux[j])
        ok = (a != b) & ok_way[a] & ok_way[b] & (CAPA[a] == CAPA[b]) & (t >= 0) & (t <= L[j]) & (d >= 3) & (np.abs(ux[i] * ux[j] + uz[i] * uz[j]) > .97) \
             & (hw[i] + hw[j] > d - SEPARA) & ~fijo[i]
        i, j, a, b, d = i[ok], j[ok], a[ok], b[ok], d[ok]
        libre_ = np.array([all(math.hypot(mx[q] - x, mz[q] - z) >= 40 for x, z in UNION.get((aa, bb), ())) for q, aa, bb in zip(i.tolist(), a.tolist(), b.tolist())], bool)
        i, j, d = i[libre_], j[libre_], d[libre_]
        disp = d - SEPARA
        cabe_ = mina[i] + mina[j] <= disp
        v = np.where(cabe_, np.clip(disp * hw[i] / (hw[i] + hw[j]), mina[i], np.maximum(disp - mina[j], mina[i])), disp * mina[i] / (mina[i] + mina[j]))
        v = np.where(fijo[j], np.maximum(disp - hw[j], mina[i]), v)
        chico = np.where(fijo[j], disp - hw[j] < mina[i], ~cabe_)
        np.minimum.at(lim, i, v); estrecho[i[chico]] = True
    out = w10.copy()
    has = np.isfinite(lim)
    q = (np.floor(np.where(has, lim, 0) * 4) * 5).astype(int)          # pasos de 0,5 m de ancho
    q = np.where(estrecho, q, np.maximum(q, np.ceil(mina * 20 - 1e-6).astype(int)))
    q = np.maximum(q, 30)
    cut = has & (q < w10[idx])
    g = idx[cut]; out[g] = q[cut]; et[g] = 'deducido'
    fu[g] = np.char.add(fu[g], np.where(estrecho[cut], '+par_estrecha', '+par'))
    return out

def paralelas_y_alisar(T, m, w10, et, fu, activo):
    w = paralelas(T, m, w10, et, fu, activo)
    key = T[:, 0] * 1e12 + T[:, 1] * 1e10 + T[:, 2]
    tocada = np.isin(key, key[w != w10])
    liso = alisar(T, np.where(activo, w, 100000))                       # sin ensanches cortos entre dos angostados; los no dibujados no cuentan
    piso = np.where(m >= 0, np.ceil(np.maximum(1.5, NMIN[m] * PISTA_MIN / 2) * 20 - 1e-6).astype(int), 0)
    liso = np.maximum(liso, np.minimum(w, piso))                        # el suavizado nunca deja a nadie bajo su mínimo
    w[tocada & activo] = liso[tocada & activo]
    return w

W10 = congelar(alisar(P, tope_paraderos(P, M, W10, ET, FU)), ET, FU)
W10 = paralelas_y_alisar(P, M, W10, ET, FU, np.ones(len(P), bool))
W10C = tope_paraderos(C, MC, W10C, ETC, FUC)
paraderos_info = dict(total=len(stops), ajuste=int(ajuste.sum()), usados=int(usa.sum()), vias_con_tope=len(por_via))
log('paraderos', paraderos_info)

pil_c = en_piloto(C)
dibuja = (W10C >= 30) & ~pil_c & (huella(W10C / 20) <= np.maximum(DC - .25, 0))
def traslape():
    ux, uz = C[:, 6] - C[:, 4], C[:, 7] - C[:, 5]; n = np.maximum(np.hypot(ux, uz), 1e-9); ux, uz = ux / n, uz / n
    px, pz = (C[:, 4] + C[:, 6]) / 2, (C[:, 5] + C[:, 7]) / 2
    G_ = Grid(np.minimum(P[:, 4], P[:, 6]), np.minimum(P[:, 5], P[:, 7]), np.maximum(P[:, 4], P[:, 6]), np.maximum(P[:, 5], P[:, 7]), 32, 32)
    gap = np.full(len(C), np.inf)
    for a in range(0, len(C), 50000):
        p, ids = G_.pares(px[a:a + 50000], pz[a:a + 50000]); q = p + a
        ex, ez = P[ids, 6] - P[ids, 4], P[ids, 7] - P[ids, 5]; L = np.maximum(np.hypot(ex, ez), 1e-9); ex, ez = ex / L, ez / L
        t = (px[q] - P[ids, 4]) * ex + (pz[q] - P[ids, 5]) * ez
        d = np.abs((px[q] - P[ids, 4]) * -ez + (pz[q] - P[ids, 5]) * ex)
        ok = (t >= 0) & (t <= L) & (np.abs(ux[q] * ex + uz[q] * ez) > .9)
        np.minimum.at(gap, q[ok], (d - W10[ids] / 20)[ok])
    return gap - W10C / 20 < -0.5
MONTADA = traslape()
corredores['omitido_por_traslape_km'] = lc[dibuja & MONTADA].sum() / 1000
dibuja &= ~MONTADA
J = np.vstack([P, C]); JM = np.r_[M, MC]; JW = np.r_[W10, W10C]; JE = np.r_[ET, ETC]; JF = np.r_[FU, FUC]
J2 = J.copy(); J2[len(P):, 0] = 9                                     # que alisar no confunda corredores con líneas del juego
JW = paralelas_y_alisar(J2, JM, JW, JE, JF, np.r_[np.ones(len(P), bool), dibuja])
W10, W10C, ET, ETC, FU, FUC = JW[:len(P)], JW[len(P):], JE[:len(P)], JE[len(P):], JF[:len(P)], JF[len(P):]
corredores['agregado_km'] = lc[dibuja].sum() / 1000
corredores['omitido_por_edificios_o_piloto_km'] = lc[~dibuja].sum() / 1000
corredores['agregado_busway_km'] = lc[dibuja & es_bus].sum() / 1000

# ---------------------------------------------------------------- Avenida Trinidad
# Dos calzadas de un sentido con los ejes a ~8 m: los tramos que OSM declara de 4 pistas no caben (4 x 2,75 = 11 m) hacia
# adentro. Crecen hacia afuera: el eje se corre lo que falta y el borde interior queda donde estaba, solo si la fachada lo permite.
TRAZO = np.zeros(len(P), bool)
def ensanchar_trinidad():
    nom = np.array([m >= 0 and ways[m]['name'] == 'Avenida Trinidad' for m in M]); ids = np.flatnonzero(nom)
    mid = (P[:, 4:6] + P[:, 6:8]) / 2; u = P[:, 6:8] - P[:, 4:6]; u = u / np.maximum(np.hypot(u[:, 0], u[:, 1]), 1e-9)[:, None]
    blanco = {}
    for i in ids:
        w = ways[M[i]]
        if not (w['lanes'] == 4 and w['oneway'] and W10[i] < 110): continue
        n = np.array([-u[i, 1], u[i, 0]]); d = mid[ids] - mid[i]; a = d @ u[i]; b = d @ n
        par = (np.abs(a) < 20) & (np.abs(b) > 3) & (np.abs(b) < 20) & (np.abs(u[ids] @ u[i]) > .95)
        if not par.any(): continue
        lado = -np.sign(b[par][np.argmin(np.abs(b[par]))])
        blanco[i] = n * lado * (110 - W10[i]) / 20
    if not blanco: return dict(tramos=0, km=0)
    T = P[list(blanco)].copy(); T[:, 4:6] += np.array(list(blanco.values())); T[:, 6:8] += np.array(list(blanco.values()))
    cabe_fachada = libre_tramos(T) >= huella(np.full(len(T), 5.5))
    sin = int((~cabe_fachada).sum()); blanco = {i: v for (i, v), ok in zip(blanco.items(), cabe_fachada) if ok}
    clave = lambda i, c: (P[i, 0], P[i, 2], round(P[i, c] * 2), round(P[i, c + 1] * 2))
    mov = {}
    for i, v in blanco.items():
        for c in (4, 6): mov.setdefault(clave(i, c), []).append(v)
    nuevo = {}
    for i in ids:
        for c in (4, 6):
            v = mov.get(clave(i, c))
            if v: nuevo[(i, c)] = P[i, c:c + 2] + np.mean(v, axis=0)
    for (i, c), v in nuevo.items(): P[i, c:c + 2] = v; TRAZO[i] = True
    for i in blanco: W10[i] = 110; FU[i] = str(FU[i]) + '+trinidad'
    D[TRAZO] = libre_tramos(P[TRAZO])
    return dict(tramos=len(blanco), km=round(float(sum(np.hypot(*(P[i, 6:8] - P[i, 4:6])) for i in blanco)) / 1000, 2), sin_espacio=sin)
log('Trinidad', ensanchar_trinidad())

# ---------------------------------------------------------------- escribir binarios
def polilineas(T, w10, mask, hoy, trazo=None):
    """Une tramos consecutivos de igual ancho; solo conserva vértices originales y puntos de cambio."""
    res = []; cur = None
    for k, (r, w, ok) in enumerate(zip(T.tolist(), w10.tolist(), mask.tolist())):
        fi, ci, li, s, ax, az, cx, cz = r[:8]; key = (fi, ci, li)
        if not ok: cur = None; continue
        A = (round(ax * 2), round(az * 2)); Z = (round(cx * 2), round(cz * 2))
        if cur and cur['key'] == key and cur['w'] == w and cur['pts'][-1] == A:
            if cur['seg'] == s and not (trazo is not None and trazo[k]): cur['pts'][-1] = Z   # donde se corrió el eje, el punto intermedio se conserva
            else: cur['pts'].append(Z)
        else:
            sigue = cur is not None and cur['key'] == key and cur['pts'][-1] == A
            corte = sigue and cur['seg'] == s   # el cambio de ancho cae a mitad de un segmento: vértice nuevo
            cur = dict(key=key, w=w, pts=[A, Z], sigue=sigue, corte=corte, hoy=int(round(r[8] * 20)) if hoy else 0); res.append(cur)
        cur['seg'] = s
    return res
assert W10.min() >= 0 and W10.max() < 16384 and W10C[dibuja].min() >= 30
nuevas = {}; marcas = {}; viejo = {}
for r in polilineas(P, W10, np.ones(len(P), bool), True, TRAZO) + polilineas(C, W10C, dibuja, False):
    fi, ci = (int(r['key'][0]), int(r['key'][1])) if r['key'][1] >= 0 else (0, pav)
    L = nuevas.setdefault((fi, ci), []); nombre = base[FILES[fi]][1][ci][0]
    if r['sigue']: marcas.setdefault((fi, nombre), []).append((len(L), 3 if r['corte'] else 1))
    viejo.setdefault(nombre, []).append(r['hoy'])
    L.append((r['w'], np.array(r['pts'])))
tam = {}
for fi, f in enumerate(FILES):
    unit, classes = base[f]
    cl = [(n, nuevas.get((fi, ci), []) if n in ROAD else L) for ci, (n, L) in enumerate(classes)]
    data = escribir_bin(unit, cl, {n: v for (i, n), v in marcas.items() if i == fi}); (out / 'data' / f'{f}.bin').write_bytes(data); leer_bin(data)
    orig = git(f'data/{f}.bin')
    tam[f] = dict(antes_bytes=len(orig), despues_bytes=len(data), antes_polilineas=sum(len(L) for _, L in classes), despues_polilineas=sum(len(L) for _, L in cl))
(out / 'viejo.json').write_text(json.dumps(viejo, separators=(',', ':')))
np.save(out / 'anchos_tramos.npy', np.c_[P[:, :8], W10])
log('binarios escritos')

# Verificación independiente: huella contra edificios medida sobre los archivos ya escritos y sobre los originales.
def desde_bin(classes_por_archivo):
    T = []
    for unit, classes in classes_por_archivo:
        for cname, L in classes:
            if cname not in ROAD: continue
            for w10, p in L:
                q = p * unit
                for a, b in zip(q[:-1], q[1:]):
                    n = max(1, math.ceil(math.dist(a, b) / 25))
                    for m in range(n): T.append((0, 0, 0, 0, *(a + (b - a) * m / n), *(a + (b - a) * (m + 1) / n), w10 / 20))
    T = np.array(T); d = libre_tramos(T); l = np.hypot(T[:, 6] - T[:, 4], T[:, 7] - T[:, 5])
    ov = np.maximum(huella(T[:, 8]) - d, 0)
    return dict(km_vias=round(float(l.sum()) / 1000), km_con_choque=round(float(l[ov > 0].sum()) / 1000, 1), m2_aprox=round(float((ov * l).sum())))
verif = dict(antes=desde_bin([base[f] for f in FILES]), despues_con_corredores=desde_bin([leer_bin((out / 'data' / f'{f}.bin').read_bytes()) for f in FILES]))
log('verificado', verif)

# ---------------------------------------------------------------- zonas y comparación
def zona(x, z):
    lon, lat = CW + x / KX, CN - z / KZ
    return np.select([lon > -70.48, (lat < -33.70) | (lat > -33.25),
                      (lon >= -70.69) & (lon <= -70.62) & (lat >= -33.47) & (lat <= -33.42),
                      (lon > -70.62) & (lat >= -33.47),
                      (lat >= -33.42),
                      (lon < -70.69) & (lat >= -33.55)],
                     ['cordillera', 'periferia', 'centro', 'oriente', 'norte', 'poniente'], 'sur')
ZP = zona((P[:, 4] + P[:, 6]) / 2, (P[:, 5] + P[:, 7]) / 2)
LP = np.hypot(P[:, 6] - P[:, 4], P[:, 7] - P[:, 5])
ZONAS = ['centro', 'oriente', 'poniente', 'norte', 'sur', 'cordillera', 'periferia', 'TOTAL']

# 1) muestra reservada: el ancho medido no se entrega al generador
WT, ETT, FUT, _ = resolver(P, M, D, EST_T, False); WT = paralelas_y_alisar(P, M, congelar(alisar(P, tope_paraderos(P, M, WT, ETT, FUT)), ETT, FUT), ETT, FUT, np.ones(len(P), bool))
WSIN = np.array([EST_T[k][0] if k >= 0 else 0 for k in M]) * 10   # sin tope de fachadas
test = np.array([k >= 0 and ways[k]['test'] for k in M]) & ~en_piloto(P)
real = np.array([ways[k]['width'] if k >= 0 and ways[k]['width'] else 0 for k in M])
def metr(mask, w10):
    l = LP[mask]; e = w10[mask] / 10 - real[mask]
    return dict(dentro_1m=round(100 * float(l[np.abs(e) <= 1].sum() / l.sum()), 1), mae_m=round(float((l * np.abs(e)).sum() / l.sum()), 2), sesgo_m=round(float((l * e).sum() / l.sum()), 2))
reserva = {}
for z in ZONAS:
    m = test & (True if z == 'TOTAL' else ZP == z)
    if not m.any(): continue
    reserva[z] = dict(km=round(float(LP[m].sum()) / 1000, 1), vias=len(set(M[m].tolist())), antes=metr(m, np.round(P[:, 8] * 20)), despues=metr(m, WT), despues_sin_tope_fachada=metr(m, WSIN))

# 2) huella contra edificios, sobre los mismos tramos (d = distancia del eje al edificio más cercano)
def choque(d, w10, l):
    h = huella(w10 / 20); ov = np.maximum(h - d, 0)
    return dict(km_con_choque=round(float(l[ov > 0].sum()) / 1000, 2), m2_aprox=round(float((ov * l).sum())))
edif = {}
W0 = np.round(P[:, 8] * 20).astype(int)
for z in ZONAS:
    m = np.ones(len(P), bool) if z == 'TOTAL' else ZP == z
    edif[z] = dict(antes=choque(D[m], W0[m], LP[m]), despues=choque(D[m], W10[m], LP[m]))
ov0 = np.maximum(huella(W0 / 20) - D, 0); ov1 = np.maximum(huella(W10 / 20) - D, 0)
peor = int((ov1 > ov0 + 1e-6).sum())
nuevos_choques = int((huella(W10C[dibuja] / 20) > DC[dibuja]).sum())

# 3) etiquetas
etiq = {}
for z in ZONAS:
    m = np.ones(len(P), bool) if z == 'TOTAL' else ZP == z
    tot = LP[m].sum()
    etiq[z] = dict(km=round(float(tot) / 1000), **{e: round(100 * float(LP[m & (ET == e)].sum() / tot), 1) for e in ('medido', 'deducido', 'supuesto')},
                   sin_match=round(100 * float(LP[m & (FU == 'sin_match')].sum() / tot), 1), cambiados=round(100 * float(LP[m & (W10 != W0)].sum() / tot), 1),
                   ensanchados=round(100 * float(LP[m & (W10 > W0)].sum() / tot), 1), angostados=round(100 * float(LP[m & (W10 < W0)].sum() / tot), 1),
                   ancho_medio_antes=round(float((LP[m] * W0[m]).sum() / tot) / 10, 2), ancho_medio_despues=round(float((LP[m] * W10[m]).sum() / tot) / 10, 2))

# 4) salida por tramo (tramos seguidos iguales se suman)
def filas():
    agg = {}
    for T, m, w10, et, fu, use, origen in ((P, M, W10, ET, FU, np.ones(len(P), bool), 'existente'), (C, MC, W10C, ETC, FUC, dibuja, 'agregado')):
        ln = np.hypot(T[:, 6] - T[:, 4], T[:, 7] - T[:, 5]); d = D if origen == 'existente' else DC
        for i in np.flatnonzero(use):
            k = int(m[i]); key = (ways[k]['id'] if k >= 0 else 0, FILES[int(T[i, 0])], origen, round(T[i, 8] * 2, 1), w10[i] / 10, str(et[i]), str(fu[i]))
            a = agg.setdefault(key, [0.0, LIBRE_MAX, ways[k]['h'] if k >= 0 else '', ways[k]['name'] if k >= 0 else ''])
            a[0] += ln[i]; a[1] = min(a[1], d[i])
    for key, a in sorted(agg.items()):
        yield [key[0], a[2], a[3], *key[1:], round(a[0], 1), round(a[1], 1)]
with gzip.open(out / 'anchos.csv.gz', 'wt', encoding='utf-8', newline='') as fh:
    w = csv.writer(fh); w.writerow('osm_id tipo nombre archivo origen ancho_antes_m ancho_m etiqueta fuente largo_m edificio_mas_cercano_al_eje_m'.split()); w.writerows(filas())

resumen = dict(rev=REV, ladera_km=round(float(np.hypot(P[:, 6] - P[:, 4], P[:, 7] - P[:, 5])[LADERA].sum()) / 1000), paraderos=paraderos_info, verificado_desde_archivos=verif, vias_con_ciclovia_pintada=sum(w['ciclo'] > 0 for w in ways), ancho_por_pistas_m={f'{g} {n}p{" 1sentido" if o else ""}': v for (g, n, o), v in sorted(PISTAS.items())},
               tipico_supuesto_m={f'{h}{" 1sentido" if o else ""}': round(v, 1) for (h, o), v in sorted(TIPICO.items())},
               vias_osm=len(ways), vias_con_width=sum(1 for w in ways if w['width']), vias_reservadas=sum(w['test'] for w in ways),
               muestra_reservada=reserva, choque_edificios=edif, tramos_que_chocan_mas_que_antes=peor, tramos_nuevos_que_chocan=nuevos_choques,
               etiquetas_pct_longitud=etiq, corredores={k: round(float(v), 2) for k, v in corredores.items()}, peso=tam,
               anchos_csv_bytes=(out / 'anchos.csv.gz').stat().st_size)
(out / 'resumen.json').write_text(json.dumps(resumen, ensure_ascii=False, indent=1), encoding='utf-8')
log('listo')
print(json.dumps(resumen, ensure_ascii=False))
