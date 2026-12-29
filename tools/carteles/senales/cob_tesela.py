# geometría de una detección (protobuf tipo tesela) → caja en fracciones de la foto
def varint(b,i):
    s=r=0
    while True:
        c=b[i]; i+=1; r|=(c&127)<<s; s+=7
        if c<128: return r,i
def campos(b):
    i=0
    while i<len(b):
        k,i=varint(b,i); w=k&7; f=k>>3
        if w==0: v,i=varint(b,i)
        elif w==2: n,i=varint(b,i); v=b[i:i+n]; i+=n
        elif w==1: v=b[i:i+8]; i+=8
        else: v=b[i:i+4]; i+=4
        yield f,v
def caja(t):
    X=[];Y=[];ext=4096;g=b''
    for f,L in campos(t):
        if f!=3: continue
        for h,v in campos(L):
            if h==5: ext=v
            if h==2:
                for k,u in campos(v):
                    if k==4: g=u
    l=[];i=0
    while i<len(g): x,i=varint(g,i); l.append(x)
    i=x=y=0
    while i<len(l):
        c,n=l[i]&7,l[i]>>3; i+=1
        if c==7: continue
        for _ in range(n):
            x+=(l[i]>>1)^-(l[i]&1); y+=(l[i+1]>>1)^-(l[i+1]&1); i+=2; X.append(x/ext); Y.append(y/ext)
    return min(X),min(Y),max(X),max(Y)
