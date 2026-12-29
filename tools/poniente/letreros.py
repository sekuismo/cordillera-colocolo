"""Letreros de calle y señales de tránsito → data/zones/letreros/{ix}_{iz}.json, más un índice.

Esquinas: cruces reales de OpenStreetMap (vías con distinto nombre que comparten nodo). La numeración de cada placa es
la de su cuadra (direcciones de OpenAddresses vía Overture, CC BY 4.0) y el sentido, el oneway de la vía.
Señales: solo las que OpenStreetMap ubica (PARE, ceda el paso, velocidad, paraderos, accesos de Metro, salidas de
autopista y letreros de cerro o parque con nombre). No se inventan señales donde no hay dato.

python -I tools/build_letreros.py VIAS.parquet NODOS.json DIRECCIONES.parquet [--todo]
Por defecto cubre el recorrido (2,5 km en torno a cada punto y 700 m a cada lado de la línea que los une).

Zona: { n: [textos], e: [[x, z, ax, az, bx, bz, estilo, placaA, placaB]], s: [[tipo, x, z, rumbo, dato]] }
  x, z en decímetros desde la esquina de la zona; a y b, dirección (×100) de los dos brazos que forman la esquina.
  placa: [texto, número junto al cruce, número al otro extremo, sentido], 0 si no se sabe el número.
  sentido: 1 se aleja del cruce, -1 llega a él, 2 doble, 3 peatonal, 0 sin dato. rumbo: hacia dónde va quien lee (grados).
"""
import json, math, re, sys, unicodedata
from collections import Counter, defaultdict
from pathlib import Path
import pyarrow.parquet as pq
import pyarrow.compute as pc

W, N, KX, KZ, ZONA = -70.80, -33.05, 92700, 110922, 4096
RECORRIDO = [(-33.4378, -70.6505), (-33.4335, -70.6350), (-33.4255, -70.6150), (-33.4553, -70.5945), (-33.5190, -70.5990), (-33.6096, -70.5756), (-33.6418, -70.3535)]
CLASES = {'trunk', 'primary', 'secondary', 'tertiary', 'residential', 'living_street', 'unclassified', 'pedestrian'}
AVENIDA = {'trunk', 'primary', 'secondary'}
# Estilo por comuna: 0 el del manual (IV-3), sin letrero visto; 1 Santiago; 2 Providencia; 3 Vitacura; 4 La Reina;
# 5 Independencia; 6 Ñuñoa; 7 La Florida; 8 Recoleta; 9 San Miguel; 10 Estación Central; 11 San Bernardo.
ESTILO = {'SANTIAGO': 1, 'PROVIDENCIA': 2, 'VITACURA': 3, 'LA REINA': 4, 'INDEPENDENCIA': 5, 'ÑUÑOA': 6, 'LA FLORIDA': 7, 'RECOLETA': 8, 'SAN MIGUEL': 9, 'ESTACION CENTRAL': 10, 'SAN BERNARDO': 11}
aqui = Path(__file__).resolve().parents[1]  # tools/
SALIDA = Path(sys.argv[4])  # data/poniente: solo se escriben las zonas de índice negativo
args = [a for a in sys.argv[1:4] if not a.startswith('--')]; TODO = '--todo' in sys.argv
mundo = lambda lon, lat: ((lon - W) * KX, (N - lat) * KZ)
ruta = [mundo(lo, la) for la, lo in RECORRIDO]
def dseg(x, z, a, b):
    ex, ez = b[0] - a[0], b[1] - a[1]; t = max(0, min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / (ex * ex + ez * ez or 1)))
    return math.hypot(x - a[0] - ex * t, z - a[1] - ez * t)
def cubre(x, z, m=0):
    return TODO or any(math.hypot(x - p[0], z - p[1]) < 2500 + m for p in ruta) or any(dseg(x, z, p, q) < 700 + m for p, q in zip(ruta, ruta[1:]))

