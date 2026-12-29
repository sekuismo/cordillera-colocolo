# data/rejas/<zona>.bin: rejas, muros y cercos que OpenStreetMap tiene como líneas (barrier=fence, wall, hedge, retaining_wall, city_wall).
# Desde la raíz del juego:  python -B tools/cierres/rejas.py <chile.osm.pbf> <volcado> [salida=data/rejas]
# <volcado>: carpeta de `node tools/huella/dorada.mjs . h.json --datos <volcado>` SIN data/rejas: casas y cierros donde el juego los pone.
# Rehacer si cambian las casas, las calles, las veredas, entradas.bin o portones.bin.
# Cada archivo es gzip de tramos de 10 bytes, como data/cierres_cuadra (cierros.js, frente). El lugar es dato de OSM; el dibujo casi
# siempre es supuesto (OSM rara vez dice tipo o altura).
import sys, json, gzip, struct, math, zlib, pathlib, collections, numpy as np, shapely, duckdb, cv2
from shapely import STRtree, LineString, Point
from shapely.ops import substring
sys.dont_write_bytecode = True; sys.path.insert(0, 'tools/cierres'); import comun as c

PBF, VOL = sys.argv[1], pathlib.Path(sys.argv[2]); SAL = pathlib.Path(sys.argv[3] if len(sys.argv) > 3 else 'data/rejas')
S, FIJO, VU = 4096, 32 * math.pi, 2 * math.pi
MODULO = 2.6
ZONAS = set(c.zonas()); CON = collections.Counter(); KM = collections.Counter()

# ---------- líneas y sus nodos ----------
con = duckdb.connect(); con.execute("install spatial; load spatial; set threads=4; set memory_limit='4GB'")
con.execute("create table w as select id, tags, refs from ST_ReadOSM(?) where kind='way' and tags['barrier'] in ('fence','wall','hedge','retaining_wall','city_wall')", [PBF])
con.execute("create table u as select id way, unnest(refs) n, unnest(range(len(refs))) k from w")
con.execute("create table nd as select id, lon, lat, coalesce(tags['barrier'],'') nb, coalesce(tags['entrance'],'') ne from ST_ReadOSM(?) where kind='node' and id in (select n from u)", [PBF])
W = {r[0]: r[1:] for r in con.execute("""select id, tags['barrier'], coalesce(tags['fence_type'],''), coalesce(tags['material'],''), coalesce(tags['height'],''), coalesce(tags['wall'],''),
  coalesce(tags['layer'],'0'), coalesce(tags['bridge'],'no'), coalesce(tags['tunnel'],'no'), coalesce(tags['building'],'no'), coalesce(tags['colour'],'') from w""").fetchall()}
N = collections.defaultdict(list)
for way, lon, lat, nb, ne in con.execute("select u.way, nd.lon, nd.lat, nd.nb, nd.ne from u join nd on nd.id=u.n order by u.way, u.k").fetchall(): N[way].append((lon, lat, nb, ne))
PASO = {'gate': 3.5, 'swing_gate': 3.5, 'sliding_gate': 3.5, 'lift_gate': 4.0, 'entrance': 2.0, 'yes': 2.0, 'wicket_gate': 1.2, 'kissing_gate': 1.2, 'hampshire_gate': 3.0}
L = []  # (id, puntos, etiquetas, portones [(x, z, ancho, es_porton)])
for wid in sorted(W):
    t = W[wid]; q = N.get(wid, [])
    if len(q) < 2 or not (-71.75 < q[0][0] < -69.75 and -34.35 < q[0][1] < -32.9): continue
    P = c.XZ([p[:2] for p in q]); KM['osm'] += LineString(P).length
    if t[6] in ('yes', 'viaduct') or t[7] == 'yes' or t[5] not in ('', '0') or t[8] != 'no': CON['puente, túnel, nivel o edificio'] += 1; KM['puente_tunel'] += LineString(P).length; continue
    G = []
    for (lon, lat, nb, ne), p in zip(q, P):
        a = PASO.get(nb) or (2.0 if ne else None)
        if a: G.append((p[0], p[1], a, nb in ('gate', 'swing_gate', 'sliding_gate') and not ne))
    L.append((wid, P, t, G))
CON['lineas'] = len(L); CON['portones_en_linea'] = sum(len(l[3]) for l in L)

# ---------- obstáculos ----------
class Obst:  # geometrías con índice; .cerca(g) devuelve las que la tocan
    def __init__(s, g): s.g = np.array(g, object); s.t = STRtree(s.g)
    def cerca(s, g): return s.g[s.t.query(g, predicate='intersects')]
def bandas(seg, medio):  # un rectángulo redondeado por tramo
    return shapely.buffer(shapely.linestrings(seg.reshape(-1, 2, 2)), medio, quad_segs=2)
