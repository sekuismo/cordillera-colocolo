# data/defensas.bin: guardavías y barreras de hormigón de autopistas y enlaces. Desde la raíz:
#   python -B tools/calles/defensas.py <chile.osm.pbf> <salida.bin> <casas> [tramos.npz]
# <casas>: carpeta de `node tools/huella/dorada.mjs . h.json --datos <casas>`. Rehacer si cambian las calles o las casas.
# gzip de: 'DEF1', nº de líneas (u32); por línea: tipo (u8: 0 guardavía, 1 hormigón), nº de puntos (u16), x, z del primero (u32) y deltas (i16), en 1/8 m.
# Las vías son las que dibuja el juego; cuáles son autopista o enlace, su sentido, los puentes y las pocas barreras mapeadas, de OpenStreetMap.
# Qué parte lleva cada lado es lo medido a mano en 95 fotos de autopista y enlace (la mitad de las 187 útiles); en qué tramo va, sorteo fijo.
import duckdb, pathlib, json, gzip, struct, sys, math, zlib, numpy as np, shapely, collections
sys.dont_write_bytecode = True; sys.path.insert(0, 'tools/cierres'); import comun as c

# parte de la vía con (hormigón, guardavía) a la derecha y a la izquierda (el medio) en el sentido de marcha
PARTE = {'aut_urb': {'D': (.37, .37), 'I': (.55, .40)}, 'aut_rur': {'D': (.09, .43), 'I': (.57, .43)}, 'enlace': {'D': (.23, .29), 'I': (.55, .23)}}
RETIRO = {0: (1.0, .6), 1: (.55, .35)}  # del borde de la calzada al eje de la barrera: lo normal y, si no cabe, pegada
AIRE = .3      # el eje de la barrera nunca queda a menos de esto de una calzada o sendero
PASO, TRAMO, MINIMO = 4.0, 300.0, 8.0  # largo de pieza, largo de cada sorteo y corrida más corta que se dibuja

def calles():  # todo lo que se pisa: calles, huellas y calles interiores (x0, z0, x1, z1, medio ancho); y las pavimentadas anchas
    T, PAV = [], []
    def lee(f):
        b = gzip.decompress((c.D / f).read_bytes()); hl = struct.unpack_from('<I', b)[0]; h = json.loads(b[4:4 + hl]); p = 4 + hl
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
                if k['name'] in ('pav', 'ter', 'res', 'dirt', 'path'):
                    T.extend((*a, *e, w / 20) for a, e in zip(q, q[1:]) if a != e)
                    if k['name'] == 'pav': PAV.append((np.array(q), w / 20))
    for f in ('lines.bin', 'streets_ter.bin', 'streets_res.bin'): lee(f)
    b = gzip.decompress((c.D / 'interiores.bin').read_bytes()); o = 8; X = Y = 0
    def u():
        nonlocal o
        r = s = 0
        while True:
            q = b[o]; o += 1; r |= (q & 127) << s; s += 7
            if q < 128: return r
    z = lambda v: (v >> 1) ^ -(v & 1)
    for _ in range(struct.unpack_from('<I', b, 4)[0]):
        u(); w, n = u() / 10, u(); p = []
        for _ in range(n): X += z(u()); Y += z(u()); p.append((X * .2, Y * .2))
        T.extend((*a, *e, w / 2) for a, e in zip(p, p[1:]) if a != e)
    return np.array(T), PAV

