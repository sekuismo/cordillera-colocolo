"""Relieve fino y trazados de los cerros con obra humana (Santa Lucía, cumbre del San Cristóbal).

El DEM del juego mide 34 m por celda: no puede tener terrazas, peñones ni escalinatas. Aquí se arma, a 1 m, un parche de
alturas que carve.js mezcla con el relieve, a partir del DEM y del plano de OpenStreetMap:
  1. la red de caminos y escaleras se nivela entera (las escaleras admiten pendiente, los caminos no), con cotas fijas en
     los puntos conocidos (CERROS) y en las terrazas, que son planas;
  2. el resto del suelo se rellena suave entre esas cotas (ecuación de Laplace sobre el desnivel respecto del DEM); los
     riscos del plano son cortes: a través de ellos no se suaviza.
Uso: python tools/build_cerros.py <dem.u16 del core> <osm_sl.json> <osm_sc.json>
Salida: data/cerros.bin (alturas, peso y suelo construido) y data/cerros.json (caminos, escaleras, terrazas, muros).
"""
import json, math, sys, struct
from pathlib import Path
import numpy as np

RAIZ = Path(__file__).resolve().parent.parent
W, H, MX, MZ = 3272, 4080, 92700, 110922
TX, TZ = 1.2 * MX / W, 1.25 * MZ / H
dem = np.fromfile(sys.argv[1], '<u2').reshape(H, W) * .5

def base(x, z):
    x, z = np.asarray(x, float), np.asarray(z, float)
    fx, fz = x / TX - .5, z / TZ - .5; i, j = np.floor(fx).astype(int), np.floor(fz).astype(int); u, v = fx - i, fz - j
    return (dem[j, i] * (1 - u) + dem[j, i + 1] * u) * (1 - v) + (dem[j + 1, i] * (1 - u) + dem[j + 1, i + 1] * u) * v

def dentro(P, x, z):
    r = np.zeros(np.shape(x), bool)
    for (a, b), (c, d) in zip(P, P[1:] + P[:1]):
        if b == d: continue
        r ^= ((b > z) != (d > z)) & (x < (c - a) * (z - b) / (d - b) + a)
    return r

# Cotas fijas: (x, z, cota). «Supuesto» salvo donde se indica; las cumbres son las publicadas.
SL = dict(caja=(14412, 43030, 14622, 43496), parque=23321628, k=8,
  terrazas={ # id OSM: (cota o None = promedio del DEM en su planta, estilo de muro)
    1148286264: (None, 'ladrillo'),             # Terraza Caupolicán
    1148283514: (574.0, 'neptuno'), 1148283515: (574.0, 'neptuno'), # 35 peldaños de 16 cm sobre la explanada (peldaños: OSM)
    1181262566: (611.5, 'piedra'),               # Terraza La Ermita
    1181262568: (None, 'piedra'),                # Terraza Buenos Aires
    579064353: (596.0, None), 1148286262: (611.5, None)}, # planta del castillo Hidalgo y de la ermita
  llanos=[([(14444, 43461), (14450, 43440), (14459, 43436), (14466, 43434), (14480, 43438.5), (14486, 43446), (14485, 43456), (14478, 43474), (14470, 43481), (14460, 43482), (14450, 43478), (14445, 43470)], 568.4), # explanada de Neptuno
    ([(14466.7, 43430.7), (14478.1, 43433.7), (14480.2, 43436.6), (14479, 43440.2), (14465, 43435)], 574.0)], # piso del pabellón
  quita=[[(14462, 43428), (14482, 43433), (14480, 43450), (14462, 43446)], [(14478, 43398), (14496, 43398), (14496, 43408), (14478, 43408)],
    [(14441, 43397), (14445, 43388), (14454, 43373), (14461, 43370), (14474, 43364), (14476, 43366), (14471, 43387), (14456, 43397), (14446, 43400), (14442, 43399)]], # portada despejada hacia los dos lados (8 árboles); suelo sin casas genéricas ni árboles
  fijos=[(14514.4, 43293, 629.0), (14513, 43294, 629.0), (14516, 43291, 629.0), (14517, 43293, 629.0), (14514, 43291, 629.0), (14515, 43295, 629.0), # cumbre: 629 m (OSM, Andeshandbook)
    (14511, 43295, 627.0), (14506, 43299, 622.2), (14505, 43299, 622.2), (14508, 43298, 622.2), (14508, 43296, 622.2), (14509, 43291, 622.0), (14511, 43287, 621.6),
    (14514, 43313, 616.5), (14517, 43307, 618.2), (14520, 43301, 619.0), (14522, 43296, 621.0), (14522, 43289, 622.5), (14517, 43282, 621.0), (14516, 43287, 623), (14516, 43290, 624.5), (14514, 43272, 619.0), (14508, 43277, 617.5), (14503, 43290, 619.5),
    (14499, 43284, 617.0), (14488, 43295, 611.5), (14530, 43285, 611.0), (14530, 43267, 608.5), (14509, 43260, 607.0), (14489, 43437, 575.8), (14492, 43423, 578.0), (14476, 43473, 568.3), (14481.1, 43440, 574.0), (14464.1, 43433.9, 574.0), (14483.7, 43453, 568.4), (14454, 43441.7, 568.4), (14447, 43461, 568.3), (14456, 43481, 566.9), (14449, 43431, 574.0), (14449, 43420, 575.4)],
  penones={1181253244: 12.6}, # Peñón del Huelén: 12,6 m de alto (OSM)
  ancho={'footway': 2.2, 'path': 1.4, 'steps': 2.2, 'service': 5.0, 'pedestrian': 2.5})
