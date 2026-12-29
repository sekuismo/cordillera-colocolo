import json,sys
a=json.load(open(sys.argv[1]));b=json.load(open(sys.argv[2]))
K='franja bandejon borde pasaje esquina antejardin sitio'.split()
s=lambda v:sum(v.get(k,0) for k in K)/1e4
print('| comuna | tierra antes (ha) | después (ha) | baja % | causa mayor antes |\n|---|---|---|---|---|')
for c in sorted(a,key=lambda c:-s(a[c])):
    m=max(K,key=lambda k:a[c].get(k,0)); print(f'| {c} | {s(a[c]):.1f} | {s(b[c]):.1f} | {100*(1-s(b[c])/s(a[c])):.0f} | {m} |')
ta=sum(map(s,a.values()));tb=sum(map(s,b.values()));print(f'| **TOTAL** | {ta:.0f} | {tb:.0f} | {100*(1-tb/ta):.0f} | |')
print('| causa | antes (ha) | después (ha) |\n|---|---|---|')
for k in K: print(f'| {k} | {sum(v.get(k,0) for v in a.values())/1e4:.0f} | {sum(v.get(k,0) for v in b.values())/1e4:.0f} |')
