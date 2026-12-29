import json,collections
def senales():
    D={};celdas=set()
    for l in open('datos/senales.jsonl'):
        try: d=json.loads(l)
        except: continue
        celdas.add(tuple(d['c']))
        for o in d['o']: D[o[0]]=o
    return list(D.values()),celdas
