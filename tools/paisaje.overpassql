// Extracto para tools/build_paisaje.py (guardar la respuesta JSON en raw/osm_infra.json). Datos (c) OpenStreetMap, ODbL.
[out:json][timeout:180][bbox:-34.30,-70.80,-33.05,-69.60];
(
  way[railway=subway];
  node[railway=station][station=subway];
  nwr[man_made~"^(mast|tower|communications_tower)$"][height];
  way[aerialway=gondola];
  node[aerialway=pylon];
);
out geom;
