# data/objetos_calle/<zona>.bin: semáforos, grifos, lomos de toro, refugios de paradero y vallas, ya en su posición final.
#   python -I objetos_calle.py <carpeta de trabajo> <repo>
# La carpeta lleva: osm.json ([id, lon, lat, tags] de los nodos), mf.jsonl (map_features de Mapillary por celdas:
# {"o": [[id, clase, x, z, año, rumbo], ...]}), vallas_ok.json (vallas de OSM vistas en foto), red.npz (tramos de calle
# x0 z0 x1 z1 medio_ancho en B) y huella/ (casas y cierros finales, tools/huella/dorada.mjs --datos).
import sys, json, math, gzip, struct, pathlib, collections
import numpy as np

W, REPO = map(pathlib.Path, sys.argv[1:3])
URBANO = (13117, 42594, 14322, 43814)  # el centro lo dibuja urban.js, que ya trae semáforos
SEMAFORO, PEATONAL, GRIFO, LOMO, REFUGIO, VALLA = range(6)
# Lomos de toro (6 de 10 confirmados en foto) y refugios de paradero (5 de 10) no llegaron a los 7 de 10: se calculan
# pero no se escriben. El módulo sabe dibujarlos; sumar LOMO o REFUGIO aquí los prende.
VAN = {SEMAFORO, PEATONAL, GRIFO, VALLA}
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
for s in np.load(W / 'red.npz')['B'][:, :5].tolist():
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


OSM = json.load(open(W / 'osm.json', encoding='utf8'))
XY = lambda lon, lat: ((lon + 70.8) * 92700, (-33.05 - lat) * 110922)
MF = {}
for l in open(W / 'mf.jsonl'):
    try: d = json.loads(l)
    except ValueError: continue
    for o in d['o']: MF[o[0]] = o
fuera = lambda x, z: not (URBANO[0] <= x <= URBANO[2] and URBANO[1] <= z <= URBANO[3])
SALE, CUENTA = [], collections.Counter()


def sale(x, z, t, giro, p=0):
    SALE.append((x, z, t, giro, p)); CUENTA[t] += 1


def giro_de(fx, fz):  # giro que deja la cara (−z del molde) mirando hacia (fx, fz)
    return math.atan2(-fx, -fz)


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


