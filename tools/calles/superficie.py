# Superficie (pavimento o tierra) de cada tramo de calzada según OSM, sin tocar los binarios de líneas.
# Uso: python -I -X utf8 superficie.py <carpeta del juego> <vias.parquet> <comunas.json.gz> <salida superficie.json> <cifras.json>
import sys, gzip, json, math, struct, pathlib, collections
import numpy as np, duckdb

juego = pathlib.Path(sys.argv[1]); D = juego / 'data'
MAN = json.loads((D / 'manifest.json').read_text())
W0, N0, KX, KZ = MAN['core']['west'], MAN['core']['north'], MAN['mPerDegLon'], MAN['mPerDegLat']

P = {'asphalt', 'concrete', 'paved', 'concrete:plates', 'concrete:lanes', 'paving_stones', 'sett', 'cobblestone', 'chipseal',
     'wood', 'metal', 'unhewn_cobblestone', 'cobblestone:flattened', 'metal_grid', 'bricks', 'tiles', 'steel'}
U = {'unpaved', 'ground', 'dirt', 'compacted', 'gravel', 'fine_gravel', 'earth', 'sand', 'grass', 'pebblestone', 'dirt/sand',
     'rock', 'mud', 'woodchips', 'Tierra', 'sin_pavimentar'}
VIAS = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'track', 'road')

def estado(surface, grade):
    if surface in P: return 'P', 'surface'
    if surface in U: return 'U', 'surface'
    if grade == 'grade1': return 'P', 'tracktype'
    if grade in ('grade2', 'grade3', 'grade4', 'grade5'): return 'U', 'tracktype'
    return None, None

# ---------------------------------------------------------------- vías de OSM en una rejilla
con = duckdb.connect(); con.execute('set threads=2'); con.execute("set memory_limit='2GB'")
filas = con.execute(f"""select tags['highway'], tags['surface'], tags['tracktype'], g from '{sys.argv[2]}'
  where tags['highway'] is not null and coalesce(tags['tunnel'],'no')='no'""").fetchall()
C = 32; S, EST, HW = [], [], []
for hw, sup, grade, g in filas:
    if hw.replace('_link', '') not in VIAS: continue
    a = np.array(g); x = (a[:, 0] - W0) * KX; z = (N0 - a[:, 1]) * KZ
    S.append(np.c_[x[:-1], z[:-1], x[1:], z[1:]]); e = estado(sup, grade)
    EST += [{'P': 1, 'U': 2, None: 0}[e[0]] * 1 for _ in range(len(x) - 1)]; HW += [e[1]] * (len(x) - 1)
