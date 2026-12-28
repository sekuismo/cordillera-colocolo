# data/hormigon.bin: un bit por línea de calle, 1 si OSM la declara de hormigón. python -B tools/calles/hormigon.py <repo> <vias.parquet> <salida>
# gzip de: por clase (pav, ter, res), nº de líneas u32 y sus bits. Va por índice de línea: si cambia la cantidad, el juego lo ignora.
import sys,gzip,json,struct,pathlib,collections,numpy as np,shapely,duckdb
repo,vias,sal=pathlib.Path(sys.argv[1]),sys.argv[2],sys.argv[3]; L={}
for f in('lines','streets_ter','streets_res'):
    b=gzip.decompress((repo/f'data/{f}.bin').read_bytes()); hl=struct.unpack_from('<I',b)[0]; h=json.loads(b[4:4+hl]); p=4+hl
    def v():
        global p
        r=s=0
        while True:
            q=b[p]; p+=1; r|=(q&127)<<s; s+=7
            if q<128: return r
    z=lambda n:-(n+1)//2 if n%2 else n//2
    for c in h['classes']:
        o=[]
        for _ in range(c['count']):
            w,n=v(),v(); x=y=0; q=[]
            for _ in range(n): x+=z(v()); y+=z(v()); q.append((x*h['unit'],y*h['unit']))
            o.append(np.array(q))
        L[c['name']]=o
M=json.loads((repo/'data/manifest.json').read_text(encoding='utf8')); KX,KZ,CW,CN=M['mPerDegLon'],M['mPerDegLat'],M['core']['west'],M['core']['north']
R=duckdb.execute(f"select tags['surface'] in ('concrete','concrete:plates','concrete:lanes'),g from read_parquet('{vias}') where regexp_full_match(tags['highway'],'(motorway|trunk|primary|secondary|tertiary)(_link)?|residential|unclassified|living_street|busway') and coalesce(tags['tunnel'],'no')='no'").fetchall()
A,K=[],[]
for i,(s,g) in enumerate(R): g=np.array(g,float); g=np.c_[(g[:,0]-CW)*KX,(CN-g[:,1])*KZ]; A.append(np.c_[g[:-1],g[1:]]); K+=[bool(s)]*(len(g)-1)
A=np.vstack(A); K=np.array(K); r=A[:,2:]-A[:,:2]; r=r/np.maximum(np.hypot(*r.T),1e-9)[:,None]; T=shapely.STRtree(shapely.linestrings(A.reshape(-1,2,2))); out=b''; km=collections.Counter()
for n in('pav','ter','res'):
    P,U,D,W=[],[],[],[]
    for i,p in enumerate(L[n]):
        d=np.diff(p,axis=0); l=np.hypot(*d.T); m=l>0; k=np.ceil(l[m]/25).astype(int)
        for a,e,q,c in zip(p[:-1][m],d[m],k,l[m]): t=(np.arange(q)+.5)/q; P.append(a+e*t[:,None]); U+=[e/c]*q; D+=[i]*q; W+=[c/q]*q
    P,U,D,W=np.vstack(P),np.array(U),np.array(D),np.array(W); pt=shapely.points(P); q,j=T.query(pt,predicate='dwithin',distance=4); ok=np.abs((U[q]*r[j]).sum(1))>.9; q,j=q[ok],j[ok]; d=shapely.distance(pt[q],T.geometries[j]); o=np.lexsort((d,q)); q,j=q[o],j[o]; k=np.r_[True,q[1:]!=q[:-1]]; h=np.zeros(len(P)); h[q[k]]=K[j[k]]
    N=len(L[n]); s=np.bincount(D,W*h,N); t=np.bincount(D,W,N); b=s>t/2; km[n,'hormigón']+=t[b].sum()/1000; km[n,'otro']+=t[~b].sum()/1000; out+=struct.pack('<I',N)+np.packbits(b,bitorder='little').tobytes()
d=gzip.compress(out,9,mtime=0); pathlib.Path(sal).write_bytes(d); print('bytes',len(d),{' '.join(k):round(v) for k,v in km.items()})