# ---------- semáforos: cada objeto de Mapillary es una cabeza; las que están juntas son un poste ----------
cab = [(o[2], o[3], o[1], o[5]) for o in MF.values() if o[1].startswith('object--traffic-light') and fuera(o[2], o[3])]
cab.sort(key=lambda c: ('front' not in c[2], 'general' not in c[2], c[0], c[1]))  # los grupos parten en una cabeza de frente
postes = Rejilla(); puestos = []
for g in junta(cab, 4.0):
    # de una misma cabeza salen objetos de frente, de lado y de atrás: con uno solo no basta
    frente = [c for c in g if not c[2].endswith(('-back', '-side'))]
    if len(g) < 2 or not frente: CUENTA['semaforo_poco_visto'] += 1; continue
    g = frente
    x = sum(c[0] for c in g) / len(g); z = sum(c[1] for c in g) / len(g)
    autos = any('general' in c[2] for c in g); peaton = any('pedestrian' in c[2] for c in g)
    if not autos and not peaton: CUENTA['semaforo_otro'] += 1; continue
    k = calle(x, z)
    if not k or k[0] > k[5] + 12: CUENTA['semaforo_lejos_de_calle'] += 1; continue
    # hacia dónde mira: el rumbo de Mapillary de las cabezas de autos (o de todas)
    v = [c for c in g if 'general' in c[2] and 'front' in c[2]] or [c for c in g if 'front' in c[2]]
    brazo = 0.0; px, pz = x, z
    if autos and calzada(x, z) > -0.2:  # la cabeza va sobre la calzada: poste en la orilla y brazo hasta ella
        nx, nz = -k[4], k[3]
        if (x - k[1]) * nx + (z - k[2]) * nz < 0: nx, nz = -nx, -nz
        qx, qz = k[1] + nx * (k[5] + 0.6), k[2] + nz * (k[5] + 0.6)
        largo = math.hypot(qx - x, qz - z)
        if 1.8 <= largo <= 6.2 and libre(qx, qz, 0.15):
            px, pz, brazo = qx, qz, largo
    if not brazo:
        q = cerca_libre(x, z, 0.15, 1.0, 3.0)
        if not q: CUENTA['semaforo_sin_lugar'] += 1; continue
        px, pz = q
    if any(math.hypot(px - puestos[i][0], pz - puestos[i][1]) < 1.6 for i in postes.en(px, pz, 1.6)): continue
    if v:
        a = math.radians(sum(math.sin(math.radians(c[3])) for c in v) and math.degrees(math.atan2(sum(math.sin(math.radians(c[3])) for c in v), sum(math.cos(math.radians(c[3])) for c in v))) % 360)
        fx, fz = math.sin(a), -math.cos(a)
    else:  # sin frente visto: mira a quien llega por la derecha
        lado = 1 if (px - k[1]) * -k[4] + (pz - k[2]) * k[3] > 0 else -1
        fx, fz = -k[3] * lado, -k[4] * lado
    giro = giro_de(fx, fz)
    if brazo:  # el brazo sale hacia +x del molde o hacia −x: se deja hacia la cabeza
        dx, dz = x - px, z - pz
        giro = math.atan2(-dz, dx)  # +x del molde va del poste a la cabeza; la cara mira a ±z
        if (-math.sin(giro)) * fx + (-math.cos(giro)) * fz < 0:
            giro += math.pi; signo = -1
        else: signo = 1
    postes.pon(len(puestos), px, pz, px, pz); puestos.append((px, pz))
    if autos:
        pasos = min(30, round(brazo * 5)) if brazo else 0
        # con el brazo hacia −x va codificado aparte (bit 6 en adelante)
        neg = 1 if brazo and signo < 0 else 0
        sale(px, pz, SEMAFORO, giro, (pasos << 1) | (1 if peaton else 0) | (neg << 7))
    else:
        sale(px, pz, PEATONAL, giro)

# ---------- grifos ----------
for g in junta(sorted((o[2], o[3]) for o in MF.values() if o[1] == 'object--fire-hydrant' and fuera(o[2], o[3])), 6):
    x = sum(c[0] for c in g) / len(g); z = sum(c[1] for c in g) / len(g)
    k = calle(x, z)
    if not k or k[0] > k[5] + 12: CUENTA['grifo_lejos_de_calle'] += 1; continue
    q = cerca_libre(x, z, 0.2, 1.2, 3.0)
    if not q: CUENTA['grifo_sin_lugar'] += 1; continue
    sale(*q, GRIFO, giro_de(-(q[0] - k[1]), -(q[1] - k[2])))  # la boca grande mira a la calle

# ---------- lomos de toro: sobre la calle del juego, a lo ancho ----------
lomos = []
for _, lon, lat, t in OSM:
    if t.get('traffic_calming') not in ('hump', 'bump'): continue
    x, z = XY(lon, lat); k = calle(x, z, 12)
    if not fuera(x, z): continue
    if not k or k[0] > k[5] + 1 or k[5] > 8: CUENTA['lomo_sin_calle'] += 1; continue
    if en_casa(k[1], k[2], 0.3): CUENTA['lomo_en_casa'] += 1; continue
    lomos.append((k[1], k[2], k))
for g in junta(lomos, 5):
    x, z, k = g[0]
    sale(x, z, LOMO, math.atan2(k[3], k[4]), round(k[5] * 10))  # x del molde cruza la calle, z a lo largo

