# Piloto del centro: huellas completas (no rectángulos) de Overture para el área del piloto → raw/centro/overture.parquet
import duckdb, pathlib, time
RELEASE = '2026-11-18.0'
W, E, N, S = -70.6620, -70.6420, -33.4325, -33.4465
out = pathlib.Path(__file__).resolve().parent.parent / 'raw' / 'centro' / 'overture.parquet'
out.parent.mkdir(parents=True, exist_ok=True)
con = duckdb.connect(); con.execute("LOAD httpfs; LOAD spatial; SET s3_region='us-west-2'")
t = time.time()
con.execute(f"""COPY (SELECT id, ST_AsGeoJSON(geometry) AS g, height, num_floors, class, subtype, names.primary AS nombre, sources[1].dataset AS src, sources[1].record_id AS rid
  FROM read_parquet('s3://overturemaps-us-west-2/release/{RELEASE}/theme=buildings/type=building/*', hive_partitioning=1)
  WHERE bbox.xmin < {E} AND bbox.xmax > {W} AND bbox.ymin < {N} AND bbox.ymax > {S}) TO '{out.as_posix()}' (FORMAT parquet)""")
print(con.execute(f"SELECT src, count(*), count(height), count(num_floors) FROM '{out.as_posix()}' GROUP BY 1").fetchall(), f'{time.time() - t:.0f} s')
