"""Suelo estimado sin conexion (grilla hi). Python + numpy. Solo escribe el archivo --out.
Salida: int16 LE, medios metros, DSM - suelo (positivo = bajar), 3272x4080, sin cabecera."""
import argparse, gzip, hashlib, json, os, struct, time
from pathlib import Path
import numpy as np

H,W = 4080,3272
DX,DZ = 111240/W,138652.5/H
PILOT_REACH = 300   # m: transicion piloto -> filtro
CONF = (2500,60,120)  # m: alcance de busqueda, alza minima en ambos lados (inicio, fin del apagado)
GAIN = (.05,.15)    # mejora local minima de pendiente vial para empezar a corregir, y ancho de la rampa

def xy(lat,lon):
    return (lon+70.8)*92700,(-33.05-lat)*110922

def lines(file):
    buf=gzip.decompress(file.read_bytes())
    n=struct.unpack_from('<I',buf)[0]
    hdr=json.loads(buf[4:4+n])
    stream=iter(buf[4+n:])
    def read():
        b=next(stream); v=b&127; shift=7
        while b>=128:
            b=next(stream); v|=(b&127)<<shift; shift+=7
        return v
    def delta():
        u=read()
        return (u>>1)^-(u&1)
    for cl in hdr['classes']:
        for _ in range(cl['count']):
            read(); x=z=0; pts=[]
            for i in range(read()):
                x+=delta(); z+=delta()
                pts.append((x*hdr['unit'],z*hdr['unit']))
            yield cl['name'],pts

