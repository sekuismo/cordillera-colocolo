# Baja las huellas abiertas que se comparan: Overture (trae la fuente de cada una), Microsoft completo y Google Open Buildings (puntos).
import os,sys,pathlib; sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'cierres')); import comun as c
os.chdir(os.environ.get('CORRE_TRABAJO') or c.INV/'estrategia/segunda_vuelta/invade') # aquí quedan datos/ y los intermedios
import csv,subprocess,duckdb
os.makedirs('datos/ms',exist_ok=True); os.makedirs('datos/goo',exist_ok=True); con=duckdb.connect(); con.sql("INSTALL httpfs; LOAD httpfs; INSTALL spatial; LOAD spatial; SET s3_region='us-west-2'")
con.sql("""COPY (SELECT id, ST_AsWKB(geometry) AS wkb, num_floors, sources[1].dataset AS src FROM read_parquet('s3://overturemaps-us-west-2/release/2026-11-18.0/theme=buildings/type=building/*', hive_partitioning=1)
 WHERE bbox.xmin > -70.80 AND bbox.xmax < -69.60 AND bbox.ymin > -34.30 AND bbox.ymax < -33.05) TO 'datos/buildings.parquet' (FORMAT parquet, COMPRESSION zstd)""")
con.sql("COPY (select id,wkb,src,(ST_XMin(g)+ST_XMax(g))/2 cx,(ST_YMin(g)+ST_YMax(g))/2 cy from (select *,ST_GeomFromWKB(wkb) g from 'datos/buildings.parquet') order by floor(cx*25),cy) TO 'datos/centros.parquet' (FORMAT parquet, ROW_GROUP_SIZE 20000)")
baja=lambda u,f: subprocess.run(['curl','-sL','-A','Mozilla/5.0',u,'-o',f],check=True)
baja('https://minedbuildings.z5.web.core.windows.net/global-buildings/dataset-links.csv','datos/ms/links.csv')
for r in csv.DictReader(open('datos/ms/links.csv',encoding='utf8')):
    if r['Location']=='Chile' and r['QuadKey'] in ('210231013','210231031','210231033','210231102','210231120','210231122'): baja(r['Url'],f"datos/ms/{r['QuadKey']}.csv.gz")
for t in ('967','969'): baja(f'https://storage.googleapis.com/open-buildings-data/v3/points_s2_level_4_gzip/{t}_buildings.csv.gz',f'datos/goo/{t}.csv.gz')
