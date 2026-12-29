# data/autopistas.bin: pórticos de TAG y plazas de peaje, letreros de destino y pantallas acústicas. Desde la raíz:
#   python -B tools/calles/autopistas.py <chile.osm.pbf> <salida.bin> <casas>
# <casas>: carpeta de `node tools/huella/dorada.mjs . h.json --datos <casas>`. Rehacer si cambian las calles o las casas.
# Los letreros van donde Mapillary detectó un marco de pórtico sobre esa calzada, si hay uno (autopistas_marcos.json,
# autopistas_marcos.py; campo m).
# Una salida va sobre la calzada (pórtico o bandera) solo si Mapillary vio un marco ahí; si no, en postes al lado.
# Datos: © colaboradores de OpenStreetMap (ODbL); marcos de Mapillary (CC BY-SA 4.0), y lo que sale de ellos igual.
# gzip de JSON: {"e": [estructuras], "p": [pantallas]}. Estructura: k ('tag', 'peaje', 'letrero'), x, z, tx, tz (sentido de
# marcha), b (1 si va sobre puente), i, d (patas: distancia del eje a la izquierda y a la derecha; null = sin pata), s
# (planchas: o centro, w ancho, h alto, c 'a' azul o 'v' verde, cab encabezado, l líneas, r rutas, f flechas, x lugar de
# las flechas hacia abajo), n (número de OSM, para revisar).
# El lugar de los pórticos de TAG es el de OSM. Los textos son los de OSM, sin agregar nada; dónde se pone cada letrero
# (antes de la salida o sobre las pistas) es supuesto cuando no hay marco visto.
import sys, json, math, gzip, pathlib, collections, re
import numpy as np, shapely, duckdb
sys.dont_write_bytecode = True; sys.path.insert(0, 'tools/cierres'); import comun as c
c.D = pathlib.Path('data').resolve()

PBF, SALIDA, CASAS = sys.argv[1], pathlib.Path(sys.argv[2]), pathlib.Path(sys.argv[3])
AFUERA, PATA = 1.4, 0.35   # la pata va a 1,4 m del borde de la calzada; radio de la pata
RAPIDAS = ('motorway', 'motorway_link', 'trunk', 'trunk_link')
M = json.loads((c.D / 'manifest.json').read_text(encoding='utf8'))['core']
dentro = lambda p: 50 < p[0] < M['sizeX'] - 50 and 50 < p[1] < M['sizeZ'] - 50

# ---------- OpenStreetMap ----------
con = duckdb.connect(); con.execute("install spatial; load spatial; set threads=4; set memory_limit='3GB'")
con.execute(f"""create table w as select id, refs, tags from ST_ReadOSM('{PBF}') where kind='way' and
  (tags['highway'] in ('motorway','motorway_link','trunk','trunk_link','primary','primary_link','secondary','secondary_link','tertiary','tertiary_link','unclassified','residential','service')
   and (tags['highway'] not in ('unclassified','residential','service') or tags['destination'] is not null)
   or tags['wall']='noise_barrier' or tags['barrier']='noise_barrier')""")
con.execute(f"create table n as select id, lon, lat, tags from ST_ReadOSM('{PBF}') where kind='node' and lon between -70.81 and -69.6 and lat between -34.31 and -33.04")
XZ = lambda lo, la: ((lo + 70.8) * 92700, (-33.05 - la) * 110922)
N = {i: XZ(lo, la) for i, lo, la in con.execute("with r as (select distinct unnest(refs) i from w) select n.id, lon, lat from n join r on n.id=r.i").fetchall()}
V = {i: (list(refs), dict(t)) for i, refs, t in con.execute("select id, refs, tags from w order by id").fetchall() if all(r in N for r in refs)}
PUNTOS = {i: (XZ(lo, la), dict(t)) for i, lo, la, t in con.execute("select id, lon, lat, tags from n where tags['highway'] in ('toll_gantry','motorway_junction') or tags['barrier']='toll_booth' order by id").fetchall()}

