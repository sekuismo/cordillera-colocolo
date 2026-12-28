# Saca las copas del mapa v2 (Meta/WRI 2026, CC BY 4.0): segmenta copa por copa y parte en varias las copas pegadas. Solo zona urbana (a menos de 70 m de una calle urbana).
# copas.py <salida> <zona...>  → <salida>/<zona>.f32 con x, z, alto, radio
import sys,numpy as np,cv2; from mide import A,D,S,muestras
from scipy import ndimage as nd
from skimage.segmentation import watershed
def saca(k,M,hmin=3,rmax=5.4):
    i,j=map(int,k.split('_')); h=np.load(D/'zona'/(k+'.npy')).astype(np.float32); U=np.zeros((S,S),np.uint8)
    q=M[(M[:,0]>i*S-80)&(M[:,0]<(i+1)*S+80)&(M[:,1]>j*S-80)&(M[:,1]<(j+1)*S+80)]
    for x,z in q[:,:2]: cv2.circle(U,(int(x-i*S),int(z-j*S)),70,1,-1)
    m=(h>=hmin)&(U>0); m=nd.binary_opening(m,np.ones((2,2)))
    hs=nd.gaussian_filter(h,1.3); top=(hs>=nd.maximum_filter(hs,5)-1e-3)&m; mk,_=nd.label(top,np.ones((3,3))); L=watershed(-hs,mk,mask=m)
    n=L.max(); 
    if n==0: return np.zeros((0,4),np.float32),U
    ids=np.arange(1,n+1); a=np.bincount(L.ravel(),minlength=n+1)[1:]; hm=nd.maximum(h,L,ids); cz,cx=np.array(nd.center_of_mass(np.ones_like(h),L,ids)).T; o=[]; caja=nd.find_objects(L); r=np.sqrt(a/np.pi)
    ok=a>=5; ch=ok&(r<=rmax); o.append(np.c_[cx[ch],cz[ch],hm[ch],r[ch]])
    for t in np.nonzero(ok&(r>rmax))[0]: # copas pegadas sin máximos propios: se reparten en discos de unos 4 m
        s=caja[t]; yy,xx=np.nonzero(L[s]==t+1); g=int(np.ceil(a[t]/(np.pi*4.7**2))); P=np.c_[xx,yy].astype(np.float32)
        _,lb,C=cv2.kmeans(P,g,None,(3,12,.4),1,cv2.KMEANS_PP_CENTERS); lb=lb.ravel()
        for e in range(g):
            w=lb==e; 
            if w.sum()>=5: o.append([[C[e,0]+s[1].start,C[e,1]+s[0].start,h[s][yy[w],xx[w]].max(),np.sqrt(w.sum()/np.pi)]])
    t=np.concatenate(o).astype(np.float32); t[:,0]+=i*S+.5; t[:,1]+=j*S+.5; return t,U
if __name__=='__main__':
    sal=D/sys.argv[1]; sal.mkdir(exist_ok=True); M=muestras()
    for k in sys.argv[2:]:
        t,U=saca(k,M); t.tofile(sal/(k+'.f32')); U[4::8,4::8].tofile(sal/(k+'.urb')); print(k,'copas',len(t),'urbano %.0f%%'%(U.mean()*100),'radio p50/p90 %.1f/%.1f'%tuple(np.percentile(t[:,3],(50,90))) if len(t) else '','alto p50/p90 %.0f/%.0f'%tuple(np.percentile(t[:,2],(50,90))) if len(t) else '',flush=True)
