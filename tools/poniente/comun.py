# Geometría del poniente (x < 0): la misma proyección del juego (tools/config.mjs), sin mover nada.
import math
LON, LAT, W, N = 92700, 110922, -70.80, -33.05
ZONA = 4096
I0, I1, J0, J1 = -4, -1, 14, 17                     # zonas del prototipo (incluidas)
DEM = dict(x0=-18000.0, x1=0.0, z0=55000.0, z1=76000.0)  # capa de relieve y suelo
DEM['w'] = round((DEM['x1'] - DEM['x0']) / 34); DEM['h'] = round((DEM['z1'] - DEM['z0']) / 34)
lon = lambda x: W + x / LON
lat = lambda z: N - z / LAT
X = lambda lo: (lo - W) * LON
Z = lambda la: (N - la) * LAT
def bbox(margen=0.005):
    """oeste, sur, este, norte (grados) de la capa de relieve."""
    return lon(DEM['x0']) - margen, lat(DEM['z1']) - margen, lon(DEM['x1']) + margen, lat(DEM['z0']) + margen
def quadkey(x, y, z):
    return ''.join(str((1 if x & (1 << (i - 1)) else 0) + (2 if y & (1 << (i - 1)) else 0)) for i in range(z, 0, -1))
tx = lambda lo, z: (lo + 180) / 360 * 2 ** z
ty = lambda la, z: (1 - math.log(math.tan(math.radians(la)) + 1 / math.cos(math.radians(la))) / math.pi) / 2 * 2 ** z
