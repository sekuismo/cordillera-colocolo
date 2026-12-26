"""Pone en data/zones/bin y data/skyline.json los pisos estimados desde fuentes con licencia abierta, y saca las torres sorteadas.
La lista tools/alturas_abiertas.bin.gz trae, por zona, solo los edificios que cambian: x y z (1/16 m dentro de la zona) y pisos.
  - Con altura o pisos en OpenStreetMap u Overture: no se toca, salvo dos que la foto desmiente.
  - Leídos en fotos de Mapillary (CC BY-SA 4.0): 120 edificios de 17 cuadras del recorrido; mandan sobre la estimación.
    Otros 244 están en tools/pisos_fotos.csv, con su foto y autor. Mandan sobre la lista: son edificios sin pisos en OpenStreetMap.
  - Sin dato: Google Open Buildings 2.5D Temporal (2023, CC BY 4.0), calibrado con OpenStreetMap y el láser de ICESat-2.
    Solo desde 5,5 m (bajo eso no distingue uno de dos pisos) y en huellas de 40 m2 o más, porque ve a 4 m. Cinco pisos o más exige 15 m y una huella de 150 m2.
  - 0 pisos: sin dato; el juego dibuja una casa baja. Así quedan las torres que antes se sorteaban y nadie respalda. Trece sorteadas siguen con los pisos que tenían: Google ve ahí 15 m o más y falta una fuente mejor.
En el Cajón del Maipo no hay estimaciones: ahí Google confunde casas de un piso con edificios. Es un valor estimado, no un catastro.
Se puede correr de nuevo sin efecto. Va después de build_zones.mjs. Uso: python tools/aplicar_alturas.py"""
import csv, gzip, json, math, os, struct
A = os.path.dirname(os.path.abspath(__file__)); D = os.path.join(A, '..', 'data'); ZONA = 4096
dim = lambda v: v / 2 if v <= 200 else 100 + (v - 200) * 4
f = os.path.join(D, 'skyline.json'); sky = json.load(open(f)); donde = {}
for k, s in enumerate(sky): donde.setdefault((s[0], s[1]), []).append(k)
b = gzip.open(os.path.join(A, 'alturas_abiertas.bin.gz')).read(); o = n = falta = 0; nuevas = []; fuera = set(); fotos = {}
for r in csv.DictReader(open(os.path.join(A, 'pisos_fotos.csv'), encoding='utf8')): fotos.setdefault(r['zona'], {})[int(r['x16']), int(r['z16'])] = int(r['pisos'])
while o < len(b):
    i, j, m = struct.unpack_from('<BBI', b, o); o += 6
    X = struct.unpack_from(f'<{m}H', b, o); Z = struct.unpack_from(f'<{m}H', b, o + 2 * m); P = b[o + 4 * m:o + 5 * m]; o += 5 * m
    g = os.path.join(D, 'zones', 'bin', f'{i}_{j}.bin'); d = bytearray(gzip.open(g).read()); nt, nb = struct.unpack_from('<II', d); c = 8 + 6 * nt
    L = {}
    for k in range(nb): L.setdefault(bytes(d[c + 8 * k:c + 8 * k + 4]), []).append(c + 8 * k)
    toca = False; V = dict(zip(zip(X, Z), P)); V.update(fotos.pop(f'{i}_{j}', {}))
    for (x, z), p in V.items():
        for e in L.get(struct.pack('<HH', x, z), ()):
            antes = d[e + 7]
            if antes == p: continue
            d[e + 7] = p; toca = True; n += 1; wx, wz = i * ZONA + x / 16, j * ZONA + z / 16; l, w = dim(d[e + 4]), dim(d[e + 5]); k = None
            if antes >= 5: # su entrada en el skyline: misma posición redondeada y misma huella
                q = [v for a in (-1, 0, 1) for h in (-1, 0, 1) for v in donde.get((round(wx) + a, round(wz) + h), ()) if v not in fuera and sky[v][5] == antes and abs(sky[v][2] - l) < 2.1 and abs(sky[v][3] - w) < 2.1]
                k = min(q, key=lambda v: abs(sky[v][0] - wx) + abs(sky[v][1] - wz)) if q else None
                if k is None: falta += 1
            if p >= 5 and k is not None: sky[k][5] = p
            elif p >= 5: nuevas.append([round(wx), round(wz), l, w, round(d[e + 6] / 256 * math.pi * 1000), p])
            elif k is not None: fuera.add(k)
    if toca: open(g, 'wb').write(gzip.compress(bytes(d), 9, mtime=0))
assert not fotos, 'zonas con fotos y sin lista: ' + ' '.join(fotos)
if n: open(f, 'w', newline='').write(json.dumps([s for k, s in enumerate(sky) if k not in fuera] + nuevas, separators=(',', ':')))
print('edificios con pisos nuevos:', n, '| skyline: salen', len(fuera), 'entran', len(nuevas), 'quedan', len(sky) - len(fuera) + len(nuevas), '| sin su entrada:', falta)
