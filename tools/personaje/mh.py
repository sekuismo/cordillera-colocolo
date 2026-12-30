import numpy as np, json
import os
ELLA=os.environ.get('QUIEN')=='josefina' # si no, Juan Chelo
R=os.environ.get('MAKEHUMAN','makehuman')+'/makehuman/data/'
def obj():
    V=[];VT=[];F=[];FT=[];G=[];g=None
    for l in open(R+'3dobjs/base.obj'):
        s=l.split()
        if not s: continue
        if s[0]=='v': V.append([float(x) for x in s[1:4]])
        elif s[0]=='vt': VT.append([float(x) for x in s[1:3]])
        elif s[0]=='g': g=s[1]
        elif s[0]=='f':
            a=[p.split('/') for p in s[1:]]
            if len(a)==3: a.append(a[2])
            F.append([int(p[0])-1 for p in a]); FT.append([int(p[1])-1 for p in a]); G.append(g)
    return np.array(V),np.array(VT),np.array(F),np.array(FT),np.array(G)
def target(n,N):
    d=np.zeros((N,3))
    for l in open(R+'targets/'+n+'.target'):
        s=l.split()
        if not s or s[0][0]=='#': continue
        d[int(s[0])]=[float(x) for x in s[1:4]]
    return d
