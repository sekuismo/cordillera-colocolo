"""Letreros de las micros: qué recorrido pasa por cada cuadro de 512 m y hacia dónde va (data/recorridos.json).

  python tools/recorridos/recorridos.py <gtfs.zip>      necesita duckdb
Fuente: GTFS vigente de DTPM (https://www.dtpm.cl/index.php/gtfs-vigente), edición del 26-12-2026.
l: 'recorrido|destino' tal como los publica DTPM. c: por cuadro i_j, índice × 8 + sentido (0 este, 2 sur, 4 oeste, 6 norte)."""
import collections, duckdb, json, math, os, sys, tempfile, zipfile
Z = zipfile.ZipFile(sys.argv[1]); d = tempfile.mkdtemp()
for n in ('routes.txt', 'trips.txt', 'stops.txt', 'stop_times.txt'): Z.extract(n, d)
r = lambda n: f"read_csv('{d}/{n}.txt',header=true,all_varchar=true)"
F = duckdb.connect().execute(f"""with t as (select route_id, direction_id, trip_headsign h, min(trip_id) trip_id from {r('trips')} group by 1, 2, 3),
 s as (select stop_id, (stop_lon::double + 70.8) * 92700 x, (-33.05 - stop_lat::double) * 110922 z from {r('stops')}),
 p as (select r.route_short_name n, t.h, t.trip_id, x, z, st.stop_sequence::int k from t join {r('stop_times')} st using (trip_id) join s using (stop_id) join {r('routes')} r on r.route_id = t.route_id where r.route_type = '3')
 select n, h, x, z, lead(x) over w - lag(x) over w, lead(z) over w - lag(z) over w, lead(x) over w - x, lead(z) over w - z from p window w as (partition by trip_id order by k) order by n, h, x, z""").fetchall()
ix, C = {}, collections.defaultdict(set)
for n, h, x, z, a, b, c, e in F:
    if a is None: a, b = c, e
    if a is None or n.endswith('n'): continue  # las nocturnas no
    i = ix.setdefault(n + '|' + h, len(ix)); C[(int(x // 512), int(z // 512))].add(i * 8 + round(math.atan2(b, a) / (math.pi / 4)) % 8)
S = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../data/recorridos.json')
json.dump({'l': list(ix), 'c': {f'{i}_{j}': sorted(v) for (i, j), v in sorted(C.items())}}, open(S, 'w', encoding='utf8', newline='\n'), ensure_ascii=False, separators=(',', ':')); print(len(ix), 'letreros', len(C), 'cuadros')
