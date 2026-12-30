# Suma a data/galpones.bin los talleres y bodegas del sector de la historia (tools/calles/galpones_sector.csv: centro de la planta).
# python tools/calles/galpones_sector.py      Se puede repetir: no duplica. Correr después de galpones.py, que rehace el archivo entero.
# Regla: material galpón en el SII, dirección exacta, destino industria, bodega, comercio o transporte, hasta 2 pisos, planta de 150 m2 o
# más y entre 0,5 y 2,5 veces la superficie del SII. En 18 fotos al azar: 10 son galpón, 3 casas (fuera de la lista) y 5 no se ven.
import csv,gzip,math,pathlib,collections
F=pathlib.Path('data/galpones.bin'); b=gzip.decompress(F.read_bytes()); o=0; S=4096
def u():
    global o; v=s=0
    while True:
        q=b[o]; o+=1; v|=(q&127)<<s; s+=7
        if q<128: return v
z=collections.defaultdict(set)
for _ in range(u()):
    i,j,m=u(),u(),u(); a=0
    for _ in range(m): a+=u(); z[(i,j)].add(a)
n=sum(map(len,z.values())); q4=lambda v:math.floor(v*4+.5)
for r in csv.DictReader(open('tools/calles/galpones_sector.csv')):
    x,y=float(r['x']),float(r['z']); i,j=int(x//S),int(y//S); z[(i,j)].add(q4(x-i*S)*65536+q4(y-j*S))
out=bytearray()
def varint(v):
    while v>127: out.append(128|(v&127)); v>>=7
    out.append(v)
varint(len(z))
for (i,j),m in sorted(z.items()):
    varint(i); varint(j); varint(len(m)); a=0
    for q in sorted(m): varint(q-a); a=q
F.write_bytes(gzip.compress(bytes(out),9,mtime=0)); print('galpones',n,'->',sum(map(len,z.values())))