C = c.calles(); CALLES = Obst(bandas(C[:, :4], C[:, 4] + 0.3))
def lineas_bin(f, clases):  # tramos de las clases pedidas que calles() no trae (huellas de tierra y senderos)
    b = gzip.decompress((c.D / f'{f}.bin').read_bytes()); hl = struct.unpack_from('<I', b)[0]; h = json.loads(b[4:4 + hl]); p = 4 + hl; out = []
    def v():
        nonlocal p
        r = s = 0
        while True:
            q = b[p]; p += 1; r |= (q & 127) << s; s += 7
            if q < 128: return r
    z = lambda n: -(n + 1) // 2 if n % 2 else n // 2
    for k in h['classes']:
        for _ in range(k['count']):
            w, n = v(), v(); x = y = 0; q = []
            for _ in range(n): x += z(v()); y += z(v()); q.append((x * h['unit'], y * h['unit']))
            if k['name'] in clases:
                for a, e in zip(q, q[1:]): out.append((*a, *e, w / 20))
    return np.array(out)
H = lineas_bin('lines', ('dirt', 'path'))
def interiores():
    b = gzip.decompress((c.D / 'interiores.bin').read_bytes()); o = 8; X = Y = 0; out = []
    def u():
        nonlocal o
        r = s = 0
        while True:
            q = b[o]; o += 1; r |= (q & 127) << s; s += 7
            if q < 128: return r
    z = lambda v: (v >> 1) ^ -(v & 1)
    for _ in range(struct.unpack_from('<I', b, 4)[0]):
        k, w, n = u(), u() / 10, u(); p = []
        for _ in range(n): X += z(u()); Y += z(u()); p.append((X * .2, Y * .2))
        out += [(*a, *e, w, k) for a, e in zip(p, p[1:]) if a != e]
    return np.array(out)
I = interiores(); auto = I[:, 5] < 3
AUTO = Obst(bandas(I[auto, :4], np.minimum(I[auto, 4] / 2, 3) + 0.1))
PIE = Obst(np.concatenate([bandas(I[~auto, :4], np.clip(I[~auto, 4] / 2, 0.7, 1.0)), bandas(H[:, :4], np.maximum(H[:, 4], 0.7))]))
def rect(x, z, dx, dz, largo, ancho):  # centro, dirección, medio largo a lo largo y medio ancho de costado
    u = np.array([dx, dz]) * largo; v = np.array([-dz, dx]) * ancho; o = np.array([x, z])
    return shapely.Polygon([o - u - v, o + u - v, o + u + v, o - u + v])
def pasadas():
    b = gzip.decompress((c.D / 'entradas.bin').read_bytes()); v = memoryview(b); n = struct.unpack_from('<I', b, 4)[0]; p = 8 + n * 8; out = []
    for k in range(n):
        i, j, np_, nb = struct.unpack_from('<4H', b, 8 + k * 8)
        for m, marcas in ((np_, 7), (nb, 6)):
            if marcas == 7 and m:
                x = np.cumsum(np.frombuffer(b, '<u2', m, p).astype(np.int64)) % 65536; z = np.cumsum(np.frombuffer(b, '<u2', m, p + 2 * m).astype(np.int64)) % 65536
                a = np.frombuffer(b, np.uint8, m, p + 4 * m) / 256 * VU; hw = np.frombuffer(b, np.uint8, m, p + 5 * m) / 10
                out += [rect(i * S + x[e] / 8 - 64, j * S + z[e] / 8 - 64, math.cos(a[e]), math.sin(a[e]), 3, hw[e]) for e in range(m)]
            p += m * marcas
    return out
def portones():
    b = gzip.decompress((c.D / 'portones.bin').read_bytes()); n = struct.unpack_from('<I', b, 4)[0]; p = 8 + n * 6; out = []
    for k in range(n):
        i, j, m = struct.unpack_from('<3H', b, 8 + k * 6)
        for e in range(m):
            x, z, a, hw, l, d, _ = struct.unpack_from('<3H4B', b, p); p += 10; x = i * S + x / 16; z = j * S + z / 16; a = a / 65536 * VU; hw /= 20
            ix, iz = math.cos(a), math.sin(a); out.append(rect(x, z, ix, iz, 3, hw + 0.1))
            out.append(rect(x + (-iz) * (d - l) / 20, z + ix * (d - l) / 20, ix, iz, 1.2, hw + (l + d) / 20))  # los paños de los costados
    return out
PASADAS = Obst(pasadas()); PORTONES = Obst(portones())

# ---------- casas donde el juego las pone ----------
def casas_zona(z):
    b, _ = c.zona(z); f = VOL / f'{z[0]}_{z[1]}.casas.f64'; a = np.fromfile(f).reshape(-1, 5) if f.exists() else np.zeros((0, 5)); a = a[a[:, 3] < 0]
    if len(a):  # las huellas sin casa cerca son edificios de conjuntos: siguen en su lugar original
        b = b[STRtree(shapely.points(a[:, :2])).query_nearest(shapely.points(b[:, :2]), return_distance=True, all_matches=False)[1] > 9] if len(b) else b
        b = np.vstack([b, np.c_[a[:, :2], np.floor(-a[:, 3] / 1000) / 10, (-a[:, 3] % 1000) / 10, -a[:, 2]]])
    return b
