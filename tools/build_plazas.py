# Plazas y parques de Las Condes sobre los datos ya construidos del juego (correr después de build_zones.mjs y
# build_osm.mjs; se puede repetir sin duplicar). Fuentes, ambas CC BY 4.0: polígonos de la Municipalidad de Las Condes
# (https://datos.lascondes.cl, capa areas_verdes, GeoJSON) y altura de dosel de Meta/WRI (la misma de build_trees.py).
#   1) saca las huellas de casa (<= 2 pisos o sin dato, < 600 m2) que caen al menos en un 60 % dentro de una plaza y en las
#      que ninguna fuente independiente muestra un edificio (las que sí, en tools/plazas_conservar.csv: ante la duda no se borra)
#   2) agrega los árboles de 2 m o más que el dosel muestra dentro de la plaza y el juego todavía no tiene
#   3) agrega los nombres a labels.json
# tools/plazas_sin_arboles.csv: puntos que el dosel marca pero caen en calzada, agua o edificio.
# Requiere numpy.   Uso: python tools/build_plazas.py areas_verdes.geojson recorte_chm.npz [informe.json]
# recorte_chm.npz: H (uint8, metros), c0, r0 (columna y fila del recorte en la tesela), X0, Y0, res (Web Mercator).
import sys, csv, json, gzip, math, struct, pathlib
import numpy as np

root = pathlib.Path(__file__).resolve().parent.parent
LON, LAT, CW, CN, ZONE, RE = 92700, 110922, -70.80, -33.05, 4096, 6378137.0
xz = lambda lon, lat: ((lon - CW) * LON, (CN - lat) * LAT)
MIN_H = 2.0
# Dentro de estos polígonos hay edificios reales que no se tocan.
CONSERVAR = {'Cerro Calan'}  # Observatorio Astronómico Nacional

NOMBRES = {'Henrry Dunant': 'Henry Dunant', 'Moroe': 'Monroe', 'Lorenzo De Medecis': 'Lorenzo de Médicis', 'Raúl Simón Benard': 'Raúl Simón Bernard',
           'Iv Centenario': 'IV Centenario', 'Historiador Luís Galdames': 'Historiador Luis Galdames', 'Luís Matte Larraín': 'Luis Matte Larraín',
           'Martín Luther King': 'Martin Luther King', 'Cerro Calan': 'Cerro Calán', 'Maria Luisa Bombal': 'María Luisa Bombal', 'Alhue': 'Alhué',
           'Puren': 'Purén', 'Lerida': 'Lérida', 'Las Pleyades I': 'Las Pléyades I', 'Fach': 'FACH', 'Mar Del Coral': 'Mar del Coral',
           'La Quebrada De El Remanso': 'La Quebrada de El Remanso', 'Inca De Oro': 'Inca de Oro', 'Inundable San Francisco De Asís': 'Inundable San Francisco de Asís',
           'Virgen de La Macarena': 'Virgen de la Macarena', 'Blanca Valdes de Valdes': 'Blanca Valdés de Valdés', 'Comodoro A. M. Benitez': 'Comodoro A. M. Benítez'}
# Sin rótulo: genéricos, y dos en que OpenStreetMap tiene otro nombre en ese mismo punto (Pica y Pakistán).
SIN_ROTULO = {'De Juegos Infantiles', 'Ollague', 'Palestina'}

def puntos(nombre):
    with open(root / 'tools' / nombre, encoding='utf-8') as f: return [(float(d['x']), float(d['z'])) for d in csv.DictReader(f)]

