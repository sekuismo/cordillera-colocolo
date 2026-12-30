import numpy as np, json, gzip, sys
d=dict(np.load('d.npz')); e=dict(np.load('e.npz')); gr=json.load(open('d_gr.json')); V,N,I,M=d['V'],d['N'],d['I'],d['M']
mn=V.min(0); tam=(V.max(0)-mn); cuerpos=[]
def add(a): a=a.tobytes(); a+=b'\0'*(-len(a)%4); cuerpos.append(a); return len(a)
# mismo orden de vértices para todo; los índices van como diferencias para que compriman bien
pos=np.zeros((len(V),4),np.uint16); pos[:,:3]=np.round((V-mn)/tam*65535); pos[:,3]=np.round(np.clip(d['ao'],0,1)*65535)
nor=np.zeros((len(V),4),np.int8); nor[:,:3]=np.round(np.clip(N,-1,1)*127); nor[:,3]=M[:,0]
w=np.round(d['w4']*255).astype(int); w[:,0]+=255-w.sum(1)
ab=np.stack([np.round(np.clip(M[:,1]/.32,-1,1)*32767),np.round(np.clip(M[:,2]/1.0,-1,1)*32767)],1).astype(np.int16)
ix=np.diff(np.r_[0,I.ravel()]).astype(np.int32); ix=((ix<<1)^(ix>>31)).astype(np.uint16)
def planos(a): return np.ascontiguousarray(a.T) # por componente: comprime mejor
H=d['H']; nom=[str(x) for x in d['nom']]; clips={}
cab=dict(n=len(V),i=int(I.size),mn=mn.tolist(),tam=tam.tolist(),huesos=nom,padre=[int(x) for x in d['pad']],pos=np.round(H,5).tolist(),grupos=gr,anim=[str(x) for x in e['huesos']],clips=clips)
for a in (planos(pos),planos(nor),planos(d['i4'].astype(np.uint8)),planos(w.astype(np.uint8)),planos(ab),ix): add(a)
for k in ('camina','trota','corre','quieto','charla'):
    q=e[k+'_q'].copy()
    for j in range(q.shape[1]):
        for t in range(1,len(q)):
            if (q[t,j]*q[t-1,j]).sum()<0: q[t,j]*=-1
    clips[k]=dict(n=len(q),z=float(e[k+'_z'])); add(np.ascontiguousarray(np.round(q*32767).astype(np.int16).transpose(1,2,0))); add(np.round(e[k+'_p']*20000).astype(np.int16))
j=json.dumps(cab,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); b=np.uint32(len(j)).tobytes()+j+b''.join(cuerpos); z=gzip.compress(b,9,mtime=0); open(sys.argv[1],'wb').write(z); print(len(b),len(z))