def un_sentido(t):
    return t.get('oneway') in ('yes', '1', '-1') or (t.get('highway') == 'motorway' and t.get('oneway') != 'no') or t.get('junction') == 'roundabout'
ENTRA, SALE, EN = collections.defaultdict(list), collections.defaultdict(list), collections.defaultdict(list)
for i, (refs, t) in V.items():
    if not t.get('highway'): continue
    if t.get('oneway') == '-1': refs.reverse()
    for k, r in enumerate(refs):
        EN[r].append((i, k))
        if k: ENTRA[r].append((i, k))
        if k < len(refs) - 1: SALE[r].append((i, k))

# ---------- calles y casas del juego ----------
S = c.calles()
T = shapely.STRtree(shapely.linestrings(S[:, :4].reshape(-1, 2, 2))); HW = S[:, 4]; HWMAX = float(HW.max())
infra = json.loads((c.D / 'infra.json').read_text(encoding='utf8'))
PUENTES = [(np.array(f, float).reshape(-1, 2) / 10, abs(w) / 20) for w, f in infra['bridges']]
TP = shapely.STRtree(shapely.linestrings(np.concatenate([p for p, _ in PUENTES]), indices=np.repeat(np.arange(len(PUENTES)), [len(p) for p, _ in PUENTES])))
_casas = {}
def casas(z):
    if z not in _casas:
        b, _ = c.zona(z); f = CASAS / f'{z[0]}_{z[1]}.casas.f64'; a = np.fromfile(f).reshape(-1, 5) if f.exists() else np.zeros((0, 5)); a = a[a[:, 3] < 0]
        if len(a):
            b = b[shapely.STRtree(shapely.points(a[:, :2])).query_nearest(shapely.points(b[:, :2]), return_distance=True, all_matches=False)[1] > 9] if len(b) else b
            b = np.vstack([b, np.c_[a[:, :2], np.floor(-a[:, 3] / 1000) / 10, (-a[:, 3] % 1000) / 10, -a[:, 2]]])
        _casas[z] = shapely.STRtree(c.rects(b)) if len(b) else None
    return _casas[z]

