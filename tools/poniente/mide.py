# Criterios 3 y 4 sin navegador: error del relieve contra GLO-30 y km de calles de OSM cubiertos. python mide.py RAW W data/poniente
import sys, json, gzip, struct, math, pickle, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from comun import *
import numpy as np, shapely
RAW, JUEGO, P = (pathlib.Path(a) for a in sys.argv[1:4])
b = gzip.decompress((P / 'capa.bin').read_bytes()); w, h = struct.unpack_from('<II', b, 4)
res = np.frombuffer(b, '<i2', w * h, 28).reshape(h, w).astype(np.int64)
q = res.cumsum(0).cumsum(1) * 0.5; glo = np.load(RAW / 'glo30.npy')
xs = DEM['x0'] + (np.arange(w) + 0.5) * (DEM['x1'] - DEM['x0']) / w; zs = DEM['z0'] + (np.arange(h) + 0.5) * (DEM['z1'] - DEM['z0']) / h
m = np.ix_((zs > DEM['z0'] + 1500) & (zs < DEM['z1'] - 1500), (xs < -1500) & (xs > DEM['x0'] + 1500))
e = np.abs(q - glo)[m]; print('relieve: error mediano', round(float(np.median(e)), 2), 'm, p95', round(float(np.percentile(e, 95)), 2))
def lineas(f):
    a = f.read_bytes(); a = gzip.decompress(a)
    hl = struct.unpack_from('<I', a)[0]; cab = json.loads(a[4:4 + hl]); o = [4 + hl]
    def u():
        v = s = 0
        while True:
            c = a[o[0]]; o[0] += 1; v |= (c & 127) << s; s += 7
            if c < 128: return v
    z = lambda: (lambda n: n >> 1 if not n & 1 else -((n + 1) >> 1))(u())
    for c in cab['classes']:
        for _ in range(c['count']):
            u(); n = u(); x = y = 0; p = []
            for _ in range(n): x += z(); y += z(); p.append((x * cab['unit'], y * cab['unit']))
            if c['name'] not in ('lake', 'river', 'border'): yield p
segs = [(a, b_) for f in (P / 'calles.bin', JUEGO / 'data/lines.bin', JUEGO / 'data/streets_res.bin', JUEGO / 'data/streets_ter.bin') for p in lineas(f) for a, b_ in zip(p, p[1:]) if a[0] < 100 or b_[0] < 100]
T = shapely.STRtree(shapely.linestrings(np.array(segs)))
tot = cub = 0.0; por = {}
for t, g in pickle.loads((RAW / 'osm.pkl').read_bytes())['ways']:
    k = t.get('highway')
    if k not in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'tertiary_link', 'unclassified', 'track', 'path', 'residential', 'living_street') or (t.get('tunnel') or 'no') != 'no': continue
    p = [(X(o), Z(a)) for o, a in g]
    for a, c in zip(p, p[1:]):
        mx, mz = (a[0] + c[0]) / 2, (a[1] + c[1]) / 2
        if not (I0 * ZONA <= mx < 0 and J0 * ZONA <= mz < (J1 + 1) * ZONA): continue
        d = math.dist(a, c); tot += d
        if len(T.query(shapely.Point(mx, mz), predicate='dwithin', distance=4)): cub += d
print(f'calles OSM en el rectángulo: {tot / 1000:.0f} km, cubiertas {100 * cub / tot:.1f} %')
