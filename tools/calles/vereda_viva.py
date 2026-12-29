# data/vereda_viva/<zona>.bin: basureros, bancas, quioscos, perros y palomas de la vereda (mismo formato OBJ1 de objetos_calle).
#   python -B vereda_viva.py <carpeta de trabajo> <repo> [carpeta con osm.json, mf.jsonl y red.npz]
# La carpeta de trabajo lleva quioscos_ok.json (quioscos de OSM confirmados en foto: [x, z, color]), plazas.json y
# edif_centro.json (vereda_viva_osm.py) y huella/ (casas, cierros y árboles finales). Correr después de objetos_calle.py.
# Mapillary (CC BY-SA 4.0) y OpenStreetMap (ODbL). Las funciones de lugar libre son las de objetos_calle.py.
import sys, json, math, gzip, struct, pathlib, collections, random
import numpy as np

W, REPO = map(pathlib.Path, sys.argv[1:3])
F = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else W
URBANO = (13117, 42594, 14322, 43814)  # el centro: casas de urban.js, se miran con los edificios de OSM
PLAZAS_CON_LO_SUYO = ((13803, 42905, 13951, 43072), (18952, 44813, 19230, 45201))  # Armas y Ñuñoa ya traen quioscos, bancas y basureros
BASURERO, BANCA, QUIOSCO, ECHADO, SENTADO, CAMINANDO, PALOMAS = range(6, 13)
C = 32


