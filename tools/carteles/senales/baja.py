# baja los objetos (señales de tránsito, map_features de Mapillary, CC BY-SA 4.0) de las celdas de 1 km con más de 2 km de calle. Se puede reanudar.
import sys,json,time,collections,numpy as np,concurrent.futures as cf
sys.path.insert(0,'../fotos_masivas'); import comun
B=np.load('../ancho/red.npz')['B'][:,:4]; L=np.hypot(B[:,2]-B[:,0],B[:,3]-B[:,1]); K=collections.Counter()
for i,j,l in zip(((B[:,0]+B[:,2])/2//1000).astype(int),((B[:,1]+B[:,3])/2//1000).astype(int),L): K[(int(i),int(j))]+=l
C=[k for k,v in K.most_common() if v>2000]
CL=('regulatory--','warning--','information--','complementary--')
def pide(x0,y0,x1,y1,p=0):
    d=comun.api('map_features',bbox='%.6f,%.6f,%.6f,%.6f'%(x0,y0,x1,y1),fields='id,object_value,geometry,last_seen_at,aligned_direction',limit=2000).get('data',[])
    if len(d)>=2000 and p<3:
        xm,ym=(x0+x1)/2,(y0+y1)/2; d=[]
        for b in ((x0,y0,xm,ym),(xm,y0,x1,ym),(x0,ym,xm,y1),(xm,ym,x1,y1)): d+=pide(*b,p+1)
    return d
def celda(c):
    i,j=c; lo0,lo1=-70.8+i*1000/92700,-70.8+(i+1)*1000/92700; la1,la0=-33.05-j*1000/110922,-33.05-(j+1)*1000/110922
    xm,ym=(lo0+lo1)/2,(la0+la1)/2; d=[]
    for b in ((lo0,la0,xm,ym),(xm,la0,lo1,ym),(lo0,ym,xm,la1),(xm,ym,lo1,la1)): d+=pide(*b)
    o=[]
    for f in d:
        v=f['object_value']
        if v.startswith(CL):
            lo,la=f['geometry']['coordinates']; o.append([f['id'],v,round((lo+70.8)*92700,2),round((-33.05-la)*110922,2),str(f.get('last_seen_at',''))[:4],f.get('aligned_direction')])
    return c,len(d),o
ya=set()
try: ya={tuple(json.loads(l)['c']) for l in open('datos/senales.jsonl')}
except FileNotFoundError: pass
P=[c for c in C if c not in ya]; t=time.time(); n=mal=0
print('celdas',len(C),'faltan',len(P),flush=True)
with cf.ThreadPoolExecutor(8) as ex, open('datos/senales.jsonl','a') as s:
    for fu in cf.as_completed([ex.submit(celda,c) for c in P]):
        try: c,tot,o=fu.result()
        except Exception as e: mal+=1; continue
        s.write(json.dumps({'c':c,'n':tot,'o':o})+'\n'); s.flush(); n+=1
        if n%200==0: print(n,'mal',mal,'pedidos',comun.N[0],'min %.1f'%((time.time()-t)/60),flush=True)
print('fin',n,'mal',mal,'pedidos',comun.N[0],'min %.1f'%((time.time()-t)/60))
