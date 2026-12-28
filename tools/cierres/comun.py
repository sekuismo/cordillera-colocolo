# Lectura de los datos del juego (data/ del repo), del Censo y de OSM. Las otras dos fuentes no están en el repo:
# CORDILLERA_INVESTIGACION (carpeta de investigación, con el Censo y OSM) y CIERRES_TRABAJO (donde queda osm.parquet).
import gzip, json, os, struct, pathlib, numpy as np, shapely, pyarrow.parquet as pq
from shapely import STRtree
REPO = pathlib.Path(__file__).resolve().parents[2]
INV = pathlib.Path(os.environ.get('CORDILLERA_INVESTIGACION') or pathlib.Path.home() / 'Documents/cordillera/investigacion')
W = pathlib.Path(os.environ.get('CIERRES_TRABAJO') or INV / 'estrategia/segunda_vuelta/cierros')
D = REPO / 'data'; S = 4096
XZ = lambda p: (np.asarray(p, float) - [-70.8, -33.05]) * [92700, -110922]

def calles():
    """tramos rectos de calzada del juego: (x0, z0, x1, z1, medio ancho), sin huellas de tierra"""
    out = []
    for f in ('lines', 'streets_ter', 'streets_res'):
        b = gzip.decompress((D / f'{f}.bin').read_bytes()); hl = struct.unpack_from('<I', b)[0]; h = json.loads(b[4:4 + hl]); p = 4 + hl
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
                for _ in range(n): x += z(v()); y += z(v()); q.append((x * h['unit'], y * h['unit']))
                if c['name'] in ('pav', 'ter', 'res') and w / 20 >= 1.0:
                    for a, e in zip(q, q[1:]): out.append((*a, *e, w / 20))
    return np.array(out)

_dim = lambda b: np.where(b <= 200, b / 2, 100 + 4.0 * (b - 200))
def zona(k):
    """(casas [x,z,largo,ancho,ang], arboles [x,z]) de una zona"""
    f = D / 'zones/bin' / f'{k[0]}_{k[1]}.bin'
    if not f.exists(): return np.zeros((0, 5)), np.zeros((0, 2))
    buf = gzip.decompress(f.read_bytes()); nt, nb = struct.unpack_from('<II', buf)
    a = np.frombuffer(buf, np.dtype([('x', '<u2'), ('z', '<u2'), ('h', 'u1'), ('r', 'u1')]), nt, 8)
    b = np.frombuffer(buf, np.dtype([('x', '<u2'), ('z', '<u2'), ('l', 'u1'), ('w', 'u1'), ('a', 'u1'), ('n', 'u1')]), nb, 8 + 6 * nt)
    o = np.array([k[0] * S, k[1] * S])
    return (np.c_[o[0] + b['x'] / 16, o[1] + b['z'] / 16, _dim(b['l'].astype(float)), _dim(b['w'].astype(float)), b['a'] * np.pi / 256],
            np.c_[o[0] + a['x'] / 16, o[1] + a['z'] / 16])
def rects(b):
    x, z, L, Wd, a = b.T; c, s = np.cos(a), np.sin(a)
    u = np.c_[c, s] * (L / 2)[:, None]; v = np.c_[-s, c] * (Wd / 2)[:, None]; o = np.c_[x, z]
    return shapely.polygons(np.stack([o - u - v, o + u - v, o + u + v, o - u + v], 1))
def skyline(): return np.array([(x, z, l, w, a / 1000) for x, z, l, w, a, _ in json.loads((D / 'skyline.json').read_text())], float)
def zonas(): return sorted(tuple(map(int, f.stem.split('_'))) for f in (D / 'zones/bin').glob('*.bin'))

def manzanas():
    """manzanas urbanas del Censo en metros del juego, con sus viviendas y comuna"""
    t = pq.read_table(INV / 'alturas_rm/datos/censo_mz.parquet').to_pydict()
    g = shapely.transform(shapely.from_wkt(np.array(t['wkt'], dtype=object)), XZ)
    viv = np.nan_to_num(np.array(t['n_casa'], float)) + np.nan_to_num(np.array(t['n_depto'], float))
    return shapely.make_valid(g), viv, np.array(t['comuna'])

def osm():
    t = pq.read_table(W / 'datos/osm.parquet').to_pydict()
    return shapely.from_wkb(t['wkb']), np.array(t['clase']), np.array(t['nombre'])

def vias():
    import duckdb
    f = (INV / 'calles/osm/vias.parquet').as_posix()
    r = duckdb.connect().execute(f"select tags['highway'], g from '{f}' where tags['highway'] is not null and g[1][1] between -70.81 and -70.0 and g[1][2] between -34.0 and -33.04").fetchall()
    return shapely.linestrings(XZ(np.concatenate([np.array(g) for _, g in r])), indices=np.repeat(np.arange(len(r)), [len(g) for _, g in r])), np.array([h for h, _ in r])

def panos(carpeta, k):
    f = pathlib.Path(carpeta) / f'{k[0]}_{k[1]}.cierros.f64'
    return np.fromfile(f).reshape(-1, 5) if f.exists() else np.zeros((0, 5))

def trocea(g, lado=300.0, tope=60):
    """parte los polígonos grandes en trozos chicos (si no, cada consulta los recorre enteros). Devuelve (trozos, índice de origen)"""
    out, de = [], []
    def parte(p, i, nivel=0):
        if p.is_empty: return
        x0, z0, x1, z1 = p.bounds
        if nivel > 14 or (shapely.get_num_coordinates(p) <= tope and max(x1 - x0, z1 - z0) <= 4 * lado): out.append(p); de.append(i); return
        if x1 - x0 > z1 - z0: m = (x0 + x1) / 2; a, b = (x0, z0, m, z1), (m, z0, x1, z1)
        else: m = (z0 + z1) / 2; a, b = (x0, z0, x1, m), (x0, m, x1, z1)
        for r in (a, b): parte(shapely.clip_by_rect(p, *r), i, nivel + 1)
    for i, p in enumerate(g): parte(p, i)
    return np.array(out, dtype=object), np.array(de, int)