def main():
    S, PAV = calles()
    T = shapely.STRtree(shapely.linestrings(S[:, :4].reshape(-1, 2, 2))); HW = S[:, 4]
    man = json.loads((c.D / 'manifest.json').read_text(encoding='utf8')); M = man['core']
    urb = [json.loads((c.D / f).read_text(encoding='utf8'))['rect'] for f in ([man['urban']] if isinstance(man.get('urban'), str) else man.get('urban') or [])]
    a = np.frombuffer((c.D / 'cruces.bin').read_bytes(), '<i4')
    pasos = shapely.STRtree(shapely.points(np.c_[a[0::3], a[1::3]] / 10))

    con = duckdb.connect(); con.execute("install spatial; load spatial; set threads=4; set memory_limit='3GB'")
    con.execute(f"create table w as select id, refs, tags from ST_ReadOSM('{sys.argv[1]}') where kind='way' and (tags['highway'] in ('motorway','motorway_link','trunk','trunk_link') or tags['barrier'] in ('guard_rail','jersey_barrier'))")
    con.execute(f"create table n as select id, lon, lat from ST_ReadOSM('{sys.argv[1]}') where kind='node' and id in (select unnest(refs) from w)")
    q = con.execute("""with r as (select id, unnest(refs) n, generate_subscripts(refs, 1) i from w)
      select w.tags['highway'], w.tags['barrier'], coalesce(w.tags['oneway'], ''), coalesce(w.tags['bridge'], 'no') <> 'no' or coalesce(w.tags['tunnel'], 'no') <> 'no', g.lon, g.lat
      from (select r.id, list(n.lon order by i) lon, list(n.lat order by i) lat from r join n on n.id = r.n group by r.id) g join w on w.id = g.id order by w.id""").fetchall()
    V, VI, DATO = [], [], []
    for hw, bar, ow, puente, lon, lat in q:
        p = c.XZ(np.c_[lon, lat])
        if bar in ('guard_rail', 'jersey_barrier'): DATO.append((p, 1 if bar == 'jersey_barrier' else 0)); continue
        if not hw: continue
        for a_, b_ in zip(p, p[1:]):
            if np.hypot(*(b_ - a_)) > .1: V.append((*a_, *b_)); VI.append((hw.endswith('_link'), ow == 'yes' or (hw == 'motorway' and ow != 'no'), puente, ow == '-1'))
    V = np.array(V); TV = shapely.STRtree(shapely.linestrings(V.reshape(-1, 2, 2)))

    casas = {}
    def caja(z):  # las casas donde el juego las dibuja, más los edificios que no se mueven (como en portones.py)
        if z not in casas:
            b, _ = c.zona(z); f = pathlib.Path(sys.argv[3]) / f'{z[0]}_{z[1]}.casas.f64'; a = np.fromfile(f).reshape(-1, 5) if f.exists() else np.zeros((0, 5)); a = a[a[:, 3] < 0]
            if len(a):
                b = b[shapely.STRtree(shapely.points(a[:, :2])).query_nearest(shapely.points(b[:, :2]), return_distance=True, all_matches=False)[1] > 9] if len(b) else b
                b = np.vstack([b, np.c_[a[:, :2], np.floor(-a[:, 3] / 1000) / 10, (-a[:, 3] % 1000) / 10, -a[:, 2]]])
            casas[z] = shapely.STRtree(c.rects(b)) if len(b) else None
        return casas[z]
    cuadros = {}
    def urbano(x, y):  # 40 casas o más en unos 500 x 500 m: la misma regla con que se clasificaron las fotos
        k = (int(x // 100), int(y // 100)); n = 0
        for i in range(-2, 3):
            for j in range(-2, 3):
                z = ((k[0] + i) * 100 // 4096, (k[1] + j) * 100 // 4096)
                if z not in cuadros:
                    b, _ = c.zona(z); cuadros[z] = collections.Counter(map(tuple, np.floor(b[:, :2] / 100).astype(int).tolist()))
                n += cuadros[z][(k[0] + i, k[1] + j)]
        return n >= 40

    def libre(P):  # P: (n, 2, 2) piezas; True donde la pieza no toca calzada, sendero, paso, casa ni la ciudad detallada
        m = len(P); s = np.linspace(0, 1, 9)
        Q = (P[:, 0, None] + (P[:, 1] - P[:, 0])[:, None] * s[None, :, None]).reshape(-1, 2); pt = shapely.points(Q); mal = np.zeros(len(Q), bool)
        i, j = T.query(pt, predicate='dwithin', distance=float(HW.max()) + AIRE)
        d = shapely.distance(pt[i], T.geometries[j]); mal[i[d < HW[j] + AIRE]] = True
        mal[pasos.query(pt, predicate='dwithin', distance=3.5)[0]] = True
        mal |= (Q[:, 0] < 5) | (Q[:, 1] < 5) | (Q[:, 0] > M['sizeX'] - 5) | (Q[:, 1] > M['sizeZ'] - 5)
        for x0, z0, x1, z1 in urb: mal |= (Q[:, 0] > x0) & (Q[:, 0] < x1) & (Q[:, 1] > z0) & (Q[:, 1] < z1)
        Z = np.floor(Q / 4096).astype(int)
        for z in set(map(tuple, Z.tolist())):
            t = caja(z); k = np.flatnonzero((Z == z).all(1))
            if t is not None: mal[k[t.query(pt[k], predicate='dwithin', distance=.4)[0]]] = True
        return ~mal.reshape(m, 9).any(1)

    # piezas de 4 m de las calzadas del juego que son autopista o enlace
    A, B, INFO = [], [], []
    for n, (p, hw) in enumerate(PAV):
        d = np.diff(p, axis=0); l = np.hypot(*d.T); e = np.r_[0, np.cumsum(l)]
        if e[-1] < 1: continue
        m = max(1, int(math.ceil(e[-1] / PASO))); s = np.linspace(0, e[-1], m + 1)
        Q = np.c_[np.interp(s, e, p[:, 0]), np.interp(s, e, p[:, 1])]; mid = (Q[:-1] + Q[1:]) / 2
        i, j = TV.query(shapely.points(mid), predicate='dwithin', distance=3.5)
        best = {}
        for k, v in zip(i, j):
            t = Q[k + 1] - Q[k]; t = t / (np.hypot(*t) or 1); u = V[v, 2:] - V[v, :2]; u = u / np.hypot(*u); cs = float(t @ u)
            if abs(cs) < .9: continue
            dd = shapely.distance(shapely.Point(mid[k]), TV.geometries[v])
            if k not in best or dd < best[k][0]: best[k] = (dd, v, cs)
        for k, (_, v, cs) in best.items():
            link, uno, puente, alreves = VI[v]
            if puente: continue  # en puentes ya hay baranda (infra.js)
            t = Q[k + 1] - Q[k]
            if (cs < 0) != alreves: A.append(Q[k + 1]); B.append(Q[k]); sentido = -1
            else: A.append(Q[k]); B.append(Q[k + 1]); sentido = 1
            INFO.append((n, int(s[k] * 1 // TRAMO), float(s[k]), link, uno, hw, sentido, float(s[k + 1] - s[k])))
    A, B = np.array(A), np.array(B); N = len(A); print('piezas de vía', N, 'km', round(sum(i[7] for i in INFO) / 1000))
    mid = (A + B) / 2; t = (B - A) / np.maximum(np.hypot(*(B - A).T), 1e-9)[:, None]
    grupo = ['enlace' if i[3] else 'aut_urb' if urbano(*mid[k]) else 'aut_rur' for k, i in enumerate(INFO)]
    HWv = np.array([i[5] for i in INFO])

    # posición de cada barrera posible: por lado (der, izq) y tipo
    lados = {0: np.c_[-t[:, 1], t[:, 0]], 1: np.c_[t[:, 1], -t[:, 0]]}
    POS = {}
    for lado, nv in lados.items():
        for tipo in (0, 1):
            ok = np.zeros(N, bool); P = np.zeros((N, 2, 2))
            for r in RETIRO[tipo]:
                off = (HWv + r)[:, None]; Q = np.stack([A + nv * off, B + nv * off], 1)
                nuevo = ~ok & libre(Q); P[nuevo] = Q[nuevo]; ok |= nuevo
            POS[lado, tipo] = (P, ok)
    # reparto: tramos en orden al azar fijo hasta juntar el largo que se vio en las fotos
    tramos = collections.defaultdict(list)
    for k, i in enumerate(INFO):
        for lado in (0, 1):
            cual = 'I' if lado == 1 and i[4] else 'D'   # en dos sentidos no hay medio: los dos lados son orilla
            tramos[grupo[k], cual, i[0], i[1], lado].append(k)
    elige = [-np.ones(N, int), -np.ones(N, int)]
    por = collections.defaultdict(list)
    for key, ks in tramos.items(): por[key[:2]].append((zlib.crc32(repr(key[2:]).encode()), key, ks))
    for (g, cual), L in sorted(por.items()):
        total = sum(INFO[k][7] for _, _, ks in L for k in ks); meta = {1: PARTE[g][cual][0] * total, 0: PARTE[g][cual][1] * total}; hay = {0: 0.0, 1: 0.0}
        for _, key, ks in sorted(L):
            lado = key[4]
            for tipo in sorted((0, 1), key=lambda x: hay[x] / max(meta[x], 1)):
                largo = sum(INFO[k][7] for k in ks if POS[lado, tipo][1][k])
                if hay[tipo] < meta[tipo] and largo > 0:
                    elige[lado][ks] = tipo; hay[tipo] += largo; break
        print(g, cual, 'km de vía', round(total / 1000), 'hormigón %.2f de %.2f, guardavía %.2f de %.2f' % (hay[1] / total, PARTE[g][cual][0], hay[0] / total, PARTE[g][cual][1]))

    # barreras mapeadas: mandan sobre el sorteo
    piezas = []  # (a, b, tipo, línea, orden)
    for n, (p, tipo) in enumerate(DATO):
        d = np.diff(p, axis=0); l = np.hypot(*d.T); e = np.r_[0, np.cumsum(l)]
        if e[-1] < 2: continue
        s = np.linspace(0, e[-1], max(1, int(math.ceil(e[-1] / PASO))) + 1); Q = np.c_[np.interp(s, e, p[:, 0]), np.interp(s, e, p[:, 1])]
        P = np.stack([Q[:-1], Q[1:]], 1)
        for k in np.flatnonzero(libre(P)): piezas.append((P[k, 0], P[k, 1], tipo, -1 - n, int(k)))
    nd = len(piezas); print('piezas mapeadas en OSM', nd)
    celda = collections.defaultdict(list)
    def pone(a, b, linea):
        m = (a + b) / 2; celda[int(m[0] // 8), int(m[1] // 8)].append((m, (b - a) / (np.hypot(*(b - a)) or 1), linea))
    def repetida(a, b, linea, lejos):
        m = (a + b) / 2; u = (b - a) / (np.hypot(*(b - a)) or 1); i, j = int(m[0] // 8), int(m[1] // 8)
        for x in (i - 1, i, i + 1):
            for y in (j - 1, j, j + 1):
                for m2, u2, l2 in celda.get((x, y), ()):
                    if l2 != linea and abs(u @ u2) > .8 and abs((m2 - m) @ u) < 3 and abs((m2 - m) @ np.array([-u[1], u[0]])) < lejos(l2): return True
        return False
    for a, b, tipo, linea, _ in piezas: pone(a, b, linea)
    for lado in (0, 1):
        for k in range(N):
            tipo = elige[lado][k]
            if tipo < 0: continue
            P, ok = POS[lado, tipo]
            if not ok[k]: continue
            a, b = P[k]; linea = INFO[k][0] * 2 + lado
            if repetida(a, b, linea, lambda l2: 5.0 if l2 < 0 else 1.8): continue  # el medio angosto lleva una sola
            pone(a, b, linea); piezas.append((a, b, int(tipo), linea, k * INFO[k][6]))
    # corridas: piezas seguidas de la misma vía, lado y tipo
    por = collections.defaultdict(list)
    for a, b, tipo, linea, o in piezas: por[linea, tipo].append((o, a, b))
    lineas = []
    for (linea, tipo), L in sorted(por.items()):
        L.sort(key=lambda x: x[0]); run = []
        def cierra():
            if run and sum(np.hypot(*(y - x)) for x, y in zip(run, run[1:])) >= MINIMO:
                s = shapely.get_coordinates(shapely.simplify(shapely.LineString(run), .06)); lineas.append((tipo, s))
        for _, a, b in L:
            # con sentido contrario al de la línea las piezas vienen invertidas
            if run and np.hypot(*(run[-1] - a)) < 1.3: run.append(b)
            else: cierra(); run = [a, b]
        cierra()
    out = [b'DEF1', struct.pack('<I', 0)]; n = 0
    for tipo, p in lineas:
        q = np.round(p * 8).astype(np.int64); d = np.diff(q, axis=0)
        # pasos largos de la simplificación: caben en i16 (hasta 4 km)
        out.append(struct.pack('<BHII', tipo, len(q), int(q[0, 0]), int(q[0, 1])) + d.astype('<i2').tobytes()); n += 1
    out[1] = struct.pack('<I', n)
    raw = b''.join(out); z = gzip.compress(raw, 9, mtime=0); pathlib.Path(sys.argv[2]).write_bytes(z)
    km = collections.Counter()
    for tipo, p in lineas: km[tipo] += np.hypot(*np.diff(p, axis=0).T).sum() / 1000
    print('líneas', n, 'km guardavía', round(km[0]), 'hormigón', round(km[1]), 'bytes', len(z))
    if len(sys.argv) > 4:
        np.savez(sys.argv[4], mid=mid, t=t, hw=HWv, largo=[i[7] for i in INFO], uno=[i[4] for i in INFO], g=grupo)

main()