class Rejilla:
    def __init__(self): self.c = collections.defaultdict(list)
    def pon(self, o, x0, z0, x1, z1):
        for i in range(int(x0 // C), int(x1 // C) + 1):
            for j in range(int(z0 // C), int(z1 // C) + 1): self.c[i, j].append(o)
    def en(self, x, z, r):
        vistos = set()
        for i in range(int((x - r) // C), int((x + r) // C) + 1):
            for j in range(int((z - r) // C), int((z + r) // C) + 1):
                for o in self.c.get((i, j), ()):
                    if o not in vistos:
                        vistos.add(o); yield o


def a_tramo(x, z, s):
    ax, az, bx, bz = s[:4]; dx, dz = bx - ax, bz - az
    t = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz or 1)))
    return math.hypot(x - ax - dx * t, z - az - dz * t), ax + dx * t, az + dz * t


CALLES = Rejilla()
for s in np.load(F / 'red.npz')['B'][:, :5].tolist():
    CALLES.pon(tuple(s), min(s[0], s[2]) - s[4], min(s[1], s[3]) - s[4], max(s[0], s[2]) + s[4], max(s[1], s[3]) + s[4])

PASOS = Rejilla()  # vías interiores para autos (las mismas de src/paso.js)
def _interiores():
    b = gzip.decompress((REPO / 'data/interiores.bin').read_bytes()); o = 8; X = Y = 0
    def u():
        nonlocal o
        r = s = 0
        while True:
            q = b[o]; o += 1; r |= (q & 127) << s; s += 7
            if q < 128: return r
    z = lambda v: (v >> 1) ^ -(v & 1)
    for _ in range(struct.unpack_from('<I', b, 4)[0]):
        k, hw, n = u(), u() / 20, u()
        for j in range(n):
            x0, y0 = X, Y; X += z(u()); Y += z(u())
            if j and k <= 2 and hw >= 1.5:
                s = (x0 * .2, y0 * .2, X * .2, Y * .2, hw)
                PASOS.pon(s, min(s[0], s[2]) - hw, min(s[1], s[3]) - hw, max(s[0], s[2]) + hw, max(s[1], s[3]) + hw)
_interiores()

CASAS, PORTONES, CIERROS = Rejilla(), Rejilla(), Rejilla()
for f in (W / 'huella').glob('*.casas.f64'):
    for x, z, rot, lw, _ in np.fromfile(f).reshape(-1, 5).tolist():
        q = -lw; L = math.floor(q / 1000) * 0.1; A = (q - math.floor(q / 1000) * 1000) * 0.1
        if L <= 0: continue
        rot = math.fmod(rot, 2 * math.pi); r = math.hypot(L, A) / 2
        CASAS.pon((x, z, math.cos(rot), math.sin(rot), L / 2, A / 2), x - r, z - r, x + r, z + r)
for f in (W / 'huella').glob('*.cierros.f64'):
    for x, z, g, l, v in np.fromfile(f).reshape(-1, 5).tolist():
        s = (x - math.cos(g) * l / 2, z + math.sin(g) * l / 2, x + math.cos(g) * l / 2, z - math.sin(g) * l / 2)
        porton = 3 <= int(v) <= 5 or g < -16 * math.pi
        (PORTONES if porton else CIERROS).pon(s, min(s[0], s[2]), min(s[1], s[3]), max(s[0], s[2]), max(s[1], s[3]))
assert CASAS.c and PORTONES.c, 'falta la huella'


def calzada(x, z, m=0.0):
    """lo que se mete en una calzada (positivo: adentro)"""
    return max((s[4] + m - a_tramo(x, z, s)[0] for s in CALLES.en(x, z, 1 + m)), default=-1)


def calle(x, z, r=30):
    mejor = None
    for s in CALLES.en(x, z, r):
        d, px, pz = a_tramo(x, z, s)
        if mejor is None or d < mejor[0]:
            l = math.hypot(s[2] - s[0], s[3] - s[1]) or 1
            mejor = (d, px, pz, (s[2] - s[0]) / l, (s[3] - s[1]) / l, s[4])
    return mejor


def en_casa(x, z, m):
    for cx, cz, co, si, a, b in CASAS.en(x, z, m):
        ox, oz = x - cx, z - cz
        if abs(co * ox - si * oz) < a + m and abs(si * ox + co * oz) < b + m: return True
    return False


def libre(x, z, r=0.2, porton=1.2):
    if calzada(x, z, r) > 0: return False
    if any(a_tramo(x, z, s)[0] < s[4] + r for s in PASOS.en(x, z, r)): return False
    if any(a_tramo(x, z, s)[0] < porton for s in PORTONES.en(x, z, porton)): return False
    if any(a_tramo(x, z, s)[0] < r + 0.05 for s in CIERROS.en(x, z, r + 0.1)): return False
    return not en_casa(x, z, r)


def corta(p, q, a, b):
    d = lambda o, u, v: (u[0] - o[0]) * (v[1] - o[1]) - (u[1] - o[1]) * (v[0] - o[0])
    return d(a, b, p) * d(a, b, q) < 0 and d(p, q, a) * d(p, q, b) < 0


def rect_libre(esq):
    """ningún cierro ni portón cruza ni queda dentro del rectángulo (esquinas en orden)"""
    cx = sum(e[0] for e in esq) / 4; cz = sum(e[1] for e in esq) / 4
    lados = list(zip(esq, esq[1:] + esq[:1]))
    for R in (CIERROS, PORTONES):
        for s in R.en(cx, cz, 4):
            a, b = s[:2], s[2:4]
            if any(corta(p, q, a, b) for p, q in lados): return False
            for x, z in (a, b):
                lado = [(q[0] - p[0]) * (z - p[1]) - (q[1] - p[1]) * (x - p[0]) for p, q in lados]
                if all(v > 0 for v in lado) or all(v < 0 for v in lado): return False
    return True


def cerca_libre(x, z, r=0.2, porton=1.2, radio=3.0):
    """el punto libre más cercano: primero el dato; si cae mal, hasta `radio` metros"""
    if libre(x, z, r, porton): return x, z
    k = calle(x, z)
    if k and k[0] < k[5] + r:  # en la calzada: a la orilla, del mismo lado
        nx, nz = -k[4], k[3]
        if (x - k[1]) * nx + (z - k[2]) * nz < 0: nx, nz = -nx, -nz
        for d in (k[5] + 0.5, k[5] + 1.1, k[5] + 1.8):
            X, Z = k[1] + nx * d, k[2] + nz * d
            if math.hypot(X - x, Z - z) <= radio + 1 and libre(X, Z, r, porton): return X, Z
    for q in (0.6, 1.2, 1.8, 2.4, 3.0):
        if q > radio: break
        for i in range(16):
            X, Z = x + q * math.cos(i * math.pi / 8), z + q * math.sin(i * math.pi / 8)
            if libre(X, Z, r, porton): return X, Z
    return None



OSM = json.load(open(F / 'osm.json', encoding='utf8'))
XY = lambda lon, lat: ((lon + 70.8) * 92700, (-33.05 - lat) * 110922)
MF = {}
for l in open(F / 'mf.jsonl'):
    try: d = json.loads(l)
    except ValueError: continue
    for o in d['o']: MF[o[0]] = o


def junta(puntos, radio):
    """agrupa puntos a menos de `radio` metros del primero del grupo"""
    R, G = Rejilla(), []
    for p in puntos:
        x, z = p[0], p[1]
        for k in R.en(x, z, radio):
            if math.hypot(G[k][0][0] - x, G[k][0][1] - z) < radio:
                G[k].append(p); break
        else:
            R.pon(len(G), x, z, x, z); G.append([p])
    return G


def centro(g): return sum(p[0] for p in g) / len(g), sum(p[1] for p in g) / len(g), len(g)


def borde(x, z):
    """metros desde la orilla de la calzada más cercana (negativo: adentro)"""
    return min((a_tramo(x, z, s)[0] - s[4] for s in CALLES.en(x, z, 20)), default=99)


# lo que ya está puesto: árboles y objetos de calle
ARBOLES = Rejilla()
for f in (W / 'huella').glob('*.arboles.f64'):
    for x, z in np.fromfile(f).reshape(-1, 5)[:, :2].tolist(): ARBOLES.pon((x, z), x, z, x, z)
OTROS = Rejilla()
for k in json.loads((REPO / 'data/objetos_calle/index.json').read_text()):
    i, j = map(int, k.split('_')); b = gzip.decompress((REPO / f'data/objetos_calle/{k}.bin').read_bytes())
    for q in range(struct.unpack_from('<I', b, 4)[0]):
        x, z, t, g, p = struct.unpack_from('<HHBBH', b, 8 + q * 8); x = i * 4096 + x / 10; z = j * 4096 + z / 10
        OTROS.pon((x, z, {5: 0.45}.get(t, 0.2)), x, z, x, z)
EDIF = Rejilla()
for p in json.load(open(W / 'edif_centro.json')):
    xs, zs = [q[0] for q in p], [q[1] for q in p]
    EDIF.pon(tuple(map(tuple, p)), min(xs), min(zs), max(xs), max(zs))
assert ARBOLES.c and OTROS.c and EDIF.c


def en_edificio(x, z, m):
    for p in EDIF.en(x, z, m + 1):
        dentro = False
        for a, b in zip(p, p[1:] + p[:1]):
            if (a[1] > z) != (b[1] > z) and x < a[0] + (z - a[1]) / (b[1] - a[1]) * (b[0] - a[0]): dentro = not dentro
            if a_tramo(x, z, (*a, *b))[0] < m: return True
        if dentro: return True
    return False


PUESTOS = Rejilla()  # lo nuevo, para que no se monte entre sí


def a_huella(px, pz, x, z, tx, tz, a, b):
    """metros desde (px, pz) hasta el rectángulo de medio largo a (según tx, tz) y medio fondo b centrado en (x, z)"""
    u, v = (px - x) * tx + (pz - z) * tz, -(px - x) * tz + (pz - z) * tx
    return math.hypot(max(0.0, abs(u) - a), max(0.0, abs(v) - b))


def malla(x, z, tx, tz, a, b):
    """puntos del rectángulo, a lo más cada 45 cm: para que no se cuele nada entre medio"""
    na, nb = max(2, math.ceil(2 * a / 0.45)), max(1, math.ceil(2 * b / 0.45))
    return [(x + tx * u - tz * v, z + tz * u + tx * v) for u in (-a + 2 * a * i / na for i in range(na + 1)) for v in (-b + 2 * b * j / nb for j in range(nb + 1))]


def vacio(x, z, tx, tz, a, b):
    """sin árbol ni objeto de calle a menos de 0,4 m de la huella, sin otro objeto nuevo encima ni edificio del centro"""
    r = math.hypot(a, b)
    if any(a_huella(p, q, x, z, tx, tz, a, b) < 0.42 for p, q in ARBOLES.en(x, z, r + 0.5)): return False
    if any(a_huella(p, q, x, z, tx, tz, a, b) < c + 0.25 for p, q, c in OTROS.en(x, z, r + 0.9)): return False
    pts = malla(x, z, tx, tz, a, b)
    for otro in PUESTOS.en(x, z, r + 2):
        if any(a_huella(p, q, *otro) < 0.15 for p, q in pts) or any(a_huella(p, q, x, z, tx, tz, a, b) < 0.15 for p, q in malla(*otro)): return False
    return not any(en_edificio(p, q, 0.08) for p, q in pts)


def huella_ok(x, z, tx, tz, a, b, porton=1.2):
    """el rectángulo cabe entero en la vereda: ni calzada, ni casa, ni cierro, ni frente a un portón"""
    if not all(libre(p, q, 0.08, porton) for p, q in malla(x, z, tx, tz, a, b)): return False
    nx, nz = -tz, tx
    return rect_libre([(x + tx * u + nx * v, z + tz * u + nz * v) for u, v in ((-a, -b), (a, -b), (a, b), (-a, b))])


def lugar(x, z, a, b, eje, radio=3.0):
    """el punto más cercano al dato donde cabe la huella y no hay nada: primero el dato"""
    c = [(x, z)]
    q = cerca_libre(x, z, b + 0.05, 1.2, radio)
    if q: c.append(q)
    c += [(x + d * math.cos(i * math.pi / 6), z + d * math.sin(i * math.pi / 6)) for d in (0.6, 1.2, 1.8, 2.5) if d <= radio for i in range(12)]
    for X, Z in c:
        t = eje(X, Z)
        if math.hypot(X - x, Z - z) <= radio + 1 and vacio(X, Z, *t, a, b) and huella_ok(X, Z, *t, a, b): return X, Z, t
    return None


SALE, CUENTA = [], collections.Counter()


def sale(x, z, t, giro, p, tx, tz, a, b):
    SALE.append((x, z, t, giro, p)); CUENTA[t] += 1; PUESTOS.pon((x, z, tx, tz, a, b), x, z, x, z)


def giro_de(fx, fz):  # giro que deja la cara (−z del molde) mirando hacia (fx, fz)
    return math.atan2(-fx, -fz)


def suerte(x, z, n):  # sorteo fijo por lugar
    return random.Random(f'{round(x)},{round(z)}').randrange(n)


def eje_calle(x, z, al=12):
    """(tangente de la calle cercana); si no hay, un rumbo sorteado"""
    k = calle(x, z, al + 8)
    if k and k[0] < k[5] + al: return k[3], k[4]
    a = suerte(x, z, 360) * math.pi / 180
    return math.cos(a), math.sin(a)


def hacia_calle(x, z, tx, tz):
    """la normal de la huella que mira a la calle (o una sorteada)"""
    nx, nz = -tz, tx
    k = calle(x, z, 20)
    if k and (k[1] - x) * nx + (k[2] - z) * nz < 0: return -nx, -nz
    return nx, nz


con_lo_suyo = lambda x, z: any(a <= x <= c and b <= z <= d for a, b, c, d in PLAZAS_CON_LO_SUYO)
punto = lambda cl: sorted((o[2], o[3]) for o in MF.values() if o[1] == cl)

# ---------- quioscos: solo los vistos en foto ----------
COLOR = {'g': 0, 'n': 1, 'gr': 2, 'b': 3, 'r': 4}
for x, z, c in sorted(json.load(open(W / 'quioscos_ok.json'))):
    if any(math.hypot(x - a, z - b) < 4 for a, b, t, _, _ in SALE if t == QUIOSCO): CUENTA['quiosco_repetido'] += 1; continue
    if con_lo_suyo(x, z): CUENTA['quiosco_en_plaza_propia'] += 1; continue
    q = lugar(x, z, 1.08, 0.9, eje_calle, 5.0)  # con el alero
    if not q: CUENTA['quiosco_sin_lugar'] += 1; continue
    X, Z, (tx, tz) = q; nx, nz = hacia_calle(X, Z, tx, tz)
    sale(X, Z, QUIOSCO, giro_de(-nx, -nz), COLOR[c], tx, tz, 1.08, 0.9)  # el mostrador mira a los peatones

# ---------- bancas: Mapillary y OpenStreetMap ----------
mf = [(x, z) for x, z, _ in map(centro, junta(punto('object--bench'), 2.5)) if borde(x, z) < 12]
osm = [XY(lo, la) for _, lo, la, t in OSM if t.get('amenity') == 'bench']
for g in junta([(x, z, 0) for x, z in osm] + [(x, z, 1) for x, z in mf], 2.5):  # manda el punto de OSM
    x, z = g[0][:2]
    if con_lo_suyo(x, z): CUENTA['banca_en_plaza_propia'] += 1; continue
    q = lugar(x, z, 0.9, 0.36, eje_calle)
    if not q: CUENTA['banca_sin_lugar'] += 1; continue
    X, Z, (tx, tz) = q
    sale(X, Z, BANCA, giro_de(*hacia_calle(X, Z, tx, tz)), suerte(X, Z, 3), tx, tz, 0.9, 0.36)

# ---------- basureros: en la vereda y vistos al menos dos veces ----------
for x, z, n in map(centro, junta(punto('object--trash-can'), 3)):
    if n < 2 or not 0.2 < borde(x, z) < 8: continue
    if con_lo_suyo(x, z): CUENTA['basurero_en_plaza_propia'] += 1; continue
    q = lugar(x, z, 0.33, 0.4, eje_calle)
    if not q: CUENTA['basurero_sin_lugar'] += 1; continue
    X, Z, (tx, tz) = q
    sale(X, Z, BASURERO, giro_de(*hacia_calle(X, Z, tx, tz)), suerte(X, Z, 100), tx, tz, 0.33, 0.4)

# ---------- perros y palomas: sorteo en la proporción contada en fotos (semilla fija) ----------
# Supuesto: una foto de calle "ve" unos 40 m (en una plaza, unos 40 × 40 m).
PERRO, PALOMA, PALOMA_PEATONAL, PALOMA_PLAZA, TRAMO, PLAZA_M2 = 0.0021, 0.0018, 0.01, 0.0025, 40.0, 1600.0
azar = random.Random(20261229)


def perro(x, z, tx, tz):
    """echado, sentado o caminando. p: decímetros que puede andar hacia adelante sin topar con nada (se comprueba aquí)"""
    u = azar.random(); t = CAMINANDO if u < 0.4 else ECHADO if u < 0.7 else SENTADO
    if not (vacio(x, z, tx, tz, 0.55, 0.3) and huella_ok(x, z, tx, tz, 0.55, 0.3, 0.8)): return False
    if azar.random() < 0.5: tx, tz = -tx, -tz

    def anda(tx, tz):
        largo = 0.0
        while largo < 8:
            X, Z = x + tx * (largo + 0.5), z + tz * (largo + 0.5)
            if not (vacio(X, Z, tx, tz, 0.55, 0.3) and huella_ok(X, Z, tx, tz, 0.55, 0.3, 0.8)): break
            largo += 0.5
        if largo and not rect_libre([(x - tz * s * 0.3 + tx * u, z + tx * s * 0.3 + tz * u) for u, s in ((0, -1), (largo, -1), (largo, 1), (0, 1))]): return 0.0
        return largo

    largo, atras = anda(tx, tz), anda(-tx, -tz)
    if atras > largo: tx, tz, largo = -tx, -tz, atras
    if t == CAMINANDO and largo < 2: t = SENTADO
    sale(x, z, t, giro_de(tx, tz), round(largo * 10), tx, tz, 0.55, 0.3); return True


def palomas(x, z):
    if not (vacio(x, z, 1.0, 0.0, 0.9, 0.9) and huella_ok(x, z, 1.0, 0.0, 0.9, 0.9, 1.0)): return False
    sale(x, z, PALOMAS, azar.random() * 2 * math.pi, 4 + azar.randrange(4), 1.0, 0.0, 0.9, 0.9); return True


def con_casas(x, z): return any(True for _ in CASAS.en(x, z, 40)) or en_edificio(x, z, 60)


# calles con casas cerca (sin autopistas)
for s in sorted({tuple(s) for s in np.load(F / 'red.npz')['B'][:, :5].tolist()}):
    ax, az, bx, bz, hw = s; L = math.hypot(bx - ax, bz - az)
    if L < 1 or hw > 8: continue
    for que, razon in (('perro', PERRO), ('paloma', PALOMA)):
        if azar.random() >= razon * L / TRAMO: continue
        tx, tz = (bx - ax) / L, (bz - az) / L
        for _ in range(8):
            t, lado, d = azar.random(), azar.choice((-1, 1)), hw + 0.7 + azar.random() * 1.2
            x, z = ax + (bx - ax) * t - tz * lado * d, az + (bz - az) * t + tx * lado * d
            if not con_casas(x, z): continue
            if (perro(x, z, tx, tz) if que == 'perro' else palomas(x, z)): break
# paseos peatonales y plazas
for o in json.load(open(W / 'plazas.json')):
    p = o['p']
    if o['t'] == 'peatonal':
        for a, b in zip(p, p[1:]):
            L = math.hypot(b[0] - a[0], b[1] - a[1])
            if azar.random() < PALOMA_PEATONAL * L / TRAMO:
                for _ in range(8):
                    t = azar.random()
                    if palomas(a[0] + (b[0] - a[0]) * t + azar.uniform(-2, 2), a[1] + (b[1] - a[1]) * t + azar.uniform(-2, 2)): break
    else:
        area = abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(p, p[1:] + p[:1]))) / 2
        n = area / PLAZA_M2 * PALOMA_PLAZA
        if azar.random() < n:
            for _ in range(20):
                a, b, c = (azar.choice(p) for _ in range(3))
                if palomas((a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3): break

Z = 4096
zonas = collections.defaultdict(list)
for o in sorted(SALE): zonas[int(o[0] // Z), int(o[1] // Z)].append(o)
D = pathlib.Path(__file__).resolve().parents[2] / 'data' / 'vereda_viva'; D.mkdir(parents=True, exist_ok=True)
pesos = []
for (i, j), l in zonas.items():
    b = bytearray(struct.pack('<4sI', b'OBJ1', len(l)))
    for x, z, t, giro, p in l:  # posición en decímetros dentro de la zona
        b += struct.pack('<HHBBH', min(Z * 10 - 1, round((x - i * Z) * 10)), min(Z * 10 - 1, round((z - j * Z) * 10)), t, round(giro / (2 * math.pi) * 256) % 256, p)
    c = gzip.compress(bytes(b), 9, mtime=0); (D / f'{i}_{j}.bin').write_bytes(c); pesos.append(len(c))
(D / 'index.json').write_text(json.dumps(sorted(f'{i}_{j}' for i, j in zonas)))
json.dump(SALE, open(W / 'sale.json', 'w'))
nombre = {6: 'basurero', 7: 'banca', 8: 'quiosco', 9: 'perro echado', 10: 'perro sentado', 11: 'perro caminando', 12: 'grupo de palomas'}
print({nombre.get(k, k): v for k, v in sorted(CUENTA.items(), key=str)})
print(len(SALE), 'objetos en', len(pesos), 'zonas;', sum(pesos), 'bytes, la mayor', max(pesos))
