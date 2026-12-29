# Direcciones de OpenAddresses vía Overture (CC BY 4.0) del rectángulo del poniente, para numerar las placas de calle.
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from comun import *
import duckdb
o, s, e, n = bbox()
con = duckdb.connect(); con.sql("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; SET threads=3")
con.sql(f"""COPY (SELECT street, number, address_levels, bbox.xmin AS lon, bbox.ymin AS lat
  FROM read_parquet('s3://overturemaps-us-west-2/release/2026-11-18.0/theme=addresses/type=address/*', hive_partitioning=1)
  WHERE bbox.xmin > {o} AND bbox.xmax < {e} AND bbox.ymin > {s} AND bbox.ymax < {n}) TO '{sys.argv[1]}' (FORMAT parquet)""")
print(con.sql(f"SELECT count(*) FROM '{sys.argv[1]}'").fetchall())