SKY = c.skyline()
celdas_linea = set()
for _, P, _, _ in L:
    q = shapely.get_coordinates(shapely.segmentize(LineString(P), 30))
    for x, z in (q // 64).astype(int):
        for a in (-1, 0, 1):
            for b in (-1, 0, 1): celdas_linea.add((x + a) * 100000 + z + b)
celdas_linea = np.array(sorted(celdas_linea))
zonas_linea = {(int(k // 100000) * 64 // S, int(k % 100000) * 64 // S) for k in celdas_linea}
B = [SKY]
for z in sorted(ZONAS & zonas_linea):
    b = casas_zona(z)
    if len(b): B.append(b[np.isin((b[:, 0] // 64).astype(np.int64) * 100000 + (b[:, 1] // 64).astype(np.int64), celdas_linea)])
B = np.vstack(B); CASAS = Obst(shapely.buffer(c.rects(B), 0.15, join_style='mitre')); TC = STRtree(shapely.points(B[:, :2])); CON['casas_cerca'] = len(B)

# ---------- veredas: igual que Veredas.mover para los cierros (al fondo de la vereda) ----------
VER = {}
def veredas(z):
    if z not in VER:
        f = c.D / 'veredas' / f'{z[0]}_{z[1]}.bin'; A = []
        if f.exists():
            b = gzip.decompress(f.read_bytes()); p = 4
            for _ in range(struct.unpack_from('<I', b)[0]):
                n = struct.unpack_from('<H', b, p)[0]; p += 2; e = []
                for _ in range(n): x, y, a, r, s, t, m = struct.unpack_from('<IIHBBBB', b, p); p += 14; a = a / 65536 * VU; e.append((x / 100, y / 100, math.cos(a), math.sin(a), (r + s + t) / 10))
                A += [(*a, *d) for a, d in zip(e, e[1:])]
        A = np.array(A).reshape(-1, 10); VER[z] = (A, STRtree(shapely.linestrings(np.stack([A[:, :2], A[:, 5:7]], 1)))) if len(A) else None
    return VER[z]
def vereda(P):  # por punto: (cuánto moverlo dx, dz; normal nx, nz); sin vereda, ceros
    out = np.zeros((len(P), 4))
    if not len(P): return out
    Z = np.unique(np.floor(P / S).astype(int), axis=0); visto = np.zeros(len(P), bool)
    for zz in sorted({(int(x) + a, int(y) + b) for x, y in Z for a in (-1, 0, 1) for b in (-1, 0, 1)}):
        idx = np.nonzero(~visto & (P[:, 0] > zz[0] * S - 12) & (P[:, 0] < (zz[0] + 1) * S + 12) & (P[:, 1] > zz[1] * S - 12) & (P[:, 1] < (zz[1] + 1) * S + 12))[0]
        if not len(idx): continue
        V = veredas(zz)
        if not V: continue
        A, T = V; i, k = T.query(shapely.points(P[idx]), predicate='dwithin', distance=12)
        if not len(i): continue
        a = A[k, :5]; b = A[k, 5:]; p = P[idx[i]]; e = b[:, :2] - a[:, :2]; t = ((p - a[:, :2]) * e).sum(1) / np.maximum((e * e).sum(1), 1e-6)
        n = a[:, 2:4] + (b[:, 2:4] - a[:, 2:4]) * t[:, None]; s = ((p - a[:, :2] - e * t[:, None]) * n).sum(1); tot = a[:, 4] + (b[:, 4] - a[:, 4]) * t
        ok = (t >= -.02) & (t <= 1.02) & (s >= 0) & (s <= tot)
        j, primero = np.unique(i[ok], return_index=True); r = np.nonzero(ok)[0][primero]
        d = tot[r] + 0.15 - s[r]; out[idx[j]] = np.c_[n[r] * d[:, None], n[r]]; visto[idx[j]] = True
    return out

# ---------- recintos de OSM (para el dibujo) y manzanas del Censo (ciudad o campo) ----------
MZ = c.manzanas()[0]; mzT = c.trocea(MZ)[0]; TM = STRtree(mzT)
try: OG_, OC_, _ = c.osm(); OT, de = c.trocea(OG_); OC = OC_[de]; TO = STRtree(OT)
except Exception as e: print('sin datos/osm.parquet: parques sin color propio', e); TO = None
# Qué se ve en 87 líneas claras de fotos (49 muros y 38 rejas o cercos), por lo que tienen al lado. Cuántas de cada una:
# BL blanco o crema, PG panel gris, PT pintado, LV ladrillo, PI piedra, RN/RV/RB reja negra/verde/blanca, MR muro bajo con reja,
# TB tablas, SE seto, MA malla de alambre, PL placa opaca. Alambre de púas y concertina (6 de cada 100) no hay cómo dibujarlos.
CUENTA = {('wall', 'avenida'): dict(PT=7, RN=4, BL=2, SE=2, PG=1, LV=1, MR=1), ('wall', 'industrial'): dict(PG=3, RN=2, PT=1, LV=1),
          ('wall', 'resto'): dict(BL=10, RN=6, RV=2, TB=2, PG=1, PT=1, PI=1, RB=1),
          ('fence', 'avenida'): dict(RN=10, MA=4, RV=3, RB=3, PG=2, PL=1), ('fence', 'industrial'): dict(MA=4, RN=1, PL=1),
          ('fence', 'resto'): dict(RN=3, MA=2, RV=1, RB=1, PL=1, PG=1)}
G_, H_ = c.vias(); TV = STRtree(G_[np.isin(H_, ['motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary', 'secondary_link'])])
TI = STRtree(c.trocea(OG_[OC_ == 'industria'])[0]) if TO is not None else None
MURO = {'BL': (0.0, 0.3), 'PG': (0.3, 0.55), 'LV': (0.75, 0.9)}  # tono del muro en props.js (fract(v * 7.31))
FIERRO = {'RN': (0.0, 0.70), 'RV': (0.84, 0.91), 'RB': (0.91, 0.95)}  # tono de los barrotes
def vale(cat, q):  # ¿sirve este byte de semilla para este aspecto?
    v = q / 256 * 0.998; tono = (v * 7.31) % 1
    if cat != 'SE' and (v * 173.3) % 1 < 0.08: return False  # sin enredadera: casi no se ve en fotos
    if cat in MURO: return MURO[cat][0] <= tono < MURO[cat][1]
    if cat == 'PT': return 0.55 <= tono < 0.75 or tono >= 0.9  # no hay muro de color dibujado: crema oscuro o café gris
    if cat == 'PI': return v > 0.5   # pirca alta
    if cat == 'BAJO_M': return v <= 0.5  # pirca baja: el único muro bajo que hay
    if cat in ('TB', 'SE', 'BAJO_F'): return True
    tapada = (v * 500) % 1 >= 0.5
    if cat == 'MR': return not tapada and tono < 0.3
    if (v * 5.3) % 1 >= 0.62: return False  # pilares de fierro
    if cat == 'PL': return tapada and (v * 53.7) % 1 < 0.55 and tono < 0.84  # plancha detrás de los barrotes
    if cat == 'MA': return not tapada and 0.70 <= tono < 0.84  # en la ciudad: barrotes grises (no hay malla alta)
    return not tapada and FIERRO[cat][0] <= tono < FIERRO[cat][1]
TIPO = dict(BL=1, PG=1, PT=1, LV=1, PI=9, BAJO_M=9, RN=0, RV=0, RB=0, PL=0, MR=6, TB=2, SE=8, BAJO_F=7, MA=0)
BYTES = {cat: [q for q in range(256) if vale(cat, q)] for cat in TIPO}
def de_color(col, muro):
    if not col: return None
    if col in ('white', 'cream', 'beige', '#ffffff'): return 'BL' if muro else 'RB'
    if col in ('grey', 'gray', 'silver', '#808080'): return 'PG' if muro else 'RB'
    if col in ('red', 'brown'): return 'LV' if muro else 'RN'
    if col == 'green': return 'PT' if muro else 'RV'
    if col == 'black': return 'PT' if muro else 'RN'
    return 'PT' if muro else None
def dibujo(t, P, wid):
    barrier, ft, mat, alto, wall = t[:5]; col = t[9].lower(); m = LineString(P).interpolate(0.5, normalized=True)
    urbano = len(TM.query(m, predicate='dwithin', distance=25)) > 0 or len(TC.query(m, predicate='dwithin', distance=40)) >= 3
    recinto = set(OC[TO.query(m, predicate='dwithin', distance=8)]) if TO is not None else set()
    x = (ft + ' ' + mat).lower(); h = None
    try: h = float(alto.split()[0].replace(',', '.').rstrip('m'))
    except (ValueError, IndexError): pass
    muro = barrier in ('wall', 'retaining_wall', 'city_wall')
    lado = 'industrial' if TI is not None and len(TI.query(m, predicate='dwithin', distance=30)) else 'avenida' if len(TV.query(m, predicate='dwithin', distance=30)) else 'resto'
    # primero lo que diga OSM, en lo que el dibujo permita; si no dice nada, sorteo en la proporción vista (uno por línea)
    if barrier == 'hedge': cat = 'SE'
    elif barrier == 'retaining_wall' or (h is not None and h < 1.2): cat = 'BAJO_M' if muro else 'BAJO_F'
    elif wall in ('dry_stone', 'stone') or (muro and 'stone' in x): cat = 'PI'
    elif any(q in x for q in ('chain', 'wire', 'mesh', 'split_rail')): cat = 'MA'
    elif 'wood' in x: cat = 'TB'
    elif 'brick' in x or wall == 'brick': cat = 'BL' if col == 'white' else 'LV'
    elif 'concrete' in x or wall in ('noise_barrier', 'concrete'): cat = 'BL' if col == 'white' else 'PG'
    elif any(q in x for q in ('rail', 'bar', 'metal', 'steel')): cat = de_color(col, False) or 'RN'
    else:
        cat = de_color(col, muro)
        if cat is None:
            T_ = CUENTA['wall' if muro else 'fence', lado]; u = zlib.crc32(b'c%d' % wid) / 2 ** 32 * sum(T_.values())
            for cat, n in T_.items():
                u -= n
                if u < 0: break
    if recinto & {'parque', 'plaza', 'cancha', 'verde'} and cat == 'RB': cat = 'RN'  # parques: nunca reja blanca
    az = zlib.crc32(b'r%d' % wid); de = lambda l: l[az % len(l)]
    k = TIPO[cat]; f = de(BYTES[cat])
    if cat == 'MA' and not urbano: k = 7; f = de(BYTES['BAJO_F'])  # en el campo: cerco de alambre (bajo)
    CON['dibujo_%d' % k] += 1; CON['aspecto_' + cat] += 1
    porton = f if cat in FIERRO else de(BYTES['RN'])  # los portones de la línea: reja de su color, o negra
    return k, f, porton

# ---------- recorte ----------
def partes(g):
    if g.is_empty: return []
    if g.geom_type == 'LineString': return [g]
    return [p for q in getattr(g, 'geoms', []) for p in partes(q)]
def quita(g, obstaculos, nombre=None):
    for ob in obstaculos:
        if g.is_empty: break
        q = ob.cerca(g)
        if len(q):
            antes = g.length; g = g.difference(shapely.union_all(q))
            if nombre: KM[ob_nombre[id(ob)]] += antes - g.length
    return g
OBST = (CALLES, AUTO, PIE, PASADAS, PORTONES, CASAS)
ob_nombre = dict(zip(map(id, OBST), ('calzada', 'calle_interior', 'sendero', 'entrada', 'porton_pasaje', 'casa')))
hechos = {}  # rejilla de tramos ya puestos: dos líneas de OSM encimadas no van dos veces
def repetido(a, b):
    m = (a + b) / 2; d = b - a; d = d / np.hypot(*d); cel = (int(m[0] // 16), int(m[1] // 16))
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for p, q, u in hechos.get((cel[0] + i, cel[1] + j), ()):
                e = q - p
                if abs(u @ d) > 0.94 and all(np.hypot(*(x - p - e * min(1, max(0, (x - p) @ e / (e @ e))))) < 1.3 for x in (a, m, b)): return True
    return False
def anota(a, b):
    m = (a + b) / 2; d = b - a; hechos.setdefault((int(m[0] // 16), int(m[1] // 16)), []).append((a, b, d / np.hypot(*d)))
GUARDADO = VOL.parent / 'rejas_sin_abrir.npy'; REUSA = __import__('os').environ.get('REUSA')  # repetir solo la apertura de pasos
R = []  # tramos: [ax, az, bx, bz, dibujo, fracción]
for n, (wid, P, t, G) in enumerate([] if REUSA else L):
    if n % 5000 == 0: print('línea', n, len(R), flush=True)
    g = LineString(P)
    if not g.length: continue
    dib = dibujo(t, P, wid)
    antes = g.length
    if G:
        g = g.difference(shapely.union_all([Point(x, z).buffer(a / 2, quad_segs=2) for x, z, a, _ in G])); KM['porton_osm'] += antes - g.length
    g = quita(g, OBST, True)
    piezas = []
    for p in partes(g):
        if p.length < 0.3: continue
        q = shapely.get_coordinates(shapely.segmentize(p, MODULO))
        V = vereda(q); d = np.gradient(q, axis=0); d /= np.maximum(np.hypot(*d.T), 1e-9)[:, None]
        cruza = np.abs((d * V[:, 2:]).sum(1)) > 0.72  # un cerco que atraviesa la vereda no se dobla: se corta ahí
        q = q + np.where(cruza[:, None], 0, V[:, :2])
        tramo = []
        for p_, x_ in zip(q, cruza):
            if x_:
                if len(tramo) > 1: piezas.append(LineString(tramo))
                tramo = []; KM['cruza_vereda'] += MODULO
            else: tramo.append(p_)
        if len(tramo) > 1: piezas.append(LineString(tramo))
    nuevos = []
    for p in piezas:  # lo movido puede haber quedado encima de algo
        for r in partes(quita(p, OBST)):
            q = shapely.get_coordinates(r.simplify(0.3))
            for a, b in zip(q, q[1:]):
                l = np.hypot(*(b - a))
                if l < 0.7: continue
                m = max(1, int(math.ceil(l / 30)))
                for k in range(m):
                    a_, b_ = a + (b - a) * k / m, a + (b - a) * (k + 1) / m
                    for s_ in partes(quita(LineString([a_, b_]), OBST)):  # al simplificar pudo volver a tocar algo
                        e = shapely.get_coordinates(s_)
                        if s_.length < 0.7: continue
                        if repetido(e[0], e[-1]): KM['repetido'] += s_.length; continue
                        nuevos.append((e[0], e[-1]))
    # portón de OSM: 6 de cada 10 cerrados (como en 28 fotos, portones.py), con 1 m libre para pasar a pie; abierto, queda el paso
    for x, z, ancho, es in G:
        if not es or zlib.crc32(b'g%d%d' % (int(x), int(z))) % 100 >= 60: continue
        g = LineString(P); s = g.project(Point(x, z)); p = substring(g, max(0, s - ancho / 2), min(g.length, s + ancho / 2 - 1.1))
        q = shapely.get_coordinates(p)
        if len(q) < 2: continue
        a, b = q[0], q[-1]; V = vereda(np.array([(a + b) / 2])); a, b = a + V[0, :2], b + V[0, :2]
        ln = LineString([a, b])
        if ln.length < 1.5 or any(len(o.cerca(ln)) for o in OBST): continue
        R.append((*a, *b, 3, dib[2])); CON['portones_puestos'] += 1
    for a, b in nuevos: anota(a, b); R.append((*a, *b, *dib[:2]))
if REUSA: R = np.load(GUARDADO)
else: R = np.array(R); np.save(GUARDADO, R)
if __import__('os').environ.get('SOLO'): print(dict(CON)); sys.exit(0)  # solo armar los tramos, sin abrir pasos ni escribir

# ---------- nadie queda encerrado: donde una reja nueva deja un hueco sin salida de 20 m2 o más, se le abre un paso ----------
MEDIO = 1.2  # medio ancho del paso que se abre: con menos, la grilla a veces lo da por cerrado
ocho = lambda v: np.round(np.asarray(v) * 8) / 8  # las puntas como quedan en el archivo
PX, M = 0.5, 384  # el margen ancho: un recinto grande que pasa el borde de la zona no puede darse por abierto
def cierros_juego(z):
    P = np.concatenate([c.panos(VOL, (z[0] + a, z[1] + b)) for a in (-1, 0, 1) for b in (-1, 0, 1)])
    x0, z0 = z[0] * S - M, z[1] * S - M; P = P[(P[:, 0] > x0 - 5) & (P[:, 0] < x0 + S + 2 * M + 5) & (P[:, 1] > z0 - 5) & (P[:, 1] < z0 + S + 2 * M + 5)]
    V = vereda(P[:, :2]); mueve = P[:, 2] <= FIJO / 2; xy = P[:, :2] + V[:, :2] * mueve[:, None]
    u = np.c_[np.cos(P[:, 2]), -np.sin(P[:, 2])] * (P[:, 3] / 2)[:, None]
    seg = np.stack([xy - u, xy + u], 1)
    return seg[~(tapados(P) & mueve)] if len(P) else seg
def tapados(P):  # lo que rejas.js quita: paños a 4 m o menos de una reja de OSM y paralelos, en 2 de 3 puntos
    u = np.c_[np.cos(P[:, 2]), -np.sin(P[:, 2])]; van = np.zeros(len(P), int)
    for f in (-0.35, 0, 0.35):
        i, j = TR.query(shapely.points(P[:, :2] + u * (P[:, 3] * f)[:, None]), predicate='dwithin', distance=4)
        par = np.abs((u[i] * UR[j]).sum(1)) > 0.866; si = np.zeros(len(P), bool); si[i[par]] = True; van += si
    return van >= 2
def pinta(img, seg, o, val, grosor=2):
    q = np.round((seg - o) / PX * 8).astype(np.int32)
    for s in q: cv2.line(img, tuple(int(v) for v in s[0]), tuple(int(v) for v in s[1]), val, grosor, 4, 3)
def encierro(R):
    R = [list(ocho(r[:4])) + list(r[4:]) for r in R]; total = collections.Counter(); quedan = []
    mid = np.array([((r[0] + r[2]) / 2, (r[1] + r[3]) / 2) for r in R])
    zonas = sorted({(int(x // S), int(y // S)) for x, y in mid} & ZONAS)
    global TR, UR
    A_ = np.array([r[:4] for r in R]); TR = STRtree(shapely.linestrings(A_.reshape(-1, 2, 2))); UR = A_[:, 2:] - A_[:, :2]; UR /= np.hypot(*UR.T)[:, None]
    cortes = collections.defaultdict(list)  # tramo -> puntos donde abrir
    PARTE, DE = map(int, __import__('os').environ.get('PARTE', '0/1').split('/'))
    CORTES = VOL.parent / 'cortes'; CORTES.mkdir(exist_ok=True)
    if __import__('os').environ.get('UNE'):  # juntar lo que abrieron las partes en paralelo
        for f in sorted(CORTES.glob('*.json')):
            d = json.loads(f.read_text()); total.update(d['total']); quedan += d['quedan']
            for i, l in d['cortes'].items():
                for s in l:
                    if all(abs(s - t) > 0.3 for t in cortes[int(i)]): cortes[int(i)].append(s)
        zonas = []
    else: zonas = zonas[PARTE::DE]
    for nz, z in enumerate(zonas):
        if nz % 25 == 0: print('encierro', nz, len(zonas), dict(total), flush=True)
        mios = np.nonzero((np.abs(mid[:, 0] - (z[0] + .5) * S) < S / 2 + M) & (np.abs(mid[:, 1] - (z[1] + .5) * S) < S / 2 + M))[0]
        o = np.array([z[0] * S - M, z[1] * S - M], float); fin = o + S + 2 * M
        ancho, largo = ((fin - o) / PX).astype(int)
        base = np.full((largo, ancho), 1, np.uint8)
        pinta(base, cierros_juego(z), o, 0)
        caja = shapely.box(*o, *fin)
        hs = B[TC.query(caja)]
        for r in shapely.get_coordinates(c.rects(hs)).reshape(-1, 5, 2) if len(hs) else []: cv2.fillPoly(base, [np.round((r[:4] - o) / PX * 8).astype(np.int32)], 0, 8, 3)
        calle = np.zeros((largo, ancho), np.uint8)
        for tabla in (C[:, :4],):  # solo las calles públicas: a una calle interior amurallada no se llega
            m = (np.maximum(tabla[:, 0], tabla[:, 2]) > o[0]) & (np.minimum(tabla[:, 0], tabla[:, 2]) < fin[0]) & (np.maximum(tabla[:, 1], tabla[:, 3]) > o[1]) & (np.minimum(tabla[:, 1], tabla[:, 3]) < fin[1])
            pinta(calle, tabla[m].reshape(-1, 2, 2), o, 1, 1)
        def libres(img):
            k, et = cv2.connectedComponents(img, connectivity=4, ltype=cv2.CV_32S)
            sale = np.zeros(k, bool); sale[np.unique(et[(calle > 0) & (img > 0)])] = True
            for borde in (et[0], et[-1], et[:, 0], et[:, -1]): sale[np.unique(borde)] = True
            sale[0] = False; return et, sale
        et0, s0 = libres(base); antes = s0[et0]; del et0
        for vuelta in range(40):
            con_r = base.copy(); ids = np.zeros((largo, ancho), np.int32)
            for i in mios:
                r = R[i]; a, b = np.array(r[:2]), np.array(r[2:4]); l = np.hypot(*(b - a)); u = (b - a) / l
                huecos = sorted((s - MEDIO, s + MEDIO) for s in cortes.get(i, ())); ini = 0
                for p, q in huecos + [(l, l)]:
                    if p - ini > 0.05: seg = ocho([[a + u * ini, a + u * min(p, l)]]); pinta(con_r, seg, o, 0); pinta(ids, seg, o, int(i) + 1)
                    ini = max(ini, q)
            et, sale = libres(con_r)
            preso = (con_r > 0) & antes & ~sale[et]
            interior = np.zeros_like(preso); ix = np.clip(((np.array([z[0], z[1], z[0] + 1, z[1] + 1]) * S - [o[0], o[1], o[0], o[1]]) / PX).astype(int), 0, None); interior[ix[1]:ix[3], ix[0]:ix[2]] = True
            k, ep, stats, _ = cv2.connectedComponentsWithStats(preso.astype(np.uint8), connectivity=4)
            malos = [q for q in range(1, k) if stats[q, 4] >= 20 / PX ** 2]
            malos = [q for q in malos if interior[stats[q, 1], stats[q, 0]] or interior[stats[q, 1] + stats[q, 3] - 1, stats[q, 0] + stats[q, 2] - 1]]
            if vuelta == 0: total['encerrados_antes_de_abrir'] += len(malos)
            if not malos: break
            ancho_k = 5 if vuelta < 6 else 9 if vuelta < 14 else 17  # lo que no sale a la primera se busca más lejos
            K_ = np.ones((ancho_k, ancho_k), np.uint8)
            fuera = cv2.dilate((sale[et] & (con_r > 0)).astype(np.uint8), K_)
            puso = 0
            for q in malos:
                x, y, w, h = stats[q, :4]; y0, y1, x0, x1 = max(0, y - ancho_k), y + h + ancho_k, max(0, x - ancho_k), x + w + ancho_k
                cerca = cv2.dilate((ep[y0:y1, x0:x1] == q).astype(np.uint8), K_) > 0
                sub = ids[y0:y1, x0:x1]
                cand = np.argwhere(cerca & (sub > 0) & (fuera[y0:y1, x0:x1] > 0))
                if not len(cand): cand = np.argwhere(cerca & (sub > 0))
                if not len(cand): continue
                # el tramo que más toca el hueco, por el medio de ese contacto
                vals = sub[cand[:, 0], cand[:, 1]]; i = int(np.bincount(vals).argmax()); pts = cand[vals == i]; p = pts[len(pts) // 2]
                i -= 1; a, b = np.array(R[i][:2]), np.array(R[i][2:4]); l = np.hypot(*(b - a))
                w_ = o + (np.array([p[1] + x0, p[0] + y0]) + 0.5) * PX
                s = float(np.clip((w_ - a) @ (b - a) / l, min(0.9, l / 2), max(l - 0.9, l / 2)))
                while any(abs(s - t) < 0.3 for t in cortes[i]): s = (s + 1.7) % max(l, 0.1)
                cortes[i].append(s); puso += 1
            total['pasos_abiertos'] += puso
            if not puso: break
        total['encerrados_que_quedan'] += len(malos)
        for q in malos: quedan.append((float(o[0] + stats[q, 0] * PX), float(o[1] + stats[q, 1] * PX), float(stats[q, 4] * PX ** 2)))
    if DE > 1:
        (CORTES / f'{PARTE}.json').write_text(json.dumps({'total': total, 'quedan': quedan, 'cortes': cortes})); print('parte lista', PARTE, dict(total)); sys.exit(0)
    out = []
    for i, r in enumerate(R):
        a, b = np.array(r[:2]), np.array(r[2:4]); l = np.hypot(*(b - a)); u = (b - a) / l; ini = 0
        for p, q in sorted((s - MEDIO, s + MEDIO) for s in cortes.get(i, ())) + [(l, l)]:
            if min(p, l) - ini > 0.6: out.append((*ocho(a + u * ini), *ocho(a + u * min(p, l)), r[4], r[5]))
            ini = max(ini, q)
    return np.array(out), total, quedan
R, enc, quedan = encierro(R); CON.update(enc)

# ---------- ningún paño encima de un portón de pasaje: al abrir pasos y redondear, alguno puede quedar tocándolo ----------
def sin_porton(R):
    out = []
    for r in R:
        a, b = r[:2], r[2:4]; d = b - a; l = np.hypot(*d); m = max(1, int(l / MODULO + 0.5)); u = d / l  # trozos como frente (cierros.js)
        bien = [len(PORTONES.cerca(LineString([a + d * (k / m) + u * 0.1, a + d * (min(m, k + 2) / m) - u * 0.1]))) == 0 for k in range(0, m, 2)]
        if all(bien): out.append(r); continue
        CON['panos_sobre_porton'] += bien.count(False); ini = None
        for n, ok in enumerate(bien + [False]):
            if ok and ini is None: ini = n * 2
            elif not ok and ini is not None:
                out.append(np.array([*ocho(a + d * ini / m), *ocho(a + d * min(m, n * 2) / m), r[4], r[5]])); ini = None
    return np.array(out)
R = sin_porton(R)

# ---------- archivos por zona ----------
Z = collections.defaultdict(list)
for r in R:
    k = (int((r[0] + r[2]) / 2 // S), int((r[1] + r[3]) / 2 // S))
    if k in ZONAS: Z[k].append(r); KM['puesto'] += math.hypot(r[2] - r[0], r[3] - r[1])
    else: KM['fuera_de_zonas'] += math.hypot(r[2] - r[0], r[3] - r[1])
SAL.mkdir(parents=True, exist_ok=True)
for f in SAL.glob('*.bin'): f.unlink()
tam = []
for k, l in sorted(Z.items()):
    A = np.array(l); o = np.array([k[0] * S - 2048, k[1] * S - 2048] * 2)
    q = np.zeros(len(A), np.dtype([('p', '<u2', 4), ('k', 'u1'), ('f', 'u1')]))
    q['p'] = np.clip(np.round((A[:, :4] - o) * 8), 0, 65535); q['k'] = A[:, 4]; q['f'] = A[:, 5]
    q = q[np.lexsort((q['p'][:, 1] // 512, q['p'][:, 0] // 512))]
    b = gzip.compress(q.tobytes(), 9, mtime=0); (SAL / f'{k[0]}_{k[1]}.bin').write_bytes(b); tam.append(len(b))
(SAL / 'indice.json').write_text(json.dumps([f'{a}_{b}' for a, b in sorted(Z)]))
print(dict(CON)); print('km', {k: round(v / 1000, 1) for k, v in KM.items()}); print('zonas', len(Z), 'KB total', sum(tam) // 1000, 'mayor', max(tam) // 1000)
if len(sys.argv) > 4: json.dump({'con': CON, 'km': KM, 'quedan': quedan, 'archivos': tam}, open(sys.argv[4], 'w'))