def anillos(geom):
    for pol in ([geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates']):
        yield [np.array([xz(*p[:2]) for p in ring]) for ring in pol]

def dentro(px, pz, rings):
    """Regla par-impar sobre todos los anillos (los huecos quedan fuera). px, pz: vectores."""
    c = np.zeros(len(px), bool)
    for r in rings:
        for (x1, z1), (x2, z2) in zip(r, np.roll(r, -1, axis=0)):
            if z1 == z2: continue
            c ^= ((z1 > pz) != (z2 > pz)) & (px < (x2 - x1) * (pz - z1) / (z2 - z1) + x1)
    return c

def suaviza(h):
    k = np.exp(-0.5 * np.arange(-4, 5) ** 2); k /= k.sum()
    for ax in (0, 1):
        p = np.pad(h, [(4, 4) if a == ax else (0, 0) for a in (0, 1)], mode='symmetric')
        h = sum(k[i] * np.take(p, np.arange(i, i + h.shape[ax]), axis=ax) for i in range(9))
    return h

def maximo(h, n):
    for ax in (0, 1):
        p = np.pad(h, [(n // 2, n // 2) if a == ax else (0, 0) for a in (0, 1)], mode='symmetric')
        h = np.max([np.take(p, np.arange(i, i + h.shape[ax]), axis=ax) for i in range(n)], axis=0)
    return h

def main(geo, chm, informe=None):
    feats = json.load(open(geo, encoding='utf-8'))['features']
    z = np.load(chm)
    H, c0, r0, X0, Y0, res = z['H'], int(z['c0']), int(z['r0']), float(z['X0']), float(z['Y0']), float(z['res'])
    polys = [(f['properties'], list(anillos(f['geometry']))) for f in feats]

    zonas = {}
    def zona(i, j):
        if (i, j) not in zonas:
            f = root / 'data' / 'zones' / 'bin' / f'{i}_{j}.bin'
            if not f.exists(): zonas[(i, j)] = None
            else:
                b = gzip.decompress(f.read_bytes()); nt, nb = struct.unpack_from('<II', b)
                T = np.frombuffer(b, np.dtype([('x', '<u2'), ('z', '<u2'), ('h', 'u1'), ('r', 'u1')]), nt, 8).copy()
                B = np.frombuffer(b, np.dtype([('x', '<u2'), ('z', '<u2'), ('L', 'u1'), ('W', 'u1'), ('a', 'u1'), ('p', 'u1')]), nb, 8 + 6 * nt).copy()
                zonas[(i, j)] = {'T': T, 'B': B, 'fuera': np.zeros(nb, bool), 'nuevos': []}
        return zonas[(i, j)]

    def cerca(x0, z0, x1, z1, m):
        for j in range(int((z0 - m) // ZONE), int((z1 + m) // ZONE) + 1):
            for i in range(int((x0 - m) // ZONE), int((x1 + m) // ZONE) + 1):
                if zona(i, j): yield i, j, zona(i, j)

    dim = lambda v: np.where(v <= 200, v / 2.0, 100 + (v - 200.0) * 4)

    # 1) casas sobre plazas
    sacadas, quedan = [], []
    conservar, sin_arbol = puntos('plazas_conservar.csv'), puntos('plazas_sin_arboles.csv')
    hay_en = lambda lista, x, z, m: any(abs(a - x) < m and abs(b - z) < m for a, b in lista)
    for k, (pr, mp) in enumerate(polys):
        for rings in mp:
            (x0, z0), (x1, z1) = rings[0].min(0), rings[0].max(0)
            for i, j, Z in cerca(x0, z0, x1, z1, 0):
                B = Z['B']; bx = i * ZONE + B['x'] / 16; bz = j * ZONE + B['z'] / 16
                for n in np.nonzero((bx >= x0) & (bx <= x1) & (bz >= z0) & (bz <= z1) & ~Z['fuera'])[0]:
                    if not dentro(bx[n:n + 1], bz[n:n + 1], rings)[0]: continue
                    L, W, a = float(dim(B['L'][n])), float(dim(B['W'][n])), B['a'][n] * math.pi / 256
                    u, v = np.meshgrid((np.arange(8) + 0.5) / 8 - 0.5, (np.arange(8) + 0.5) / 8 - 0.5); u, v = u.ravel() * L, v.ravel() * W
                    frac = dentro(bx[n] + u * math.cos(a) - v * math.sin(a), bz[n] + u * math.sin(a) + v * math.cos(a), rings).mean()
                    d = dict(plaza=pr['nombre'], x=round(float(bx[n]), 1), z=round(float(bz[n]), 1), L=L, W=W, pisos=int(B['p'][n]), dentro=round(float(frac), 2))
                    if pr['nombre'] not in CONSERVAR and frac >= 0.6 and B['p'][n] <= 2 and L * W < 600 and not hay_en(conservar, bx[n], bz[n], 0.6): Z['fuera'][n] = True; sacadas.append(d)
                    else: quedan.append(d)

    # 2) árboles donde el dosel los muestra
    agregados, sin_dosel = 0, 0
    for pr, mp in polys:
        hay = False
        for rings in mp:
            (x0, z0), (x1, z1) = rings[0].min(0), rings[0].max(0)
            mx = lambda x: RE * math.radians(CW + x / LON)
            my = lambda zz: RE * math.log(math.tan(math.pi / 4 + math.radians(CN - zz / LAT) / 2))
            a, b = int((mx(x0) - X0) / res) - c0 - 6, int((mx(x1) - X0) / res) - c0 + 7
            c, d = int((Y0 - my(z0)) / res) - r0 - 6, int((Y0 - my(z1)) / res) - r0 + 7
            a, c, b, d = max(a, 0), max(c, 0), min(b, H.shape[1]), min(d, H.shape[0])
            if b - a < 3 or d - c < 3: continue
            h = H[c:d, a:b].astype(np.float32); hs = suaviza(h)
            top = (h >= MIN_H) & (hs >= maximo(hs, 5) - 1e-4)
            top &= (h < 10) | (hs >= maximo(hs, 9) - 1e-4)
            ry, rx = np.nonzero(top)
            if not len(ry): continue
            hh = maximo(h, 3)[ry, rx]
            _, first = np.unique((ry // 2) * 100000 + rx // 2, return_index=True); ry, rx, hh = ry[first], rx[first], hh[first]
            X = X0 + (c0 + a + rx + 0.5) * res; Y = Y0 - (r0 + c + ry + 0.5) * res
            px = (np.degrees(X / RE) - CW) * LON; pz = (CN - np.degrees(2 * np.arctan(np.exp(Y / RE)) - math.pi / 2)) * LAT
            ok = dentro(px, pz, rings); px, pz, hh = px[ok], pz[ok], hh[ok]
            if not len(px): continue
            hay = True
            # árboles que ya están y casas que se quedan: no se planta encima
            TX, TZ, TR, casas = [], [], [], []
            for i, j, Z in cerca(x0, z0, x1, z1, 12):
                T = Z['T']; tx = i * ZONE + T['x'] / 16; tz = j * ZONE + T['z'] / 16
                m = (tx > x0 - 12) & (tx < x1 + 12) & (tz > z0 - 12) & (tz < z1 + 12)
                TX += list(tx[m]); TZ += list(tz[m]); TR += list(T['r'][m] / 8)
                TX += [t[0] for t in Z['nuevos']]; TZ += [t[1] for t in Z['nuevos']]; TR += [t[3] for t in Z['nuevos']]
                B = Z['B']; bx = i * ZONE + B['x'] / 16; bz = j * ZONE + B['z'] / 16
                for n in np.nonzero((bx > x0 - 60) & (bx < x1 + 60) & (bz > z0 - 60) & (bz < z1 + 60) & ~Z['fuera'])[0]:
                    casas.append((bx[n], bz[n], float(dim(B['L'][n])), float(dim(B['W'][n])), B['a'][n] * math.pi / 256))
            for t in np.argsort(-hh, kind='stable'):
                x, zz, alt = float(px[t]), float(pz[t]), float(hh[t]); r = float(np.clip(0.6 + 0.22 * alt, 1.0, 9.0))
                if hay_en(sin_arbol, x, zz, 1.0): continue
                if TX and np.any(np.hypot(np.array(TX) - x, np.array(TZ) - zz) < np.maximum(2.0, TR)): continue
                if any(abs((x - bx) * math.cos(g) + (zz - bz) * math.sin(g)) < L / 2 and abs(-(x - bx) * math.sin(g) + (zz - bz) * math.cos(g)) < W / 2 for bx, bz, L, W, g in casas): continue
                Z = zona(int(x // ZONE), int(zz // ZONE))
                if not Z: continue
                Z['nuevos'].append((x, zz, alt, r)); TX.append(x); TZ.append(zz); TR.append(r); agregados += 1
        sin_dosel += not hay

    # escritura (mismo orden que build_zones.mjs: z, luego x)
    cambiadas = 0
    for (i, j), Z in zonas.items():
        if not Z or not (Z['nuevos'] or Z['fuera'].any()): continue
        T = Z['T']
        if Z['nuevos']:
            N = np.array([(min(65535, round((x - i * ZONE) * 16)), min(65535, round((zz - j * ZONE) * 16)), min(255, round(h * 4)), min(255, round(r * 8))) for x, zz, h, r in Z['nuevos']], T.dtype)
            T = np.concatenate([T, N]); T = T[np.lexsort((T['x'], T['z']))]
        B = Z['B'][~Z['fuera']]
        (root / 'data' / 'zones' / 'bin' / f'{i}_{j}.bin').write_bytes(gzip.compress(struct.pack('<II', len(T), len(B)) + T.tobytes() + B.tobytes(), 9, mtime=0))
        cambiadas += 1

    # 3) nombres: un rótulo por nombre propio, en su polígono más grande (desde 1.000 m2 en total)
    f = root / 'data' / 'labels.json'; L = json.loads(f.read_text(encoding='utf-8')); kind = L['kinds'].index('parque')
    grupos = {}
    for pr, mp in polys:
        n = ' '.join(str(pr.get('nombre') or '').split())
        if n.isupper(): n = n.title()
        if n in SIN_ROTULO: continue
        n = NOMBRES.get(n, n)
        if not n or n.lower().startswith(('área verde', 'áreas verdes', 'area verde', 'areas verdes', 's/n', 'sin ')): continue
        if not n.lower().startswith(('plaza', 'parque', 'plazoleta')): n = f"{'Parque' if pr['subcategoria'] == 'Parque' else 'Plaza'} {n}"
        area = float(pr['area']); g = grupos.setdefault(n, [0, 0, None])
        g[0] += area
        if area > g[1]:
            ring = max((m[0] for m in mp), key=len); (x0, z0), (x1, z1) = ring.min(0), ring.max(0)
            gx, gz = np.meshgrid(np.linspace(x0, x1, 41), np.linspace(z0, z1, 41)); gx, gz = gx.ravel(), gz.ravel()
            rings = [r for m in mp for r in m]; ok = dentro(gx, gz, rings)
            if not ok.any(): continue
            gx, gz = gx[ok], gz[ok]; k = np.argmin(np.hypot(gx - gx.mean(), gz - gz.mean()))  # punto dentro, cerca del centro
            g[1], g[2] = area, (round(float(gx[k])), round(float(gz[k])))
    ya = [(i[0].lower(), i[2], i[3]) for i in L['items']]
    nombres = [[n, kind, p[0], p[1], 3, 0] for n, (tot, _, p) in sorted(grupos.items())
               if p and tot >= 1000 and not any(n.lower() == m and math.hypot(p[0] - x, p[1] - zz) < 600 for m, x, zz in ya)]
    L['items'] += nombres
    f.write_bytes(json.dumps(L, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))

    res_ = dict(plazas=len(polys), casas_sacadas=len(sacadas), huellas_que_quedan=len(quedan), arboles_agregados=agregados,
                poligonos_sin_dosel=sin_dosel, nombres=len(nombres), zonas_cambiadas=cambiadas)
    print(res_)
    if informe: json.dump(dict(res_, sacadas=sacadas, quedan=quedan, rotulos=[n[0] for n in nombres]), open(informe, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)

if __name__ == '__main__':
    main(*sys.argv[1:])
