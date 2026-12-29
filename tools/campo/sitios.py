# Elige los lugares de las láminas a partir de <carpeta>/campo.json (lo deja campo.mjs).  python3 tools/campo/sitios.py <carpeta> sitios.json
import json, math, sys
L = json.load(open(sys.argv[1] + '/campo.json'))['LUGARES']
CENTRO = (15000, 46000)
cerca = lambda l: math.dist((l['x'], l['z']), CENTRO)
de = lambda c: sorted([l for l in L if l['clase'] == c], key=cerca)
out = []
def adentro(P, x, z):
    d = False
    for i in range(len(P)):
        a, b = P[i], P[i - 1]
        if (a[1] > z) != (b[1] > z) and x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]: d = not d
    return d
def portada(nombre, l, lejos=15, lado=4):
    p = l['portada']; x, z, nx, nz = p['x'], p['z'], p['nx'], p['nz']
    if not adentro(l['p'], x + nx * 6, z + nz * 6): nx, nz = -nx, -nz
    out.append(dict(nombre=nombre, x=x - nx * lejos - nz * lado, z=z - nz * lejos + nx * lado, tx=x, tz=z, alto=2.6))
    return x, z, nx, nz
def interior(nombre, l, e=40, lado=0):
    p = l['portada']; x, z, nx, nz = p['x'], p['z'], p['nx'], p['nz']
    if not adentro(l['p'], x + nx * 6, z + nz * 6): nx, nz = -nx, -nz
    out.append(dict(nombre=nombre, x=x + nx * e - nz * lado, z=z + nz * e + nx * lado, tx=x + nx * (e + 25) - nz * (lado + 16), tz=z + nz * (e + 25) + nx * (lado + 16), alto=0.6, sube=0.4, aparta=True))
por = {l['nombre']: l for l in L if l['clase'].startswith('cementerio')}
for n, c in [('cem_antiguo_general', 'Cementerio General'), ('cem_antiguo_metropolitano', 'Cementerio Metropolitano'), ('cem_antiguo_catolico', 'Cementerio Católico'),
             ('cem_parque_recuerdo', 'Parque del Recuerdo Américo Vespucio'), ('cem_parque_sendero', 'Cementerio Parque del Sendero'), ('cem_parque_prado', 'Cementerio Parque El Prado')]:
    portada(n, por[c])
interior('cem_antiguo_general_dentro', por['Cementerio General'], 75, -1)
interior('cem_antiguo_metropolitano_dentro', por['Cementerio Metropolitano'], 40, 2)
interior('cem_parque_recuerdo_dentro', por['Parque del Recuerdo Américo Vespucio'], 40, 2)
def auto(nombre, l, d, alto, libre=6):
    out.append(dict(nombre=nombre, tx=l['x'], tz=l['z'], alto=alto, auto=dict(d=d, libre=libre)))
cel = [l for l in de('antena de celosía') if l.get('base')]
auto('antena_celosia_1', cel[2], 40, 18); auto('antena_celosia_2', cel[4], 55, 16); auto('antena_celosia_3', cel[9], 28, 16)
mono = [l for l in de('antena monoposte') if l.get('base')]
auto('antena_monoposte_1', mono[0], 40, 12); auto('antena_monoposte_2', mono[5], 32, 10)
auto('torre_de_luz', de('torre de luz')[2], 45, 12)
auto('antena_de_lejos', cel[20], 320, 30, 200)
for i, l in enumerate([l for l in de('subestacion') if l['r'] > 35][:3]):
    auto('subestacion_%d' % (i + 1), l, l['r'] + 14, 4, l['r'])
for i, l in enumerate([l for l in de('solar') if l['r'] > 40][:2]):
    auto('solar_%d' % (i + 1), l, l['r'] + 8, 0.5, l['r'])
# invernaderos: de frente a un cabezal o a un costado, mirando el lado más largo del contorno desde afuera
for i, l in enumerate(sorted(de('invernadero'), key=lambda l: -l['r'])[:2]):
    P = l['p']; k = max(range(len(P)), key=lambda j: math.dist(P[j - 1], P[j])); a, b = P[k - 1], P[k]
    mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2; D = math.dist(a, b); nx, nz = -(b[1] - a[1]) / D, (b[0] - a[0]) / D
    if adentro(P, mx + nx * 3, mz + nz * 3): nx, nz = -nx, -nz
    out.append(dict(nombre='invernadero_%d' % (i + 1), x=mx + nx * 13 + (a[0] - b[0]) / D * 8, z=mz + nz * 13 + (a[1] - b[1]) / D * 8, tx=mx, tz=mz, alto=1.5))
for nombre, c in [('silo', 'silo'), ('estanque', 'estanque')]:
    l = [l for l in de(c) if l['r'] > 3][1]
    auto(nombre, l, 32 + l['r'], 5, l['r'] + 2)
c = sorted(de('chimenea'), key=lambda l: -l['h'])[0]; auto('chimenea', c, 110, c['h'] * 0.6, 20)
o = [l for l in de('obra') if l['grua']][0]; auto('obra_grua', o, o['r'] + 22, 7, o['r'])
o = [l for l in de('obra') if not l['grua'] and 25 < l['r'] < 60][0]; auto('obra', o, o['r'] + 12, 1.5, o['r'])
for i, l in enumerate([l for l in de('canal') if l['r'] >= 2 and l['largo'] > 150][:2]):
    a = l['a']
    out.append(dict(nombre='canal_%d' % (i + 1), x=l['x'] - math.cos(a) * 10 - math.sin(a) * 2.5, z=l['z'] - math.sin(a) * 10 + math.cos(a) * 2.5, tx=l['x'] + math.cos(a) * 6, tz=l['z'] + math.sin(a) * 6, alto=0, sube=0.8))
t = [l for l in de('tranque') if l['r'] > 25][0]; auto('tranque', t, t['r'] + 14, 0, t['r'])
json.dump(out, open(sys.argv[2], 'w'))
print(len(out))
