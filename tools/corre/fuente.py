# Corrimiento casa-calle por fuente de la huella. Cada rayo da la distancia eje-fachada de una casa; por fuente: d = D0(zona) + s·(normal hacia la casa).
import os,sys,pathlib; sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'cierres')); import comun as c
os.chdir(os.environ.get('CORRE_TRABAJO') or c.INV/'estrategia/segunda_vuelta/invade') # aquí quedan datos/ y los intermedios
import sys,numpy as np,shapely,duckdb,multiprocessing as mp
S=c.S
def tarea(a):
    k,st=a; b,_=c.zona(k)
    if len(b)<50 or len(st)<5: return None
    x0,z0=k[0]*S,k[1]*S; lo0,lo1=-70.8+(x0-50)/92700,-70.8+(x0+S+50)/92700; la1,la0=-33.05-(z0-50)/110922,-33.05-(z0+S+50)/110922
    con=duckdb.connect(); con.sql('LOAD spatial; SET threads=2'); o=con.sql(f"select id,wkb,src,cx,cy from 'datos/centros.parquet' where cx between {lo0} and {lo1} and cy between {la0} and {la1}").fetchnumpy()
    P=np.c_[(o['cx']+70.8)*92700,(-33.05-o['cy'])*110922]; F=np.select([o['src']=='Google Open Buildings',o['src']=='Microsoft ML Buildings',o['src']=='OpenStreetMap'],[0,1,2],3)
    t=shapely.STRtree(shapely.points(P)); i,j=t.query_nearest(shapely.points(b[:,:2]),max_distance=4,all_matches=False); f=np.full(len(b),-1); f[i]=F[j]
    r=c.rects(b); T=shapely.STRtree(r); L=np.hypot(st[:,2]-st[:,0],st[:,3]-st[:,1]); D=np.c_[st[:,2]-st[:,0],st[:,3]-st[:,1]]/L[:,None]; N=np.c_[-D[:,1],D[:,0]]; out=[]
    for fr in np.arange(.1,.95,.1):
        o_=st[:,:2]+D*(L*fr)[:,None]
        for g in (1,-1):
            q=shapely.linestrings(np.stack([o_,o_+N*g*16],1)); a_,h=T.query(q,predicate='intersects')
            if not len(a_): continue
            d=shapely.distance(shapely.points(o_[a_]),r[h]); s=np.lexsort((d,a_)); a_,h,d=a_[s],h[s],d[s]; u=np.r_[True,a_[1:]!=a_[:-1]]; a_,h,d=a_[u],h[u],d[u]
            out.append(np.c_[o_[a_],N[a_]*g,d,f[h],st[a_,4]])
    return out and (np.vstack(out),np.bincount(f+1,minlength=5),k)
if __name__=='__main__':
    st=c.calles(); L=np.hypot(st[:,2]-st[:,0],st[:,3]-st[:,1]); st=st[(L>25)&(st[:,4]<5)]; mx,mz=(st[:,0]+st[:,2])/2,(st[:,1]+st[:,3])/2; Q=[]
    for k in c.zonas(): a,b=k[0]*S,k[1]*S; Q.append((k,st[(mx>a)&(mx<a+S)&(mz>b)&(mz<b+S)]))
    with mp.Pool(6) as p: R=[r for r in p.map(tarea,Q,chunksize=2) if r]
    D=np.vstack([np.c_[r[0],np.full(len(r[0]),i)] for i,r in enumerate(R)]); np.save('rayos.npy',D); print('casas por fuente [sin, Google, Microsoft, OSM, otra]',sum(r[1] for r in R))
    for f,n in ((0,'Google'),(1,'Microsoft'),(2,'OSM')):
        d=D[D[:,5]==f]; y=d[:,4]; z=d[:,7].astype(int); m=np.bincount(z,y,minlength=len(R))/np.maximum(np.bincount(z,minlength=len(R)),1); s=np.zeros(2); q=np.ones(len(d),bool)
        for _ in range(6): # corte por zona y sentido
            e=y-d[:,2:4]@s; m=np.array([np.median(e[z==i]) if (z==i).sum()>30 else np.median(e) for i in range(len(R))]); s=np.linalg.lstsq(d[q,2:4],(y-m[z])[q],rcond=None)[0]; e=np.abs(y-m[z]-d[:,2:4]@s); q=e<3
        per=[]
        for i in range(len(R)):
            w=z==i
            if w.sum()>400: X=np.c_[d[w,2:4],np.ones(w.sum())]; v=np.linalg.lstsq(X,y[w],rcond=None)[0]; per.append(v[:2])
        per=np.array(per); print(f'{n}: rayos {len(d)}  corrimiento (este,sur) {s.round(2)}  por zona: media {per.mean(0).round(2)} desv {per.std(0).round(2)} zonas {len(per)}')
