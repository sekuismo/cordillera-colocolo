# Árboles que faltan en los cerros de la ciudad -> data/cerros_verde.bin (gzip).
#
# La altura de dosel de Meta (tools/build_trees.py) deja muy pocos árboles en los cerros plantados: en el Parque
# Metropolitano sus copas tapan ~3 % del suelo, y Sentinel-2 al final de la temporada seca (7 de abril de 2026, cuando el
# pasto está seco) muestra verde vivo en un tercio. Aquí se agregan árboles donde la celda de 10 m está verde: dos o tres
# donde el verde es continuo o OpenStreetMap dibuja bosque, y muy pocos donde es débil; así salen rodales y no árboles
# sueltos parejos. MEDIDO: que ahí hay vegetación verde. SUPUESTO: la posición dentro de la celda y la altura (5 a 11 m
# en parques, 3,5 a 7 en monte nativo) y el ancho de la copa (en los rodales, 25 a 75 % más que un árbol suelto).
#
# Ningún árbol agregado queda sobre un edificio (del juego o de OSM), una vía, un cauce, agua, o terreno que carve.js
# talla para la calzada o el río; tampoco sobre el santuario del San Cristóbal, sus terrazas, la roca o las plazas.
#
# Entrada: ndvi.npz (celdas de 10 m por cerro, de Copernicus Sentinel-2 L2A), arboles.f32 (los del juego), planta.json
# (bosques y claros de OSM), estorbos.npz (vías y cauces con su medio ancho; edificios y agua como polígonos) y
# tallado.u32 (por celda, 25 casillas de 2 m: las que hf.height marca como talladas).
# Uso: python build_cerros_verde.py <carpeta de entrada> <salida> [tope de árboles a 560 m]
import sys, json, gzip, struct
from collections import defaultdict
from pathlib import Path
import numpy as np

