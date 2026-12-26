"""Qué se pinta en cada vía -> data/pistas.json (por índice de polilínea).

Uso: python -I pintura.py <carpeta con los .bin nuevos> <viejo.json de generar.py> <vias.parquet> <pistas.json de salida>
código = pistas * 16 + pistas a la izquierda del eje + 256 si hoy tiene borde y berma + 512 si no lleva eje por defecto
+ 1024 si hoy no lleva defensas + 2048 si es una calzada agregada.
Pistas y sentido salen solo de OSM; en doble sentido sin lanes:forward/backward y número par, el eje se supone al medio.
"""
import collections, gzip, json, math, struct, sys
import duckdb
bins, viejo_path, parquet, salida = sys.argv[1:5]
viejo = json.load(open(viejo_path))
PILOTO = (13117, 42594, 14322, 43814)
def leer(path):
    buf = gzip.decompress(open(path, 'rb').read()); hl = struct.unpack_from('<I', buf)[0]; head = json.loads(buf[4:4 + hl]); o = 4 + hl
    def u():
        nonlocal o
        v = s = 0
        while True:
            b = buf[o]; o += 1; v |= (b & 127) << s; s += 7
            if b < 128: return v
    def sg():
        v = u(); return -((v + 1) >> 1) if v & 1 else v >> 1
    for c in head['classes']:
        L = []
        for _ in range(c['count']):
            w = u() / 10; n = u(); x = z = 0; p = []
            for _ in range(n): x += sg(); z += sg(); p.append((x * head['unit'], z * head['unit']))
            L.append((w, p))
        yield c['name'], L
def entero(s):
    try: return int(str(s).split(';')[0])
    except ValueError: return None
C = 64; grid = collections.defaultdict(list); vias = {}
for i, ow, junc, h, lanes, fw, bw, g in duckdb.connect(config={'threads': 2}).execute(f"""select id, tags['oneway'], tags['junction'], tags['highway'], tags['lanes'], tags['lanes:forward'], tags['lanes:backward'], g
    from read_parquet('{parquet}') where regexp_full_match(tags['highway'], '(motorway|trunk|primary|secondary|tertiary)(_link)?|residential|unclassified|living_street|busway') order by id""").fetchall():
    p = [((lo + 70.8) * 92700, (-33.05 - la) * 110922) for lo, la in g]
    sentido = -1 if ow == '-1' else 1 if ow in ('yes', '1') or junc == 'roundabout' or (h == 'motorway' and ow != 'no') else 0
    vias[i] = (sentido, entero(lanes), entero(fw), entero(bw))
    for (ax, az), (bx, bz) in zip(p, p[1:]):
        for x in range(int(min(ax, bx) - 5) // C, int(max(ax, bx) + 5) // C + 1):
            for z in range(int(min(az, bz) - 5) // C, int(max(az, bz) + 5) // C + 1): grid[x, z].append((ax, az, bx, bz, i))
out = {}; st = collections.Counter(); km = collections.Counter()
for f in ('lines', 'streets_ter', 'streets_res'):
    for name, L in leer(f'{bins}/{f}.bin'):
        if name not in ('pav', 'dirt', 'ter', 'res'): continue
        v = []; assert len(viejo[name]) == len(L)
        for k, (w, p) in enumerate(L):
            hoy = name != 'dirt' and viejo[name][k] >= 68                 # hoy lleva borde, berma y (hasta 10 m) eje
            por_ancho = name in ('pav', 'ter') and w >= 6.8
            # defensas y postes como hoy: +1024 = hoy no lleva defensas aunque ahora sea ancha; +2048 = calzada agregada, sin postes
            borde_vial = 3072 if viejo[name][k] == 0 else 1024 if viejo[name][k] < 64 <= w * 10 else 0
            if not (hoy or por_ancho or w > 10):
                if borde_vial and name != 'dirt': v += [k, borde_vial]
                continue
            largo = sum(math.dist(a, b) for a, b in zip(p, p[1:])); votos = collections.Counter(); giro = collections.Counter()
            m = p[len(p) // 2]; code = (256 if hoy else 0) + borde_vial
            piloto = PILOTO[0] < m[0] < PILOTO[2] and PILOTO[1] < m[1] < PILOTO[3]
            for (ax, az), (bx, bz) in zip(p, p[1:]):
                l = math.hypot(bx - ax, bz - az)
                if not l or piloto: continue
                for j in range(int(l // 15) + 1):
                    t = min(1, (j * 15 + 7.5) / l); x, z = ax + (bx - ax) * t, az + (bz - az) * t; best = None
                    for cx, cz, dx, dz, i in grid.get((int(x) // C, int(z) // C), ()):
                        ex, ez = dx - cx, dz - cz; e = math.hypot(ex, ez) or 1e-9; cos = ((bx - ax) * ex + (bz - az) * ez) / (l * e)
                        if abs(cos) < .9: continue
                        s = max(0, min(1, ((x - cx) * ex + (z - cz) * ez) / (e * e))); q = math.hypot(x - cx - ex * s, z - cz - ez * s)
                        if q <= 4 and (best is None or q < best[0]): best = (q, i, cos > 0)
                    if best: votos[best[1]] += 1; giro[best[1], best[2]] += 1
            if not votos: st['sin_dato_osm'] += 1; km['sin_dato_osm'] += largo
            else:
                i = votos.most_common(1)[0][0]; sentido, n, fw, bw = vias[i]
                if sentido: code += 512; st['un_sentido'] += 1
                if not n or not 1 <= n <= 9 or (n > 1 and w / n < 2.5):
                    st['sin_pistas_utiles'] += 1
                elif sentido: code += n * 16; km['separadores_un_sentido'] += largo if n > 1 else 0
                elif n == 1: code += 512 + 16
                elif w > 10:
                    eje = 0
                    if bw and 0 < bw < n: eje = bw
                    elif fw and 0 < fw < n: eje = n - fw
                    elif n % 2 == 0: eje = n // 2; st['eje_supuesto_al_medio'] += 1
                    else: st['doble_sentido_impar_sin_eje'] += 1
                    if eje and giro[i, False] > giro[i, True]: eje = n - eje
                    code += n * 16 + eje; km['pistas_doble_sentido'] += largo
            if hoy: km['conservan_borde_de_hoy'] += largo
            if code: v += [k, code]
        out[name] = dict(n=len(L), v=v)
json.dump(out, open(salida, 'w'), separators=(',', ':'))
print(json.dumps(dict(polilineas=dict(st), km={k: round(v / 1000, 1) for k, v in km.items()})))
