# Límites comunales (admin_level=8) de todo el recuadro del juego desde el PBF. Uso: python -I -X utf8 comunas.py <pbf> <salida.json.gz>
import sys, gzip, json, duckdb
pbf, out = sys.argv[1], sys.argv[2]
c = duckdb.connect(); c.execute("set threads=2"); c.execute("set memory_limit='2GB'"); c.execute('load spatial')
rel = c.execute(f"""select tags['name'], refs, ref_types from ST_ReadOSM('{pbf}') where kind='relation'
  and tags['boundary']='administrative' and tags['admin_level']='8'""").fetchall()
ids = {r for _, refs, t in rel for r, k in zip(refs, t) if k == 'way'}
c.execute('create temp table ids(id bigint)'); c.executemany('insert into ids values (?)', [[i] for i in ids])
vias = dict(c.execute(f"select id, refs from ST_ReadOSM('{pbf}') where kind='way' and id in (select id from ids)").fetchall())
c.execute('create temp table n(id bigint)'); c.execute('insert into n select distinct unnest(?)', [[x for v in vias.values() for x in v]])
pos = {i: (lo, la) for i, la, lo in c.execute(f"select id, lat, lon from ST_ReadOSM('{pbf}') where kind='node' and id in (select id from n)").fetchall()}
sale = []
for nombre, refs, t in rel:
    # cada vía del borde por separado: con la regla par-impar basta con todos sus lados, sin coser anillos
    lineas = [[pos[x] for x in vias[r] if x in pos] for r, k in zip(refs, t) if k == 'way' and r in vias]
    pts = [p for l in lineas for p in l]
    if not pts: continue
    lo = [p[0] for p in pts]; la = [p[1] for p in pts]
    if max(lo) < -70.80 or min(lo) > -69.60 or max(la) < -34.30 or min(la) > -33.05: continue
    sale.append({'nombre': nombre.upper(), 'lados': [[*a, *b] for l in lineas for a, b in zip(l, l[1:])]})
open(out, 'wb').write(gzip.compress(json.dumps(sale, ensure_ascii=False).encode()))
print(len(rel), len(sale), [s['nombre'] for s in sale])
