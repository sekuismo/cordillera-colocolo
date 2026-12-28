# Copa real (mapa v2, >= 3 m) contra copa dibujada, en un disco de (medio ancho + 6 m) alrededor de cada punto de calle. mide.py <carpeta juego> <zona...>
import sys,pathlib,numpy as np,cv2
cv2.setNumThreads(3)
A=pathlib.Path(__file__).resolve().parent.parent; D=A/'datos'; S=4096
def muestras():
    f=D/'muestras.npy'
    if not f.exists():
        M=np.load(A.parent/'calles/tablas/muestras.npz'); np.save(f,np.stack([M[k].astype(np.float32) for k in ('x','z','hw','rec','com')],1))
    return np.load(f)
def dibujo(k,carp):
    i,j=map(int,k.split('_')); t=np.fromfile(D/carp/(k+'.f32'),np.float32).reshape(-1,6); h=np.zeros((S,S),np.uint8)
    for x,z,a,r,ti,hi in t[np.argsort(t[:,2])]: cv2.circle(h,(int(round((x-i*S)*8)),int(round((z-j*S)*8))),max(4,int(r*8)),int(min(255,a)),-1,shift=3)
    return h,t
def zona(k,carp,M):
    i,j=map(int,k.split('_')); real=np.load(D/'zona'/(k+'.npy')); dib,t=dibujo(k,carp)
    q=M[(M[:,0]>=i*S+30)&(M[:,0]<(i+1)*S-30)&(M[:,1]>=j*S+30)&(M[:,1]<(j+1)*S-30)]
    if len(q)<50: return None
    cx,cz,R=(q[:,0]-i*S).astype(int),(q[:,1]-j*S).astype(int),(q[:,2]+6).astype(int); o=np.zeros((len(q),6),np.float32); o[:,0]=q[:,3]; o[:,1]=q[:,4]
    for c,m in enumerate((real,dib)):
        b=(m>=3).astype(np.float32); hh=m.astype(np.float32)*b
        for r in np.unique(R):
            yy,xx=np.ogrid[-r:r+1,-r:r+1]; K=(xx*xx+yy*yy<=r*r).astype(np.float32); K/=K.sum(); g=R==r
            fr=cv2.filter2D(b,-1,K)[cz[g],cx[g]]; o[g,2+c]=fr; o[g,4+c]=cv2.filter2D(hh,-1,K)[cz[g],cx[g]]/np.maximum(fr,1e-3)
    return o
if __name__=='__main__':
    M=muestras(); print('zona   puntos  copa real%  dibujada% | alto medio real, dibujado | puntos con >30% copa: real%, dibujado% | correlacion'); T=[]
    for k in sys.argv[2:]:
        o=zona(k,sys.argv[1],M)
        if o is None: continue
        T.append(o); u,v=o[:,2]>.05,o[:,3]>.05
        print(f"{k:6}{len(o):7}{o[:,2].mean()*100:9.1f}{o[:,3].mean()*100:9.1f}   |{o[u,4].mean():6.1f}{o[v,5].mean():6.1f} |{(o[:,2]>.3).mean()*100:6.1f}{(o[:,3]>.3).mean()*100:6.1f} | {np.corrcoef(o[:,2],o[:,3])[0,1]:.2f}",flush=True)
    T=np.concatenate(T); np.save(D/f'medida_{sys.argv[1]}.npy',T)
    for n,q in (('todo',T[:,0]>=0),('recorrido',T[:,0]>0),('fuera',T[:,0]==0)): print(n,int(q.sum()),'copa real %.1f, dibujada %.1f | mas de 30%%: %.1f / %.1f | r %.2f'%(T[q,2].mean()*100,T[q,3].mean()*100,(T[q,2]>.3).mean()*100,(T[q,3]>.3).mean()*100,np.corrcoef(T[q,2],T[q,3])[0,1]))
