"""Tránsito y gente del resto de la región (src/vida_region.js) -> data/vida_region/<i>_<j>.bin e indice.json. Todo de OpenStreetMap (ODbL).

Uso: python -I tools/build_vida_region.py <chile.osm.pbf> <vias.parquet> <data> [salida]
  data: carpeta data/ del juego; se lee vida_vias.json y vida/*.json para no repetir las calles de los sectores que ya existen.
  vias.parquet: vías extraídas de ese mismo PBF (id, tags, g [[lon, lat]], nodes).
Zonas de 4096 m. Cada una (gzip): 'VRG1', tramos (una vez por calle, con sus dos sentidos), contornos de plazas y una grilla de 64 x 64
con el nivel de gente (0 nadie, 1 barrio, 2 paradero o colegio, 3 comercio, 4 metro o feria). Los recorridos se cuentan como en
build_vida.py. Las calles de barrio entran solo si pasa una micro por ellas.
"""
import collections, glob, gzip, json, math, os, sys
import duckdb
pbf, parquet, datos = sys.argv[1:4]
OESTE, NORTE, ESTE, SUR = -70.80, -33.05, -69.60, -34.30          # la zona jugable (tools/config.mjs)
KX, KZ, ZONA, CEL = 92700, 110922, 4096, 64
XZ = lambda lo, la: ((lo + 70.8) * KX, (-33.05 - la) * KZ)
CLASES = dict(motorway=0, trunk=1, primary=2, secondary=3, tertiary=4, residential=5, unclassified=5)
CON = duckdb.connect(config={'threads': 2, 'memory_limit': '1500MB'}); CON.execute('load spatial')
def entero(s):
    try: return int(str(s).split(';')[0])
    except ValueError: return None
def unico(t):
    ow = t.get('oneway'); return -1 if ow == '-1' else 1 if ow in ('yes', '1') or t.get('junction') in ('roundabout', 'circular') or (t.get('highway') == 'motorway' and ow != 'no') else 0

vias = CON.execute(f"""select id, tags, g, nodes from read_parquet('{parquet}')
  where regexp_full_match(tags['highway'], '(motorway|trunk|primary|secondary|tertiary)|residential|unclassified') and coalesce(tags['tunnel'], 'no') = 'no'
  and coalesce(tags['access'], 'yes') not in ('no', 'private') order by id""").fetchall()
de = {v[0]: v for v in vias}
rutas = CON.execute(f"""select coalesce(tags['ref'], tags['name'], id::varchar), refs, ref_roles, ref_types::varchar[] from ST_ReadOSM('{pbf}')
  where kind = 'relation' and tags['type'] = 'route' and tags['route'] in ('bus', 'trolleybus') order by id""").fetchall()
pasa = collections.defaultdict(set)
for ref, refs, roles, tipos in rutas:
    M = [(w, rol or '') for w, rol, tp in zip(refs, roles or [''] * len(refs), tipos) if tp == 'way' and not (rol or '').startswith(('platform', 'stop'))]
    for k, (w, rol) in enumerate(M):
        if w not in de: continue
        n = de[w][3]; s = unico(de[w][1])
        if not s and rol in ('forward', 'backward'): s = 1 if rol == 'forward' else -1
        if not s:
            sig = set(de[M[k + 1][0]][3]) if k + 1 < len(M) and M[k + 1][0] in de else set(); ant = set(de[M[k - 1][0]][3]) if k and M[k - 1][0] in de else set()
            s = (n[-1] in sig) - (n[0] in sig) or (n[0] in ant) - (n[-1] in ant)
        if s: pasa[w, s].add(ref)
def solo_bus(t, s):
    lado = 'forward' if s > 0 else 'backward'; u = unico(t)
    ks = ['lanes:bus:' + lado, 'lanes:psv:' + lado, 'bus:lanes:' + lado, 'psv:lanes:' + lado] + (['lanes:bus', 'lanes:psv', 'bus:lanes', 'psv:lanes', 'busway', 'busway:right', 'busway:both', 'busway:left'] if u == s else ['busway:both', 'busway:right' if s > 0 else 'busway:left'])
    return any('designated' in t[k] if ':lanes' in k else t[k] not in ('0', 'no', 'opposite_lane') for k in ks if k in t)
def recorridos(w, s): return len(pasa[w, s]) or int(solo_bus(de[w][1], s))

# --- paraderos, en una grilla de 64 m
pts = CON.execute(f"""select lon, lat from ST_ReadOSM('{pbf}') where kind = 'node' and lon between {OESTE} and {ESTE} and lat between {SUR} and {NORTE}
  and (tags['highway'] = 'bus_stop' or (tags['public_transport'] = 'platform' and coalesce(tags['bus'], 'no') = 'yes')) order by id""").fetchall()
