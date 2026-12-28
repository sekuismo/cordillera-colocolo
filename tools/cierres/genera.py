# Cierra el frente de los recintos que OpenStreetMap dibuja como cerrados (colegio, universidad, industria, cementerio,
# hospital, recinto militar o deportivo, estacionamiento con barrera) donde no hay casa que arme su cierro (cierros.js).
# Antes: la huella del juego sin estos datos, para no repetir paños:  node tools/huella/dorada.mjs . antes.json --datos antes
# Uso: python tools/cierres/osm.py && python tools/cierres/genera.py antes [salida=data/cierres_cuadra] [--parte i/n]
import sys, json, time, numpy as np, shapely
from shapely import STRtree
from comun import *
BASE = sys.argv[1]; SAL = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 and not sys.argv[2].startswith('--') else D / 'cierres_cuadra'; SAL.mkdir(parents=True, exist_ok=True)
M, RETIRO, MINIMO = 2.6, 2.6, 4     # módulo, línea de propiedad, módulos seguidos mínimos
FONDO = float(os.environ.get('HONDO', 15.5))  # m sin ninguna casa: hasta aquí llega la regla de casas (cierros.js)
MARGEN_ABIERTO = 9.0                            # m que se dejan libres alrededor de un lugar abierto de OSM

C = calles(); csegs = shapely.linestrings(C[:, :4].reshape(-1, 2, 2)); TC = STRtree(csegs)
MZ, VIV, _ = manzanas(); mzT, mzI = trocea(MZ); TM = STRtree(mzT)
OG, OC, _ = osm(); OG, de = trocea(OG); OC = OC[de]
CERRADO = np.isin(OC, ['colegio', 'industria', 'militar', 'cementerio', 'hospital', 'deportivo', 'estacionamiento_cerrado'])
ABIERTO = np.isin(OC, ['parque', 'cancha', 'plaza', 'verde', 'estacionamiento', 'comercio', 'campo'])
INTERIOR = np.isin(OC, ['cancha', 'verde'])     # dentro de un colegio o recinto: ahí sí hay muro
TCe = STRtree(OG[CERRADO]); gA = OG[ABIERTO]; iA = INTERIOR[ABIERTO]; TA = STRtree(gA)
VG, VH = vias(); TV = STRtree(VG); auto = np.isin(VH, ['motorway', 'motorway_link', 'trunk', 'trunk_link'])
TVa = STRtree(VG[auto])
SKY = skyline()
CON = json.loads((D / 'conjuntos/indice.json').read_text())
fuera = [shapely.box(m['x0'] - 20, m['z0'] - 20, m['x1'] + 20, m['z1'] + 20) for m in CON if m.get('x0') is not None]
for u in json.loads((D / 'urban/centro.json').read_text()).get('rect', []) and [json.loads((D / 'urban/centro.json').read_text())['rect']]:
    fuera.append(shapely.box(*u))
TF = STRtree(fuera)

# módulos candidatos de cada lado de cada tramo
d = C[:, 2:4] - C[:, :2]; L = np.hypot(*d.T); ok = L > 0.5; C, d, L = C[ok], d[ok], L[ok]
csegs = shapely.linestrings(C[:, :4].reshape(-1, 2, 2)); TC = STRtree(csegs)
t = d / L[:, None]; n = np.maximum(1, np.round(L / M)).astype(int)

def tocados(arbol, geoms, n):
    q = arbol.query(geoms, predicate='intersects'); r = np.zeros(n, bool); r[q[0]] = True; return r

