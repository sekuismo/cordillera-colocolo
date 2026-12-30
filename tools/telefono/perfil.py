#!/usr/bin/env python3
"""Resume los perfiles de medir.mjs --perfil: ms por cuadro de cada llamada de frame() y tiempo propio por función."""
import json, sys, collections
j = json.load(open(sys.argv[1]))
hijos, propio, archivo = collections.Counter(), collections.Counter(), collections.Counter()
cuadros = 0
for l, m in j['lugares'].items():
    if len(sys.argv) > 2 and l != sys.argv[2]: continue
    for d in m.values():
        p = d['perfil']; cuadros += d['cuadros']
        N = {n['id']: n for n in p['nodes']}
        self_ = collections.Counter()
        for s, dt in zip(p['samples'], p['timeDeltas']): self_[s] += dt / 1000
        def nom(n):
            f = n['callFrame']; return f"{f['url'].split('/')[-1]}:{f['functionName']}:{f['lineNumber']+1}"
        tot = {}
        def total(i):
            if i not in tot: tot[i] = self_[i] + sum(total(c) for c in N[i].get('children', []))
            return tot[i]
        sys.setrecursionlimit(100000)
        for i, n in N.items():
            f = n['callFrame']
            propio[nom(n)] += self_[i]; archivo[f['url'].split('/')[-1] or f['functionName']] += self_[i]
            if f['functionName'] == 'frame' and f['url'].endswith('main.js'):
                hijos['(propio de frame)'] += self_[i]
                for c in n.get('children', []): hijos[nom(N[c])] += total(c)
def tabla(t, c, n):
    print(t)
    for k, v in c.most_common(n): print(f"  {v/cuadros:7.3f}  {k}")
tabla(f'-- llamadas de frame(), ms por cuadro ({cuadros} cuadros)', hijos, 40)
tabla('-- por archivo (tiempo propio)', archivo, 30)
tabla('-- por función (tiempo propio)', propio, 60)
