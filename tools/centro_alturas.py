# Piloto del centro: altura de edificios de Google Open Buildings 2.5D Temporal (CC BY 4.0, 2023) solo para la ventana
# del piloto, leída por rangos del GeoTIFF en la nube → raw/centro/alturas.npz (metros del juego, 0,5 m por píxel).
import math, pathlib, struct, zlib
from concurrent.futures import ThreadPoolExecutor
import numpy as np, requests
BASE = 'https://storage.googleapis.com/open-buildings-temporal-data/v1/geotiffs/9662c_2023_06_30/'
TIFS = [('tile_uC5JezMZfDo.tif', 344912.0, 6310736.0), ('tile_TS3_b5IzBc8.tif', 344912.0, 6298236.0)] # archivo, este y norte de su esquina
R, T, NT, NPX = 0.5, 512, 49, 25000
W, E, N, S = -70.6620, -70.6420, -33.4325, -33.4465
LON, LAT, CW, CN = 92700, 110922, -70.80, -33.05
raw = pathlib.Path(__file__).resolve().parent.parent / 'raw' / 'centro'

def utm(lat, lon, z=19):
    a, f, k0 = 6378137, 1 / 298.257223563, .9996; e2 = f * (2 - f); ep = e2 / (1 - e2)
    p, l = np.radians(lat), np.radians(lon - (z * 6 - 183))
    n = a / np.sqrt(1 - e2 * np.sin(p)**2); T = np.tan(p)**2; C = ep * np.cos(p)**2; A = l * np.cos(p)
    m = a * ((1 - e2/4 - 3*e2**2/64 - 5*e2**3/256) * p - (3*e2/8 + 3*e2**2/32 + 45*e2**3/1024) * np.sin(2*p) + (15*e2**2/256 + 45*e2**3/1024) * np.sin(4*p) - (35*e2**3/3072) * np.sin(6*p))
    return 500000 + k0*n*(A + (1-T+C)*A**3/6), 1e7 + k0*(m + n*np.tan(p)*(A*A/2 + (5-T+9*C+4*C*C)*A**4/24))

s = requests.Session()
def cabecera(url):
    get = lambda a, n: s.get(url, headers={'Range': f'bytes={a}-{a+n-1}'}, timeout=60).content
    h = get(0, 262144); big = h[2] == 43
    o = struct.unpack('<Q', h[8:16])[0] if big else struct.unpack('<I', h[4:8])[0]
    n = struct.unpack('<Q' if big else '<H', h[o:o + (8 if big else 2)])[0]; o += 8 if big else 2
    tags = {}
    for i in range(n):
        q = h[o + i * (20 if big else 12):]; tg, ty = struct.unpack('<HH', q[:4]); c = struct.unpack('<Q', q[4:12])[0] if big else struct.unpack('<I', q[4:8])[0]
        if tg in (324, 325):
            w = {4: 4, 16: 8, 3: 2}[ty]; p = struct.unpack('<Q', q[12:20])[0] if big else struct.unpack('<I', q[8:12])[0]
            d = h[p:p + w * c] if p + w * c <= len(h) else get(p, w * c); tags[tg] = np.frombuffer(d, {4: '<u4', 16: '<u8', 3: '<u2'}[ty])
    return get, tags[324], tags[325]
def tesela(get, off, cnt, k):
    if cnt[k] == 0: return np.zeros((T, T), 'f4')
    d = np.frombuffer(zlib.decompress(get(int(off[k]), int(cnt[k]))), 'u1').reshape(T, T * 4)
    d = np.cumsum(d, axis=1, dtype='u1').reshape(T, 4, T)             # predictor 3: diferencias por byte y planos de bytes
    return np.ascontiguousarray(d.transpose(0, 2, 1)).view('>f4')[..., 0].astype('f4')
# Grilla del juego
x0, x1, z0, z1 = (W - CW) * LON, (E - CW) * LON, (CN - N) * LAT, (CN - S) * LAT
nx, nz = int((x1 - x0) / R), int((z1 - z0) / R)
gx, gz = np.meshgrid(x0 + (np.arange(nx) + .5) * R, z0 + (np.arange(nz) + .5) * R)
ue, un = utm(CN - gz / LAT, CW + gx / LON)
out = np.zeros((3, nz, nx), 'f4')
for f, E0, N0 in TIFS:
    get, off, cnt = cabecera(BASE + f)
    ci, ri = np.floor((ue - E0) / R).astype(int), np.floor((N0 - un) / R).astype(int)
    ok = (ci >= 0) & (ri >= 0) & (ci < NPX) & (ri < NPX); tt = np.unique(ri[ok] // T * NT + ci[ok] // T)
    print(f, 'teselas', len(tt))
    with ThreadPoolExecutor(12) as ex:
        jobs = [(b, t) for b in range(3) for t in tt]
        for (b, t), v in zip(jobs, ex.map(lambda j: tesela(get, off, cnt, j[0] * NT * NT + j[1]), jobs)):
            m = ok & (ri // T == t // NT) & (ci // T == t % NT); out[b][m] = v[ri[m] % T, ci[m] % T]
np.savez_compressed(raw / 'alturas.npz', conteo=out[0].astype('f2'), altura=out[1].astype('f2'), presencia=out[2].astype('f2'), x0=x0, z0=z0, r=R)
print(out.shape, 'altura min/med/max', out[1].min(), np.median(out[1]), out[1].max(), 'presencia media', out[2].mean())
