# Baja los originales abiertos del poniente a RAW (argumento 1): Copernicus GLO-30, Sentinel-2 cloudless (EOX),
# ESA WorldCover, huellas de Overture y altura de dosel de Meta. Sin cuentas. Uso: python baja.py RAW [dem sat wc bld chm]
import io, sys, pathlib, math, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from comun import *
import numpy as np
RAW = pathlib.Path(sys.argv[1]); RAW.mkdir(parents=True, exist_ok=True)
que = sys.argv[2:] or ['dem', 'sat', 'wc', 'bld', 'chm']
o, s, e, n = bbox()

UA = {'User-Agent': 'research-client/1.0'}
def pide(url, desde=None, hasta=None):
    q = urllib.request.Request(url, headers={**UA, **({'Range': f'bytes={desde}-{hasta - 1}'} if desde is not None else {})})
    return urllib.request.urlopen(q, timeout=120).read()

def ventana(url, salida):
    """Baja la tesela entera (GDAL por HTTP se cae en este equipo), recorta la ventana y la borra."""
    import rasterio, shutil
    from rasterio.windows import from_bounds
    tmp = salida.with_suffix('.tif')
    if not tmp.exists():
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=120) as r, open(tmp, 'wb') as f: shutil.copyfileobj(r, f)
    with rasterio.open(tmp) as d:
        v = from_bounds(o, s, e, n, d.transform).round_offsets().round_lengths()
        a = d.read(1, window=v); t = d.window_transform(v)
    np.savez_compressed(salida, a=a, t=np.array([t.c, t.a, t.f, t.e])); tmp.unlink()
    print(salida.name, a.shape, round(salida.stat().st_size / 1e6, 2), 'MB', flush=True)

class Remoto(io.RawIOBase):
    """Archivo por HTTP con rangos, en bloques de 1 MB: para leer solo la cabecera y las filas que se usan."""
    def __init__(self, url):
        self.url, self.pos, self.c = url, 0, {}
        q = urllib.request.Request(url, method='HEAD', headers=UA); self.n = int(urllib.request.urlopen(q, timeout=60).headers['Content-Length'])
    def readable(self): return True
    def seekable(self): return True
    def seek(self, p, w=0): self.pos = p if w == 0 else self.pos + p if w == 1 else self.n + p; return self.pos
    def tell(self): return self.pos
    def read(self, k=-1):
        fin = self.n if k < 0 else min(self.n, self.pos + k); out = []
        while self.pos < fin:
            b = self.pos >> 20
            if b not in self.c: self.c[b] = pide(self.url, b << 20, min(self.n, (b + 1) << 20))
            t = self.c[b][self.pos - (b << 20):fin - (b << 20)]; out.append(t); self.pos += len(t)
        return b''.join(out)

if 'dem' in que:
    nombre = 'Copernicus_DSM_COG_10_S34_00_W071_00_DEM'
    ventana(f'https://copernicus-dem-30m.s3.amazonaws.com/{nombre}/{nombre}.tif', RAW / 'dem.npz')
if 'wc' in que:
    ventana('https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_S36W072_Map.tif', RAW / 'wc.npz')
if 'sat' in que:
    (RAW / 'sat14').mkdir(exist_ok=True); z = 14; n1 = 0
    zo, ze = lon(I0 * ZONA) - 0.002, lon((I1 + 1) * ZONA) + 0.002
    zn, zs = lat(J0 * ZONA) + 0.002, lat((J1 + 1) * ZONA) - 0.002
    for y in range(int(ty(zn, z)), int(ty(zs, z)) + 1):
        for x in range(int(tx(zo, z)), int(tx(ze, z)) + 1):
            f = RAW / 'sat14' / f'{z}_{x}_{y}.jpg'
            if f.exists(): continue
            url = f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg'
            q = urllib.request.Request(url, headers={'User-Agent': 'research-client/1.0'})
            f.write_bytes(urllib.request.urlopen(q, timeout=60).read()); n1 += 1
    print('sat14', n1, 'teselas nuevas', flush=True)
if 'bld' in que:
    import duckdb
    con = duckdb.connect(); con.sql("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2'; SET threads=3")
    out = (RAW / 'buildings.parquet').as_posix()
    con.sql(f"""COPY (SELECT ST_AsWKB(geometry) AS wkb, height, num_floors
      FROM read_parquet('s3://overturemaps-us-west-2/release/2026-11-18.0/theme=buildings/type=building/*', hive_partitioning=1)
      WHERE bbox.xmin > {o} AND bbox.xmax < {e} AND bbox.ymin > {s} AND bbox.ymax < {n}) TO '{out}' (FORMAT parquet, COMPRESSION zstd)""")
    print("edificios", con.sql(f"SELECT count(*) FROM '{out}'").fetchall(), flush=True)
if 'chm' in que:
    import tifffile, zlib
    R = 6378137.0
    mx = lambda lo: R * math.radians(lo)
    my = lambda la: R * math.log(math.tan(math.pi / 4 + math.radians(la) / 2))
    for y in range(int(ty(n, 9)), int(ty(s, 9)) + 1):
        for x in range(int(tx(o, 9)), int(tx(e, 9)) + 1):
            k = quadkey(x, y, 9); url = f'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/{k}.tif'
            with tifffile.TiffFile(Remoto(url), name=k + '.tif') as t:
                p = t.pages[0]; tie, sc = p.tags['ModelTiepointTag'].value, p.tags['ModelPixelScaleTag'].value
                X0, Y0, res = tie[3], tie[4], sc[0]
                offs, cnts, W_, H_ = p.dataoffsets, p.databytecounts, p.imagewidth, p.imagelength
                assert p.rowsperstrip == 1 and p.predictor == 2 and p.dtype == np.uint8, (p.rowsperstrip, p.predictor, p.dtype)
            c0, c1 = max(0, int((mx(o) - X0) / res)), min(W_, int((mx(e) - X0) / res))
            r0, r1 = max(0, int((Y0 - my(n)) / res)), min(H_, int((Y0 - my(s)) / res))
            if c0 >= c1 or r0 >= r1: continue
            a = np.zeros((r1 - r0, c1 - c0), np.uint8)
            for f0 in range(r0, r1, 1024):
                f1 = min(r1, f0 + 1024); ini = min(offs[f0:f1]); b = pide(url, ini, max(offs[r] + cnts[r] for r in range(f0, f1)))
                for r in range(f0, f1):
                    fila = np.frombuffer(zlib.decompress(b[offs[r] - ini:offs[r] - ini + cnts[r]]), np.uint8)
                    a[r - r0] = np.cumsum(fila[:c1], dtype=np.uint8)[c0:c1]
            np.savez_compressed(RAW / f'chm_{k}.npz', a=a, t=np.array([X0 + c0 * res, res, Y0 - r0 * res, -res]))
            print('chm', k, a.shape, flush=True)