SC = dict(caja=(15290, 41540, 15600, 41860), parque=None, k=7,
  terrazas={918464017: (None, 'piedra'), 291966436: (None, 'piedra'), 624232423: (None, 'piedra'), 1330806606: (858.0, None), 210926507: (846.0, None), 597804975: (842.5, 'piedra'), 480865299: (None, None)},
  llanos=[], quita=[[(15456, 41620), (15475, 41620), (15475, 41643), (15456, 41643)]], fijos=[(15463, 41634, 856.0), (15470, 41634, 856.0), (15465, 41640, 853.0), (15456, 41635, 853.0), (15486, 41635, 851.0), (15433.6, 41766.7, 818.5)], # estación Cumbre: 818 m (OSM)
  penones={}, ancho={'footway': 2.0, 'path': 1.4, 'steps': 2.6, 'service': 5.0, 'pedestrian': 2.5})

def piscina(osm, i):
    """Explanada plana alrededor de una piscina del parque: su contorno de OSM ensanchado 9 m, a la cota media del DEM."""
    g = next([tuple(p) for p in o['g'][:-1]] for o in osm['vias'] if o['id'] == i); c = np.mean(g, 0)
    a = np.array(g); r = np.hypot(*(a - c).T); f = [tuple(c + (p - c) * (q + 9) / q) for p, q in zip(a, r)]; y = float(base(a[:, 0], a[:, 1]).mean())
    x0, z0, x1, z1 = int(a[:, 0].min()) - 45, int(a[:, 1].min()) - 45, int(a[:, 0].max()) + 45, int(a[:, 1].max()) + 45
    return dict(caja=(x0, z0, x1, z1), parque=None, k=7, terrazas={}, llanos=[(f, y)], fijos=[], penones={}, ancho=SC['ancho'], quita=[f], agua=[dict(y=round(y, 2), g=[[round(p, 1) for p in q] for q in g])])