def features(root):
    data=root/'data'
    land=np.frombuffer(gzip.decompress((data/'land_hi.bin').read_bytes()),'u1').reshape(H,W)
    flags=np.zeros((H,W),'u1'); segs=[]
    for name in ('lines','streets_res','streets_ter'):
        for kind,pts in lines(data/(name+'.bin')):
            if kind not in ('pav','res','ter','river','lake'):
                continue
            bit=1 if kind in ('river','lake') else 2
            for (x,z),(u,v) in zip(pts,pts[1:]):
                if bit==2: segs.append((x,z,u,v))
                n=int(max(abs(x-u),abs(z-v))/16)+1
                for k in range(n+1):
                    i=int((x+(u-x)*k/n)//DX); j=int((z+(v-z)*k/n)//DZ)
                    if 0<=i<W and 0<=j<H:
                        flags[j,i]|=bit
    files=sorted((data/'zones/bin').glob('*.bin'))
    if not files:
        raise ValueError('missing zones')
    for f in files:
        i,j=map(int,f.stem.split('_'))
        buf=gzip.decompress(f.read_bytes())
        nt,nb=struct.unpack_from('<II',buf)
        for n,off,fmt,bit in [(nt,8,'<u2,<u2,u1,u1',4),(nb,8+nt*6,'<u2,<u2,u1,u1,u1,u1',8)]:
            if not n: continue
            p=np.frombuffer(buf,fmt,n,off)
            if bit==4:
                p=p[p['f2']>=16]
            a=((p['f0']/16+i*4096)//DX).astype(int)
            b=((p['f1']/16+j*4096)//DZ).astype(int)
            ok=(a<W)&(b<H)
            flags[b[ok],a[ok]]|=bit
    labels=json.loads((data/'labels.json').read_text(encoding='utf8'))
    for _,kind,x,z,*_ in labels['items']:
        if labels['kinds'][kind] not in ('cerro','volcan'):
            continue
        i,j=int(x//DX),int(z//DZ)
        if 0<=i<W and 0<=j<H:
            flags[max(0,j-4):j+5,max(0,i-4):i+5]|=16
    return land,flags,np.array(segs,'f8')

def box(a,r):
    for axis in (0,1):
        b=np.swapaxes(a,0,axis)
        t=np.pad(b,((r+1,r),(0,0)),mode='edge').cumsum(0,dtype='f8')
        a=np.swapaxes((t[2*r+1:]-t[:-2*r-1])/(2*r+1),0,axis)
    return a

def ramp(x):
    a=np.clip(x,0,1)
    return a*a*(3-2*a)

def slope(y):
    z,x=np.gradient(y,DZ,DX)
    return np.hypot(x,z)

def estimate(y,l,f,i,j):
    """Rebaja continua (m) y peso de proteccion [0,1] de un bloque."""
    trend=box(box(y,3),3)
    grade=slope(trend)
    danger=(grade>=.16)|(slope(y)>=.25)|(f&17!=0)|np.isin(l,[7,8,9,14])
    free=ramp((.16-grade)/.09)*ramp((1400-y)/300)*ramp(1-25*box(danger,2))
    z,x=np.ogrid[j:j+y.shape[0],i:i+y.shape[1]]
    for lat,lon,r in [(-33.4203,-70.6298,1300),(-33.4254,-70.6329,450),(-33.4404,-70.6435,230)]:
        a,b=xy(lat,lon)
        free*=ramp((np.hypot((x+.5)*DX-a,(z+.5)*DZ-b)-r)/120)
    road=f&2!=0; canopy=f&4!=0; urban=l==5
    city=box(urban,2)
    support=ramp((city-.15)/.50)*ramp(box(road|(f&8!=0),3)*10)
    # Mascara blanda (antes booleana): sin canto entre manzana urbana y lo demas.
    support*=box(box(urban | (canopy & (city>.55) & (l==12)),1),1)
    residual=y-trend
    weight=(1+road*1.5)/(1+canopy*2+(f&8!=0)*2)
    bias=0
    for _ in range(4):
        e=residual-bias
        w=weight*np.where(e>0,.2,.8)/np.maximum(abs(e),.7)
        bias=box(w*residual,4)/np.maximum(box(w,4),1e-8)
    target=trend+box(bias,2)
    return np.clip(y-target,0,16)*support*free, free

def filtro(y,land,flags,tile=256):
    drop=np.zeros((H,W),'f4'); free=np.ones((H,W),'f4')
    for j in range(0,H,tile):
        for i in range(0,W,tile):
            a,b=max(0,i-28),max(0,j-28)
            s=np.s_[b:j+tile+28,a:i+tile+28]
            d,p=estimate(y[s],land[s],flags[s],a,b)
            o=np.s_[j:j+tile,i:i+tile]; c=np.s_[j-b:j-b+tile,i-a:i-a+tile]
            drop[o]=d[c]; free[o]=p[c]
    return drop,free

def encajonado(y):
    """Alza (m) que hay a AMBOS lados en algun eje (E-O, N-S, diagonales) dentro de CONF[0]: terraza de cajon."""
    s=box(y,4)[::4,::4].astype('f4'); h,w=s.shape
    best=np.zeros_like(s)
    for di,dj in [(1,0),(1,1),(0,1),(-1,1)]:
        n=int(CONF[0]/(4*np.hypot(di*DX,dj*DZ)))
        sides=[]
        for sg in (1,-1):
            m=np.zeros_like(s)
            for k in range(1,n+1):
                a,b=sg*di*k,sg*dj*k; p=max(abs(a),abs(b))
                q=np.pad(s,p,mode='edge')[p+b:p+b+h,p+a:p+a+w]
                np.maximum(m,q-s,out=m)
            sides.append(m)
        np.maximum(best,np.minimum(*sides),out=best)
    return box(np.repeat(np.repeat(best,4,0),4,1)[:H,:W],4).astype('f4')

def bil(g,x,z):
    """x,z en metros; grilla de nodos en el centro de celda."""
    fx=np.clip(x/DX-.5,0,W-1.000001); fz=np.clip(z/DZ-.5,0,H-1.000001)
    a=fx.astype(int); b=fz.astype(int); u=fx-a; v=fz-b
    return (g[b,a]*(1-u)+g[b,a+1]*u)*(1-v)+(g[b+1,a]*(1-u)+g[b+1,a+1]*u)*v

def tramos(segs):
    """Tramos rectos completos de 34 m."""
    x,z,u,v=segs.T; d=np.hypot(u-x,v-z); n=(d//34).astype(int)
    idx=np.repeat(np.arange(len(d)),n)
    k=np.arange(n.sum())-np.repeat(np.cumsum(n)-n,n)
    t0=k*34/d[idx]; t1=(k+1)*34/d[idx]
    px=x[idx]; pz=z[idx]; dx=(u-x)[idx]; dz=(v-z)[idx]
    return np.stack([px+dx*t0,pz+dz*t0,px+dx*t1,pz+dz*t1],1)

def beneficio(y,new,segs):
    """Mejora relativa local (+-400 m) de la pendiente cuadratica media sobre las calles."""
    t=tramos(segs); x,z,u,v=t.T
    i=((x+u)/2//DX).astype(int); j=((z+v)/2//DZ).astype(int); ok=(i>=0)&(i<W)&(j>=0)&(j<H)
    k=j[ok]*W+i[ok]
    sums=[]
    for g in (y,new):
        e=(bil(g,u,v)-bil(g,x,z))[ok]
        sums.append(box(np.bincount(k,e*e,H*W).reshape(H,W),12))
    before,after=sums
    return np.where(before>1e-9,1-np.sqrt(np.maximum(after,0)/np.maximum(before,1e-9)),0)

def zonas(root):
    """Parches de suelo de todas las zonas urbanas (data/urban/*.json), en orden de nombre."""
    docs=(json.loads(f.read_text(encoding='utf8')) for f in sorted((root/'data/urban').glob('*.json')))
    return [d['suelo'] for d in docs if isinstance(d,dict) and 'suelo' in d]

def transicion(y,out,free,p):
    """Junto al piloto, lleva la superficie desde su cuadratica hasta el filtro en PILOT_REACH metros."""
    x=p['x']+np.arange(p['nx'])*p['dx']; z=p['z']+np.arange(p['nz'])*p['dz']
    X,Z=np.meshgrid(x,z); peso=np.array(p['peso']).reshape(X.shape)
    cota=np.array(p['cota']).reshape(X.shape)
    cx,cz=round(x.mean()/1000,1),round(z.mean()/1000,1)
    A=lambda X,Z: np.stack([(X/1000-cx)**a*(Z/1000-cz)**b for a in range(3) for b in range(3-a)],-1)
    k=np.linalg.lstsq(A(X,Z).reshape(-1,6),cota.ravel(),rcond=None)[0]
    core=peso>=1
    x0,x1,z0,z1=X[core].min(),X[core].max(),Z[core].min(),Z[core].max()
    i0,i1=int((x0-PILOT_REACH)/DX)-1,int((x1+PILOT_REACH)/DX)+2
    j0,j1=int((z0-PILOT_REACH)/DZ)-1,int((z1+PILOT_REACH)/DZ)+2
    X2,Z2=np.meshgrid((np.arange(i0,i1)+.5)*DX,(np.arange(j0,j1)+.5)*DZ)
    d=np.hypot(np.maximum(np.maximum(x0-X2,X2-x1),0),np.maximum(np.maximum(z0-Z2,Z2-z1),0))
    G=A(X2,Z2)@k
    # En el nucleo se usa la cota exacta del parche.
    a0,b0=int(p['x']//DX),int(p['z']//DZ)
    for jj,ii in zip(*np.nonzero(core)):
        G[b0+jj-j0,a0+ii-i0]=cota[jj,ii]
    s=np.s_[j0:j1,i0:i1]
    w=(1-ramp(d/PILOT_REACH))*free[s]
    out[s]=np.minimum(out[s]+w*(G-out[s]),y[s])  # el empalme nunca deja una celda sobre el original

def sin_saltos(y,out,parches,tol=.5):
    """Ningun par de vecinos queda con un salto mayor que el que ya habia (crudo o juego actual) + tol.
    Solo sube nodos rebajados; trabaja sobre lo que ve el juego (con el parche) y devuelve lo que hay que hornear."""
    A=np.ones_like(y); B=np.zeros_like(y)  # lo que ve el juego = horneado*A + B
    for p in parches:
        a,b=int(p['x']//DX),int(p['z']//DZ)
        s=np.s_[b:b+p['nz'],a:a+p['nx']]
        m=np.array(p['peso']).reshape(p['nz'],p['nx']); cota=np.array(p['cota']).reshape(p['nz'],p['nx'])
        A[s]*=1-m; B[s]=B[s]*(1-m)+cota*m
    hoy=y*A+B
    e=out*A+B
    limite=[np.maximum(abs(np.diff(y,axis=k)),abs(np.diff(hoy,axis=k)))+tol for k in (0,1)]
    libre=A>.1
    start=e.copy()
    for n in range(200):
        piso=e.copy()
        for k in (0,1):
            v=np.swapaxes(e,0,k); l=np.swapaxes(limite[k],0,k); q=np.swapaxes(piso,0,k)
            np.maximum(q[:-1],v[1:]-l,out=q[:-1]); np.maximum(q[1:],v[:-1]-l,out=q[1:])
        up=libre&(piso>e+1e-3)
        if not up.any(): break
        e[up]=piso[up]
    fix=e>start
    res=out.copy()
    res[fix]=(e[fix]-B[fix])/A[fix]
    return res

def build(root,raw):
    land,flags,segs=features(root)
    y=raw*.5
    drop,free=filtro(y,land,flags)
    conf=encajonado(y)
    keep=1-ramp((conf-CONF[1])/(CONF[2]-CONF[1]))
    drop*=keep
    gain=beneficio(y,y-drop,segs)
    gate=box(box(ramp((gain-GAIN[0])/GAIN[1]),3),3)
    drop*=gate
    out=y-drop
    parches=zonas(root)
    for p in parches: transicion(y,out,free,p)
    out=sin_saltos(y,out,parches)
    delta=(raw.astype('i4')-np.floor(out*2+.5).astype('i4')).astype('<i2')
    return delta,dict(land=land,flags=flags,free=free,conf=conf,gate=gate)

def sha(b): return hashlib.sha256(b).hexdigest()

def dsm_original(root,orig):
    """core_hi.dem original: el de data/, o su copia verificada si data/ ya esta horneado. Igual que suelo_original.mjs."""
    buf=(root/'data/core_hi.dem').read_bytes(); h=sha(buf)
    leer=lambda f,d: json.loads(f.read_text(encoding='utf8')) if f.exists() else d
    mapa=dict(leer(orig/'registro.json',{}).get('core_hi.dem',{}))
    m=leer(root/'data/suelo_horneado.json',{'files':{}})['files'].get('core_hi.dem')
    if m:
        for x in [m['horneado'],*m.get('anteriores',[])]:
            if x!=m['original']: mapa.setdefault(x,m['original'])
    de=mapa.get(h)
    if de and de!=h:
        copia=orig/f'core_hi.dem.{de}'
        buf=copia.read_bytes() if copia.exists() else b''
        if sha(buf)!=de: raise SystemExit(f'data/core_hi.dem esta horneado y su original ({de[:12]}) falta o esta danado en {orig}')
        h=de
    return buf,h

def decodificar(buf):
    b=gzip.decompress(buf)
    assert b[:4]==b'DEM1' and struct.unpack_from('<IIf',b,4)==(W,H,.5)
    z=np.frombuffer(b,'u1',offset=16)
    if len(z)!=W*H:  # hay escapes 254/255
        v=np.empty(W*H,'i8'); o=0
        for k in range(W*H):
            t=int(z[o]); o+=1
            if t==254: t=int(z[o])|int(z[o+1])<<8; o+=2
            elif t==255: t=int(z[o])|int(z[o+1])<<8|int(z[o+2])<<16; o+=3
            v[k]=t
        z=v
    z=z.astype('i8'); r=np.where(z&1,-((z+1)>>1),z>>1).reshape(H,W)
    return r.cumsum(0).cumsum(1).astype('<u2')

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--root',type=Path,default=Path(__file__).resolve().parents[1])
    p.add_argument('--originales',type=Path,help='por defecto <root>/raw/dem_original')
    p.add_argument('--out',type=Path,help='por defecto <root>/raw/suelo_delta.i16')
    args=p.parse_args()
    t=time.perf_counter()
    buf,huella=dsm_original(args.root,args.originales or args.root/'raw/dem_original')
    raw=decodificar(buf)
    delta,_=build(args.root,raw)
    assert delta.min()>=0,'la rebaja sube alguna celda'
    out=args.out or args.root/'raw/suelo_delta.i16'
    out.parent.mkdir(parents=True,exist_ok=True)
    datos=delta.tobytes()
    # La ficha ata el delta al DSM del que salio; hornear_suelo.mjs la exige.
    for f,b in ((out,datos),(out.with_name(out.name+'.json'),json.dumps({'dsm':huella,'delta':sha(datos)}).encode())):
        tmp=f.with_name(f.name+'.tmp'); tmp.write_bytes(b); os.replace(tmp,f)
    print('DSM',huella[:12],'segundos',round(time.perf_counter()-t,1),'bajados',int((delta>0).sum()),'subidos',int((delta<0).sum()))
if __name__=='__main__':
    main()