ent, sal, TOPE = Path(sys.argv[1]), Path(sys.argv[2]), int(sys.argv[3]) if len(sys.argv) > 3 else 7300
Z = 4096
T = np.fromfile(ent / 'arboles.f32', '<f4').reshape(-1, 4)
ocupado = set(zip((T[:, 0] // 10).astype(int).tolist(), (T[:, 1] // 10).astype(int).tolist()))
pla = json.loads((ent / 'planta.json').read_text(encoding='utf8'))
est = dict(np.load(ent / 'estorbos.npz'))

class Puntos:  # puntos en casillas de 20 m, para preguntar solo por los cercanos
    def __init__(self, x, z):
        self.x, self.z, self.m = x, z, defaultdict(list)
        for k, c in enumerate(zip((x // 20).astype(int).tolist(), (z // 20).astype(int).tolist())): self.m[c].append(k)
    def cerca(self, x0, z0, x1, z1):
        r = []
        for i in range(int(x0 // 20), int(x1 // 20) + 1):
            for j in range(int(z0 // 20), int(z1 // 20) + 1): r += self.m.get((i, j), ())
        return np.array(r, int)
    def linea(self, g, r, sale):  # a menos de r del eje
        for (ax, az), (bx, bz) in zip(g[:-1], g[1:]):
            s = self.cerca(min(ax, bx) - r, min(az, bz) - r, max(ax, bx) + r, max(az, bz) + r)
            if not len(s): continue
            ex, ez = bx - ax, bz - az; t = np.clip(((self.x[s] - ax) * ex + (self.z[s] - az) * ez) / (ex * ex + ez * ez + 1e-9), 0, 1)
            sale[s[np.hypot(self.x[s] - ax - ex * t, self.z[s] - az - ez * t) < r]] = True
    def poligono(self, g, sale):
        s = self.cerca(g[:, 0].min(), g[:, 1].min(), g[:, 0].max(), g[:, 1].max())
        if not len(s): return
        r = np.zeros(len(s), bool); x, z = self.x[s], self.z[s]
        for (ax, az), (bx, bz) in zip(g, np.roll(g, 1, 0)):
            if az != bz: r ^= ((az > z) != (bz > z)) & (x < (bx - ax) * (z - az) / (bz - az) + ax)
        sale[s[r]] = True
    def dentro(self, L):
        m = np.zeros(len(self.x), bool)
        for g in L: self.poligono(np.array(g), m)
        return m

def estorbos(P, holgura):  # {clase: máscara}; holgura en metros desde el borde
    r = {}
    for k, n in ((0, 'vía'), (1, 'cauce')):
        m = r[n] = np.zeros(len(P.x), bool)
        for i in np.flatnonzero(est['l_t'] == k): P.linea(est['l'][est['l_n'][i]:est['l_n'][i + 1]], est['l_w'][i] + holgura / 2, m)
    for k, n in ((2, 'edificio OSM'), (3, 'agua'), (4, 'edificio del juego')):
        m = r[n] = np.zeros(len(P.x), bool)
        for i in np.flatnonzero(est['p_t'] == k):
            g = est['p'][est['p_n'][i]:est['p_n'][i + 1]].astype(float); P.poligono(g, m)
            if holgura: P.linea(np.vstack([g, g[:1]]), holgura, m)
    return r

d = dict(np.load(ent / 'ndvi.npz')); ok = d['ndvi'] >= 0.45
dx, dz, nd, suelo = d['x'][ok], d['z'][ok], d['ndvi'][ok], d['suelo'][ok]
tal = np.fromfile(ent / 'tallado.u32', '<u4'); assert len(tal) == len(dx)
celda = {(int(x // 10), int(z // 10)): v for x, z, v in zip(d['x'], d['z'], d['ndvi'])}
tallada = {}
for x, z, m in zip(dx, dz, tal): tallada.setdefault((int(x // 10), int(z // 10)), (x, z, int(m)))
def medio(c, v): return np.mean([celda.get((c[0] + a, c[1] + b), v) for a in (-1, 0, 1) for b in (-1, 0, 1)])
def en_tallado(x, z):
    r = np.zeros(len(x), bool)
    for k, (a, b) in enumerate(zip(x, z)):
        t = tallada.get((int(a // 10), int(b // 10)))
        if t: q = min(4, max(0, int((a - t[0] + 5) // 2))) + 5 * min(4, max(0, int((b - t[1] + 5) // 2))); r[k] = t[2] >> q & 1
    return r
rng = np.random.default_rng(20261225)
bosque = Puntos(dx, dz).dentro(pla['bosque'])
cand, vistos = [], set()  # x, z, altura, peso: los de más peso son los últimos en ralearse
for x, z, v, s, bos in zip(dx, dz, nd, suelo, bosque):  # centro de cada celda de 10 m
    c = (int(x // 10), int(z // 10))
    if c in vistos: continue
    vistos.add(c); m = medio(c, v); hay = c in ocupado
    if m > 0.6 or (bos and v > 0.5): n = 1 + (rng.random() < 0.9) + (rng.random() < 0.5); w = 1 + m  # rodal
    elif m > 0.54: n = 1 + (rng.random() < 0.3); w = m
    else: n = int(rng.random() < 0.3); w = m * 0.5
    for q in range(n - hay):
        u = rng.random(3); f = u[2] * min(1, (v - 0.35) / 0.35)
        cand.append((x - 5 + 10 * u[0], z - 5 + 10 * u[1], 5 + 6 * f if s in (12, 13) else 3.5 + 3.5 * f, w, 1 + int(3 * rng.random()) if w > 1.5 else int(2 * rng.random())))
cand = np.array(cand); cand[:, :3] = np.round(cand[:, :3] * [16, 16, 4]) / [16, 16, 4]  # como queda guardado
# Recinto del Santuario de la Inmaculada Concepción (vía 69889094 de OpenStreetMap, landuse=religious): sin árboles agregados.
SANTUARIO = [[15387.8,41703.5],[15385.5,41699.6],[15384.9,41693.1],[15386.3,41687.6],[15388.3,41683.6],[15395.4,41682.2],[15399.9,41677.2],[15412.8,41680.3],[15412.5,41672.4],[15414.1,41669.8],[15415.6,41669.3],[15421.9,41674.7],[15431.8,41673.6],[15430.7,41665.7],[15429.3,41660.5],[15432.3,41659.7],[15440.5,41662.3],[15446.6,41664.5],[15447.7,41664.0],[15451.4,41661.1],[15452.7,41659.3],[15452.9,41651.8],[15450.6,41645.8],[15449.0,41643.8],[15449.0,41641.3],[15452.8,41636.0],[15454.7,41633.4],[15457.9,41630.6],[15462.7,41628.0],[15463.2,41627.1],[15464.0,41626.4],[15465.0,41626.0],[15466.1,41626.0],[15467.0,41626.3],[15467.8,41626.9],[15468.4,41627.7],[15468.7,41628.6],[15468.7,41629.6],[15469.9,41631.5],[15472.5,41630.0],[15477.8,41629.5],[15479.8,41634.4],[15487.1,41632.8],[15493.0,41638.4],[15500.6,41632.8],[15510.9,41640.8],[15517.5,41645.7],[15527.0,41650.3],[15528.6,41651.2],[15517.6,41671.4],[15513.2,41677.2],[15513.9,41678.2],[15507.8,41684.4],[15504.3,41687.5],[15494.3,41695.0],[15494.2,41696.2],[15488.4,41699.4],[15490.1,41703.1],[15504.0,41696.7],[15516.7,41690.7],[15517.3,41692.0],[15516.5,41699.2],[15510.8,41709.2],[15512.9,41714.7],[15487.9,41726.2],[15479.4,41727.2],[15459.6,41729.6],[15460.5,41728.1],[15457.5,41726.5],[15457.4,41723.5],[15446.1,41720.7],[15439.5,41718.8],[15438.2,41723.1],[15434.4,41722.0],[15435.9,41717.7],[15423.9,41713.6],[15422.7,41718.6],[15401.9,41711.1],[15396.5,41708.9]]
P = Puntos(cand[:, 0], cand[:, 1]); malo = {**estorbos(P, 1.0), 'tallado': en_tallado(cand[:, 0], cand[:, 1]), 'claro': P.dentro(pla['claro']) & ~P.dentro(pla['bosque']) | (np.hypot(cand[:, 0] - 15467, cand[:, 1] - 41630) < 45), 'santuario': P.dentro([SANTUARIO])}  # y 45 m libres en torno a la Virgen
print('candidatos', len(cand), 'descartados', {k: int(v.sum()) for k, v in malo.items()})
cand = cand[~np.logical_or.reduce(list(malo.values()))]
# props.js dibuja a lo más 8.000 árboles redondos a 560 m: donde la suma se pasa, se ralean los agregados (nunca los medidos).
G, R = 80, 7
todo = cand[:, :3]; i0, j0 = todo[:, 0].min() // G - R, todo[:, 1].min() // G - R
forma = (int(todo[:, 1].max() // G - j0 + R + 1), int(todo[:, 0].max() // G - i0 + R + 1))
def disco(P):
    c = np.zeros(forma); j, i = (P[:, 1] // G - j0).astype(int), (P[:, 0] // G - i0).astype(int); s = (i >= 0) & (j >= 0) & (i < forma[1]) & (j < forma[0])
    np.add.at(c, (j[s], i[s]), 1); r = np.zeros_like(c)
    for a in range(-R, R + 1):
        for b in range(-R, R + 1):
            if a * a + b * b <= R * R + 1: r += np.roll(c, (a, b), (0, 1))
    return r
orden = rng.random(len(todo)) * 0.35 + 0.65 * (1 - cand[:, 3].argsort().argsort() / len(todo))  # se van primero los sueltos
medidos = disco(T); vivos = np.ones(len(todo), bool); factor = np.ones(forma); gi = (todo[:, 1] // G - j0).astype(int), (todo[:, 0] // G - i0).astype(int)
for v in range(60):
    ag = disco(todo[vivos]); sobra = np.where(ag > 0, np.clip((TOPE - medidos) / np.maximum(ag, 1), 0, 1), 1.0); m = np.where(medidos > TOPE, 1.0, sobra)
    if (m > 0.99).all(): break
    n = m.copy()
    for a in range(-R, R + 1, 2):  # basta con que baje quien está cerca del máximo
        for b in range(-R, R + 1, 2):
            if a * a + b * b <= 10 + v: n = np.minimum(n, np.roll(m, (a, b), (0, 1)))
    factor *= 1 - (1 - n) * 0.6; vivos &= orden < factor[gi]
todo = np.c_[todo, cand[:, 4]][vivos]; total = medidos + disco(todo); cer = disco(todo) > 0
print('ralea', int((~vivos).sum()), 'máximo a 560 m', int(total[cer & (medidos <= TOPE)].max()))
# Lo que queda, contado otra vez y sin holgura.
F = Puntos(todo[:, 0], todo[:, 1])
print('sobre', {**{k: int(v.sum()) for k, v in estorbos(F, 0).items()}, 'tallado': int(en_tallado(todo[:, 0], todo[:, 1]).sum())})
zonas = defaultdict(list)
for a in todo: zonas[int(a[0] // Z), int(a[1] // Z)].append(tuple(a))
# Árboles del dosel que se sacan en la cumbre del San Cristóbal. El dato toma por copa todo lo que sobresale: a 25 m de la
# Virgen (donde está y donde la dibuja city.js) ve la estatua, y sobre 9 m de alto alrededor de la cumbre, seguramente
# antenas y edificios (supuesto). También los que caen en las terrazas despejadas del santuario.
VIRGEN = ((15467, 41630), (15490, 41640))
s = np.flatnonzero(np.hypot(T[:, 0] - 15467, T[:, 1] - 41630) < 400); tx, tz = T[s, 0], T[s, 1]; Q = Puntos(tx, tz)
fuera = Q.dentro([pla['santuario']]) & Q.dentro(pla['claro']) & ~Q.dentro(pla['bosque'])
for x, z in VIRGEN: fuera |= np.hypot(tx - x, tz - z) < 25
fuera |= (np.hypot(tx - 15467, tz - 41630) < 130) & (T[s, 2] >= 9)
mx = T[s[fuera]]
quita = [[round(float(a) * 16), round(float(b) * 16)] for a, b in mx[:, :2]]
cab, cuerpo = [], b''
for (i, j), l in sorted(zonas.items()):
    l.sort(key=lambda a: (a[1] // 64, a[0]))
    cab.append([i, j, len(l)])
    a = np.array(l); q = lambda v, n, t: np.clip(np.round(v * n), 0, 65535 if t == '<u2' else 255).astype(t).tobytes()
    cuerpo += q(a[:, 0] - i * Z, 16, '<u2') + q(a[:, 1] - j * Z, 16, '<u2') + (np.round(a[:, 2] * 4).astype('u1') | (a[:, 3].astype('u1') << 6)).tobytes()
h = json.dumps({'v': 2, 'zonas': cab, 'quita': quita, 'fuente': 'Contiene datos Copernicus Sentinel modificados 2026; vías, cauces, bosques y edificios © colaboradores de OpenStreetMap (ODbL)'}, ensure_ascii=False).encode()
sal.write_bytes(gzip.compress(struct.pack('<I', len(h)) + h + cuerpo, 9, mtime=0))
print(sum(c[2] for c in cab), 'árboles en', len(cab), 'zonas; quita', len(quita), 'del dosel;', sal.stat().st_size // 1024, 'kB')
import subprocess, pathlib  # rehace los .p que el juego lee
subprocess.run(['node', str(pathlib.Path(__file__).resolve().parent / 'empaca.mjs')], check=True)