# Funicular (OSM): estación Pío Nono, cruce central y estación Cumbre. Vía occidental del cruce.
RIEL = [(15215.0, 42157.5), (15246.6, 42099.3), (15249.7, 42093.5), (15284.2, 42029.5), (15316.3, 41973.2), (15320.5, 41962.1), (15325.4, 41951.4), (15331.0, 41941.0), (15336.5, 41932.0), (15342.6, 41923.3), (15349.1, 41915.0), (15365.5, 41886.5), (15433.6, 41766.7)]
def funicular():
    P = []
    for (a, b), (c, d) in zip(RIEL, RIEL[1:]):
        n = max(1, round(math.hypot(c - a, d - b) / 4)); P += [(a + (c - a) * q / n, b + (d - b) * q / n) for q in range(n)]
    P = np.array(P + [RIEL[-1]]); s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; g = base(P[:, 0], P[:, 1]); y = g + .5
    # perfil parejo que nunca se hunde: se suaviza y se levanta hasta despejar el suelo; lo que falta abajo es viaducto
    for _ in range(400): z = y.copy(); z[1:-1] = (y[:-2] + y[2:]) / 2; y = np.maximum(z, g + .5)
    p = np.diff(y) / np.diff(s); print('funicular: largo %.0f m, sube %.0f m, pendiente media %.0f %% (max %.0f %%), viaducto max %.1f m' % (np.hypot(np.diff(s), np.diff(y)).sum(), y[-1] - y[0], 100 * (y[-1] - y[0]) / s[-1], 100 * p.max(), (y - g).max()))
    return [[round(a, 1), round(b, 1), round(c, 2), round(d, 2)] for (a, b), c, d in zip(P.tolist(), y.tolist(), g.tolist())]

