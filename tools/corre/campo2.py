# Campo por fuente con todo junto: misma casa en dos fuentes (M-O, G-O, G-M) y calles. Incógnitas por nodo: s_G, s_M, s_O (esta última, casi 0).
import os,sys,pathlib; sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'cierres')); import comun as c
os.chdir(os.environ.get('CORRE_TRABAJO') or c.INV/'estrategia/segunda_vuelta/invade') # aquí quedan datos/ y los intermedios
import numpy as np,time
import campo as K
def filas():
    F=[]; g={'G':0,'M':2,'O':4}
    for a,b,f in (('M','O','par_OpenStreetMap'),('G','O','par_Google-OSM'),('G','M','par_Google-Microsoft')):
        z=np.load(f'datos/{f}.npz'); P,d=z['P'],z['d']
        for e in (0,1): X=np.zeros((len(d),6)); X[:,g[a]+e]=1; X[:,g[b]+e]=-1; F.append((P,X,d[:,e],np.full(len(d),1.),np.full(len(d),len(F)//2)))
    P,X,y,_,_=K.pares(); F.append((P,X,y,np.full(len(y),.12),np.full(len(y),3))); return [np.concatenate([f[i] for f in F]) for i in range(5)]
def nodo(a):
    x,z,R,lam,base=a; s=base; G=K.G
    for r in (4*R,R):
        i=K.cerca(x,z,1.5*r)
        if len(i)>30000: i=i[::len(i)//30000+1]
        if not len(i): continue
        d=((G['P'][i]-[x,z])**2).sum(1); s=resuelve(G['X'][i],G['y'][i],G['w'][i]*np.exp(-d/(2*(r/2)**2)),s,lam)
    return s
def resuelve(X,y,w,base,lam): # Huber recortado; la de OSM va amarrada a cero con más fuerza
    s=base.copy(); L=np.diag(np.array([1,1,1,1,OSM,OSM])*lam); b0=base.copy(); b0[4:]=0
    for v in range(8): e=np.abs(y-X@s); u=max(3.-v*.4,1.0); W=w*np.where(e<u,1,np.where(e<3*u,u/np.maximum(e,1e-6)*.3,0)); A=X*W[:,None]; s=np.linalg.solve(A.T@X+L,A.T@y+L@b0)
    return s
OSM=10
def ini(P,X,y,w): K.ini(P,X,y); K.G['w']=w
def ajusta(D,nod,R,lam):
    import multiprocessing as mp
    P,X,y,w=D; q=np.random.default_rng(2).permutation(len(y))[:200000]; base=resuelve(X[q],y[q],w[q],np.zeros(6),1.)
    with mp.Pool(9,ini,(P,X,y,w)) as p: return np.array(p.map(nodo,[(*n,R,lam,base) for n in nod*K.PASO],chunksize=20)),base
if __name__=='__main__':
    P,X,y,w,t=filas(); h=np.floor(P/80).astype(int); _,inv=np.unique(h,axis=0,return_inverse=True); m=(np.random.default_rng(5).random(inv.max()+1)<.5)[inv.ravel()]; q=(np.abs(P[:,0]-32000)<14000)&(np.abs(P[:,1]-44000)<12000) if len(sys.argv)<2 else np.ones(len(P),bool)
    P,X,y,w,t,m=P[q],X[q],y[q],w[q],t[q],m[q]; nod=K.nodos(P); cap=lambda e:np.minimum(np.abs(e),4).mean(); N=('Microsoft-OSM','Google-OSM','Google-Microsoft','calles'); print('filas',np.bincount(t),'nodos',len(nod)); print('sin corregir      ',[f'{N[i]} {cap(y[~m][t[~m]==i]):.3f}' for i in range(4)])
    for R,lam in ((1000,20),(500,20),(300,20),(300,8)):
        c=time.time(); V,b=ajusta((P[m],X[m],y[m],w[m]),nod,R,lam); e=y[~m]-(X[~m]*K.valor(nod,V,P[~m])).sum(1); print(f'R {R} lam {lam}',[f'{N[i]} {cap(e[t[~m]==i]):.3f}' for i in range(4)],'base',b.round(2),round(time.time()-c),'s',flush=True)
