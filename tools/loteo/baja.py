"""Baja de Overture Maps lo que usa loteo.py: direcciones, calles y usos de suelo del sector de la historia.
  python3 tools/loteo/baja.py <carpeta>       (necesita pyarrow; unos 10 s; si la entrega ya no está, cambiar ENTREGA)
Direcciones: OpenAddresses vía Overture (CC BY 4.0). Calles y usos: OpenStreetMap vía Overture (ODbL)."""
import os, sys
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs, pyarrow.parquet as pq

ENTREGA = '2026-12-16.0'
O, E, S, N = -70.7010, -70.6540, -33.5260, -33.4840

def main(carpeta):
    os.makedirs(carpeta, exist_ok=True)
    op = {}
    if os.environ.get('HTTPS_PROXY'): op['proxy_options'] = os.environ['HTTPS_PROXY']
    if os.environ.get('SSL_CERT_FILE'): op['tls_ca_file_path'] = os.environ['SSL_CERT_FILE']
    s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', **op)
    b = lambda k: pc.field('bbox', k)
    caja = (b('xmin') < E) & (b('xmax') > O) & (b('ymin') < N) & (b('ymax') > S)
    for tema, tipo in [('addresses', 'address'), ('transportation', 'segment'), ('base', 'land_use')]:
        t = ds.dataset(f'overturemaps-us-west-2/release/{ENTREGA}/theme={tema}/type={tipo}/', filesystem=s3, format='parquet').to_table(filter=caja)
        pq.write_table(t, os.path.join(carpeta, f'{tipo}.parquet')); print(tipo, t.num_rows)

if __name__ == '__main__': main(sys.argv[1])