def arma(cfg, osm):
    x0, z0, x1, z1 = cfg['caja']; w, h = x1 - x0 + 1, z1 - z0 + 1
    V = {o['id']: o for o in osm['vias']}
    gx, gz = np.meshgrid(np.arange(w) + x0, np.arange(h) + z0); B = base(gx, gz)
    if cfg['parque']: P = [tuple(p) for p in V[cfg['parque']]['g'][:-1]]
    else: P = [(x0 + 8, z0 + 8), (x1 - 8, z0 + 8), (x1 - 8, z1 - 8), (x0 + 8, z1 - 8)]
    en = dentro(P, gx, gz)
    T = [] # terrazas y plantas
    for i, (y, st) in cfg['terrazas'].items():
        g = [tuple(p) for p in V[i]['g']]; g = g[:-1] if g[0] == g[-1] else g; m = dentro(g, gx, gz)
        T.append(dict(id=i, g=g, y=float(B[m].mean()) if y is None else y, st=st, m=m))
    for g, y in cfg['llanos']: T.append(dict(id=0, g=g, y=y, st=None, m=dentro(g, gx, gz)))
    # 1. Red de caminos, densificada a 2 m
    N, idx, E, vias = [], {}, [], []
    def nodo(x, z):
        k = (round(x * 4), round(z * 4))
        if k not in idx: idx[k] = len(N); N.append((x, z))
        return idx[k]
    for o in V.values():
        t = o['t'].get('highway')
        if t not in cfg['ancho'] or o['t'].get('area') == 'yes' or o['id'] in cfg['terrazas'] or o['t'].get('tunnel'): continue
        g = o['g']; c = np.array(g)
        ok = dentro(P, c[:, 0], c[:, 1])
        if ok.mean() < .6: continue
        ids = []
        for (a, b), (c_, d) in zip(g, g[1:]):
            n = max(1, math.ceil(math.hypot(c_ - a, d - b) / 2))
            for q in range(n): ids.append(nodo(a + (c_ - a) * q / n, b + (d - b) * q / n))
        ids.append(nodo(*g[-1]))
        for a, b in zip(ids, ids[1:]):
            if a != b: E.append((a, b, .05 if t == 'steps' else 1.))
        vias.append(dict(t=t, s=o['t'].get('surface', ''), ids=ids, w=cfg['ancho'][t], n=int(o['t'].get('step_count', 0)), nept=int(o['id'] in (1147940985, 1147940986, 1147940973))))
    N = np.array(N); n = len(N); A = np.zeros((n, n)); y0 = base(N[:, 0], N[:, 1]); b = np.zeros(n)
    lam = np.full(n, 0.)
    for a, c, k in E:
        L = max(.3, math.hypot(*(N[a] - N[c]))); g = k / L; A[a, a] += g; A[c, c] += g; A[a, c] -= g; A[c, a] -= g
        for q in (a, c): lam[q] += L / 2 / cfg['k'] ** 2
    pisa = {q for v in vias if v['t'] != 'steps' for q in v['ids']}; solo_escalera = {q for v in vias if v['t'] == 'steps' for q in v['ids']} - pisa; fija = {}
    for t in T:
        for q in np.nonzero(dentro(t['g'], N[:, 0], N[:, 1]))[0]:
            if t['id'] or q not in solo_escalera: fija[q] = t['y'] # una escalera que sale de la explanada no se aplana
    for fx, fz, y in cfg['fijos']:
        d = np.hypot(N[:, 0] - fx, N[:, 1] - fz); q = int(d.argmin())
        if d[q] < 2.5: fija[q] = y
        else: print('  cota sin camino cerca', fx, fz, round(d[q], 1))
    y0 = y0.copy()
    for q, y in fija.items(): lam[q] = 1e4; y0[q] = y
    for q in solo_escalera - fija.keys(): lam[q] = 0 # una escalera sube pareja entre sus extremos
    lam = np.maximum(lam, 1e-6)
    hn = np.linalg.solve(A + np.diag(lam), lam * y0)
    pend = [abs(hn[a] - hn[c]) / max(.3, math.hypot(*(N[a] - N[c]))) for a, c, k in E]
    print('  nodos', n, 'pendiente p95 caminos %.2f escaleras %.2f' % tuple(np.percentile([p for p, e in zip(pend, E) if (e[2] < 1) == s], 95) for s in (False, True)))
    # 2. Grilla: celdas con cota puesta
    val = np.full((h, w), np.nan); obra = np.zeros((h, w), np.uint8); escalon = np.zeros((h, w), bool); mejor = np.full((h, w), 9e9)
    for v in vias:
        for a, c in zip(v['ids'], v['ids'][1:]):
            (ax, az), (cx, cz) = N[a], N[c]; R = v['w'] / 2 + .7
            i0, i1 = max(0, int(min(ax, cx) - R - x0)), min(w, int(max(ax, cx) + R - x0) + 2); j0, j1 = max(0, int(min(az, cz) - R - z0)), min(h, int(max(az, cz) + R - z0) + 2)
            if i1 <= i0 or j1 <= j0: continue
            X, Z = gx[j0:j1, i0:i1], gz[j0:j1, i0:i1]; ex, ez = cx - ax, cz - az
            t = np.clip(((X - ax) * ex + (Z - az) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1); d = np.hypot(X - ax - ex * t, Z - az - ez * t) / R
            s = (d < 1) & (d < mejor[j0:j1, i0:i1]); val[j0:j1, i0:i1][s] = (hn[a] + (hn[c] - hn[a]) * t)[s]; mejor[j0:j1, i0:i1][s] = d[s]; obra[j0:j1, i0:i1][s] = 1; escalon[j0:j1, i0:i1][s] = v['t'] == 'steps'
    # Las terrazas mandan. Las que tienen muro (y las plantas de edificios) se encogen 0,9 m: el salto de cota queda detrás del muro y no lo tapa.
    muro = np.zeros((h, w), int)
    for q, t in enumerate(T):
        m = t['m']
        if t['st'] or t['id'] in (0, 579064353, 1148286262) and t['y'] > 570:
            d = np.full((h, w), 9e9)
            for (a, b_), (c, e) in zip(t['g'], t['g'][1:] + t['g'][:1]):
                ex, ez = c - a, e - b_; f = np.clip(((gx - a) * ex + (gz - b_) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1); d = np.minimum(d, np.hypot(gx - a - ex * f, gz - b_ - ez * f))
            m = m & (d > .9); muro[m] = q + 1
        if not t['id']: m = m & ~escalon
        val[m] = t['y']; obra[m] = 2
    for i, alto in cfg['penones'].items():
        g = [tuple(p) for p in V[i]['g']]; m = dentro(g, gx, gz); c = np.mean(g, 0); r = np.hypot(gx - c[0], gz - c[1]); lo = B[m].min()
        val[m] = lo + alto * np.clip(1.25 - (r[m] / r[m].max()) ** 2, 0, 1); obra[m] = 0
    val[~en] = np.nan; fijo = ~np.isnan(val) | ~en; D = np.where(np.isnan(val), 0, val - B); D[~en] = 0
    # cortes: enlaces entre celdas que cruzan un risco
    cv, ch = np.ones((h - 1, w)), np.ones((h, w - 1)) # vertical (j, j+1) y horizontal (i, i+1)
    nr = 0; senda = obra == 1 # el borde de una terraza con muro también corta, salvo por donde entra un camino
    cv[(muro[1:] != muro[:-1]) & ~senda[1:] & ~senda[:-1]] = 0; ch[(muro[:, 1:] != muro[:, :-1]) & ~senda[:, 1:] & ~senda[:, :-1]] = 0
    for o in V.values():
        if o['t'].get('natural') != 'cliff': continue
        nr += 1
        for (a, b_), (c, d) in zip(o['g'], o['g'][1:]):
            L = math.hypot(c - a, d - b_); m = max(1, int(L / .2))
            for q in range(m):
                xa, za, xb, zb = a + (c - a) * q / m - x0, b_ + (d - b_) * q / m - z0, a + (c - a) * (q + 1) / m - x0, b_ + (d - b_) * (q + 1) / m - z0
                if not (0 < xa < w - 1 and 0 < za < h - 1 and 0 < xb < w - 1 and 0 < zb < h - 1): continue
                if math.floor(za) != math.floor(zb): ch[max(math.floor(za), math.floor(zb)), math.floor(xa)] = 0
                if math.floor(xa) != math.floor(xb): cv[math.floor(za), max(math.floor(xa), math.floor(xb))] = 0
                ch[round(za), math.floor(xa)] *= .1; cv[math.floor(za), round(xa)] *= .1
    libre = ~fijo
    def lap(u):
        r = np.zeros_like(u); dv = cv * (u[1:] - u[:-1]); dh = ch * (u[:, 1:] - u[:, :-1])
        r[:-1] -= dv; r[1:] += dv; r[:, :-1] -= dh; r[:, 1:] += dh; return r + 2e-4 * u
    u = np.where(libre, 0, D); r = np.where(libre, -lap(u), 0); p = r.copy(); rs = (r * r).sum()
    for it in range(4000):
        Ap = np.where(libre, lap(p), 0); al = rs / (p * Ap).sum(); u += al * p; r -= al * Ap; rn = (r * r).sum()
        if rn < 1e-6: break
        p = r + rn / rs * p; rs = rn
    y = B + u
    for g in cfg.get('agua', []): # la pileta es un hueco de 1,3 m bajo el agua
        P_ = [tuple(q) for q in g['g']]; m = dentro(P_, gx, gz); m[1:] &= m[:-1].copy(); m[:, 1:] &= m[:, :-1].copy(); y[m] -= 1.3
    # Roca: donde quedó empinado y sin obra, relieve irregular (decorativo, no medido)
    gy, gx_ = np.gradient(y); pen = np.hypot(gy, gx_); rng = np.random.default_rng(7)
    def ruido(p):
        q = rng.random((h // p + 3, w // p + 3)); fj, fi = np.arange(h) / p, np.arange(w) / p; j, i = fj.astype(int), fi.astype(int); a = (fj - j)[:, None]; e = (fi - i)[None]
        return (q[j][:, i] * (1 - e) + q[j][:, i + 1] * e) * (1 - a) + (q[j + 1][:, i] * (1 - e) + q[j + 1][:, i + 1] * e) * a - .5
    y += np.where(obra == 0, np.clip((pen - .6) / .8, 0, 1) * (ruido(3) * 1.1 + ruido(7) * 1.4) * en, 0)
    # Peso: 1 dentro del parque; se desvanece en 6 m hacia el borde, donde vuelve a mandar el tallado de las calles
    def erosion(m, n):
        d = np.where(m, 99, 0)
        for q in range(n):
            e = m.copy(); e[1:] &= d[:-1] > q; e[:-1] &= d[1:] > q; e[:, 1:] &= d[:, :-1] > q; e[:, :-1] &= d[:, 1:] > q; e[0] = e[-1] = False; e[:, 0] = e[:, -1] = False
            d = np.where(m & (d > q) & ~e, q, d)
        return d
    pe = np.clip(erosion(en, 6) / 6., 0, 1)
    print('  parche', w, 'x', h, 'riscos', nr, 'cg', it, 'cumbre DEM %.1f -> %.1f' % (B[en].max(), y[en].max()), 'terrazas', [(t['id'], round(t['y'], 1)) for t in T])
    # 3. Muros: borde de terraza con más de 60 cm de caída hacia afuera y sin camino que lo cruce
    def alt(px, pz): i, j = np.clip(round(px - x0), 0, w - 1), np.clip(round(pz - z0), 0, h - 1); return y[j, i], obra[j, i]
    muros = []
    for t in T:
        if not t['st']: continue
        g = t['g']; s = sum(a * d - c * b_ for (a, b_), (c, d) in zip(g, g[1:] + g[:1])) > 0
        for (a, b_), (c, d) in zip(g, g[1:] + g[:1]):
            L = math.hypot(c - a, d - b_); m = max(1, round(L / 2));
            if L < .5: continue
            nx, nz = (d - b_) / L, -(c - a) / L
            if not s: nx, nz = -nx, -nz
            for q in range(m):
                xa, za, xb, zb = a + (c - a) * q / m, b_ + (d - b_) * q / m, a + (c - a) * (q + 1) / m, b_ + (d - b_) * (q + 1) / m
                fuera = [alt((xa + xb) / 2 + nx * e, (za + zb) / 2 + nz * e) for e in (1.5, 2.6)]
                lo = min(f[0] for f in fuera)
                if lo > t['y'] - .6 or (fuera[0][1] == 1 and fuera[0][0] > t['y'] - 1.6): continue
                muros.append([round(xa, 1), round(za, 1), round(xb, 1), round(zb, 1), round(t['y'], 1), round(float(lo), 1), t['st']])
    sal = dict(caja=[x0, z0, w, h], parque=[[round(a, 1), round(b_, 1)] for a, b_ in P] if cfg['parque'] or cfg is SC else None, quita=[[[round(a, 1), round(b_, 1)] for a, b_ in g] for g in [t['g'] for t in T if t['st'] is None and t['id']] + cfg['quita']], agua=cfg.get('agua', []), terrazas=[dict(id=t['id'], y=round(t['y'], 2), st=t['st'], g=[[round(a, 1), round(b_, 1)] for a, b_ in t['g']]) for t in T], muros=muros,
      vias=[dict(t=v['t'], s=v['s'], w=v['w'], n=v['n'], nept=v['nept'], p=[[round(float(N[i][0]), 1), round(float(N[i][1]), 1), round(float(hn[i]), 2)] for i in v['ids']]) for v in vias])
    return sal, y, np.round(pe * 255).astype(np.uint8), obra

sal, binario = {}, b''
osl, osc = (json.load(open(a, encoding='utf8')) for a in sys.argv[2:4])
for nombre, cfg, osm in (('santa_lucia', SL, osl), ('san_cristobal', SC, osc), ('tupahue', piscina(osc, 48548960), osc), ('antilen', piscina(osc, 259796424), osc)):
    print(nombre); s, y, pe, obra = arma(cfg, osm)
    lo = float(np.floor(y.min())); s['y0'] = lo; s['desde'] = len(binario)
    q = np.round((y - lo) * 50).astype('<u2'); binario += q.tobytes() + pe.tobytes() + obra.tobytes()
    if len(binario) % 2: binario += b'\0'
    sal[nombre] = s; np.savez(Path(sys.argv[2]).parent / f'relieve_{nombre}.npz', y=y, obra=obra, pe=pe)
sal['san_cristobal']['funicular'] = funicular()
(RAIZ / 'data/cerros.bin').write_bytes(binario)
(RAIZ / 'data/cerros.json').write_text(json.dumps(sal, ensure_ascii=False, separators=(',', ':')), encoding='utf8')
print('cerros.bin', len(binario) // 1024, 'kB; cerros.json', (RAIZ / 'data/cerros.json').stat().st_size // 1024, 'kB')
import subprocess, pathlib  # rehace los .p que el juego lee
subprocess.run(['node', str(pathlib.Path(__file__).resolve().parent / 'empaca.mjs')], check=True)
