# Pone en las calles del juego el ancho nuevo de generar.py sin tocar la geometría ni el orden de las líneas, porque aguas, pistas,
# superficie y rasante van por índice de línea. Solo cambia calles de barrio y colectoras sin `width` y de hasta dos pistas.
# Uso: python -I -B ancho_foto.py <repo> <vias.parquet> <carpeta salida/data de generar.py> <carpeta donde escribir>
import sys, gzip, json, struct, pathlib, collections, numpy as np, shapely, duckdb
repo, vias, nuevo, sal = pathlib.Path(sys.argv[1]), sys.argv[2], pathlib.Path(sys.argv[3]), pathlib.Path(sys.argv[4]); sal.mkdir(parents=True, exist_ok=True)
M = json.loads((repo / 'data/manifest.json').read_text(encoding='utf8')); KX, KZ, CW, CN = M['mPerDegLon'], M['mPerDegLat'], M['core']['west'], M['core']['north']

def leer(raw):
    b = gzip.decompress(raw); hl = struct.unpack_from('<I', b)[0]; h = json.loads(b[4:4 + hl]); o = 4 + hl; C = []
    def u():
        nonlocal o
        v = s = 0
        while True:
            c = b[o]; o += 1; v |= (c & 127) << s; s += 7
            if c < 128: return v
    for c in h['classes']:
        L = []
        for _ in range(c['count']):
            i = o; w = u(); j = o; n = u(); p = np.empty((n, 2), np.int64); x = z = 0
            for k in range(n):
                a, e = u(), u(); x += -((a + 1) >> 1) if a & 1 else a >> 1; z += -((e + 1) >> 1) if e & 1 else e >> 1; p[k] = x, z
            L.append([w, p * h['unit'], b[j:o]])            # los bytes de la geometría se copian tal cual
        C.append((c['name'], L))
    assert o == len(b); return b[:4 + hl], C

def varint(v):
    r = bytearray()
    while v > 127: r.append((v & 127) | 128); v >>= 7
    r.append(v); return bytes(r)

def tramos(C, ok):
    S, W = [], []
    for n, L in C:
        if n in ok:
            for w, p, _ in L: S.append(np.c_[p[:-1], p[1:]]); W += [w] * (len(p) - 1)
    return S, W

ARCH, CLASES = ('lines', 'streets_ter', 'streets_res'), {'pav', 'dirt', 'ter', 'res'}
hoy = {f: leer((repo / f'data/{f}.bin').read_bytes()) for f in ARCH}
S, W = [], []
for f in ARCH: s, w = tramos(leer((nuevo / f'{f}.bin').read_bytes())[1], CLASES); S += s; W += w
S = np.vstack(S); W = np.array(W); r = S[:, 2:] - S[:, :2]; r = r / np.maximum(np.hypot(*r.T), 1e-9)[:, None]; T = shapely.STRtree(shapely.linestrings(S.reshape(-1, 2, 2)))
V = duckdb.execute(f"select tags['highway'], tags['width'], try_cast(tags['lanes'] as int), g from read_parquet('{vias}') where tags['highway'] is not null and coalesce(tags['tunnel'],'no')='no'").fetchall()
O, K = [], []
for i, v in enumerate(V): g = np.array(v[3], float); g = np.c_[(g[:, 0] - CW) * KX, (CN - g[:, 1]) * KZ]; O.append(np.c_[g[:-1], g[1:]]); K += [i] * (len(g) - 1)
O = np.vstack(O); K = np.array(K); ro = O[:, 2:] - O[:, :2]; ro = ro / np.maximum(np.hypot(*ro.T), 1e-9)[:, None]; TO = shapely.STRtree(shapely.linestrings(O.reshape(-1, 2, 2)))
cambia = np.array([v[0] in ('residential', 'tertiary') and not v[1] and (v[2] or 2) <= 2 for v in V])

# puntos cada 8 m de cada línea de hoy
P, U, D = [], [], []; ref = []
for f in ARCH:
    for ci, (n, L) in enumerate(hoy[f][1]):
        if n not in CLASES: continue
        for li, (w, p, _) in enumerate(L):
            d = np.diff(p, axis=0); l = np.hypot(*d.T); e = np.r_[0, np.cumsum(l)]
            if e[-1] <= 0: continue
            s = (np.arange(max(1, round(e[-1] / 8))) + .5) * e[-1] / max(1, round(e[-1] / 8)); k = np.clip(np.searchsorted(e, s, 'right') - 1, 0, len(l) - 1); t = (s - e[k]) / np.maximum(l[k], 1e-9)
            P.append(p[k] + d[k] * t[:, None]); U.append(d[k] / np.maximum(l[k], 1e-9)[:, None]); D += [len(ref)] * len(s); ref.append((f, ci, li, w, e[-1]))
P, U, D = np.vstack(P), np.vstack(U), np.array(D); pt = shapely.points(P)
def cercano(T, R, dist):
    q, j = T.query(pt, predicate='dwithin', distance=dist); ok = np.abs((U[q] * R[j]).sum(1)) > .9; q, j = q[ok], j[ok]
    d = shapely.distance(pt[q], T.geometries[j]); o = np.lexsort((d, q)); q, j = q[o], j[o]; k = np.r_[True, q[1:] != q[:-1]]; r = np.full(len(pt), -1); r[q[k]] = j[k]; return r
a, b = cercano(T, r, 1.0), cercano(TO, ro, 4.0)
va = (a >= 0) & (b >= 0); va[va] = cambia[K[b[va]]]
corte = np.flatnonzero(np.r_[True, D[1:] != D[:-1], True]); km = collections.Counter(); n = 0
for i, j in zip(corte[:-1], corte[1:]):
    m = va[i:j]
    if m.mean() < .6: continue
    f, ci, li, w, largo = ref[D[i]]; x = W[a[i:j][m]]; v = int(np.percentile(x, 10, method='lower'))   # donde el ancho nuevo varía dentro de la línea, manda lo angosto
    v = max(v, min(w, 60))                              # lo que hoy ya es angosto no se angosta más por un tope vecino
    if v == w: continue
    hoy[f][1][ci][1][li][0] = v; km[w / 10, v / 10] += largo / 1000; n += 1
for f in ARCH:
    cab, C = hoy[f]; d = gzip.compress(cab + b''.join(varint(int(w)) + g for _, L in C for w, _, g in L), 9, mtime=0); (sal / f'{f}.bin').write_bytes(d)
    print(f, 'antes', (repo / f'data/{f}.bin').stat().st_size, 'ahora', len(d), 'bytes')
print('líneas cambiadas', n, 'km', round(sum(km.values())))
for (x, y), l in km.most_common(14): print(f'  {x:4.1f} -> {y:4.1f} m: {l:6.0f} km')
