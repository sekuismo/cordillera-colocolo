# data/corre/<zona>.bin (gzip): 9×9 nodos cada 512 m × [Google dx, dz, Microsoft dx, dz] en int8 (1/25 m, lo que hay que SUMAR), y la fuente de
# cada edificio en el orden de data/zones/bin (0 quieta: OSM, sin dato o la que entraría más a la calzada o a la vereda; 1 Google, 2 Microsoft), de a cuatro
# por byte; al final, u32 con los árboles (orden de la zona) que quedarían dentro de una casa.
import os,sys,pathlib; sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'cierres')); import comun as c
os.chdir(os.environ.get('CORRE_TRABAJO') or c.INV/'estrategia/segunda_vuelta/invade') # aquí quedan datos/ y los intermedios
import gzip,numpy as np,shapely,duckdb,multiprocessing as mp,pathlib,time
import campo as K, campo2 as C2
S=c.S; SAL=pathlib.Path(sys.argv[1]).resolve() if len(sys.argv)>1 else c.REPO/'data/corre'
def fuentes(k,b):
    x0,z0=k[0]*S,k[1]*S; lo0,lo1=-70.8+(x0-50)/92700,-70.8+(x0+S+50)/92700; la1,la0=-33.05-(z0-50)/110922,-33.05-(z0+S+50)/110922
    con=duckdb.connect(); con.sql('SET threads=2'); o=con.sql(f"select src,cx,cy from 'datos/centros.parquet' where cx between {lo0} and {lo1} and cy between {la0} and {la1}").fetchnumpy()
    f=np.zeros(len(b),np.uint8)
    if len(o['cx']): t=shapely.STRtree(shapely.points(np.c_[(o['cx']+70.8)*92700,(-33.05-o['cy'])*110922])); F=np.select([o['src']=='Google Open Buildings',o['src']=='Microsoft ML Buildings'],[1,2],0); i,j=t.query_nearest(shapely.points(b[:,:2]),max_distance=4,all_matches=False); f[i]=F[j]
    return f
def hondura(r,ln,hw): # cuánto entra cada casa en la calzada (0 si no la toca)
    h=np.zeros(len(r)); 
    if not len(ln): return h
    i,j=shapely.STRtree(ln).query(r,predicate='dwithin',distance=np.full(len(r),hw.max())); np.maximum.at(h,i,hw[j]-shapely.distance(r[i],ln[j])); return h
def mueve(b,f,N,k):
    g=(b[:,:2]-[k[0]*S,k[1]*S])/512; e=np.clip(np.floor(g).astype(int),0,7); t=g-e; v=np.zeros((len(b),4)); M=N.reshape(9,9,4)/25.
    for p in (0,1):
        for q in (0,1): v+=M[e[:,1]+q,e[:,0]+p]*(np.abs(1-p-t[:,0])*np.abs(1-q-t[:,1]))[:,None]
    o=b.copy(); q=f>0; n=f.astype(int); o[q,0]+=v[q,(n[q]-1)*2]; o[q,1]+=v[q,(n[q]-1)*2+1]; return o
def tarea(a):
    k,N,st=a; b,arb=c.zona(k); f=fuentes(k,b) if len(b) else np.zeros(0,np.uint8); fuera=np.zeros(0,np.uint32); quieta=0
    if len(b):
        ln=shapely.linestrings(st[:,:4].reshape(-1,2,2)); r=c.rects(b); h0,h1=hondura(r,ln,st[:,4]),hondura(c.rects(mueve(b,f,N,k)),ln,st[:,4]); q=(h1>h0+.3)&(h1>.5)&(f>0); v0,v1=hondura(r,ln,st[:,4]+2.6),hondura(c.rects(mueve(b,f,N,k)),ln,st[:,4]+2.6); q|=(v1>v0+.3)&(v1>1.2)&(f>0); quieta=q.sum(); f[q]=0
        if len(arb):
            d=lambda x:np.unique(shapely.STRtree(shapely.buffer(c.rects(x),-.2)).query(shapely.points(arb),predicate='within')[0]); fuera=np.setdiff1d(d(mueve(b,f,N,k)),d(b)).astype('<u4')
    f4=np.r_[f,np.zeros(-len(f)%4,np.uint8)].reshape(-1,4); p=(f4*[1,4,16,64]).sum(1).astype(np.uint8)
    z=gzip.compress(N.astype(np.int8).tobytes()+p.tobytes()+fuera.tobytes(),9,mtime=0); (SAL/f'{k[0]}_{k[1]}.bin').write_bytes(z); return k,np.bincount(f,minlength=3),len(z),quieta,len(fuera)
if __name__=='__main__':
    P,X,y,w,t=C2.filas(); w=np.where(t==3,1.,1.); Z=c.zonas(); nod=np.unique(np.array([(k[0]*8+a,k[1]*8+b) for k in Z for a in range(9) for b in range(9)]),axis=0); t0=time.time()
    V,base=C2.ajusta((P,X,y,w),nod,500,8); np.savez('campo2.npz',nod=nod,V=V,base=base); print('campo',round(time.time()-t0),'s base',base.round(2)); d={tuple(q):i for i,q in enumerate(nod)}
    Q=np.clip(np.round(-V[:,:4]*25),-100,100); print('nodos',len(nod),'al tope',(np.abs(Q)==100).any(1).sum(),'magnitud Microsoft mediana',np.median(np.hypot(V[:,2],V[:,3])).round(2))
    st=c.calles(); x0,x1=np.minimum(st[:,0],st[:,2]),np.maximum(st[:,0],st[:,2]); z0,z1=np.minimum(st[:,1],st[:,3]),np.maximum(st[:,1],st[:,3]); T=[(k,Q[[d[(k[0]*8+a,k[1]*8+b)] for b in range(9) for a in range(9)]],st[(x1>k[0]*S-60)&(x0<k[0]*S+S+60)&(z1>k[1]*S-60)&(z0<k[1]*S+S+60)]) for k in Z]
    with mp.Pool(8) as p: R=p.map(tarea,T,chunksize=4)
    print('casas quietas, Google, Microsoft',sum(r[1] for r in R),'peso total KB',sum(r[2] for r in R)//1024,'mayor',max(r[2] for r in R),'| se quedan por la calzada o la vereda',sum(r[3] for r in R),'árboles que se sacan',sum(r[4] for r in R))