solo = None
if '--zonas' in sys.argv: solo = {tuple(map(int, s.split('_'))) for s in sys.argv[sys.argv.index('--zonas') + 1].split(',')}
mid = (C[:, :2] + C[:, 2:4]) / 2
indice, total, motivos = [], 0, {}
Z = zonas()
PARTE = tuple(map(int, sys.argv[sys.argv.index('--parte') + 1].split('/'))) if '--parte' in sys.argv else (0, 1)
Z = Z[PARTE[0]::PARTE[1]]
for k in Z:
    if solo and k not in solo: continue
    if '-v' in sys.argv: print(k, round(time.time() - T0), flush=True)
    en = np.nonzero((mid[:, 0] // S == k[0]) & (mid[:, 1] // S == k[1]))[0]
    if not len(en): continue
    seg = np.repeat(en, n[en]); j = np.concatenate([np.arange(n[i]) for i in en]); m = L[seg] / n[seg]
    lado = np.repeat([[-1.0], [1.0]], len(seg), 1).ravel()
    seg, j, m = np.tile(seg, 2), np.tile(j, 2), np.tile(m, 2)
    T = t[seg]; N = np.c_[-T[:, 1], T[:, 0]] * lado[:, None]     # hacia afuera de la calzada
    P = C[seg, :2] + T * ((j + 0.5) * m)[:, None] + N * (C[seg, 4] + RETIRO)[:, None]
    vivo = np.ones(len(P), bool)
    def quita(mal, nombre):
        motivos[nombre] = motivos.get(nombre, 0) + int((vivo & mal).sum()); vivo[mal] = False
    def linea(a, b, q): return shapely.linestrings(np.stack([P[q] + N[q] * a, P[q] + N[q] * b], 1))
    def con(mascara_fn, nombre):
        q = np.nonzero(vivo)[0]
        if len(q):
            mal = np.zeros(len(P), bool); mal[q] = mascara_fn(q); quita(mal, nombre)
    # 1. dentro de una manzana urbana, con fondo (no un bandejón ni una franja)
    def manz(q):
        a = shapely.points(P[q] + N[q] * 3); b = shapely.points(P[q] + N[q] * 9)
        ia = TM.query(a, predicate='intersects'); ib = TM.query(b, predicate='intersects')
        ma = np.full(len(q), -1); ma[ia[0]] = mzI[ia[1]]; mb = np.zeros(len(q), bool); mb[ib[0]] = True
        mz[q] = ma; return (ma < 0) | ~mb
    mz = np.full(len(P), -1); con(manz, 'fuera de manzana')
    con(lambda q: ~tocados(TCe, shapely.points(P[q] + N[q] * 4), len(q)), 'sin recinto de OSM')
    # 2. sin ninguna casa ni edificio a FONDO
    B = np.vstack([zona((k[0] + a, k[1] + b))[0] for a in (-1, 0, 1) for b in (-1, 0, 1)] + [SKY])
    B = B[(np.abs(B[:, 0] - (k[0] + .5) * S) < S / 2 + 600) & (np.abs(B[:, 1] - (k[1] + .5) * S) < S / 2 + 600)]
    RB = rects(B); TB = STRtree(RB)
    def franja(q, a, b, w):
        u = T[q] * w; p = P[q]; v = N[q]
        return shapely.polygons(np.stack([p - u + v * a, p + u + v * a, p + u + v * b, p - u + v * b], 1))
    con(lambda q: tocados(TB, franja(q, -1.5, FONDO, 1.4), len(q)), 'hay casa a 30 m')
    # 3. ya hay paño
    E = np.vstack([panos(BASE, (k[0] + a, k[1] + b)) for a in (-1, 0, 1) for b in (-1, 0, 1)])
    if len(E):
        u = np.c_[np.cos(E[:, 2]), -np.sin(E[:, 2])] * (E[:, 3] / 2)[:, None]
        TE = STRtree(shapely.linestrings(np.stack([E[:, :2] - u, E[:, :2] + u], 1)))
        def hay(q):
            r = TE.query(shapely.points(P[q]), predicate='dwithin', distance=3.0); x = np.zeros(len(q), bool); x[r[0]] = True; return x
        con(hay, 'ya hay cierro')
    # 4. otra calle: esquina, cruce o bandejón
    def esquina(q):
        r = TC.query(shapely.points(P[q]), predicate='dwithin', distance=14)
        a, b = r; s = seg[q][a]
        dist = shapely.distance(shapely.points(P[q][a]), csegs[b])
        paralela = np.abs((t[s] * t[b]).sum(1)) > 0.92
        cerca = (b != s) & (dist < C[b, 4] + np.where(paralela, 1.5, RETIRO + 1.0))
        x = np.zeros(len(q), bool); x[a[cerca]] = True
        return x
    con(esquina, 'esquina o cruce')
    con(lambda q: tocados(TC, franja(q, 0.5, 12.0, 1.3), len(q)), 'bandejón o franja entre calles')
    # 5. pasajes, accesos y autopistas de OSM
    con(lambda q: tocados(TV, franja(q, -1.0, 6.0, 1.6), len(q)), 'pasaje o acceso de OSM')
    def autop(q):
        r = TVa.query(shapely.points(P[q]), predicate='dwithin', distance=40); x = np.zeros(len(q), bool); x[r[0]] = True; return x
    con(autop, 'autopista')
    # 6. lugares abiertos de OSM (la cancha dentro de un colegio no cuenta)
    cerr = vivo.copy()                  # todo lo que queda está en un recinto: su cancha o su pasto no son lugar abierto
    def abierto(q):
        f = franja(q, -1.0, 8.0, 1.3)
        r = TA.query(f, predicate='dwithin', distance=MARGEN_ABIERTO - 3)
        a, b = r; vale = ~(iA[b] & cerr[q][a])
        x = np.zeros(len(q), bool); x[a[vale]] = True; return x
    con(abierto, 'plaza, parque, cancha, estacionamiento o campo')
    con(lambda q: tocados(TF, shapely.points(P[q]), len(q)), 'centro o conjunto')
    # árboles detrás: lo que se ve en las fotos ahí es reja que deja ver, no muro
    AR = np.vstack([zona((k[0] + a, k[1] + b))[1] for a in (-1, 0, 1) for b in (-1, 0, 1)])
    verde = np.zeros(len(P), bool); q = np.nonzero(vivo)[0]
    if len(q) and len(AR):
        r = STRtree(shapely.points(AR)).query(franja(q, 1.0, 25.0, 8.0), predicate='intersects'); verde[q] = np.bincount(r[0], minlength=len(q)) >= 2
    # 9. tramos seguidos de al menos MINIMO módulos
    orden = np.lexsort((j, lado, seg)); segs = []
    a = []
    def cierra():
        if len(a) >= MINIMO: segs.append((a[0], a[-1]))
        a.clear()
    ant = None
    for i in orden:
        if not vivo[i]: cierra(); ant = None; continue
        if ant is not None and (seg[i] != seg[ant] or lado[i] != lado[ant] or j[i] != j[ant] + 1): cierra()
        a.append(i); ant = i
    cierra()
    if not segs: continue
    a, b = np.array(segs).T
    p0 = P[a] - T[a] * (m[a] / 2)[:, None]; p1 = P[b] + T[b] * (m[b] / 2)[:, None]
    # tipo: reja (0), muro bajo con reja (6) o muro (1). Más reja donde se ven árboles detrás o es un colegio
    h = np.modf(np.abs(np.sin(p0[:, 0] * 12.9898 + p0[:, 1] * 78.233)) * 43758.5453)[0]
    cole = tocados(STRtree(OG[OC == 'colegio']), shapely.points((p0 + p1) / 2 + N[a] * 4), len(a))
    abre = verde[a] | verde[b] | cole
    estilo = np.where(h < np.where(abre, 0.65, 0.35), 0, np.where(h < np.where(abre, 0.85, 0.45), 6, 1)).astype(np.uint8)
    o = np.array([k[0] * S, k[1] * S]) - 2048
    rec = np.zeros(len(a), np.dtype([('p', '<u2', 4), ('e', 'u1'), ('v', 'u1')]))
    rec['p'] = np.clip(np.round((np.c_[p0 - o, p1 - o]) * 8), 0, 65535); rec['e'] = estilo; rec['v'] = (h * 7919 % 1 * 255).astype(np.uint8)
    rec.tofile(SAL / f'{k[0]}_{k[1]}.bin'); indice.append(f'{k[0]}_{k[1]}'); total += float(np.hypot(*(p1 - p0).T).sum())
(SAL / 'indice.json').write_text(json.dumps(sorted(f.stem for f in SAL.glob('*.bin'))))
print(json.dumps(dict(zonas=len(indice), km=round(total / 1000, 1), motivos=motivos), ensure_ascii=False))
