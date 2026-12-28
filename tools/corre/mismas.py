# La misma casa en Microsoft (juego completo) y en OSM (Overture): diferencia de centros, por lugar. Áreas parecidas, la más cercana en los dos sentidos.
import os,sys,pathlib; sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'cierres')); import comun as c
os.chdir(os.environ.get('CORRE_TRABAJO') or c.INV/'estrategia/segunda_vuelta/invade') # aquí quedan datos/ y los intermedios
import numpy as np,shapely,gzip,glob,duckdb,multiprocessing as mp,os
XZ=lambda p:(np.asarray(p,float)-[-70.8,-33.05])*[92700,-110922]
def lee(a):
    f,n,m=a; L=gzip.open(f,'rb').read().split(b'\n')[n::m]; L=[l[l.index(b'"geometry":')+11:-1] for l in L if b'"geometry":' in l]; g=shapely.transform(shapely.from_geojson(L),XZ); r=shapely.oriented_envelope(g); c=shapely.get_coordinates(shapely.centroid(g)); return np.c_[c,shapely.area(g)]
def cruza(A,B,tope=6,ra=1.3): # B - A
    ta,tb=shapely.STRtree(shapely.points(A[:,:2])),shapely.STRtree(shapely.points(B[:,:2])); i,j=tb.query_nearest(shapely.points(A[:,:2]),max_distance=tope,all_matches=False); k=np.full(len(B),-1); p,q=ta.query_nearest(shapely.points(B[:,:2]),max_distance=tope,all_matches=False); k[p]=q
    m=(k[j]==i)&(np.abs(np.log(A[i,2]/B[j,2]))<np.log(ra))&(A[i,2]>40); return A[i[m],:2],B[j[m],:2]-A[i[m],:2],i[m],j[m]
if __name__=='__main__':
    if not os.path.exists('datos/ms.npy'):
        T=[(f,n,8 if '031.' in f else 1) for f in glob.glob('datos/ms/2102*.gz') for n in range(8 if '031.' in f else 1)]
        with mp.Pool(6) as p: M=np.vstack(p.map(lee,T,chunksize=1))
        np.save('datos/ms.npy',M)
    M=np.load('datos/ms.npy'); q=(M[:,0]>-500)&(M[:,0]<112000)&(M[:,1]>-500)&(M[:,1]<139000); M=M[q]; print('Microsoft completo',len(M))
    for s in ('OpenStreetMap','Google Open Buildings','Microsoft ML Buildings'):
        w=duckdb.connect().sql(f"select wkb from 'datos/buildings.parquet' where src='{s}'").fetchnumpy()['wkb']; g=shapely.transform(shapely.from_wkb([bytes(x) for x in w]),XZ); O=np.c_[shapely.get_coordinates(shapely.centroid(g)),shapely.area(g)]; np.save(f'datos/{s.split()[0]}.npy',O)
        P,d,_,_=cruza(O,M); print(f'Microsoft completo - {s}: n {len(d)} mediana (este,sur) {np.median(d,0).round(2)} media {d.mean(0).round(2)} desv {d.std(0).round(2)}'); np.savez(f'datos/par_{s.split()[0]}.npz',P=P,d=d)
    con=duckdb.connect(); con.sql('SET threads=12'); D=con.sql("select longitude x,latitude y,area_in_meters a,confidence c from read_csv('datos/goo/*.csv.gz',columns={'latitude':'DOUBLE','longitude':'DOUBLE','area_in_meters':'DOUBLE','confidence':'DOUBLE','full_plus_code':'VARCHAR'},header=true) where longitude between -70.81 and -69.6 and latitude between -34.3 and -33.05").fetchnumpy()
    G=np.c_[(D['x']+70.8)*92700,(-33.05-D['y'])*110922,D['a']]; np.save('datos/goo.npy',G); print('Google completo',len(G))
    O,M=np.load('datos/OpenStreetMap.npy'),np.load('datos/ms.npy'); GO=np.load('datos/Google.npy')
    for n,A,B in (('Google - OSM',O,G),('Google - Microsoft',M,G),('Google completo - Google de Overture',GO,G)): P,d,_,_=cruza(A,B); print(f'{n}: n {len(d)} mediana {np.median(d,0).round(2)} media {d.mean(0).round(2)} desv {d.std(0).round(2)}'); np.savez('datos/par_'+n.replace(' ','')+'.npz',P=P,d=d)
