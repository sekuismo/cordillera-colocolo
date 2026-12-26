# Paraderos de OSM (highway=bus_stop) del área del juego, desde el PBF de Geofabrik.
# Uso: python -I paraderos_osm.py <chile.osm.pbf> <paraderos.parquet>
import sys, duckdb
pbf, out = sys.argv[1].replace('\\', '/'), sys.argv[2].replace('\\', '/')
c = duckdb.connect(config={'threads': 2, 'memory_limit': '2GB', 'autoinstall_known_extensions': False})
c.execute('LOAD spatial')
c.execute(f"""copy (select id, lat, lon from ST_ReadOSM('{pbf}') where kind = 'node' and lon between -70.82 and -69.58 and lat between -34.32 and -33.03
    and tags['highway'] = 'bus_stop' order by id) to '{out}' (format parquet)""")
print(c.execute(f"select count(*) from '{out}'").fetchone()[0], 'paraderos')