sin = lambda s: ''.join(c for c in unicodedata.normalize('NFD', s.replace('Ñ', '\1')) if not unicodedata.combining(c)).replace('\1', 'Ñ')
def placa(nombre, com):  # como se escribe en las placas vistas: mayúsculas, sin tildes y con eñe
    t = sin(nombre.upper()).replace('’', "'")
    if com in ('SANTIAGO', 'ESTACION CENTRAL', 'PROVIDENCIA') and 'BERNARDO O' in t and 'LIBERTADOR' in t: return "ALAMEDA LIBERTADOR BERNARDO O'HIGGINS"
    t = re.sub(r'^PASEO (AHUMADA|HUERFANOS|ESTADO)$', r'\1', re.sub(r'^CALLE (?=\D)', '', t))
    return re.sub(r'\bAVENIDA\b', 'AV.', t) if com != 'INDEPENDENCIA' else t
RELLENO = {'AVENIDA', 'AV', 'AVDA', 'CALLE', 'PASAJE', 'PSJE', 'PJE', 'PASEO', 'CAMINO', 'DE', 'DEL', 'LA', 'LAS', 'EL', 'LOS', 'Y', 'GENERAL', 'DOCTOR', 'PRESIDENTE'}
clave = lambda s: frozenset(w for w in re.findall(r'[A-ZÑ0-9]+', sin(s.upper())) if w not in RELLENO)
igual = lambda a, b: bool(a and b) and (a <= b or b <= a or len(a & b) * 2 > min(len(a), len(b)) >= 2)

fix = defaultdict(list); f = aqui / 'nombres_calles_correcciones.json'
if f.exists():
    for v in json.loads(f.read_text('utf8')): fix[v[0]].append((v[1], v[2] if len(v) > 2 else None))
def corrige(n, P):
    for a, cerca in fix.get(n, ()):
        if cerca is None or any(dseg(x, z, p, q) < 25 for x, z in cerca for p, q in zip(P, P[1:])): return a
    return n

# --- vías
vias = {}; en_nodo = defaultdict(list); salidas = []
for r in pq.read_table(args[0]).to_batches(20000):
    for vid, tags, g, nodes in zip(*(r.column(c).to_pylist() for c in ('id', 'tags', 'g', 'nodes'))):
        t = dict(tags); h = t.get('highway')
        if h not in CLASES and h not in ('motorway', 'motorway_link', 'trunk_link'): continue
        P = [mundo(lo, la) for lo, la in g]
        if len(P) != len(nodes) or not cubre(*P[0], 400): continue
        ow = -1 if t.get('oneway') == '-1' else 1 if t.get('oneway') in ('yes', 'true', '1') or h.startswith('motorway') or t.get('junction') == 'roundabout' else 0
        v = vias[vid] = dict(h=h, P=P, nodes=nodes, ow=ow, t=t, n=corrige(t['name'], P) if t.get('name') else '')
        for i, k in enumerate(nodes): en_nodo[k].append((vid, i))
        if t.get('destination') and h.endswith('_link'): salidas.append(vid)
print(len(vias), 'vías')

