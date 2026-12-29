# Arma data/poniente/ a partir de los originales de baja.py y del extracto OSM local.
#   python arma.py RAW chile.osm.pbf SALIDA(data/poniente) [relieve img casas arboles calles textos indice]
import sys, json, gzip, struct, math, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from comun import *
import numpy as np, cv2

RAW, PBF, OUT = (pathlib.Path(a) for a in sys.argv[1:4]); que = sys.argv[4:] or ['relieve', 'img', 'casas', 'arboles', 'calles', 'textos', 'indice']
OUT.mkdir(parents=True, exist_ok=True)
NZ = (I1 - I0 + 1) * (J1 - J0 + 1)
zonas = [(i, j) for j in range(J0, J1 + 1) for i in range(I0, I1 + 1)]
dentro = lambda i, j: I0 <= i <= I1 and J0 <= j <= J1
W_, H_ = DEM['w'], DEM['h']; tx_, tz_ = (DEM['x1'] - DEM['x0']) / W_, (DEM['z1'] - DEM['z0']) / H_

def guarda(ruta, obj):
    (OUT / ruta).parent.mkdir(parents=True, exist_ok=True)
    (OUT / ruta).write_bytes(obj if isinstance(obj, bytes) else json.dumps(obj, ensure_ascii=False, separators=(',', ':')).encode())

def centros(ss):
    """x, z de ss×ss muestras por texel de la capa."""
    xs = DEM['x0'] + (np.arange(W_ * ss) + 0.5) * tx_ / ss; zs = DEM['z0'] + (np.arange(H_ * ss) + 0.5) * tz_ / ss
    return np.meshgrid(xs, zs)