# ---------- refugios de paradero: detrás de la solera, a lo largo de la calle ----------
ref = []
for _, lon, lat, t in OSM:
    if t.get('highway') != 'bus_stop' or t.get('shelter') != 'yes': continue
    x, z = XY(lon, lat); k = calle(x, z)
    if not fuera(x, z): continue
    if not k or k[0] > k[5] + 14: CUENTA['refugio_sin_calle'] += 1; continue
    d, px, pz, tx, tz, hw = k
    lado = 1 if (x - px) * -tz + (z - pz) * tx >= 0 else -1  # OSM los pone del lado del paradero
    nx, nz = -tz * lado, tx * lado
    hecho = False
    for atras in (max(hw + 1.7, min(d, hw + 5)), hw + 1.7, hw + 2.3, hw + 3.0, hw + 3.8):
        for corre in (0, 2.5, -2.5, 5, -5):
            cx, cz = px + nx * atras + tx * corre, pz + nz * atras + tz * corre
            pts = [(cx + tx * a + nx * b, cz + tz * a + nz * b) for a in (-2.0, -1.0, 0, 1.0, 2.0) for b in (-0.75, 0, 0.65)]
            esq = [(cx + tx * a + nx * b, cz + tz * a + nz * b) for a, b in ((-2.0, -0.8), (2.0, -0.8), (2.0, 0.75), (-2.0, 0.75))]
            if all(libre(X, Z, 0.05, 1.3) for X, Z in pts) and rect_libre(esq):
                ref.append((cx, cz, giro_de(-nx, -nz))); hecho = True
                break
        if hecho: break
    if not hecho: CUENTA['refugio_sin_lugar'] += 1
for g in junta(ref, 7):
    sale(g[0][0], g[0][1], REFUGIO, g[0][2], len(SALE) % 6)

# ---------- vallas: las vistas en foto ----------
ok = {v['et'] for v in json.load(open(W / 'vallas_ok.json'))}
for i, lon, lat, t in OSM:
    if str(i) not in ok: continue
    x, z = XY(lon, lat); k = calle(x, z, 60)
    q = cerca_libre(x, z, 0.6, 2.0, 3.0)
    if not q or not fuera(x, z): CUENTA['valla_sin_lugar'] += 1; continue
    # la cara de frente a quien viene por la calle: ancho atravesado
    giro = math.atan2(k[3], k[4]) if k else 0.0
    sale(*q, VALLA, giro, i % 6000)

TODOS = SALE
SALE = [o for o in SALE if o[2] in VAN]
Z = 4096
zonas = collections.defaultdict(list)
for o in sorted(SALE): zonas[int(o[0] // Z), int(o[1] // Z)].append(o)
D = W / 'objetos_calle'; D.mkdir(exist_ok=True)
pesos = []
for (i, j), l in zonas.items():
    b = bytearray(struct.pack('<4sI', b'OBJ1', len(l)))
    for x, z, t, giro, p in l:  # posición en decímetros dentro de la zona
        b += struct.pack('<HHBBH', min(Z * 10 - 1, round((x - i * Z) * 10)), min(Z * 10 - 1, round((z - j * Z) * 10)), t, round(giro / (2 * math.pi) * 256) % 256, p)
    c = gzip.compress(bytes(b), 9, mtime=0); (D / f'{i}_{j}.bin').write_bytes(c); pesos.append(len(c))
(D / 'index.json').write_text(json.dumps(sorted(f'{i}_{j}' for i, j in zonas)))
json.dump(SALE, open(W / 'sale.json', 'w'))
nombre = ['semáforo vehicular', 'semáforo peatonal', 'grifo', 'lomo de toro', 'refugio', 'valla']
print({(nombre[k] if isinstance(k, int) else k): v for k, v in sorted(CUENTA.items(), key=str)})
print(len(SALE), 'objetos en', len(pesos), 'zonas;', sum(pesos), 'bytes, la mayor', max(pesos))
