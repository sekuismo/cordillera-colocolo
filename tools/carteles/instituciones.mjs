// Qué instituciones hay (data/equip/ y data/zones/pois/) y cuáles ya muestran su nombre en el juego.
//  · equipamiento.js escribe el nombre del edificio principal que lo tiene; y «Hospital», «Centro de salud», «Bomberos» o
//    «Carabineros de Chile» si no.
//  · signs.js pone el cartel de los demás lugares con nombre que no caen en (ni a 1 m de) un edificio de uso público.
import fs from 'node:fs';
import path from 'node:path';
import { zonasDe, RAIZ, ZONA, Rejilla } from './consultas.mjs';

export const norma = (s) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
// [tipo, patrón, estilo de placa]. Estilos: 0 colegio, 1 jardín, 2 salud, 3 policía, 4 bomberos, 5 municipal, 6 templo, 7 universidad, 8 sede, 9 deporte, 10 justicia
export const TIPOS = [
  ['jardín infantil', /jard[ií]n infantil|sala cuna/i, 1], ['consultorio', /cesfam|consultorio|cecosf|\bsapu\b|\bposta\b|centro de salud|hospital|\bcosam\b/i, 2],
  ['comisaría', /comisar[ií]a|ret[eé]n|tenencia|carabineros/i, 3], ['bomberos', /bombero|compañ?[ií]a de bom|^\S+ compañ?[ií]a/i, 4],
  ['juzgado y registro civil', /juzgado|tribunal|registro civil|\bcorte\b/i, 10], ['municipalidad', /municipalidad|municipio/i, 5],
  ['iglesia o templo', /iglesia|parroquia|capilla|templo|santuario|bas[ií]lica|catedral|sal[oó]n del reino/i, 6],
  ['universidad', /universidad|instituto profesional|centro de formaci[oó]n/i, 7], ['colegio', /colegio|escuela|liceo|school|instituto/i, 0],
  ['sede vecinal', /junta de vecinos|sede (social|vecinal)|centro comunitario/i, 8], ['club deportivo', /club deportivo|\bclub\b.*deport|complejo deportivo|polideportivo|gimnasio municipal|estadio/i, 9],
  ['biblioteca', /biblioteca/i, 5],
];
const NO = /farmacia|cruz verde|salco|copec|shell|chilexpress|\bbanco\b|\bbci\b|correo|aramco|cajero|redbanc|dental|veterinari|estacionamiento|bikesantiago/i;
function deEquip(o) {
  const { cls, tp } = o;
  if (cls === 0) return tp === 1 ? ['jardín infantil', 'JARDÍN INFANTIL', 1] : ['colegio', 'COLEGIO', 0];
  if (cls === 1) return ['iglesia o templo', tp === 1 ? 'IGLESIA' : 'TEMPLO', 6];
  if (cls === 2) return ['bomberos', 'BOMBEROS', 4];
  if (cls === 3) return ['comisaría', 'CARABINEROS DE CHILE', 3];
  if (cls === 4) return ['consultorio', tp === 1 ? 'HOSPITAL' : 'CENTRO DE SALUD', 2];
  if (cls === 6) return tp === 1 ? ['sede vecinal', 'SEDE VECINAL', 8] : tp === 2 ? ['mercado', 'MERCADO', 5] : ['municipal', 'SERVICIO PÚBLICO', 5];
  if (cls === 7) return ['universidad', 'EDUCACIÓN SUPERIOR', 7];
  return ['club deportivo', tp === 1 ? 'ESTADIO' : 'DEPORTIVO', 9];
}
export function universo(M) {
  const U = [], G = new Rejilla(128);
  for (const o of M.equip) {
    if (o.cls === 5 || !o.main) continue;
    const [tipo, palabra, estilo] = deEquip(o), escribe = !!o.n || o.cls === 2 || o.cls === 3 || o.cls === 4;
    const u = { x: o.x, z: o.z, o, tipo, palabra, estilo, nombre: o.n, ya: escribe, equipEscribe: escribe };
    U.push(u); G.pon(u, u.x, u.z);
  }
  const vistos = [];
  for (const dir of ['data/zones/pois', 'data/poniente/zones/pois']) for (const [f, i, k] of zonasDe(dir, '.json')) for (const [n, clase, x0, z0] of JSON.parse(fs.readFileSync(path.join(RAIZ, f)))) {
    if (clase !== 2 && clase !== 3 && clase !== 4 && clase !== 6) continue;
    if (NO.test(n)) continue;
    let t = TIPOS.find(([, re]) => re.test(n));
    if (!t) t = clase === 3 ? ['colegio', null, 0] : clase === 4 ? ['iglesia o templo', null, 6] : null;
    if (!t) continue;
    const x = x0 + i * ZONA, z = z0 + k * ZONA, c = norma(n), igual = (a) => a && (norma(a).includes(c) || c.includes(norma(a)));
    if ([...G.cerca(x, z, 120)].some((u) => u.nombre && igual(u.nombre) && Math.hypot(u.x - x, u.z - z) < 120)) continue; // el mismo que ya está
    if (vistos.some((v) => v.c === c && Math.hypot(v.x - x, v.z - z) < 80)) continue;
    vistos.push({ c, x, z });
    const o = M.edificio(x, z, 1);
    U.push({ x, z, o, tipo: t[0], estilo: t[2], nombre: n, ya: !o, equipEscribe: !!o && !!o.n, poi: true });
  }
  return U;
}