def relieve():
    d = np.load(RAW / 'dem.npz'); a, (c, rx, f, ry) = d['a'].astype(np.float32), d['t']
    # El DEM mide copas y techos: apertura (quita lo angosto y alto) y suavizado. Supuesto, no es un modelo de terreno.
    suelo = cv2.GaussianBlur(cv2.morphologyEx(a, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)), (0, 0), 0.8)
    X_, Z_ = centros(2)
    u = ((lon(X_) - c) / rx - 0.5).astype(np.float32); v = ((lat(Z_) - f) / ry - 0.5).astype(np.float32)
    def muestra(m):
        s = cv2.remap(m, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
        return s.reshape(H_, 2, W_, 2).mean((1, 3))
    h = np.maximum(0, muestra(suelo)); q = np.round(h * 2).astype(np.int32)
    np.save(RAW / 'glo30.npy', muestra(a))   # para medir
    # suelo: WorldCover por mayoría de 3×3 y encima los polígonos de OSM
    w = np.load(RAW / 'wc.npz'); wa, (c, rx, f, ry) = w['a'], w['t']
    X_, Z_ = centros(3)
    u = np.clip(((lon(X_) - c) / rx).astype(np.int32), 0, wa.shape[1] - 1); v = np.clip(((lat(Z_) - f) / ry).astype(np.int32), 0, wa.shape[0] - 1)
    LUT = np.zeros(256, np.uint8)
    for k, val in {10: 1, 20: 2, 30: 3, 40: 4, 50: 5, 60: 6, 70: 7, 80: 8, 90: 9, 95: 9, 100: 6}.items(): LUT[k] = val
    s = LUT[wa[v, u]].reshape(H_, 3, W_, 3).transpose(0, 2, 1, 3).reshape(H_, W_, 9)
    cuenta = np.stack([(s == k).sum(2) for k in range(10)]); clase = cuenta.argmax(0).astype(np.uint8)
    osm = lee_osm()
    orden = {13: 0, 12: 1, 11: 2, 10: 3}; polis = []
    for t, pts in osm['ways']:
        k = 10 if t.get('landuse') == 'vineyard' else 11 if t.get('landuse') == 'orchard' else 13 if t.get('landuse') == 'forest' else 12 if t.get('leisure') in ('park', 'golf_course', 'pitch', 'garden') else 0
        if k and len(pts) > 3: polis.append((orden[k], k, np.round([[(X(o) - DEM['x0']) / tx_ - 0.5, (Z(a_) - DEM['z0']) / tz_ - 0.5] for o, a_ in pts]).astype(np.int32)))
    for _, k, p in sorted(polis, key=lambda q: q[0]): cv2.fillPoly(clase, [p], int(k))
    r = round(200 / tx_); frac = cv2.boxFilter((clase == 5).astype(np.float32), -1, (2 * r + 1, 2 * r + 1))
    sirve = np.isin(clase, [0, 1, 2, 3, 5, 6])
    patio = np.where(sirve & (frac > 0.45), 255, np.where(sirve & (frac > 0.15), 185, 0)).astype(np.uint8)
    # residuo del predictor plano (izq + arriba − diagonal) en int16
    p = np.pad(q, ((1, 0), (1, 0))); res = (q - p[1:, :-1] - p[:-1, 1:] + p[:-1, :-1]).astype(np.int16)
    cab = b'PON1' + struct.pack('<IIffff', W_, H_, DEM['x0'], DEM['z0'], DEM['x1'], DEM['z1'])
    guarda('capa.bin', gzip.compress(cab + res.tobytes() + clase.tobytes() + patio.tobytes(), 9, mtime=0))
    print('relieve', W_, H_, round((OUT / 'capa.bin').stat().st_size / 1e3), 'KB; alto', h.min(), h.max())

def img():
    ZPX, z = 512, 14
    teselas = {}
    for f in (RAW / 'sat14').glob('*.jpg'):
        _, x, y = f.stem.split('_'); teselas[int(x), int(y)] = f
    x0t, y0t = min(k[0] for k in teselas), min(k[1] for k in teselas)
    M = np.zeros(((max(k[1] for k in teselas) - y0t + 1) * 256, (max(k[0] for k in teselas) - x0t + 1) * 256, 3), np.uint8)
    for (x, y), f in teselas.items():
        M[(y - y0t) * 256:(y - y0t + 1) * 256, (x - x0t) * 256:(x - x0t + 1) * 256] = cv2.imdecode(np.fromfile(f, np.uint8), 1)
    for i, j in zonas:
        s = (np.arange(ZPX * 2) + 0.5) * ZONA / (ZPX * 2)
        Xg, Zg = np.meshgrid(i * ZONA + s, j * ZONA + s)
        u = (((lon(Xg) + 180) / 360 * 2 ** z - x0t) * 256 - 0.5).astype(np.float32)
        la = np.radians(lat(Zg)); v = (((1 - np.log(np.tan(la) + 1 / np.cos(la)) / np.pi) / 2 * 2 ** z - y0t) * 256 - 0.5).astype(np.float32)
        out = cv2.resize(cv2.remap(M, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE), (ZPX, ZPX), interpolation=cv2.INTER_AREA)
        guarda(f'zones/img/{i}_{j}.webp', cv2.imencode('.webp', out, [cv2.IMWRITE_WEBP_QUALITY, 82])[1].tobytes())
    print('img', NZ, 'zonas')

def casas():
    import duckdb
    con = duckdb.connect(); con.sql('LOAD spatial; SET threads=2')
    src = (RAW / 'buildings.parquet').as_posix()
    r = con.sql(f"""WITH g AS (SELECT ST_Affine(ST_GeomFromWKB(wkb), {LON}, 0, 0, {-LAT}, {-W * LON}, {N * LAT}) AS g, num_floors, height FROM '{src}'),
      r AS (SELECT ST_Area(g) a, ST_MinimumRotatedRectangle(g) rr, num_floors, height FROM g),
      p AS (SELECT a, ST_Area(rr) ar, ST_Centroid(rr) c, ST_PointN(ST_ExteriorRing(rr), 1) p0, ST_PointN(ST_ExteriorRing(rr), 2) p1,
            ST_PointN(ST_ExteriorRing(rr), 3) p2, num_floors, height FROM r WHERE ST_GeometryType(rr) = 'POLYGON')
      SELECT ST_X(c), ST_Y(c), ST_X(p1) - ST_X(p0), ST_Y(p1) - ST_Y(p0), ST_X(p2) - ST_X(p1), ST_Y(p2) - ST_Y(p1), a, ar,
             coalesce(num_floors, round(height / 3.0), 0) FROM p""").fetchnumpy()
    cx, cz, ax, az, bx, bz, a, ar, fl = [np.asarray(v, dtype=np.float64) for v in r.values()]
    L, Wd = np.hypot(ax, az), np.hypot(bx, bz); k = np.sqrt(np.clip(a / np.maximum(ar, 1e-6), 0.5, 1.0))
    ang = np.mod(np.arctan2(az, ax), np.pi); ok = (L > 1.5) & (Wd > 1.5)
    arr = np.stack([cx, cz, L * k, Wd * k, ang, np.clip(fl, 0, 99)], axis=1)[ok].astype(np.float32)
    np.save(RAW / 'bld.npy', arr); print('casas', len(arr))

def arboles():
    from scipy import ndimage
    R, MIN_H, BAND, PAD = 6378137.0, 3.0, 512, 8
    out = []
    for f in sorted(RAW.glob('chm_*.npz')):
        d = np.load(f); H = d['a']; X0, res, Y0, _ = d['t']
        for b0 in range(0, H.shape[0], BAND):
            a0, a1 = max(0, b0 - PAD), min(H.shape[0], b0 + BAND + PAD)
            h = H[a0:a1].astype(np.float32); h[h > 120] = 0
            if not (h >= MIN_H).any(): continue
            hs = ndimage.gaussian_filter(h, 1.0)
            top = (h >= MIN_H) & (hs >= ndimage.maximum_filter(hs, 5) - 1e-4)
            top &= (h < 10) | (hs >= ndimage.maximum_filter(hs, 9) - 1e-4)
            top[:b0 - a0, :] = False; top[b0 - a0 + BAND:, :] = False
            ry, rx = np.nonzero(top)
            if not len(ry): continue
            hh = ndimage.maximum_filter(h, 3)[ry, rx]
            _, first = np.unique((ry // 2).astype(np.int64) * 100000 + rx // 2, return_index=True)
            ry, rx, hh = ry[first], rx[first], hh[first]
            lo = np.degrees((X0 + (rx + 0.5) * res) / R); la = np.degrees(2 * np.arctan(np.exp((Y0 - (a0 + ry + 0.5) * res) / R)) - math.pi / 2)
            x, z = X(lo), Z(la)
            ok = (x >= I0 * ZONA) & (x < (I1 + 1) * ZONA) & (z >= J0 * ZONA) & (z < (J1 + 1) * ZONA)
            out.append(np.stack([x[ok], z[ok], hh[ok], np.clip(0.6 + 0.22 * hh[ok], 1.0, 9.0)], 1).astype(np.float32))
        print(f.name, sum(map(len, out)), flush=True)
    np.save(RAW / 'trees.npy', np.concatenate(out))

def zonas_bin():
    trees, bld = np.load(RAW / 'trees.npy'), np.load(RAW / 'bld.npy')
    for i, j in zonas:
        x0, z0 = i * ZONA, j * ZONA
        sel = lambda m: m[(np.floor(m[:, 0] / ZONA) == i) & (np.floor(m[:, 1] / ZONA) == j)].astype(np.float64)
        T, B = sel(trees), sel(bld)
        T = T[np.lexsort((T[:, 0], T[:, 1]))]; B = B[np.lexsort((B[:, 0], B[:, 1]))]
        t = np.zeros(len(T), [('x', '<u2'), ('z', '<u2'), ('h', 'u1'), ('r', 'u1')])
        t['x'] = np.minimum(65535, np.round((T[:, 0] - x0) * 16)); t['z'] = np.minimum(65535, np.round((T[:, 1] - z0) * 16))
        t['h'] = np.minimum(255, np.round(T[:, 2] * 4)); t['r'] = np.minimum(255, np.round(T[:, 3] * 8))
        dim = lambda m: np.where(m <= 100, np.round(m * 2), np.minimum(255, 200 + np.round((m - 100) / 4)))
        b = np.zeros(len(B), [('x', '<u2'), ('z', '<u2'), ('l', 'u1'), ('a', 'u1'), ('r', 'u1'), ('p', 'u1')])
        b['x'] = np.minimum(65535, np.round((B[:, 0] - x0) * 16)); b['z'] = np.minimum(65535, np.round((B[:, 1] - z0) * 16))
        b['l'] = dim(B[:, 2]); b['a'] = dim(B[:, 3]); b['r'] = np.round(B[:, 4] / math.pi * 256).astype(np.int64) & 255; b['p'] = np.minimum(255, B[:, 5])
        guarda(f'zones/bin/{i}_{j}.bin', gzip.compress(struct.pack('<II', len(T), len(B)) + t.tobytes() + b.tobytes(), 9, mtime=0))
        print(f'zona {i}_{j}: {len(T)} árboles, {len(B)} casas')

_osm = None
def lee_osm():
    """Nodos y vías del rectángulo de la capa (con 2 km de margen), desde el extracto local."""
    global _osm
    if _osm: return _osm
    import duckdb, pickle
    cache = RAW / 'osm.pkl'
    if cache.exists(): _osm = pickle.loads(cache.read_bytes()); return _osm
    o, s, e, n = bbox(0.02)
    con = duckdb.connect(); con.sql('LOAD spatial; SET threads=2')
    p = PBF.as_posix()
    con.sql(f"CREATE TEMP TABLE n AS SELECT id, lat, lon, tags FROM ST_ReadOSM('{p}') WHERE kind='node' AND lon BETWEEN {o} AND {e} AND lat BETWEEN {s} AND {n}")
    con.sql(f"CREATE TEMP TABLE w AS SELECT id, tags, refs FROM ST_ReadOSM('{p}') WHERE kind='way' AND tags IS NOT NULL")
    r = con.sql("""WITH u AS (SELECT id, unnest(refs) ref, generate_subscripts(refs, 1) k FROM w),
      g AS (SELECT u.id, list([n.lon, n.lat] ORDER BY u.k) g, list(n.id ORDER BY u.k) nodes FROM u JOIN n ON n.id = u.ref GROUP BY u.id)
      SELECT g.id, w.tags, g.g, g.nodes FROM g JOIN w USING (id) ORDER BY g.id""").fetchall()
    ways = [(i, dict(t), g, nd) for i, t, g, nd in r]
    nodes = [(i, lo, la, dict(t)) for i, la, lo, t in con.sql("SELECT id, lat, lon, tags FROM n WHERE tags IS NOT NULL ORDER BY id").fetchall()]
    _osm = {'ways': [(t, g) for _, t, g, _ in ways], 'full': ways, 'nodes': nodes}
    cache.write_bytes(pickle.dumps(_osm)); return _osm

def dp(pts, tol):
    if len(pts) < 3: return pts
    keep = np.zeros(len(pts), bool); keep[0] = keep[-1] = True; st = [(0, len(pts) - 1)]; P = np.array(pts)
    while st:
        a, b = st.pop()
        if b - a < 2: continue
        d = P[b] - P[a]; t = np.clip((P[a + 1:b] - P[a]) @ d / (d @ d or 1e-9), 0, 1); e = P[a + 1:b] - P[a] - t[:, None] * d; q = (e * e).sum(1)
        k = int(q.argmax())
        if q[k] > tol * tol: m = a + 1 + k; keep[m] = True; st += [(a, m), (m, b)]
    return [p for p, ok in zip(pts, keep) if ok]

def calles():
    PAV = {'motorway': 16, 'trunk': 12, 'primary': 9, 'secondary': 8, 'tertiary': 7}; DIRT = {'unclassified': 5, 'track': 3.6}
    STR = {'tertiary_link': 6, 'residential': 5.5, 'living_street': 4.5}
    cl = {'pav': [], 'dirt': [], 'path': [], 'ter': [], 'res': []}; km = {}
    tol = {'pav': 1, 'dirt': 1, 'path': .8, 'ter': 1.5, 'res': 1.5}
    for t, g in lee_osm()['ways']:
        h = t.get('highway')
        if not h or (t.get('tunnel') or 'no') != 'no': continue
        c, w = ('pav', PAV[h]) if h in PAV else ('dirt', DIRT[h]) if h in DIRT else ('path', 1.4) if h == 'path' else ('ter' if h == 'tertiary_link' else 'res', STR[h]) if h in STR else (None, 0)
        if not c: continue
        pts = [(X(o), Z(a)) for o, a in g]
        # Las vías con algún punto dentro del núcleo ya vienen enteras en lines.bin y streets_*.bin: no se repiten.
        if len(pts) < 2 or any(x > 0 for x, _ in pts): continue
        if not any(DEM['x0'] < x and DEM['z0'] < z < DEM['z1'] for x, z in pts): continue
        cl[c].append((round(w * 10), dp(pts, tol[c])))
    def vu(b, v):
        while v >= 128: b.append((v & 127) | 128); v >>= 7
        b.append(v)
    vs = lambda b, v: vu(b, v * 2 if v >= 0 else -v * 2 - 1)
    cuerpo = bytearray(); cab = {'unit': 0.5, 'classes': []}
    for name, lst in cl.items():
        if not lst: continue
        cab['classes'].append({'name': name, 'count': len(lst)})
        for w, pts in lst:
            vu(cuerpo, w); vu(cuerpo, len(pts)); px = pz = 0
            for x, z in pts:
                qx, qz = round(x * 2), round(z * 2); vs(cuerpo, qx - px); vs(cuerpo, qz - pz); px, pz = qx, qz
        km[name] = round(sum(math.dist(a, b) for _, p in lst for a, b in zip(p, p[1:])) / 1000, 1)
    hj = json.dumps(cab).encode()
    guarda('calles.bin', gzip.compress(struct.pack('<I', len(hj)) + hj + bytes(cuerpo), 9, mtime=0))
    print('calles km', km, round((OUT / 'calles.bin').stat().st_size / 1e3), 'KB')

def textos():
    """Nombres de calles y locales por zona, con el mismo formato que data/zones/names y pois."""
    CLASS = {'motorway': 0, 'trunk': 0, 'primary': 0, 'secondary': 0, 'tertiary': 1, 'residential': 2, 'living_street': 2, 'unclassified': 2, 'pedestrian': 2, 'service': 2, 'track': 2}
    FOOD = {'restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'ice_cream', 'food_court', 'biergarten'}
    PUBLIC = {'townhall', 'fire_station', 'police', 'hospital', 'clinic', 'doctors', 'pharmacy', 'post_office', 'bank', 'courthouse', 'community_centre', 'library', 'bus_station', 'fuel'}
    EDU = {'school', 'kindergarten', 'college', 'university'}
    def tipo(t):
        a = t.get('amenity')
        if a == 'place_of_worship': return 4
        if a in EDU: return 3
        if a in PUBLIC or t.get('office') == 'government': return 2
        if a in FOOD: return 1
        if t.get('shop'): return 0
        if t.get('tourism') in ('hotel', 'hostel', 'guest_house', 'motel', 'camp_site', 'museum', 'information', 'attraction', 'chalet'): return 5
        if a or t.get('office') or t.get('craft') or t.get('leisure') == 'sports_centre' or t.get('historic'): return 6
        return -1
    osm = lee_osm(); names, pois = {}, {}
    for t, g in osm['ways']:
        h, nom = t.get('highway'), t.get('name')
        if not nom: continue
        pts = [(X(o), Z(a)) for o, a in g]
        if h in CLASS and len(pts) > 1:
            for i, j in {(math.floor(x / ZONA), math.floor(z / ZONA)) for x, z in pts}:
                if not dentro(i, j): continue
                e = names.setdefault((i, j), {}).setdefault(nom, [CLASS[h]]); e[0] = min(e[0], CLASS[h])
                e.append([v for x, z in pts for v in (round(x - i * ZONA), round(z - j * ZONA))])
        k = tipo(t)
        if k >= 0:
            x, z = np.mean(pts, 0); i, j = math.floor(x / ZONA), math.floor(z / ZONA)
            if dentro(i, j): pois.setdefault((i, j), []).append([nom[:60], k, round(x - i * ZONA), round(z - j * ZONA)])
    for _, lo, la, t in osm['nodes']:
        k = tipo(t)
        if t.get('name') and k >= 0:
            x, z = X(lo), Z(la); i, j = math.floor(x / ZONA), math.floor(z / ZONA)
            if dentro(i, j): pois.setdefault((i, j), []).append([t['name'][:60], k, round(x - i * ZONA), round(z - j * ZONA)])
    for (i, j), d in names.items(): guarda(f'zones/names/{i}_{j}.json', [[n, *e] for n, e in d.items()])
    for (i, j), l in pois.items(): guarda(f'zones/pois/{i}_{j}.json', l)
    print('nombres en', len(names), 'zonas; locales', sum(map(len, pois.values())), 'en', len(pois))
    # entradas de build_letreros.py
    import pyarrow as pa, pyarrow.parquet as pq
    v = [(i, list(t.items()), g, nd) for i, t, g, nd in osm['full'] if 'highway' in t]
    tabla = pa.table({'id': pa.array([q[0] for q in v]), 'tags': pa.array([q[1] for q in v], pa.map_(pa.string(), pa.string())),
                      'g': pa.array([q[2] for q in v]), 'nodes': pa.array([q[3] for q in v])})
    pq.write_table(tabla, RAW / 'vias.parquet')
    (RAW / 'nodos.json').write_text(''.join(json.dumps({'id': i, 'lon': lo, 'lat': la, 'tags': [{'key': k, 'value': w} for k, w in t.items()]}) + '\n' for i, lo, la, t in osm['nodes']), encoding='utf8')

def indice():
    lista = lambda d, ext: sorted(f.stem for f in (OUT / 'zones' / d).glob('*' + ext) if f.stem != 'index')
    guarda('indice.json', {'capa': 'capa.bin', 'calles': 'calles.bin', 'x0': DEM['x0'], 'z0': DEM['z0'], 'z1': DEM['z1'],
                           'img': lista('img', '.webp'), 'bin': lista('bin', '.bin'), 'names': lista('names', '.json'), 'pois': lista('pois', '.json'), 'letreros': lista('letreros', '.json')})

for q in que:
    {'relieve': relieve, 'img': img, 'casas': casas, 'arboles': arboles, 'zonas': zonas_bin, 'calles': calles, 'textos': textos, 'indice': indice}[q]()