def pisa(p, r):
    """el círculo (p, r) toca una calzada o una casa"""
    pt = shapely.Point(p)
    i = T.query(pt, predicate='dwithin', distance=HWMAX + r)
    if len(i) and (shapely.distance(pt, T.geometries[i]) < HW[i] + r).any(): return True
    t = casas((int(p[0] // 4096), int(p[1] // 4096)))
    return t is not None and len(t.query(pt, predicate='dwithin', distance=r)) > 0

def calzada(P, t, ancho_min=2.0):
    """de qué a qué distancia a la derecha del eje llega la calzada que pasa por P en el sentido t (incluye pistas pegadas)"""
    n = np.array([-t[1], t[0]]); iv = []
    for k in T.query(shapely.Point(P), predicate='dwithin', distance=26):
        a, b, hw = S[k, 0:2], S[k, 2:4], HW[k]
        u = b - a; l = np.hypot(*u)
        if hw < ancho_min or l < .01: continue
        u /= l
        if abs(u @ t) < .86: continue
        s = (P - a) @ u
        if s < -1.5 or s > l + 1.5: continue
        o = (a + u * np.clip(s, 0, l) - P) @ n
        iv.append((o - hw, o + hw))
    if not iv: return None
    base = min(iv, key=lambda q: max(q[0], -q[1], 0))
    if max(base[0], -base[1], 0) > 4: return None
    L, R = base
    for _ in range(4):
        for a, b in iv:
            if a < R + 1.2 and b > L - 1.2: L, R = min(L, a), max(R, b)
    return float(L), float(R)

def pata(P, n, borde, s):
    """primer lugar libre para la pata desde el borde hacia afuera (s = ±1); None si no hay en 9 m"""
    for k in range(19):
        d = borde + s * (AFUERA + .5 * k)
        if not pisa(P + n * d, PATA + .25): return d
    return None

def bajo_puente(P, n, L, R):
    g = shapely.LineString([P + n * (L - 2), P + n * (R + 2)])
    for i in TP.query(g, predicate='dwithin', distance=12):
        if shapely.distance(g, TP.geometries[i]) < PUENTES[i][1] + 1.0: return True
    return False

def camina(via, k, d, atras=True):
    """punto a d metros de V[via][k] siguiendo la vía (hacia atrás o adelante), con su sentido de marcha"""
    refs, t = V[via]; p = np.array(N[refs[k]])
    visto = {via}
    while True:
        j = k - 1 if atras else k + 1
        if j < 0 or j >= len(refs):
            cand = [(v, q) for v, q in (ENTRA if atras else SALE)[refs[k]] if v not in visto]
            if not cand: return None
            u = None
            # la que sigue más derecho, y primero las rápidas
            cand.sort(key=lambda x: (V[x[0]][1].get('highway') not in ('motorway', 'trunk'), x[0]))
            via, k = cand[0]; visto.add(via); refs, t = V[via]; continue
        q = np.array(N[refs[j]]); l = np.hypot(*(q - p))
        if l >= d and l > .01:
            P = p + (q - p) * (d / l); u = (p - q) if atras else (q - p)
            return P, u / np.hypot(*u), via, t
        d -= l; p = q; k = j

def sobre_puente(t): return t.get('bridge', 'no') != 'no'
E, DESCARTE = [], collections.Counter()

def estructura(kind, via, k, P, u, planchas, osm, portico=True, mueve=(0, 8, -8, 16, -16, 24, -24)):
    t = V[via][1]
    if t.get('tunnel', 'no') not in ('no', 'building_passage'): DESCARTE['túnel'] += 1; return None
    for m in mueve:
        Q, v = P, u
        if m:
            r = camina(via, k, m) if m > 0 else camina(via, k, -m, False)
            if not r: continue
            Q = P - u * m  # el eje se corre por la misma recta: la vía ya dio el punto
            Q, v = r[0], r[1]
        if not dentro(Q): DESCARTE['fuera del recuadro'] += 1; return None
        cz = calzada(Q, v)
        if not cz: continue
        L, R = cz; n = np.array([-v[1], v[0]])
        if not sobre_puente(t) and bajo_puente(Q, n, L, R): continue
        i = pata(Q, n, L, -1) if portico else None
        d = pata(Q, n, R, 1)
        if portico and (i is None or d is None):
            if i is None and d is None: continue
        if not portico and d is None:
            continue
        e = {'k': kind, 'x': round(float(Q[0]), 2), 'z': round(float(Q[1]), 2), 'tx': round(float(v[0]), 4), 'tz': round(float(v[1]), 4),
             'b': int(sobre_puente(t)), 'i': None if i is None else round(i, 2), 'd': None if d is None else round(d, 2), 'n': osm, 'L': round(L, 2), 'R': round(R, 2)}
        if planchas: e['s'] = planchas
        E.append(e); return e
    DESCARTE['sin calzada, sin lugar para las patas o bajo un puente'] += 1
    return None

print("datos leídos", flush=True)
# ---------- pórticos de TAG ----------
for i, (p, t) in sorted(PUNTOS.items()):
    if t.get('highway') != 'toll_gantry' or not dentro(p): continue
    en = sorted(EN.get(i, []), key=lambda x: V[x[0]][1].get('highway') not in RAPIDAS)
    if not en: DESCARTE['pórtico sin vía'] += 1; continue
    via, k = en[0]; refs = V[via][0]
    a, b = N[refs[max(k - 1, 0)]], N[refs[min(k + 1, len(refs) - 1)]]
    u = np.array(b) - np.array(a); u /= np.hypot(*u) or 1
    # no se corre: el lugar es el dato
    estructura('tag', via, k, np.array(p), u, None, i, mueve=(0,))

# ---------- marcos de pórtico que Mapillary vio (autopistas_marcos.py): dicen dónde está el letrero ----------
MARCOS = []
f = pathlib.Path('tools/calles/autopistas_marcos.json')
if not f.exists(): f = pathlib.Path(sys.argv[0]).resolve().with_name('autopistas_marcos.json')
if f.exists():
    tag = [p for p, t in PUNTOS.values() if t.get('highway') == 'toll_gantry']
    grupos_m = []
    for p in json.loads(f.read_text()):
        for g in grupos_m:
            if math.dist(p, g[0]) < 20:
                g[1].append(p); g[0] = list(np.mean(g[1], axis=0)); break
        else: grupos_m.append([p, [p]])
    # una detección suelta no basta (su lugar baila decenas de metros): se piden dos o más
    buenos = [g for g in grupos_m if len(g[1]) >= 2 and not any(math.dist(g[0], q) < 40 for q in tag)]
    MARCOS = [g[0] for g in buenos]; VECES = [len(g[1]) for g in buenos]
TM = shapely.STRtree(shapely.points(MARCOS)) if MARCOS else None
# para saber si por ahí hay algo sobre la calzada basta una detección suelta
SUELTOS = shapely.STRtree(shapely.points(json.loads(f.read_text()))) if f.exists() else None
def hay_marco(P): return SUELTOS is not None and len(SUELTOS.query(shapely.Point(P), predicate='dwithin', distance=40)) > 0
def marco(via, k, ideal, desde, hasta):
    """el marco sobre esta calzada, entre `desde` y `hasta` metros antes de V[via][k]: el más visto y cercano a `ideal`"""
    if TM is None: return None
    mejor = None
    for d in range(desde, hasta + 1, 8):
        r = camina(via, k, d) if d > 0 else camina(via, k, -d, False) if d < 0 else None
        if not r: continue
        P, u = r[0], r[1]
        cerca = TM.query(shapely.Point(P), predicate='dwithin', distance=22)
        if not len(cerca): continue
        cz = calzada(P, u)
        if not cz: continue
        n = np.array([-u[1], u[0]])
        for j in cerca:
            a = (np.array(MARCOS[j]) - P) @ u; l = (np.array(MARCOS[j]) - P) @ n
            if abs(a) > 4.5 or not cz[0] - 3 <= l <= cz[1] + 3: continue
            nota = VECES[j] / (1 + abs(d - ideal) / 120)
            if mejor is None or nota > mejor[0]: mejor = (nota, P, u, int(j), d)
    return mejor
USADOS = {}
print('marcos', len(MARCOS), flush=True)

# ---------- plazas de peaje: un techo con pórtico por sentido ----------
cab = [(i, p) for i, (p, t) in sorted(PUNTOS.items()) if t.get('barrier') == 'toll_booth' and dentro(p)]
hechas = []
for i, p in cab:
    en = sorted(EN.get(i, []), key=lambda x: V[x[0]][1].get('highway') not in RAPIDAS)
    if not en or V[en[0][0]][1].get('highway') not in RAPIDAS + ('primary',): continue
    via, k = en[0]; refs = V[via][0]
    u = np.array(N[refs[min(k + 1, len(refs) - 1)]]) - np.array(N[refs[max(k - 1, 0)]]); u /= np.hypot(*u) or 1
    if any(math.dist(p, q) < 45 and u @ v > .8 for q, v in hechas): continue
    if estructura('peaje', via, k, np.array(p), u, None, i, mueve=(0,)): hechas.append((p, u))

# ---------- textos ----------
def partes(x): return [s.strip() for s in (x or '').split(';') if s.strip()]
def limpia(l):
    out = []
    for s in l:
        if s.lower() not in [o.lower() for o in out]: out.append(s)
    return out
def texto(t, suf=''):
    l = limpia(partes(t.get('destination' + suf)) + partes(t.get('destination:street' + suf)) + partes(t.get('destination:to' + suf)) + partes(t.get('destination:street:to' + suf)))
    r = limpia(partes(t.get('destination:ref' + suf)) + partes(t.get('destination:ref:to' + suf)))
    return l[:3], r[:3]
def numero(x): return x if x and re.fullmatch(r'[0-9]{1,3}[ -]?[A-Za-z]?', x) else None

print("tag y peajes", len(E), flush=True)
# ---------- letreros sobre las pistas (destination:lanes) ----------
def grupos(x):
    g = []
    for k, q in enumerate(x.split('|')):
        q = ';'.join(partes(q))
        if g and g[-1][0] == q: g[-1][2] = k
        else: g.append([q, k, k])
    return g, x.count('|') + 1
def salidas_adelante(via, largo=600):
    """textos de los enlaces que salen de la vía o de su continuación en los próximos metros"""
    refs = V[via][0]; out = []; d = 0; visto = set()
    while via not in visto and d < largo:
        visto.add(via)
        for a, b in zip(refs, refs[1:]):
            d += math.dist(N[a], N[b])
            for v, k in SALE[b]:
                if v != via and V[v][1].get('highway', '').endswith('_link'):
                    l, r = texto(V[v][1]); out += l + r
        sig = [v for v, k in SALE[refs[-1]] if not V[v][1].get('highway', '').endswith('_link')]
        if not sig: break
        via = sig[0]; refs = V[via][0]
    return {s.lower() for s in out}

PORT = []
for i, (refs, t) in V.items():
    x = t.get('destination:lanes') or t.get('destination:lanes:forward')
    xr = t.get('destination:ref:lanes'); xs = t.get('destination:street:lanes')
    if not x and not xs: continue
    if not t.get('highway'): continue
    g, npis = grupos(x or xs)
    if not any(q for q, _, _ in g) or npis > 7: continue
    largo = sum(math.dist(N[a], N[b]) for a, b in zip(refs, refs[1:]))
    # el pórtico va sobre el tramo que trae el dato: a 150 m de su final si es largo, a la mitad si es corto
    ideal = int(min(150, largo / 2))
    r = camina(i, len(refs) - 1, ideal)
    if not r: continue
    P, u = r[0], r[1]
    mm = marco(i, len(refs) - 1, ideal, -100, int(min(largo + 150, 600)))
    if mm: P, u = mm[1], mm[2]
    if not dentro(P): continue
    if any(math.dist(P, q) < 180 and u @ v > .8 for q, v in PORT): continue
    cz = calzada(P, u)
    if not cz: continue
    L, R = cz; ancho = R - L
    sal = salidas_adelante(i)
    pl = []
    for q, a, b in g:
        if not q: continue
        lin = partes(q)
        es_sal = len(g) > 1 and a > 0 and any(s.lower() in sal for s in lin)
        rutas = []
        limpias = []
        for s in lin:
            m = re.match(r'^(.*?)\s*-\s*Ruta\s+(\S+(?: Norte| Sur)?)$', s)
            limpias.append(m.group(1) if m else s)
            if m: rutas.append(m.group(2).split()[0])
        if xr:
            yy = xr.split('|')
            if len(yy) == npis: rutas += partes(yy[a])
        cx = L + ancho * (a + b + 1) / 2 / npis
        w = max(3.4, min(8.5, ancho * (b - a + 1) / npis - .25, .36 * max(map(len, limpias)) + 2.2))
        w = max(3.4, min(8.5, .34 * max(map(len, limpias)) + 1.6, max(ancho * (b - a + 1) / npis - .2, .26 * max(map(len, limpias)) + 1.0)))
        p = {'o': cx, 'w': round(w, 2), 'h': round(1.15 + .62 * min(len(limpias), 3), 2), 'c': 'v' if es_sal else 'a', 'l': limpias[:3], 'r': limpia(rutas)[:3],
             'f': 'r' if es_sal else 'd'}
        if not es_sal: p['x'] = [round((L + ancho * (j + .5) / npis - cx) / w, 3) for j in range(a, b + 1)]
        pl.append(p)
    if not pl: continue
    # que no se monten: se separan desde el centro
    for _ in range(8):
        for a, b in zip(pl, pl[1:]):
            falta = (a['w'] + b['w']) / 2 + .25 - (b['o'] - a['o'])
            if falta > 0: a['o'] -= falta / 2; b['o'] += falta / 2
    for p in pl: p['o'] = round(p['o'], 2); p.pop('x', None) if 'x' in p and any(abs(v) > .48 for v in p['x']) else None
    e = estructura('letrero', i, len(refs) - 1, P, u, pl, i, mueve=(0,) if mm else (0, 10, -10, 22, -22))
    if e and mm: e['m'] = 1; USADOS[mm[3]] = e
    if e: PORT.append((np.array([e['x'], e['z']]), np.array([e['tx'], e['tz']])))

# ---------- letreros de salida (destino de los enlaces) ----------
def origen(via):
    """la bifurcación donde empieza el enlace: (vía de llegada, índice del nudo en ella, nudo, primera vía del enlace)"""
    v = via
    for _ in range(12):
        nudo = V[v][0][0]
        ent = [(a, k) for a, k in ENTRA[nudo] if a != v]
        sal = [a for a, k in SALE[nudo] if a != v]
        sigue = [a for a, k in ENTRA[nudo] if k < len(V[a][0]) - 1]
        if ent and (sal or sigue):
            ent.sort(key=lambda x: (V[x[0]][1].get('highway', '').endswith('_link'), x[0]))
            return ent[0][0], ent[0][1], nudo, v
        if len(ent) != 1: DESCARTE['enlace sin llegada'] += 1; return None
        v = ent[0][0]
        if texto(V[v][1])[0]: DESCARTE['tramo que repite el anuncio del anterior'] += 1; return None
    DESCARTE['enlace sin bifurcación'] += 1; return None

SAL = []
for i, (refs, t) in sorted(V.items()):
    hw = t.get('highway', '')
    if not hw.endswith('_link'): continue
    lin, rut = texto(t)
    o = None
    if not lin and not rut:
        nudo = PUNTOS.get(refs[0])
        if nudo and nudo[1].get('highway') == 'motorway_junction':
            lin = partes(nudo[1].get('destination') or nudo[1].get('name'))[:2]
        if not lin: continue
    o = origen(i)
    if not o: continue
    via, k, nudo, enlace = o
    tv = V[via][1]; rapida = tv.get('highway') in RAPIDAS or hw in ('motorway_link', 'trunk_link')
    if not rapida and tv.get('highway') == 'residential': continue
    r = camina(via, k, 25 if rapida else 8)
    if not r: continue
    P, u = r[0], r[1]
    mm = marco(via, k, 40, 0, 160) if rapida else None  # más atrás son avisos previos ("a 500 m"), no el de la flecha
    if mm: P, u = mm[1], mm[2]
    if not dentro(P): continue
    # ¿el enlace se va por la derecha o por la izquierda?
    q = camina(enlace, 0, 45, False) or camina(enlace, 0, 20, False)
    n = np.array([-u[1], u[0]])
    lado = 1 if q is None or (q[0] - np.array(N[nudo])) @ n >= -1.0 else -1
    ref = numero((PUNTOS.get(nudo) or (None, {}))[1].get('ref')) or numero(t.get('junction:ref'))
    lin = [s for s in lin if len(s) <= 34]
    if not lin and not rut: continue
    clave = (tuple(s.lower() for s in lin), tuple(rut))
    if any(c2 == clave and math.dist(P, q2) < 300 for c2, q2, _ in SAL): continue
    largo = max([len(s) for s in lin] + [8])
    w = max(2.6, min(6.0, .30 * largo + 1.2)); h = 1.1 + .62 * max(len(lin), 1) + (.55 if ref else 0)
    if not rapida: w, h = round(w * .55, 2), round(h * .55, 2)
    plancha = {'w': round(w, 2), 'h': round(h, 2), 'c': 'v' if rapida else 'a', 'l': lin, 'r': rut, 'f': 'r' if lado > 0 else 'l'}
    if ref: plancha['cab'] = 'Salida ' + ref
    # si ya hay un pórtico de pistas al lado, la salida va colgada de él (o ya está dicha ahí)
    junto = None
    for e in E:
        alcance = (60 if mm else 220) if e['k'] == 'letrero' else 45 if e['k'] == 'bandera' else 0
        if math.hypot(e['x'] - P[0], e['z'] - P[1]) < alcance and e['tx'] * u[0] + e['tz'] * u[1] > .8: junto = e; break
    if mm and mm[3] in USADOS: junto = USADOS[mm[3]]
    if junto:
        dichos = {s.lower() for p in junto['s'] for s in p['l']}
        if junto['k'] == 'bandera':
            # dos salidas en el mismo brazo: la segunda va hacia adentro, para que no queden encima
            if not any(s.lower() in dichos for s in lin) and len(junto['s']) < 3:
                q = 1 if junto['d'] > 0 else -1
                borde = min(q * p['o'] - p['w'] / 2 for p in junto['s'])
                plancha['o'] = round(q * (borde - plancha['w'] / 2 - .25), 2); junto['s'].append(plancha)
        elif not any(s.lower() in dichos for s in lin):
            p0 = junto['s'][-1] if lado > 0 else junto['s'][0]
            plancha['o'] = round(p0['o'] + lado * ((p0['w'] + plancha['w']) / 2 + .25), 2)
            junto['s'].insert(len(junto['s']) if lado > 0 else 0, plancha)
        elif ref:
            for p in junto['s']:
                if p['c'] == 'v' and 'cab' not in p: p['cab'] = 'Salida ' + ref; p['h'] = round(p['h'] + .55, 2); break
        SAL.append((clave, P, i)); continue
    if not rapida or (not mm and not hay_marco(P)):
        # en calle, o donde nunca se vio un marco: tablero en postes al lado, fuera de la calzada
        cz = calzada(P, u)
        if not cz: continue
        nd = pata(P, n * lado, cz[1] if lado > 0 else -cz[0], 1)
        if nd is None or nd > 14 or any(pisa(P + n * lado * (nd + k * plancha['w']), .2) for k in (0.25, .5, .75, 1)): DESCARTE['salida sin lugar al lado'] += 1; continue
        plancha['o'] = round(lado * (nd + plancha['w'] / 2 - .25), 2)
        E.append({'k': 'poste', 'x': round(float(P[0]), 2), 'z': round(float(P[1]), 2), 'tx': round(float(u[0]), 4), 'tz': round(float(u[1]), 4), 'b': int(sobre_puente(tv)),
                  'i': None, 'd': round(lado * nd, 2), 'n': i, 's': [plancha]})
        SAL.append((clave, P, i)); continue
    cz = calzada(P, u)
    if not cz: continue
    if mm:
        # Mapillary vio un marco sobre la calzada: pórtico ahí, con la salida a su lado
        plancha['o'] = round((cz[1] - plancha['w'] / 2) if lado > 0 else (cz[0] + plancha['w'] / 2), 2)
        e = estructura('letrero', via, k, P, u, [plancha], i, mueve=(0,))
        if e: e['m'] = 1; USADOS[mm[3]] = e; SAL.append((clave, P, i)); continue
    # bandera: la pata al lado de la salida y el tablero sobre la pista de ese lado
    ee = None
    for m in (0, 12, -12, 25):
        r2 = camina(via, k, 25 + m)
        if not r2: continue
        Q, v = r2[0], r2[1]; nn = np.array([-v[1], v[0]])
        cz = calzada(Q, v)
        if not cz or (not sobre_puente(tv) and bajo_puente(Q, nn, *cz)): continue
        borde = cz[1] if lado > 0 else -cz[0]
        nd = pata(Q, nn * lado, borde, 1)
        if nd is None: continue
        plancha['o'] = round(lado * (borde - plancha['w'] / 2 + .6), 2)
        ee = {'k': 'bandera', 'x': round(float(Q[0]), 2), 'z': round(float(Q[1]), 2), 'tx': round(float(v[0]), 4), 'tz': round(float(v[1]), 4), 'b': int(sobre_puente(tv)),
              'i': None, 'd': round(lado * nd, 2), 'n': i, 's': [plancha]}
        E.append(ee); break
    if ee: SAL.append((clave, P, i))
    else: DESCARTE['salida sin lugar'] += 1

print("letreros", len(E), flush=True)
# ---------- pantallas acústicas ----------
PANT = []
for i, (refs, t) in sorted(V.items()):
    if t.get('wall') != 'noise_barrier' and t.get('barrier') != 'noise_barrier': continue
    p = np.array([N[r] for r in refs]); d = np.diff(p, axis=0); l = np.hypot(*d.T); e = np.r_[0, np.cumsum(l)]
    if e[-1] < 4: continue
    s = np.linspace(0, e[-1], max(1, int(round(e[-1] / 3.0))) + 1); Q = np.c_[np.interp(s, e, p[:, 0]), np.interp(s, e, p[:, 1])]
    # de qué lado está la calle: ahí mira (y se corre 25 cm, para tapar el muro de 2 m que ya dibuja rejas.js)
    voto = 0
    for a, b in zip(Q, Q[1:]):
        m = (a + b) / 2; u = (b - a) / (np.hypot(*(b - a)) or 1); nn = np.array([-u[1], u[0]])
        for dd in (5, 10, 18):
            for sg in (1, -1):
                if len(T.query(shapely.Point(m + nn * sg * dd), predicate='dwithin', distance=3.0)): voto += sg * (20 - dd)
    lado = 1 if voto >= 0 else -1
    run = []
    def cierra():
        if len(run) > 1: PANT.append({'c': i % 3, 's': lado, 'p': [round(float(v), 2) for q in run for v in q]})
    for a, b in zip(Q, Q[1:]):
        u = (b - a) / (np.hypot(*(b - a)) or 1); nn = np.array([-u[1], u[0]]) * lado
        ok = None
        for corre in (.25, -.25, .8, -.9, 1.6):
            A2, B2 = a + nn * corre, b + nn * corre
            if dentro(A2) and not any(pisa(A2 + (B2 - A2) * t, .18) for t in (0, .25, .5, .75, 1)): ok = (A2, B2); break
        if ok is None: cierra(); run = []; DESCARTE['paño de pantalla sobre calzada o casa'] += 1; continue
        if run and np.hypot(*(run[-1] - ok[0])) > 1.2: cierra(); run = []
        if not run: run = [ok[0]]
        run.append(ok[1])
    cierra()

raw = json.dumps({'e': E, 'p': PANT}, ensure_ascii=False, separators=(',', ':')).encode()
z = gzip.compress(raw, 9, mtime=0); SALIDA.write_bytes(z)
km = sum(math.dist(p['p'][k:k + 2], p['p'][k + 2:k + 4]) for p in PANT for k in range(0, len(p['p']) - 2, 2)) / 1000
print('sobre un marco visto', sum(e.get('m', 0) for e in E))
print(collections.Counter(e['k'] for e in E), 'planchas', sum(len(e.get('s', [])) for e in E), 'pantallas km', round(km, 1), 'bytes', len(z))
print('descartes', dict(DESCARTE))
