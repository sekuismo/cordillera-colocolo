# Recorta el mapa de copas v2 (Meta/WRI, CC BY 4.0) a las coordenadas del juego: 1 px = 1 m, un archivo por zona de 4096 m. Salida: datos/zona/<i>_<j>.npy (uint8, alto en m)
import sys,math,pathlib,numpy as np,rasterio
from rasterio.windows import Window
from concurrent.futures import ProcessPoolExecutor
A=pathlib.Path(__file__).resolve().parent.parent; D=A/'datos'; RE=6378137.0; W0,N0,ML,MA,S=-70.8,-33.05,92700,110922,4096
fs=sorted((D/'chm2').glob('*.tif'))
def zona(k):
    sal=D/'zona'/(k+'.npy')
    if sal.exists(): return k,None
    i,j=map(int,k.split('_')); lon=W0+(i*S+np.arange(S)+.5)/ML; lat=N0-(j*S+np.arange(S)+.5)/MA
    X=RE*np.radians(lon); Y=RE*np.log(np.tan(np.pi/4+np.radians(lat)/2)); o=np.zeros((S,S),np.uint8); vio=np.zeros((S,S),bool)
    for f in fs:
        with rasterio.open(f) as r:
            t=r.transform; c=np.floor((X-t.c)/t.a).astype(int); q=np.floor((Y-t.f)/t.e).astype(int)
            okc=(c>=0)&(c<r.width); okq=(q>=0)&(q<r.height)
            if not okc.any() or not okq.any(): continue
            c0,c1,q0,q1=c[okc].min(),c[okc].max()+1,q[okq].min(),q[okq].max()+1
            a=r.read(1,window=Window(c0,q0,c1-c0,q1-q0)); ii=np.ix_(okq,okc); o[ii]=a[np.ix_(q[okq]-q0,c[okc]-c0)]; vio[ii]=True
    np.save(sal,o); return k,float(vio.mean())
if __name__=='__main__':
    (D/'zona').mkdir(exist_ok=True)
    with ProcessPoolExecutor(6) as ex:
        for k,v in ex.map(zona,sys.argv[1:]): print(k,v,flush=True)