# --- direcciones, en grilla
dirs = defaultdict(list); t = pq.read_table(args[2], columns=['street', 'number', 'address_levels', 'lon', 'lat'])
m = None if TODO else (min(p[1] for p in RECORRIDO) - 0.03, max(p[1] for p in RECORRIDO) + 0.03, min(p[0] for p in RECORRIDO) - 0.03, max(p[0] for p in RECORRIDO) + 0.03)
if not TODO: t = t.filter((pc.field('lon') > m[0]) & (pc.field('lon') < m[1]) & (pc.field('lat') > m[2]) & (pc.field('lat') < m[3]))
for b in t.to_batches(100000):
    for st, nu, lv, lo, la in zip(*(b.column(c).to_pylist() for c in b.schema.names)):
        if st and (nu or '').isdigit():
            x, z = mundo(lo, la)
            if cubre(x, z): dirs[int(x // 64), int(z // 64)].append((clave(st), int(nu), x, z, sin((lv[-1]['value'] if lv else '').upper())))
def cerca(G, x, z):
    i, j = int(x // 64), int(z // 64)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1): yield from G.get((i + a, j + b), ())
def comuna(x, z):
    c = Counter(d[4] for d in cerca(dirs, x, z)); return c.most_common(1)[0][0] if c else ''
fuente = Counter()
def cuadra(nombre, otra, k, a):
    """Largo de la cuadra que sale del nodo k hacia a: hasta el próximo cruce que no sea la otra calzada de la misma avenida."""
    l, vista = 0, set(); p0 = pos[k]
    while l < 200:
        paso = None
        for v, i in en_nodo[k]:
            w = vias[v]
            if w['n'] != nombre: continue
            for d in (1, -1):
                if 0 <= i + d < len(w['P']) and (v, min(i, i + d)) not in vista:
                    q = w['P'][i + d]; u = (q[0] - pos[k][0]) * a[0] + (q[1] - pos[k][1]) * a[1]
                    if u > 0 and (paso is None or u > paso[0]): paso = (u, v, i, d)
        if not paso: break
        _, v, i, d = paso; vista.add((v, min(i, i + d))); k = vias[v]['nodes'][i + d]; l = (pos[k][0] - p0[0]) * a[0] + (pos[k][1] - p0[1]) * a[1]
        if l > 30 and any(vias[o]['n'] not in ('', nombre, otra) and vias[o]['h'] in CLASES for o, _ in en_nodo[k]): break
    return max(25, min(l, 200))
def numeros(nombre, otra, k, x, z, a, lado):
    """Numeración de esa cuadra, del lado del poste (o del otro, si de este no hay): (junto al cruce, al otro extremo)."""
    c0, largo, vistos = clave(nombre), cuadra(nombre, otra, k, a), {}
    for t in range(0, 176, 48):
        for d in cerca(dirs, x + a[0] * t, z + a[1] * t): vistos[d[2], d[3], d[1]] = d
    for s in (1, -1):
        L = []
        for c, n, dx, dz, _ in vistos.values():
            u = (dx - x) * a[0] + (dz - z) * a[1]; w = ((dx - x) * lado[0] + (dz - z) * lado[1]) * s
            if 0 < u < 160 and 0 < w < 45 and igual(c0, c): L.append((u, n))
        if not L or min(L)[0] > largo: continue
        cien = max(q for q in L if q[0] < max(largo, min(L)[0] + 1))[1] // 100  # una calle que muere a media cuadra no corta la centena, como en las placas vistas
        L = [q for q in L if q[0] < largo or q[1] // 100 == cien]
        if len(L) < 2: continue
        L.sort(); par = Counter(n % 2 for _, n in L).most_common(1)[0][0]; L = [q for q in L if q[1] % 2 == par]
        sube = sum((q[1] > p[1]) - (q[1] < p[1]) for p, q in zip(L, L[1:]))  # ¿los números crecen al alejarse?
        v = sorted(n for _, n in L)
        if sube and v[-1] - v[0] < 400: fuente['con número'] += 1; return (v[0], v[-1]) if sube > 0 else (v[-1], v[0])
    fuente['sin número'] += 1; return 0, 0

tramo = defaultdict(list)  # tramos con nombre, por celda
for w in vias.values():
    if not w['n'] or w['h'] not in CLASES: continue
    for p, q in zip(w['P'], w['P'][1:]):
        m = int(math.dist(p, q) // 32) + 1
        for c in {(int((p[0] + (q[0] - p[0]) * i / m) // 64), int((p[1] + (q[1] - p[1]) * i / m) // 64)) for i in range(m + 1)}: tramo[c].append((p, q, 3 if w['h'] == 'pedestrian' else w['ow'], w['n']))

# --- cruces: nodos donde se juntan vías de distinto nombre, agrupados (las dobles calzadas dan varios nodos por cruce)
pares = defaultdict(set)
pos = {}
for k, l in en_nodo.items():
    v, i = l[0]; pos[k] = vias[v]['P'][i]
for k, l in en_nodo.items():
    ns = sorted({vias[v]['n'] for v, _ in l if vias[v]['n'] and vias[v]['h'] in CLASES})
    if len(ns) < 2 or not cubre(*pos[k]): continue
    for i, a in enumerate(ns):
        for b in ns[i + 1:]:
            if clave(a) != clave(b) and not any(re.match('Plaza |Corredor |Acceso |Salida |Retorno |Enlace ', n) for n in (a, b)):  # el contorno de una plaza, un corredor de buses o un enlace no llevan placa
                pares[a, b].add(k)
zonas = defaultdict(lambda: dict(n=[], e=[], s=[])); ntx = defaultdict(dict)
def zona(x, z): return int(x // ZONA), int(z // ZONA)
def texto(k, s):
    d = ntx[k]
    if s not in d: d[s] = len(d); zonas[k]['n'].append(s)
    return d[s]
def brazos(nombre, grupo, cx, cz):
    out = []  # [dir, sentidos, clase, nodo]
    for k in grupo:
        for v, i in en_nodo[k]:
            w = vias[v]
            if w['n'] != nombre or w['h'] not in CLASES or w['t'].get('junction') == 'roundabout': continue
            for paso in (1, -1):
                j, l, p = i, 0, w['P'][i]; q = p; ok = True
                while 0 <= j + paso < len(w['P']) and l < 18:
                    j += paso; l += math.dist(q, w['P'][j]); q = w['P'][j]
                    if w['nodes'][j] in grupo: ok = False; break  # tramo interior del cruce
                if not ok or l < 6: continue
                d = math.dist(p, q)
                if d < 5: continue
                a = ((q[0] - p[0]) / d, (q[1] - p[1]) / d); s = 3 if w['h'] == 'pedestrian' else w['ow'] * paso or 2
                for o in out:
                    if o[0][0] * a[0] + o[0][1] * a[1] > 0.9: o[1].add(s); break
                else: out.append([a, {s}, w['h']])
    return out
flujo = lambda S: next(iter(S)) if len(S) == 1 else 3 if S == {3} else 2
def sentido(nombre, x, z, a, S):
    """Sentido de la calzada que pasa junto a esa esquina: en una avenida con bandejón cada calzada tiene el suyo."""
    for l in (12, 20, 8):
        px, pz, m, s = x + a[0] * l, z + a[1] * l, 14, None
        for p, q, ow, n in cerca(tramo, px, pz):
            if n != nombre: continue
            e = dseg(px, pz, p, q); c = ((q[0] - p[0]) * a[0] + (q[1] - p[1]) * a[1]) / (math.dist(p, q) or 1)
            if e < m and abs(c) > 0.8: m = e; s = 3 if ow == 3 else ow * (1 if c > 0 else -1) or 2
        if s: return s
    return flujo(S)
hechos = set(); cuenta = Counter()
for (na, nb), ks in sorted(pares.items()):
    ks = sorted(ks)
    while ks:
        g = {ks.pop(0)}; crece = True
        while crece:
            nuevos = [k for k in ks if any(math.dist(pos[k], pos[q]) < 32 for q in g)]; crece = bool(nuevos); g.update(nuevos); ks = [k for k in ks if k not in g]
        cx = sum(pos[k][0] for k in g) / len(g); cz = sum(pos[k][1] for k in g) / len(g)
        A, B = brazos(na, g, cx, cz), brazos(nb, g, cx, cz); S = []
        for a in A:
            for b in B:
                se = abs(a[0][0] * b[0][1] - a[0][1] * b[0][0])
                if se > 0.55: S.append((se, a, b))
        if not S: continue
        com = comuna(cx, cz); est = ESTILO.get(com, 0)
        # La esquina: la del ángulo más recto; a igualdad, la que queda a mano derecha de quien llega por la calle B.
        S.sort(key=lambda s: (-round(s[0], 1), -(s[1][0][0] * s[2][0][1] - s[1][0][1] * s[2][0][0]), s[1][0][0]))
        usar = [S[0]]
        if any(s[2] in AVENIDA for s in A + B):  # con avenida, un segundo poste en la esquina opuesta
            o = min(S, key=lambda s: (s[1][0][0] + s[2][0][0]) * (S[0][1][0][0] + S[0][2][0][0]) + (s[1][0][1] + s[2][0][1]) * (S[0][1][0][1] + S[0][2][0][1]))
            if o is not S[0]: usar.append(o)
        for _, a, b in usar:
            u, v = a[0], b[0]; k = max(g, key=lambda k: (pos[k][0] - cx) * (u[0] + v[0]) + (pos[k][1] - cz) * (u[1] + v[1])); x, z = pos[k]
            Z = zona(x, z); key = (round(x / 6), round(z / 6), round(u[0]), round(u[1]), round(v[0]), round(v[1]))
            if key in hechos: continue
            hechos.add(key); pl = []
            for nom, cruza, d, otro in ((na, nb, a, v), (nb, na, b, u)):
                i, j = numeros(nom, cruza, k, x, z, d[0], otro); pl.append([texto(Z, placa(nom, com)), i, j, sentido(nom, x, z, d[0], d[1])])
            zonas[Z]['e'].append([round((x - Z[0] * ZONA) * 10), round((z - Z[1] * ZONA) * 10), *(round(c * 100) for c in (*u, *v)), est, *pl]); cuenta[com or '(sin comuna)'] += 1

# --- señales
estaciones = []; sen = Counter()
def pon(tipo, x, z, rumbo, dato=0):
    Z = zona(x, z); zonas[Z]['s'].append([tipo, round((x - Z[0] * ZONA) * 10), round((z - Z[1] * ZONA) * 10), round(rumbo) % 360, texto(Z, dato) if isinstance(dato, str) else dato]); sen[tipo] += 1
rumbo = lambda dx, dz: math.degrees(math.atan2(dx, dz))
def tangente(k):  # vía rodada que pasa por el nodo, y su dirección en el sentido en que está dibujada
    l = [(v, i) for v, i in en_nodo.get(k, ()) if vias[v]['h'] != 'pedestrian']
    if not l: return None
    v, i = l[0]; P = vias[v]['P']; a, b = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]
    return vias[v], i, b[0] - a[0], b[1] - a[1]
def velocidad(t, x, z, dx, dz):
    if (t.get('maxspeed') or '').isdigit(): pon(2, x, z, rumbo(dx, dz), int(t['maxspeed']))
rodada = defaultdict(list)
for w in vias.values():
    if w['h'] == 'pedestrian': continue
    for p, q in zip(w['P'], w['P'][1:]):
        for c in {(int((p[0] + (q[0] - p[0]) * i / 8) // 64), int((p[1] + (q[1] - p[1]) * i / 8) // 64)) for i in range(9)}: rodada[c].append((p, q, w['ow']))
carteles = {p[0] for f in (SALIDA / 'zones' / 'pois').glob('*_*.json') for p in json.loads(f.read_text('utf8'))}  # los que ya pone signs.js
nodos = []
for l in open(args[1], encoding='utf8'):
    o = json.loads(l); t = {q['key']: q['value'] for q in o['tags']}; x, z = mundo(o['lon'], o['lat']); nodos.append((o['id'], x, z, t))
    if t.get('railway') == 'station' and t.get('subway') == 'yes' and t.get('name'): estaciones.append((x, z, t['name']))
for k, x, z, t in nodos:
    if not cubre(x, z): continue
    h = t.get('highway')
    if h in ('stop', 'give_way') or t.get('traffic_sign') == 'maxspeed':
        r = tangente(k)
        if not r and not h:  # señal anotada al borde: manda la vía más cercana, y mira a quien la tiene a su derecha
            m, best = 22, None
            for q in cerca(rodada, x, z):
                e = dseg(x, z, q[0], q[1])
                if e < m: m, best = e, q
            if best:
                (px, pz), (qx, qz), ow = best; dx, dz = qx - px, qz - pz; der = dx * (z - pz) - dz * (x - px) > 0
                if not ow or (ow > 0) == der: s = ow or (1 if der else -1); velocidad(t, x, z, dx * s, dz * s)
            continue
        if not r: continue
        w, i, dx, dz = r; d = t.get('direction') or t.get('traffic_sign:direction')
        s = w['ow'] or (1 if d == 'forward' else -1 if d == 'backward' else 0)  # en una vía de un sentido manda el sentido
        if not s and h:  # sin dato: la señal mira a quien llega al cruce más cercano sobre la misma vía
            c = [(abs(j - i), 1 if j > i else -1) for j, q in enumerate(w['nodes']) if j != i and len({v for v, _ in en_nodo[q]}) > 1]
            s = min(c)[1] if c else 0
        if not s: continue
        if h: pon(0 if h == 'stop' else 1, x, z, rumbo(dx * s, dz * s))
        else: velocidad(t, x, z, dx * s, dz * s)
    elif h == 'bus_stop' and t.get('ref') and 'Metropolitana' in t.get('network', ''): pon(3, x, z, 0, f"{t['ref']}|{t.get('ref_name') or t.get('name', '')}|{t.get('route_ref', '')}")
    elif t.get('railway') == 'subway_entrance':
        e = min(estaciones, key=lambda e: math.hypot(e[0] - x, e[1] - z), default=None)
        if e and math.hypot(e[0] - x, e[1] - z) < 350: pon(4, x, z, 0, e[2])
    elif t.get('information') in ('guidepost', 'board') and t.get('name') and t['name'] not in carteles: pon(6, x, z, 0, t['name'])
tramos = {(vias[v]['nodes'][-1], vias[v]['t']['destination']) for v in salidas}
for v in salidas:  # el panel va donde nace el ramal, a la derecha de la autopista
    w = vias[v]; P = w['P']; q = next((p for p in P if math.dist(p, P[0]) > 25), P[-1])
    if cubre(*P[0]) and (w['nodes'][0], w['t']['destination']) not in tramos:  # azul si sale de una autopista; verde si se lee desde una calle
        pon(5 if all(vias[o]['h'] in ('motorway', 'motorway_link') for o, _ in en_nodo[w['nodes'][0]]) else 7, *P[0], rumbo(q[0] - P[0][0], q[1] - P[0][1]), w['t']['destination'])

sal = SALIDA / 'zones' / 'letreros'; sal.mkdir(parents=True, exist_ok=True)
zonas = {k: v for k, v in zonas.items() if k[0] < 0}
for f in sal.glob('*.json'): f.unlink()
tot = 0
for (ix, iz), d in sorted(zonas.items()):
    b = json.dumps(d, ensure_ascii=False, separators=(',', ':')) + '\n'; tot += len(b.encode()); (sal / f'{ix}_{iz}.json').write_bytes(b.encode())
(SALIDA / 'letreros_index.json').write_bytes((json.dumps([f'{a}_{b}' for a, b in sorted(zonas)], separators=(',', ':')) + '\n').encode())
print(f'{len(zonas)} zonas, {tot / 1e6:.2f} MB'); print('postes', sum(cuenta.values()), dict(cuenta.most_common())); print('placas', dict(fuente))
print('señales', {('PARE', 'ceda', 'velocidad', 'paradero', 'metro', 'autopista', 'cerro o parque', 'salida')[k]: v for k, v in sorted(sen.items())})
