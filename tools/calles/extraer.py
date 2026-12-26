# Extrae del PBF de Geofabrik las vías (con todas sus etiquetas y geometría) y polígonos area:highway del área del juego.
import sys, duckdb
pbf, out = sys.argv[1], sys.argv[2]
c = duckdb.connect(out + '/osm.duckdb', config={'threads': 2, 'memory_limit': '2GB', 'autoinstall_known_extensions': False, 'preserve_insertion_order': False})
c.execute('LOAD spatial')
W,E,N,S = -70.80,-69.60,-33.05,-34.30
step = sys.argv[3]
if step == '1':
    c.execute(f"create or replace table nodos as select id, lat, lon from ST_ReadOSM('{pbf}') where kind='node' and lon between {W-.02} and {E+.02} and lat between {S-.02} and {N+.02}")
    print(c.execute('select count(*) from nodos').fetchone())
if step == '2':
    c.execute(f"""create or replace table ways as select id, tags, refs from ST_ReadOSM('{pbf}') where kind='way'
      and (map_contains(tags,'highway') or map_contains(tags,'area:highway'))""")
    print(c.execute('select count(*) from ways').fetchone())
if step == '3':
    c.execute("""create or replace table vias as
      with u as (select id, unnest(refs) r, generate_subscripts(refs,1) k from ways),
      g as (select u.id, list([n.lon, n.lat] order by u.k) g, list(u.r order by u.k) nodes, count(*) n from u join nodos n on n.id=u.r group by u.id)
      select w.id, w.tags, g.g, g.nodes from ways w join g using(id)""")
    c.execute('drop table nodos; drop table ways')
    c.execute(f"copy vias to '{out}/vias.parquet' (format parquet, compression zstd)")
    print(c.execute('select count(*) from vias').fetchone())