paraderos = [XZ(*p) for p in pts]; GP = collections.defaultdict(list)
for x, z in paraderos: GP[int(x // CEL), int(z // CEL)].append((x, z))

# --- tramos entre cruces
cand = []
for i, t, g, nodos in vias:
    h = t['highway']; sent = unico(t)
    P = [XZ(*p) for p in g]
    if h in ('residential', 'unclassified') and not any(recorridos(i, s) for s in ((sent,) if sent else (1, -1))): continue
    n = entero(t.get('lanes')) or (2 if sent and h != 'residential' else 1 if sent else 2)
    n = min(n, 6)
    if sent: fw, bw = n, 0
    else: bw = entero(t.get('lanes:backward')) or (n - entero(t['lanes:forward']) if entero(t.get('lanes:forward')) else n // 2); bw = min(max(1, bw), max(1, n - 1)); n = max(2, n); fw = n - bw
    if sent == -1: P, nodos = P[::-1], nodos[::-1]
    rf = recorridos(i, sent or 1); rb = 0 if sent else recorridos(i, -1)
    cand.append((CLASES[h], fw, bw, P, nodos, rf, rb, t.get('name')))
uso = collections.Counter(n for c in cand for n in c[4])
for c in cand: uso[c[4][0]] += 1; uso[c[4][-1]] += 1

# tramos de los sectores que ya existen, por segmento (dm): no se repiten
DM = lambda p: (round(p[0] * 10), round(p[1] * 10))
hechos = set()
for ruta in [os.path.join(datos, 'vida_vias.json')] + sorted(glob.glob(os.path.join(datos, 'vida', '*.json'))):
    for t in json.load(open(ruta)).get('tramos', []):
        D = t[6]; a = (D[0], D[1])
        for k in range(2, len(D), 2):
            b = (a[0] + D[k], a[1] + D[k + 1]); hechos.add((a, b)); hechos.add((b, a)); a = b

T = []   # [clase, fw, bw, puntos dm, rf, rb, nombre]
for cl, fw, bw, P, nodos, rf, rb, nom in cand:
    a = 0
    for k in range(1, len(P)):
        if uso[nodos[k]] < 2 and k < len(P) - 1: continue
        Q = [DM(p) for p in P[a:k + 1]]; a = k
        Q = [p for j, p in enumerate(Q) if not j or p != Q[j - 1]]
        if len(Q) < 2: continue
        # trozos que no estén ya en un sector
        trozos, cur = [], [Q[0]]
        for u, v in zip(Q, Q[1:]):
            if (u, v) in hechos:
                if len(cur) > 1: trozos.append(cur)
                cur = [v]
            else: cur.append(v)
        if len(cur) > 1: trozos.append(cur)
        for q in trozos:
            # de a lo más unos 150 m: armar las pistas de un tramo cabe en un cuadro
            cur = [q[0]]; largo = 0
            for u, v in zip(q, q[1:]):
                L = math.dist(u, v) / 10; m = max(1, math.ceil(L / 150))
                for j in range(1, m + 1):
                    w = v if j == m else (round(u[0] + (v[0] - u[0]) * j / m), round(u[1] + (v[1] - u[1]) * j / m))
                    if largo + L / m > 150 and len(cur) > 1: T.append([cl, fw, bw, cur, rf, rb, nom]); cur = [cur[-1]]; largo = 0
                    largo += math.dist(cur[-1], w) / 10; cur.append(w)
            if len(cur) > 1: T.append([cl, fw, bw, cur, rf, rb, nom])

# --- recorridos deducidos de paraderos (a las relaciones de OSM les faltan), igual que build_vida.py, sobre tramos dirigidos
def paradas(Q):
    s0 = 0; par = []
    for u, v in zip(Q, Q[1:]):
        ax, az, bx, bz = u[0] / 10, u[1] / 10, v[0] / 10, v[1] / 10; L = math.hypot(bx - ax, bz - az) or 1e-9; ux, uz = (bx - ax) / L, (bz - az) / L
        cel = {(int((ax + (bx - ax) * f) // CEL) + i, int((az + (bz - az) * f) // CEL) + j) for f in [k / max(1, int(L / 40)) for k in range(int(L / 40) + 1)] + [1] for i in (-1, 0, 1) for j in (-1, 0, 1)}
        for c in cel:
            for x, z in GP.get(c, ()):
                s, d = (x - ax) * ux + (z - az) * uz, (z - az) * ux - (x - ax) * uz
                if 0 <= s < L and 0 < d < 16: par.append(round(s0 + s))
        s0 += L
    return sorted(set(par)), s0
D = []  # dirigidos: [a, b, r, par, nombre, largo, (tramo, sentido)]
for k, (cl, fw, bw, Q, rf, rb, nom) in enumerate(T):
    for pistas, s, r in ((fw, 1, rf), (bw, -1, rb)):
        if not pistas: continue
        q = Q if s > 0 else Q[::-1]; par, L = paradas(q)
        D.append([q[0], q[-1], r, par, nom, L, (k, s), q])
sale = collections.defaultdict(list)
for k, t in enumerate(D): sale[t[0]].append(k)
semilla = {k for k, t in enumerate(D) if t[3] and not t[2] and t[4]}; nuevos = set(semilla)
for k0 in [k for k, t in enumerate(D) if t[2]] + sorted(semilla):
    k, m, camino, vistos = k0, 0, [], {k0}
    while m < 700:
        sig = [o for o in sale[D[k][1]] if D[o][1] != D[k][0]]
        op = [o for o in sig if D[o][4] == D[k0][4] and D[o][4] and o not in vistos]
        if not op or (k0 not in semilla and any(D[o][2] for o in sig)): break
        k = max(op, key=lambda o: (D[o][2], bool(D[o][3]), D[o][5])); vistos.add(k)
        if D[k][2] or k in semilla: nuevos.update(camino); break
        camino.append(k); m += D[k][5]
for k in nuevos: D[k][2] = D[k][2] or 1
PAR = {}
for t in D:
    k, s = t[6]; T[k][4 if s > 0 else 5] = min(t[2], 63); PAR[k, s] = t[3] if t[2] else []

# --- plazas y parques (contornos cerrados, hasta 20 ha)
W = CON.execute(f"""select refs from ST_ReadOSM('{pbf}') where kind = 'way' and (tags['leisure'] in ('park', 'garden') or tags['place'] = 'square'
    or (tags['highway'] = 'pedestrian' and tags['area'] = 'yes')) and coalesce(tags['access'], 'yes') not in ('no', 'private') order by id""").fetchall()
pide = {i for (r,) in W for i in r}
# puntos de interés para la gente: (lon, lat, peso)
TIPO = """case when tags['amenity'] = 'marketplace' then 15 when tags['railway'] in ('station', 'subway_entrance') or tags['station'] = 'subway' then 10
    when tags['amenity'] in ('university', 'college', 'hospital') then 4 when tags['amenity'] = 'school' then 3
    when tags['highway'] = 'bus_stop' then 2 when tags['shop'] is not null then 1
    when tags['amenity'] in ('restaurant', 'fast_food', 'cafe', 'bank', 'pharmacy', 'clinic') then 1 else 0 end"""
dentro = f"lon between {OESTE} and {ESTE} and lat between {SUR} and {NORTE}"
POI = CON.execute(f"select lon, lat, {TIPO} w from ST_ReadOSM('{pbf}') where kind = 'node' and {dentro} and tags is not null and {TIPO} > 0").fetchall()
WP = CON.execute(f"select refs[1], {TIPO} w from ST_ReadOSM('{pbf}') where kind = 'way' and tags is not null and {TIPO} > 0").fetchall()
pide |= {i for i, _ in WP}
import numpy as np
import cv2
ids = np.fromiter(pide, dtype=np.int64)
CON.execute('create temp table pide as select unnest(?) id', [ids.tolist()])
nodos = {i: (lo, la) for i, lo, la in CON.execute(f"select n.id, n.lon, n.lat from ST_ReadOSM('{pbf}') n semi join pide p on n.id = p.id where n.kind = 'node' and {dentro}").fetchall()}
POI += [(*nodos[i], w) for i, w in WP if i in nodos]

plazas = collections.defaultdict(list)
for (refs,) in W:
    if len(refs) < 4 or refs[0] != refs[-1] or not all(i in nodos for i in refs): continue
    P = [XZ(*nodos[i]) for i in refs[:-1]]
    area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(P, P[1:] + P[:1]))) / 2
    if area > 200000: continue
    cx, cz = sum(p[0] for p in P) / len(P), sum(p[1] for p in P) / len(P)
    plazas[int(cx // ZONA), int(cz // ZONA)].append([(round(x), round(z)) for x, z in P])

# --- nivel de gente en celdas de 64 m
NX, NZ = int((ESTE - OESTE) * KX // CEL) + 2, int((NORTE - SUR) * KZ // CEL) + 2
calle = np.zeros((NZ, NX), np.float32); peso = np.zeros((NZ, NX), np.float32)
for h, g in CON.execute(f"""select tags['highway'], g from read_parquet('{parquet}') where tags['highway'] in ('residential', 'living_street', 'tertiary', 'secondary', 'primary', 'pedestrian')""").fetchall():
    P = [XZ(*p) for p in g]
    for (ax, az), (bx, bz) in zip(P, P[1:]):
        L = math.hypot(bx - ax, bz - az); m = max(1, int(L / 16))
        for j in range(m):
            i, k = int((ax + (bx - ax) * (j + .5) / m) // CEL), int((az + (bz - az) * (j + .5) / m) // CEL)
            if 0 <= i < NX and 0 <= k < NZ: calle[k, i] += L / m
for lo, la, w in POI:
    x, z = XZ(lo, la); i, k = int(x // CEL), int(z // CEL)
    if 0 <= i < NX and 0 <= k < NZ: peso[k, i] += w
urb = cv2.boxFilter(calle, -1, (5, 5), normalize=False, borderType=cv2.BORDER_CONSTANT) >= 1400   # m de calle en 320 x 320 m
pun = cv2.boxFilter(peso, -1, (3, 3), normalize=False, borderType=cv2.BORDER_CONSTANT)
nivel = np.where(urb, 1 + (pun >= 2.5).astype(np.uint8) + (pun >= 8) + (pun >= 22), 0).astype(np.uint8)

# --- salida
def var(b, v):
    while v > 127: b.append(v & 127 | 128); v >>= 7
    b.append(v)
zz = lambda v: (v << 1) ^ (v >> 63)
por = collections.defaultdict(list)
for k, t in enumerate(T):
    Q = t[3]; m = Q[len(Q) // 2]
    por[int(m[0] // (ZONA * 10)), int(m[1] // (ZONA * 10))].append(k)
claves = set(por) | set(plazas)
for k, i in zip(*np.nonzero(nivel)): claves.add((int(i) * CEL // ZONA, int(k) * CEL // ZONA))
salida = sys.argv[4] if len(sys.argv) > 4 else os.path.join(datos, 'vida_region'); os.makedirs(salida, exist_ok=True)
for f in glob.glob(os.path.join(salida, '*.bin')): os.remove(f)
pesos = {}; st = collections.Counter()
for c in sorted(claves):
    if c[0] < 0 or c[1] < 0: continue
    b = bytearray(b'VRG1'); ox, oz = c[0] * ZONA * 10, c[1] * ZONA * 10
    var(b, len(por.get(c, ()))); px, pz = ox, oz
    for k in por.get(c, ()):
        cl, fw, bw, Q, rf, rb, _ = T[k]
        b.append(cl | (8 if bw else 0)); b.append(min(fw, 15) | min(bw, 15) << 4)
        var(b, rf)
        if bw: var(b, rb)
        var(b, len(Q)); x, z = px, pz
        for j, (u, v) in enumerate(Q):
            var(b, zz(u - x)); var(b, zz(v - z)); x, z = u, v
        px, pz = Q[0]
        for s in (1, -1) if bw else (1,):
            par = PAR.get((k, s), []) if (fw if s > 0 else bw) else []
            var(b, len(par)); a = 0
            for p in par: var(b, p - a); a = p
        st['tramos'] += 1; L = sum(math.dist(u, v) for u, v in zip(Q, Q[1:])) / 10000; st['km'] += L; st['km_micro'] += L if rf or rb else 0
    var(b, len(plazas.get(c, ())));
    for P in plazas.get(c, ()):
        var(b, len(P)); x, z = c[0] * ZONA, c[1] * ZONA
        for u, v in P: var(b, zz(u - x)); var(b, zz(v - z)); x, z = u, v
    g = np.zeros((64, 64), np.uint8); i0, k0 = c[0] * 64, c[1] * 64
    s = nivel[k0:k0 + 64, i0:i0 + 64]; g[:s.shape[0], :s.shape[1]] = s
    b += g.tobytes()
    z = gzip.compress(bytes(b), 9, mtime=0)
    open(os.path.join(salida, f'{c[0]}_{c[1]}.bin'), 'wb').write(z); pesos[f'{c[0]}_{c[1]}'] = len(z)
json.dump(dict(formato=1, fuentes='OpenStreetMap (ODbL)', zonas=sorted(pesos)), open(os.path.join(salida, 'indice.json'), 'w'), separators=(',', ':'))
print({k: round(v) for k, v in st.items()}, 'zonas', len(pesos), 'KB total', round(sum(pesos.values()) / 1000), 'max', round(max(pesos.values()) / 1000),
      'niveles', np.bincount(nivel.ravel()).tolist(), 'plazas', sum(map(len, plazas.values())))