del filas
S = np.vstack(S); EST = np.array(EST, 'i1'); DE_TRACKTYPE = np.array([h == 'tracktype' for h in HW])
dx, dz = S[:, 2] - S[:, 0], S[:, 3] - S[:, 1]; L = np.hypot(dx, dz); L2 = np.maximum(L * L, 1e-6)
UX, UZ = dx / np.maximum(L, 1e-6), dz / np.maximum(L, 1e-6)
G = collections.defaultdict(list)
for k, (a, b, c, d) in enumerate(zip(((np.minimum(S[:, 0], S[:, 2]) - 5) // C).astype(int).tolist(), ((np.minimum(S[:, 1], S[:, 3]) - 5) // C).astype(int).tolist(),
                                     ((np.maximum(S[:, 0], S[:, 2]) + 5) // C).astype(int).tolist(), ((np.maximum(S[:, 1], S[:, 3]) + 5) // C).astype(int).tolist())):
    for i in range(a, c + 1):
        for j in range(b, d + 1): G[(i, j)].append(k)
G = {k: np.array(v) for k, v in G.items()}
print('segmentos OSM', len(S), flush=True)

# ---------------------------------------------------------------- tramos del juego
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
        for k in range(c['count']):
            w, n = v(), v(); x = y = 0; q = []
            for _ in range(n): x += z(v()); y += z(v()); q.append((x * h['unit'], y * h['unit']))
            yield c['name'], c['count'], k, q

clase, linea, tramo, mx, mz, largo, antes, despues, cuenta = [], [], [], [], [], [], [], [], {}
dire, osm = [], []
sin_par = 0.0; por_tt = 0.0
for f in ('lines', 'streets_ter', 'streets_res'):
    for name, n, k, q in leer(D / f'{f}.bin'):
        if name not in ('pav', 'dirt', 'ter', 'res'): continue
        cuenta[name] = n
        hoy = 2 if name == 'dirt' else 1
        for i, ((x0, z0), (x1, z1)) in enumerate(zip(q, q[1:])):
            l = math.hypot(x1 - x0, z1 - z0)
            if l == 0: continue
            ux, uz = (x1 - x0) / l, (z1 - z0) / l
            m = max(1, math.ceil(l / 12)); votos = [0, 0, 0]; tt = 0
            for s in range(m):
                t = (s + 0.5) / m; x, z = x0 + (x1 - x0) * t, z0 + (z1 - z0) * t
                c = G.get((int(x // C), int(z // C))); e = 0
                if c is not None:
                    a = S[c]
                    u = np.clip(((x - a[:, 0]) * dx[c] + (z - a[:, 1]) * dz[c]) / L2[c], 0, 1)
                    d = np.hypot(x - a[:, 0] - dx[c] * u, z - a[:, 1] - dz[c] * u)
                    d[np.abs(UX[c] * ux + UZ[c] * uz) < 0.85] = 1e9
                    j = int(d.argmin())
                    if d[j] < 4: e = EST[c[j]]; tt += bool(DE_TRACKTYPE[c[j]])
                    else: sin_par += l / m
                else: sin_par += l / m
                votos[e] += 1
            nuevo = 1 if votos[1] > max(votos[0], votos[2]) else 2 if votos[2] > max(votos[0], votos[1]) else 0
            if tt * 2 > m: por_tt += l
            clase.append(name); linea.append(k); tramo.append(i); mx.append((x0 + x1) / 2); mz.append((z0 + z1) / 2)
            largo.append(l); dire.append((ux, uz)); osm.append(nuevo); antes.append(hoy); despues.append(nuevo or hoy)
    print(f, 'leído', flush=True)
clase = np.array(clase); linea = np.array(linea); tramo = np.array(tramo)
mx, mz, largo = np.array(mx), np.array(mz), np.array(largo); antes = np.array(antes); despues = np.array(despues)

# ---------------------------------------------------------------- salida: rachas [línea, desde, hasta) que cambian
sal = {}
for name, n in cuenta.items():
    v = []
    for k, i in zip(linea[(clase == name) & (antes != despues)].tolist(), tramo[(clase == name) & (antes != despues)].tolist()):
        if v and v[-3] == k and v[-1] == i: v[-1] = i + 1
        else: v += [k, i, i + 1]
    if v: sal[name] = {'n': n, 'v': v}
pathlib.Path(sys.argv[4]).write_text(json.dumps(sal, separators=(',', ':')))

# ---------------------------------------------------------------- km por comuna
com = np.full(len(mx), -1, 'i2'); lon = W0 + mx / KX; lat = N0 - mz / KZ
comunas = json.loads(gzip.decompress(pathlib.Path(sys.argv[3]).read_bytes()))
for ci, c in enumerate(comunas):
    E = np.array(c['lados'])
    lo = min(E[:, 0].min(), E[:, 2].min()); hi = max(E[:, 0].max(), E[:, 2].max()); la = min(E[:, 1].min(), E[:, 3].min()); ha = max(E[:, 1].max(), E[:, 3].max())
    idx = np.flatnonzero((com < 0) & (lon >= lo) & (lon <= hi) & (lat >= la) & (lat <= ha))
    if not len(idx): continue
    x, y = lon[idx], lat[idx]; dentro = np.zeros(len(idx), bool)
    for ax, ay, bx, by in E:
        if ay == by: continue
        dentro ^= ((ay > y) != (by > y)) & (x < ax + (bx - ax) * (y - ay) / (by - ay))
    com[idx[dentro]] = ci
def km(m): return round(float(largo[m].sum()) / 1000, 1)
def fila(m): return {'pav_antes': km(m & (antes == 1)), 'tierra_antes': km(m & (antes == 2)), 'pav_despues': km(m & (despues == 1)),
                     'tierra_despues': km(m & (despues == 2)), 'a_pav': km(m & (antes == 2) & (despues == 1)), 'a_tierra': km(m & (antes == 1) & (despues == 2))}
todo = np.ones(len(mx), bool)
cifras = {'total': fila(todo), 'comunas': {c['nombre']: fila(com == i) for i, c in enumerate(comunas) if (com == i).any()},
          'fuera': fila(com < 0), 'clases': {n: fila(clase == n) for n in cuenta}, 'km_sin_via_osm': round(sin_par / 1000, 1),
          'km_por_tracktype': round(por_tt / 1000, 1), 'lineas_tocadas': {n: len(set(v['v'][::3])) for n, v in sal.items()}, 'lineas': cuenta}
pathlib.Path(sys.argv[5]).write_text(json.dumps(cifras, ensure_ascii=False, indent=1))
print(json.dumps({k: v for k, v in cifras.items() if k != 'comunas'}, ensure_ascii=False))
np.savez_compressed(pathlib.Path(sys.argv[5]).with_suffix('.npz'), mx=mx, mz=mz, dire=np.array(dire), largo=largo, osm=np.array(osm), antes=antes, despues=despues, com=com, nombres=np.array([c['nombre'] for c in comunas]))
