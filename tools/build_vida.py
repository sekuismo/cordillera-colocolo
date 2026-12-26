"""Calles por donde circulan micros y autos (src/vida.js) -> data/vida_vias.json. Todo sale de OpenStreetMap (ODbL).

Uso: python -I tools/build_vida.py <chile.osm.pbf> <vias.parquet> <data/vida_vias.json> [comunas separadas por coma]
  chile.osm.pbf: extracto de Geofabrik. De él salen las relaciones route=bus y los paraderos (highway=bus_stop, public_transport=platform).
  vias.parquet: vías ya extraídas de ese mismo PBF (id, tags, g [[lon, lat]], nodes).
Cada tramo es de un solo sentido: [nodo inicial, nodo final, pistas en su sentido, pistas en total, rapidez, recorridos, [x0, z0, dx, dz...] en dm, [paraderos, m]].
Recorridos: cuántos route=bus distintos lo usan en ese sentido; 1 si solo hay pista de buses (busway, lanes:bus, bus:lanes) o une dos tramos con micros.
Pistas y sentido salen de las etiquetas de OSM. El ancho no va aquí: lo toma el juego de lo que tiene dibujado.
"""
import collections, json, math, os, random, sys
import duckdb
pbf, parquet, salida = sys.argv[1:4]
OESTE, NORTE, ESTE, SUR = -70.6650, -33.4120, -70.5950, -33.4505   # centro, Bellavista y Providencia
KX, KZ = 92700, 110922
XZ = lambda lo, la: ((lo + 70.8) * KX, (-33.05 - la) * KZ)
RAPIDEZ = dict(primary=12.5, secondary=11, tertiary=9.5, busway=11, primary_link=9, secondary_link=8, tertiary_link=8, unclassified=8, residential=7.5, living_street=4)
def entero(s):
    try: return int(str(s).split(';')[0])
    except ValueError: return None

CON = duckdb.connect(config={'threads': 2, 'memory_limit': '1500MB'}); CON.execute('load spatial')
rutas = CON.execute(f"""select coalesce(tags['ref'], tags['name'], id::varchar), refs, ref_roles, ref_types::varchar[] from ST_ReadOSM('{pbf}')
  where kind = 'relation' and tags['type'] = 'route' and tags['route'] in ('bus', 'trolleybus') order by id""").fetchall()
