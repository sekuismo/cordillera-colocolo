# Juez independiente: vegetacion sobre el horizonte en la foto contra la que se veria con cada fuente. juez.py nombre=carpeta ... (mapa = mapa v2; 'x-sinhileras' = solo arboles medidos)
import sys,json,math,pathlib; sys.argv0=sys.argv[:]
A=pathlib.Path(__file__).resolve().parent.parent; sys.path[:0]=[str(A.parent/'fotos_masivas'),str(A/'codigo')]
import color_mide as cm, numpy as np, cv2, mide
S=4096; F=[json.loads(l) for l in open(A/'datos/juez.jsonl')]; ZZ=__import__('os').environ.get('ZONAS','').split(); F=[f for f in F if f['n']>=6 and (not ZZ or f['zona'] in ZZ)]
NX,NY=44,33; Dm=np.concatenate([np.arange(1.5,30,.75),np.arange(30,90,1.5)])
def rayos(f):
    m=f['meta']; W,H=m['width'],m['height']; g=m['camera_parameters'][0]*max(W,H); R=cm.rodr(m['computed_rotation'])
    u,v=np.meshgrid((np.arange(NX)+.5)/NX,(np.arange(NY)+.5)/NY); c=np.stack([(u-.5)*W/g,(v-.5)*H/g,np.ones_like(u)],-1).reshape(-1,3)@R; c/=np.linalg.norm(c,axis=1)[:,None]
    el=np.degrees(np.arcsin(np.clip(c[:,2],-1,1))); q=(el>1)&(el<55); return c[:,0]/np.hypot(c[:,0],c[:,1]),-c[:,1]/np.hypot(c[:,0],c[:,1]),np.tan(np.radians(el)),q
def mapa(nombre,k):
    if nombre=='mapa': return np.load(A/'datos/zona'/(k+'.npy'))
    carp,_,sin=nombre.partition('-'); i,j=map(int,k.split('_')); t=np.fromfile(A/'datos'/carp/(k+'.f32'),np.float32).reshape(-1,6); h=np.zeros((S,S),np.uint8)
    if sin=='sinhileras': t=t[t[:,5]==0]
    for x,z,a,r,ti,hi in t[np.argsort(t[:,2])]: cv2.circle(h,(int(round((x-i*S)*8)),int(round((z-j*S)*8))),max(4,int(r*8)),int(min(255,round(a))),-1,shift=3)
    return h
def ve(h,x,z,dx,dz,t,cam=1.9,base=.33):
    px=np.clip((x+dx[:,None]*Dm).astype(int),0,S-1); pz=np.clip((z+dz[:,None]*Dm).astype(int),0,S-1); a=h[pz,px].astype(np.float32); y=cam+t[:,None]*Dm
    return ((a>=3)&(y<=a)&(y>=a*base)).any(1)
if __name__=='__main__':
    foto=[];zs=[];Q=[]
    for f in F:
        dx,dz,t,q=rayos(f)
        if q.sum()<150: continue
        M=cm.mascara(f['det'],NX*8,NY*8)[4::8,4::8].reshape(-1); lo,la=f['meta']['computed_geometry']['coordinates']; i,j=map(int,f['zona'].split('_')); x,z=(lo+70.8)*92700-i*S,(-33.05-la)*110922-j*S
        if not(95<x<S-95 and 95<z<S-95): continue
        Q.append((f['zona'],x,z,dx[q],dz[q],t[q],M[q]==4)); foto.append((M[q]==4).mean())
    foto=np.array(foto); print('fotos utiles',len(foto),'| vegetacion media sobre el horizonte en la foto %.1f%%'%(foto.mean()*100)); rk=lambda a:np.argsort(np.argsort(a+np.random.default_rng(0).random(len(a))*1e-9)); R={}
    for n in sys.argv[1:]:
        C={}; p=[];iou=[]
        for k,x,z,dx,dz,t,m in Q:
            if k not in C: C={k:mapa(n,k)}
            w=ve(C[k],x,z,dx,dz,t); p.append(w.mean()); iou.append((w&m).sum()/max(1,(w|m).sum()))
        p=np.array(p); R[n]=p; g=foto>.05
        print(f"{n:18} Spearman {np.corrcoef(rk(p),rk(foto))[0,1]:.3f} | Pearson {np.corrcoef(p,foto)[0,1]:.3f} | media {p.mean()*100:.1f}% | error medio {abs(p-foto).mean()*100:.1f} pts | calce de silueta (IoU) {np.mean(np.array(iou)[g])*100:.1f}% | fotos muy arboladas (>35%): foto {foto[foto>.35].mean()*100:.0f}% fuente {p[foto>.35].mean()*100:.0f}% | casi sin arboles (<5%): foto {foto[foto<.05].mean()*100:.1f}% fuente {p[foto<.05].mean()*100:.1f}%")
    np.savez(A/'datos/juez_resultado.npz',foto=foto,**{k.replace('-','_'):v for k,v in R.items()})
    b=np.random.default_rng(3); ks=list(R)
    if len(ks)>1:
        d=[]
        for _ in range(400): i=b.integers(0,len(foto),len(foto)); d.append(np.corrcoef(rk(R[ks[0]][i]),rk(foto[i]))[0,1]-np.corrcoef(rk(R[ks[1]][i]),rk(foto[i]))[0,1])
        print(f'diferencia {ks[0]} - {ks[1]}: {np.mean(d):.3f} (95%: {np.percentile(d,2.5):.3f} a {np.percentile(d,97.5):.3f})')
