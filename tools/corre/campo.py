# Campo de corrimiento por fuente (Google, Microsoft, OSM) en una grilla. y = (d+ - d-)/2 = suma de s_fuente·N/2 por cada lado.
import os,sys,pathlib; sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'cierres')); import comun as c
os.chdir(os.environ.get('CORRE_TRABAJO') or c.INV/'estrategia/segunda_vuelta/invade') # aquí quedan datos/ y los intermedios
import numpy as np,multiprocessing as mp
PASO=512; MED=None
def pares():
    D=np.load('rayos.npy'); D=D[D[:,5]>=0]; _,inv=np.unique(D[:,:2].round(3),axis=0,return_inverse=True); inv=inv.ravel(); o=np.argsort(inv,kind='stable'); D=D[o]; inv=inv[o]; p=np.flatnonzero(inv[1:]==inv[:-1]); a,b=D[p],D[p+1]
    q=(np.abs(a[:,2]+b[:,2])<1e-6)&(np.abs(a[:,3]+b[:,3])<1e-6); a,b=a[q],b[q]; X=np.zeros((len(a),6)); n=np.arange(len(a))
    for s,g in ((a,1),(b,-1)): f=s[:,5].astype(int); X[n,f*2]+=a[:,2]/2; X[n,f*2+1]+=a[:,3]/2
    return a[:,:2],X,(a[:,4]-b[:,4])/2,a[:,5].astype(int),b[:,5].astype(int)
def resuelve(X,y,w,base,lam):
    q=np.ones(len(y),bool); s=base.copy()
    for _ in range(6): W=w*q; A=X*W[:,None]; s=np.linalg.solve(A.T@X+np.eye(X.shape[1])*lam,A.T@y+lam*base); e=np.abs(y-X@s); q=e<max(1.0,2*np.median(e))
    return s
G={}
def ini(P,X,y,): G.update(P=P,X=X,y=y); c=np.floor(P/PASO).astype(int); o=np.lexsort((c[:,1],c[:,0])); G['o']=o; k=c[o,0]*100000+c[o,1]; G['u'],G['i']=np.unique(k,return_index=True); G['i']=np.r_[G['i'],len(k)]
def cerca(x,z,R):
    out=[]
    for i in range(int((x-R)//PASO),int((x+R)//PASO)+1):
        for j in range(int((z-R)//PASO),int((z+R)//PASO)+1):
            m=np.searchsorted(G['u'],i*100000+j)
            if m<len(G['u']) and G['u'][m]==i*100000+j: out.append(G['o'][G['i'][m]:G['i'][m+1]])
    return np.concatenate(out) if out else np.zeros(0,int)
def nodo(a):
    x,z,R,lam,base=a; s=base
    for r in (4*R,R): # de grueso a fino: cada nivel se apoya en el anterior
        i=cerca(x,z,1.5*r); 
        if len(i)>40000: i=i[::len(i)//40000+1]
        if not len(i): continue
        d=((G['P'][i]-[x,z])**2).sum(1); s=resuelve(G['X'][i],G['y'][i],np.exp(-d/(2*(r/2)**2)),s,lam)
    return s
def ajusta(P,X,y,nod,R,lam):
    base=resuelve(X,y,np.ones(len(y)),np.zeros(X.shape[1]),1.)
    with mp.Pool(8,ini,(P,X,y)) as p: return np.array(p.map(nodo,[(*q,R,lam,base) for q in nod*PASO],chunksize=40)),base
def valor(nod,V,P): # bilineal entre nodos
    d={tuple(k):i for i,k in enumerate(nod)}; g=P/PASO; c=np.floor(g).astype(int); f=g-c; o=np.zeros((len(P),V.shape[1]))
    for a in (0,1):
        for b in (0,1): i=np.array([d[(p+a,q+b)] for p,q in c]); o+=V[i]*(np.abs(1-a-f[:,0])*np.abs(1-b-f[:,1]))[:,None]
    return o
def nodos(P): c=np.unique(np.floor(P/PASO).astype(int),axis=0); return np.unique(np.vstack([c+[a,b] for a in (0,1) for b in (0,1)]),axis=0)