def red(OESTE, NORTE, ESTE, SUR, menores=False, angostas=()):   # angostas: clases de sentido único donde una de las dos pistas es, en la calle, fila de estacionados
    # menores: también las calles de barrio sin micro (comunas)
    dentro = lambda lo, la: OESTE < lo < ESTE and SUR < la < NORTE
    vias = duckdb.connect(config={'threads': 2}).execute(f"""select id, tags, g, nodes from read_parquet('{parquet}')
      where regexp_full_match(tags['highway'], '(primary|secondary|tertiary)(_link)?|busway|residential|unclassified{'|living_street' if menores else ''}') and coalesce(tags['tunnel'], 'no') = 'no' and coalesce(tags['access'], 'yes') not in ('no', 'private')
      and list_min([p[1] for p in g]) < {ESTE} and list_max([p[1] for p in g]) > {OESTE} and list_min([p[2] for p in g]) < {NORTE} and list_max([p[2] for p in g]) > {SUR} order by id""").fetchall()
    # --- micros: qué vías recorre cada relación, y en qué sentido, según cómo se encadenan sus miembros
    puntos = CON.execute(f"""select lon, lat from ST_ReadOSM('{pbf}') where kind = 'node' and lon between {OESTE} and {ESTE} and lat between {SUR} and {NORTE}
      and (tags['highway'] = 'bus_stop' or (tags['public_transport'] = 'platform' and coalesce(tags['bus'], 'no') = 'yes')) order by id""").fetchall()
    de = {v[0]: v for v in vias}; pasa = collections.defaultdict(set)   # (vía, sentido del dibujo 1 o -1) -> recorridos
    def unico(t):
        ow = t.get('oneway'); return -1 if ow == '-1' else 1 if ow in ('yes', '1') or t.get('junction') in ('roundabout', 'circular') else 0
    for ref, refs, roles, tipos in rutas:
        M = [(w, rol or '') for w, rol, tp in zip(refs, roles or [''] * len(refs), tipos) if tp == 'way' and not (rol or '').startswith(('platform', 'stop'))]
        for k, (w, rol) in enumerate(M):
            if w not in de: continue
            n = de[w][3]; s = unico(de[w][1])
            if not s and rol in ('forward', 'backward'): s = 1 if rol == 'forward' else -1
            if not s:                                              # sale por la punta que toca al siguiente, entra por la que toca al anterior
                sig = set(de[M[k + 1][0]][3]) if k + 1 < len(M) and M[k + 1][0] in de else set(); ant = set(de[M[k - 1][0]][3]) if k and M[k - 1][0] in de else set()
                s = (n[-1] in sig) - (n[0] in sig) or (n[0] in ant) - (n[-1] in ant)
            if s: pasa[w, s].add(ref)
    def solo_bus(t, s):                                            # pista de buses señalada en ese sentido
        if t.get('highway') == 'busway': return True
        lado = 'forward' if s > 0 else 'backward'; u = unico(t)
        ks = ['lanes:bus:' + lado, 'lanes:psv:' + lado, 'bus:lanes:' + lado, 'psv:lanes:' + lado] + (['lanes:bus', 'lanes:psv', 'bus:lanes', 'psv:lanes', 'busway', 'busway:right', 'busway:both', 'busway:left'] if u == s else ['busway:both', 'busway:right' if s > 0 else 'busway:left'])
        return any('designated' in t[k] if ':lanes' in k else t[k] not in ('0', 'no', 'opposite_lane') for k in ks if k in t)
    def recorridos(w, s): return len(pasa[w, s]) or int(solo_bus(de[w][1], s))
    paraderos = [XZ(*p) for p in puntos]

    # --- tramos dirigidos entre cruces. Las calles menores entran solo si pasa una micro por ellas.
    cand = []
    for i, t, g, nodos in vias:
        h = t['highway']; ow = t.get('oneway'); rot = t.get('junction') in ('roundabout', 'circular'); sent = -1 if ow == '-1' else 1 if ow in ('yes', '1') or rot else 0
        P = [XZ(*p) for p in g]
        if h in ('residential', 'unclassified', 'living_street') and not menores and not any(recorridos(i, s) for s in ((sent,) if sent else (1, -1))): continue
        n = entero(t.get('lanes')) or (2 if sent and h not in ('busway', 'residential') and not h.endswith('_link') else 1 if sent else 2)
        fila = menores and h in ('secondary', 'tertiary', 'residential') and any(t.get('parking:' + k) in ('lane', 'half_on_kerb', 'parallel') for k in ('right', 'left', 'both'))
        if sent and n == 2 and (fila or h in angostas): n = 1
        if sent: fw, bw = n, 0
        else: bw = entero(t.get('lanes:backward')) or (n - entero(t['lanes:forward']) if entero(t.get('lanes:forward')) else n // 2); bw = min(max(1, bw), max(1, n - 1)); n = max(2, n); fw = n - bw
        if sent == -1: P, nodos, g = P[::-1], nodos[::-1], g[::-1]
        cand.append((h, n, fw, bw, P, nodos, g, recorridos(i, sent or 1), 0 if sent else recorridos(i, -1), t.get('name')))
    uso = collections.Counter(n for c in cand for n in c[5]);
    for c in cand: uso[c[5][0]] += 1; uso[c[5][-1]] += 1
    ids, pos, T = {}, [], []; st = collections.Counter()
    def nodo(n, p):
        if n not in ids: ids[n] = len(pos); pos.append([round(p[0] * 10), round(p[1] * 10)])
        return ids[n]
    NOMBRE = []
    for h, n, fw, bw, P, nodos, g, rf, rb, nom in cand:
        a = 0
        for k in range(1, len(P)):
            if uso[nodos[k]] < 2 and k < len(P) - 1: continue
            Q, N, G = P[a:k + 1], (nodos[a], nodos[k]), g[a:k + 1]; a = k
            if not any(dentro(*p) for p in G): continue
            for pistas, inv, r in ((fw, False, rf), (bw, True, rb)):
                if not pistas: continue
                q = Q[::-1] if inv else Q; m = N[::-1] if inv else N; s0 = 0; par = []
                for (ax, az), (bx, bz) in zip(q, q[1:]):
                    L = math.hypot(bx - ax, bz - az) or 1e-9; ux, uz = (bx - ax) / L, (bz - az) / L
                    for x, zz in paraderos:
                        s, d = (x - ax) * ux + (zz - az) * uz, (zz - az) * ux - (x - ax) * uz     # d > 0: a la derecha del sentido
                        if 0 <= s < L and 0 < d < 16: par.append(round(s0 + s))
                    s0 += L
                D = [round(v * 10) for v in q[0]]; o = D[:]
                for x, zz in q[1:]: X = [round(x * 10), round(zz * 10)]; D += [X[0] - o[0], X[1] - o[1]]; o = X
                T.append([nodo(m[0], q[0]), nodo(m[1], q[-1]), pistas, n, RAPIDEZ.get(h, 8), r, D, sorted(set(par))]); NOMBRE.append((nom, s0))
    # A las relaciones de OSM les faltan recorridos. Un paradero a la derecha dice que por ahí pasa una micro: se sigue la misma calle,
    # en su sentido, hacia adelante hasta otro tramo con micros o con paradero (a lo más 700 m), y ese trecho queda con 1 recorrido.
    sale = collections.defaultdict(list)
    for k, t in enumerate(T): sale[t[0]].append(k)
    semilla = {k for k, t in enumerate(T) if t[7] and not t[5] and NOMBRE[k][0]}; nuevos = set(semilla)
    for k0 in [k for k, t in enumerate(T) if t[5]] + sorted(semilla):
        k, m, camino, vistos = k0, 0, [], {k0}
        while m < 700:
            op = [o for o in sale[T[k][1]] if T[o][1] != T[k][0] and NOMBRE[o][0] == NOMBRE[k0][0] and NOMBRE[o][0] and o not in vistos]
            if not op or (k0 not in semilla and any(T[o][5] for o in sale[T[k][1]] if T[o][1] != T[k][0])): break
            k = max(op, key=lambda o: (T[o][5], bool(T[o][7]), NOMBRE[o][1])); vistos.add(k)
            if T[k][5] or k in semilla: nuevos.update(camino); break
            camino.append(k); m += NOMBRE[k][1]
    for k in nuevos: T[k][5] = T[k][5] or 1
    for t, (_, m) in zip(T, NOMBRE):
        if not t[5]: t[7] = []
        st['tramos'] += 1; st['km'] += m / 1000; st['con_micro'] += t[5] > 0; st['km_micro'] += m / 1000 if t[5] else 0; st['paraderos'] += len(t[7])
    st['deducidos'] = len(nuevos)
    print({k: round(v, 1) for k, v in st.items()}, 'nodos', len(pos))
    return dict(formato=1, fuentes='OpenStreetMap (ODbL)', nodos=pos, tramos=T), vias

def escribe(d, ruta):
    os.makedirs(os.path.dirname(ruta) or '.', exist_ok=True)
    json.dump(d, open(ruta, 'w', newline='\n'), separators=(',', ':'))

escribe(red(OESTE, NORTE, ESTE, SUR)[0], salida)

# --- comunas del recorrido: data/vida/<nombre>.json, que el juego pide solo al acercarse ---------------------------------
# [oeste, norte, este, sur] de la zona con gente (la misma de ZONAS en src/vida.js); la red de vehículos se toma 0,003° más afuera.
# calles: en la zona central ya está la red (vida_vias.json); sola=None quiere decir que no se repite.
# llena: parte ocupada de la solera; 0,8 en San José y 0,7 en Ñuñoa por lo visto en Mapillary (CC BY-SA), 0,45 supuesto en el resto.
# estaciona: clases highway donde, si OSM no dice nada (sin etiqueta parking:*), igual se ven autos junto a la solera.
#   Es un SUPUESTO mirado en fotos libres (ver FOTOS); donde OSM dice parking=no, no se pone ninguno.
COMUNAS = {
    'san_jose':    dict(r=(-70.3570, -33.6340, -70.3480, -33.6480), red=True, estaciona=('secondary', 'tertiary', 'residential'), angostas=('secondary',), llena=.8),
    'nunoa':       dict(r=(-70.6040, -33.4500, -70.5840, -33.4620), red=True, estaciona=('residential', 'living_street'), llena=.7),
    'providencia': dict(r=(-70.6320, -33.4180, -70.6000, -33.4390), red=False, estaciona=()),
    'florida':     dict(r=(-70.6070, -33.5130, -70.5920, -33.5260), red=True, estaciona=('residential', 'living_street')),
    'puente_alto': dict(r=(-70.5830, -33.6040, -70.5690, -33.6150), red=True, estaciona=('residential', 'living_street', 'tertiary')),
}
EJES = ('primary', 'secondary', 'tertiary', 'pedestrian')
DM = lambda p: [round(v * 10) for v in XZ(*p)]

def plazas(c, w, n, e, s):
    """Contornos de plazas, parques y paseos con superficie (way cerrado en OSM). Las relaciones multipolígono no entran."""
    nodos = {i: (lo, la) for i, lo, la in c.execute(f"""select id, lon, lat from ST_ReadOSM('{pbf}') where kind = 'node'
        and lon between {w - .004} and {e + .004} and lat between {s - .004} and {n + .004}""").fetchall()}
    W = c.execute(f"""select refs, tags from ST_ReadOSM('{pbf}') where kind = 'way' and (tags['leisure'] in ('park', 'garden') or tags['place'] = 'square'
        or (tags['highway'] = 'pedestrian' and tags['area'] = 'yes')) and coalesce(tags['access'], 'yes') not in ('no', 'private') order by id""").fetchall()
    out = []
    for refs, t in W:
        if len(refs) < 4 or refs[0] != refs[-1] or not all(i in nodos for i in refs): continue
        P = [nodos[i] for i in refs[:-1]]
        if any(w < lo < e and s < la < n for lo, la in P): out.append([v for p in P for v in DM(p)])
    return out

def comuna(nombre, q):
    w, n, e, s = q['r']
    d, vias = red(w - .003, n + .003, e + .003, s - .003, menores=True, angostas=q.get('angostas', ())) if q['red'] else (dict(formato=1, fuentes='OpenStreetMap (ODbL)'), None)
    V = duckdb.connect(config={'threads': 2}).execute(f"""select tags, g, nodes from read_parquet('{parquet}')
      where regexp_full_match(tags['highway'], '(primary|secondary|tertiary)(_link)?|residential|living_street|pedestrian|unclassified') and coalesce(tags['tunnel'], 'no') = 'no'
      and list_min([p[1] for p in g]) < {e} and list_max([p[1] for p in g]) > {w} and list_min([p[2] for p in g]) < {n} and list_max([p[2] for p in g]) > {s} order by id""").fetchall()
    uso = collections.Counter(k for _, _, ns in V for k in ns); cruces = {k for k, m in uso.items() if m > 1}
    ejes, fijos = [], []
    for t, g, ns in V:
        h = t['highway'].replace('_link', '')
        if h in EJES: ejes += [DM(a) + DM(b) for a, b in zip(g, g[1:]) if any(w < p[0] < e and s < p[1] < n for p in (a, b))]
        if h == 'pedestrian' or t['highway'].endswith('_link'): continue
        # autos estacionados: punto del eje, rumbo de la vía y lado (1 derecha, -1 izquierda del dibujo); el juego los arrima a la solera
        ow = t.get('oneway'); lados = []
        for lado, nom in ((1, 'right'), (-1, 'left')):
            v = t.get('parking:' + nom) or t.get('parking:both') or t.get('parking:lane:' + nom) or t.get('parking:lane:both')
            if v in ('lane', 'street_side', 'half_on_kerb', 'on_kerb', 'parallel', 'yes'): lados.append((lado, True))
            # sin etiqueta: en sentido único se llena un lado; en doble sentido, los dos (ralos)
            elif v is None and h in q['estaciona'] and (lado == (-1 if ow == '-1' else 1) or ow not in ('yes', '1', '-1')): lados.append((lado, False))
        if not lados: continue
        P = [XZ(*p) for p in g]; L = [0]
        for a, b in zip(P, P[1:]): L.append(L[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
        esquinas = [L[k] for k in range(len(P)) if ns[k] in cruces or k in (0, len(P) - 1)]
        for lado, etiquetado in lados:
            az = random.Random(f'{ns[0]} {ns[-1]} {lado}')
            x = az.uniform(2, 8)
            while x < L[-1]:
                k = next(k for k in range(1, len(L)) if L[k] >= x); a, b = P[k - 1], P[k]; l = L[k] - L[k - 1] or 1e-9; f = (x - L[k - 1]) / l
                px, pz = a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f
                lo, la = px / KX - 70.8, -33.05 - pz / KZ
                if w < lo < e and s < la < n and all(abs(x - c) > 11 for c in esquinas) and az.random() < (max(.7, q.get('llena', 0)) if etiquetado else q.get('llena', .45)):
                    # rumbo del auto y lado respecto de ese rumbo: en doble sentido, el de la izquierda mira al revés
                    ang, lc = math.atan2((b[0] - a[0]) / l, (b[1] - a[1]) / l), lado
                    if ow == '-1': ang, lc = ang + math.pi, -lado
                    elif lado == -1 and ow not in ('yes', '1'): ang, lc = ang + math.pi, 1
                    fijos.append([round(px * 10), round(pz * 10), round(ang * 1000), lc])
                x += az.uniform(6.0, 7.5)
    d.update(ejes=ejes, plazas=plazas(CON, w, n, e, s), estacionados=fijos)
    escribe(d, os.path.join(os.path.dirname(salida), 'vida', nombre + '.json'))
    print(nombre, 'ejes', len(ejes), 'plazas', len(d['plazas']), 'estacionados', len(fijos), 'tramos', len(d.get('tramos', [])))

for nombre, q in COMUNAS.items():
    if len(sys.argv) < 5 or nombre in sys.argv[4].split(','): comuna(nombre, q)
