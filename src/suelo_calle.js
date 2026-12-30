// El suelo entre la fachada y la calle: con qué se cubre lo que se veía de tierra pelada, el desgaste del pavimento y el
// tipo de vereda. Todo es SUPUESTO (color y material sorteados por zona, siempre igual): no sale de fotos ni de OSM.
// No hay mallas, texturas ni datos nuevos: son reglas en los sombreadores de shaders.js, veredas.js y overlay.js.
// ?suelo=0 deja todo como antes. No depende de three: lo usan también las herramientas en Node (tools/suelo/).
const Q = new URLSearchParams(globalThis.location?.search || '');
export const SUELO = Q.get('suelo') !== '0';
// Solo para medir en el juego (tools/suelo/capturas.mjs): ?marcatierra pinta magenta lo que se dibuja como tierra a menos de 25 m.
export const MARCA = Q.has('marcatierra');
export const MARCA_TERRENO = /* glsl */ `
  { float tie = max(step(abs(gCod - 4.0), 0.5), max(step(0.71, suelo.g) * step(suelo.g, 0.74), min(1.0, IS(5.0) + IS(6.0) + IS(0.0) + IS(4.0)) * (1.0 - step(0.75, suelo.g))));
    float verde_ = clamp((alb.g - alb.r) * 8.0, 0.0, 1.0); tie = max(tie * (1.0 - verde_), step(0.5, trail));
#ifdef CON_SUELO
    tie *= 1.0 - step(0.5, urbS);
#endif
    if (tie > 0.5 && road < 0.4 && length(vRel) < 25.0) gl_FragColor.rgb = vec3(1.0, 0.0, 1.0); }`;

// Zonas a grandes rasgos, en metros del mundo. Donde la tierra es real (La Pintana, Lo Espejo, Bajos de Mena) no se toca nada.
const REAL = [[12900, 55900, 17500, 60900], [8200, 50000, 12000, 53800], [11200, 48800, 13100, 51500], [6800, 51500, 10200, 55500], [16900, 61600, 20000, 64400]]; // x0, z0, x1, z1
const ORIENTE = [16200, 0, 32000, 47200];
const en = (x, z, [a, b, c, d]) => x > a && z > b && x < c && z < d;
export const zona = (x, z) => (REAL.some((r) => en(x, z, r)) ? 'real' : en(x, z, ORIENTE) ? 'oriente' : 'resto');

// ---------------------------------------------------------------- franja entre solera y vereda (veredas.js)
// Tipos: 1 pavimento, 2 pasto, 3 tierra (como antes), 5 pasto regado, 6 pasto seco, 7 cubresuelo, 8 maicillo, 9 adocreto.
const suerte = (x, z, nx, nz) => {
  let h = Math.imul(Math.floor(x / 60), 19349663) ^ Math.imul(Math.floor(z / 60), 73856093) ^ Math.imul(Math.round(Math.atan2(nz, nx) / Math.PI * 4 + 8) % 8, 50331653);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d); h = Math.imul(h ^ (h >>> 12), 0x297a2d39); return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
// Vereda entera de adocreto, vista en foto (Mapillary): la del colegio del modo historia, solo por su lado de la calle. x, z del centro y radio.
const ADOCRETO = [[12115, 50570, 72]];
export const conAdocreto = ([x, z, nx, nz]) => ADOCRETO.some(([a, b, r]) => Math.hypot(a - x, b - z) < r && (a - x) * nx + (b - z) * nz > 0);
// a: primer corte del tramo, [x, z, nx, nz, ...]. Solo para las franjas que eran de tierra.
export function tipoFranja([x, z, nx, nz]) {
  const Z = zona(x, z), h = suerte(x, z, nx, nz);
  if (Z === 'real') return 3;
  if (Z === 'oriente') return h < 0.82 ? 5 : h < 0.92 ? 8 : 3;
  return h < 0.34 ? 6 : h < 0.50 ? 7 : h < 0.70 ? 8 : h < 0.85 ? 9 : 3;
}

const caja = ([a, b, c, d]) => `step(${a}.0, p.x) * step(p.x, ${c}.0) * step(${b}.0, p.y) * step(p.y, ${d}.0)`;
export const ZONA_GLSL = /* glsl */ `
float zonaReal(vec2 p) { return min(1.0, ${REAL.map(caja).join(' + ')}); }
float zonaOriente(vec2 p) { return ${caja(ORIENTE)}; }
`;

// ---------------------------------------------------------------- vereda (veredas.js)
// Trozo del sombreador de veredas: franjas nuevas. `suelo` es el tipo; deja el color en alb.
export const FRANJA_GLSL = /* glsl */ `
  else if (suelo > 4.5) {
    float mata = ruido(vXZ * 1.7), fino = ruido(vXZ * 7.0) - 0.5;
    if (suelo < 5.5) { // pasto regado y cortado
      alb = mix(vec3(0.040, 0.078, 0.020), vec3(0.070, 0.112, 0.030), mata) * (1.0 + 0.5 * grano + 0.7 * menudo);
    } else if (suelo < 6.5) { // pasto seco en matas; entre ellas, paja caída
      float macolla = ruido(vXZ * 12.0 + 3.0); // paja fina y, a manchones suaves, algo de verde
      alb = mix(vec3(0.098, 0.086, 0.044), vec3(0.150, 0.128, 0.062), macolla) * (0.9 + 0.2 * mata) * (1.0 + 0.45 * grano + 1.8 * menudo);
      alb = mix(alb, vec3(0.062, 0.080, 0.030), smoothstep(0.4, 0.85, ruido(vXZ * 1.3 + 23.0)) * 0.55);
    } else if (suelo < 7.5) { // cubresuelo: manto verde apagado con flores secas
      alb = mix(vec3(0.026, 0.052, 0.022), vec3(0.070, 0.098, 0.045), smoothstep(0.3, 0.7, ruido(vXZ * 4.5))) * (1.0 + 0.6 * grano + menudo);
      alb = mix(alb, vec3(0.13, 0.07, 0.07), smoothstep(0.78, 0.9, ruido(vXZ * 2.1 + 5.0)) * 0.6);
    } else if (suelo < 8.5) { // maicillo: grava fina clara, rastrillada a manchones
      alb = vec3(0.140, 0.118, 0.096) * (1.0 + 0.14 * mancha + 0.2 * grano + 1.5 * menudo + 0.12 * fino * cerca);
      alb = mix(alb, vec3(0.26, 0.245, 0.22), smoothstep(0.68, 0.8, ruido(vXZ * 23.0)) * (1.0 - smoothstep(0.015, 0.045, px))); // piedrecillas
    } else { // adocreto de 10 × 20 cm, trabado
      vec2 q = vEje / vec2(0.2, 0.1); q.x += 0.5 * mod(floor(q.y), 2.0);
      vec2 f = fwidth(vEje / vec2(0.2, 0.1)), g = 0.5 - abs(fract(q) - 0.5);
      float junta = (1.0 - smoothstep(0.03, 0.03 + max(f.x, f.y), min(g.x * 2.0, g.y))) * (1.0 - smoothstep(0.1, 0.4, max(f.x, f.y)));
      vec3 tono = ruido(vXZ * 0.047 + 9.0) > 0.55 ? vec3(0.175, 0.092, 0.070) : vec3(0.150, 0.140, 0.126);
      if (suelo > 9.5) tono = vec3(0.225, 0.178, 0.118); // color arena: el del colegio de la historia, visto en foto
      alb = tono * (1.0 + 0.22 * (azar(floor(q)) - 0.5) + 0.25 * mancha + 0.2 * grano) * (1.0 - 0.35 * junta);
    }
  }`;

// Paños de la vereda (reemplaza los de 1,2 m): baldosa de 40 en el centro, pastelón en barrios antiguos, hormigón en villas;
// paños reparados y, junto a algunos, la raíz que los levantó. Los límites de cada zona son supuestos.
export const VEREDA_GLSL = /* glsl */ `
    float centro = step(length(vXZ - vec2(14300.0, 43500.0)), 3200.0);
    float antiguo = (1.0 - centro) * step(length(vXZ - vec2(13300.0, 43500.0)), 7000.0);
    float pano = centro > 0.5 ? 0.4 : antiguo > 0.5 ? 0.6 : 1.2, ancho = antiguo > 0.5 ? 0.028 : 0.009;
    vec2 p = vEje / pano, f = fwidth(p), g = 0.5 - abs(fract(p) - 0.5);
    float lejos = 1.0 - smoothstep(0.08, 0.3, max(f.x, f.y));
    float junta = (1.0 - smoothstep(ancho / pano, ancho / pano + max(f.x, f.y), min(g.x, g.y))) * lejos * (1.0 - bandejon);
    vec3 base = mix(vec3(0.135, 0.128, 0.116), vec3(0.150, 0.138, 0.118), ruido(vXZ * 0.031));
    if (centro > 0.5) base = vec3(0.152, 0.146, 0.138);
    base *= 1.0 + 0.3 * step(9300.0, vXZ.x) * step(48700.0, vXZ.y) * step(vXZ.x, 13300.0) * step(vXZ.y, 52300.0); // sector de la historia: hormigón claro, según fotos
    alb = base * (1.0 + 0.34 * cuadra + 0.3 * mancha + 0.28 * grano) * (1.0 + (antiguo > 0.5 ? 0.2 : 0.09) * (azar(floor(p)) - 0.5) * (1.0 - bandejon) * lejos) * (1.0 - 0.3 * junta);
    vec2 rep = floor(vEje / vec2(2.4, 1.2)); float r = azar(rep + floor(vXZ / 90.0) * 7.0);
    if (r > 0.93 && bandejon < 0.5) alb = mix(alb, r > 0.965 ? vec3(0.085, 0.083, 0.078) : vec3(0.205, 0.196, 0.178), 0.65 * (1.0 - smoothstep(0.5, 2.0, max(f.x, f.y) * pano))); // paño reparado
    else if (r < 0.025) { // raíces: grietas que salen de un punto y el paño levantado, más claro a un lado y en sombra al otro
      vec2 d = (fract(vEje / vec2(2.4, 1.2)) - 0.5) * vec2(2.4, 1.2); float l = length(d * vec2(0.8, 1.3));
      float grieta = 1.0 - smoothstep(0.012, 0.03, abs(ruido(vXZ * 2.6) - 0.5) * 0.35);
      alb *= (1.0 + 0.22 * clamp(d.x + d.y, -0.6, 0.6) * (1.0 - smoothstep(0.2, 0.75, l))) * (1.0 - 0.45 * grieta * (1.0 - smoothstep(0.35, 0.8, l)) * cerca);
    }`;

// ---------------------------------------------------------------- terreno (shaders.js)
// Va después del suelo de patio y antes de pintar las calles. Usa de ahí: suelo, cls, s2, xz, dist, ov, road, trail, t2..t5,
// cvar, near, close, dRx, dRy, satP, planta.
export const SUELO_TERRENO = /* glsl */ `
  float urbS = 0.0; // cuánto se cubrió este punto
#define CON_SUELO
  { // entre la fachada y la calle (suelo_calle.js): sin tierra pelada salvo donde es real
    trail *= 1.0 - smoothstep(0.12, 0.19, ov.g) * (1.0 - smoothstep(0.38, 0.48, ov.g)); // la marca de banda no es una huella
    float urb = max(step(0.71, suelo.g), IS(5.0)) * (1.0 - IS(9.0)) * (1.0 - IS(12.0)) * (1.0 - zonaReal(xz));
    urb *= (1.0 - smoothstep(0.025, 0.06, s2)) * (1.0 - smoothstep(250.0, 900.0, dist)) * (1.0 - 0.75 * satP) * (1.0 - road); // bajo la calzada, nada: se transparentaba
    if (urb > 0.001) {
      float oriente = zonaOriente(xz), px = length(dRx) + length(dRy);
      float fino = (1.0 - smoothstep(0.02, 0.09, px));
      // matas: pasto seco (regado en el oriente) donde había tierra
      float mata = smoothstep(-0.25, 0.3, t2.w + t3.w * 0.8 + t4.w * 0.3);
      vec3 cubre = oriente > 0.5 ? mix(vec3(0.044, 0.078, 0.022), vec3(0.075, 0.108, 0.034), mata)
        : mix(mix(vec3(0.082, 0.078, 0.038), vec3(0.150, 0.126, 0.058), mata), vec3(0.046, 0.068, 0.024), smoothstep(-0.05, 0.3, t1.w * 0.8 - t2.w * 0.4 + t3.w * 0.3));
      cubre *= 1.0 + cvar * 0.2 + (t4.w * 0.55 + t5.w * 0.8) * close;
      float patio_ = step(0.75, suelo.g);
      // en el patio, solo los lotes que eran de tierra (gCod 4); en las orillas de la ciudad, todo lo que no es planta
      float donde = patio_ > 0.5 ? step(abs(gCod - 4.0), 0.5) : 1.0 - clamp((alb.g - alb.r) * 8.0, 0.0, 1.0);
      alb = mix(alb, cubre, urb * donde * 0.92);
      urbS = urb * max(donde, max(trail, step(0.12, ov.g)));
      // Banda junto a una calle de ciudad (overlay.js la marca en verde: 0,22 pasaje, 0,32 calle) y bermas de las anchas.
      float banda = smoothstep(0.12, 0.19, ov.g) * (1.0 - smoothstep(0.38, 0.48, ov.g));
      float pasaje = banda * (1.0 - smoothstep(0.25, 0.29, ov.g));
      float borde = max(banda, trail) * uShow.x;
      if (borde > 0.001) {
        float q = parcelHash(floor(xz / 70.0) + 31.0);
        vec3 maicillo = vec3(0.135, 0.114, 0.094) * (1.0 + (t4.w * 0.35 + t5.w * 0.5) * close);
        maicillo = mix(maicillo, vec3(0.26, 0.245, 0.22), smoothstep(0.34, 0.55, t5.x * 0.6 + t4.x * 0.55) * close); // piedrecillas
        vec3 losa = vec3(0.140, 0.134, 0.122) * (1.0 + 0.12 * (parcelHash(floor(xz / 1.8)) - 0.5) * (1.0 - smoothstep(0.3, 1.2, px)) + (t4.w * 0.14 + t5.w * 0.12) * close);
        vec2 j = 0.5 - abs(fract(xz / 1.8) - 0.5);
        losa *= 1.0 - 0.28 * (1.0 - smoothstep(0.006, 0.006 + px / 1.8, min(j.x, j.y))) * (1.0 - smoothstep(0.03, 0.14, px));
        vec3 asf = vec3(0.078, 0.075, 0.072) * (1.0 + (t4.w * 0.25 + t5.w * 0.25) * close);
        vec3 mat = pasaje > 0.5 || q < 0.3 ? losa : q < 0.72 ? maicillo : asf;
        alb = mix(alb, mat * (1.0 + cvar * 0.2), urb * min(1.0, borde * 1.3) * 0.96);
      }
      trail *= 1.0 - min(1.0, urb * 1.4); // la berma ya no se pinta como huella de tierra
    }
  }`;

// Desgaste de la calzada. Va después de pintar el asfalto y sus líneas, solo donde hay calzada y de cerca.
export const DESGASTE_GLSL = /* glsl */ `
  if (road > 0.5 && dist < 90.0) {
    float px = length(dRx) + length(dRy), ve = (1.0 - smoothstep(45.0, 90.0, dist)) * smoothstep(0.5, 0.9, road);
    float nitido = 1.0 - smoothstep(0.015, 0.07, px);
    // parches rectangulares de asfalto nuevo, más oscuros, con su borde sellado
    vec2 pc = floor(xz / vec2(7.0, 5.0)), pf = fract(xz / vec2(7.0, 5.0)) * vec2(7.0, 5.0);
    float h = parcelHash(pc + 91.0);
    if (h > 0.84) {
      vec2 c = vec2(1.4 + 4.2 * parcelHash(pc + 5.0), 1.2 + 2.6 * parcelHash(pc + 7.0)), m = vec2(0.45 + 1.6 * parcelHash(pc + 11.0), 0.35 + 0.8 * parcelHash(pc + 13.0));
      vec2 q = abs(pf - c) - m; float d = max(q.x, q.y);
      alb *= 1.0 - ve * (0.3 * (1.0 - smoothstep(-px, px, d)) + 0.3 * (1.0 - smoothstep(0.02, 0.02 + px, abs(d))) * nitido);
    }
    // grietas selladas: hilos negros que siguen el ruido, a tramos
    // una grieta transversal algo quebrada cada tanto, en x o en z según el cuadro (las calles van casi todas en esos ejes)
    vec2 gc = floor(xz / 9.0), gf = xz - gc * 9.0;
    if (parcelHash(gc + 61.0) < 0.45) {
      vec2 u = parcelHash(gc + 67.0) < 0.5 ? gf : gf.yx;
      float corre = abs(u.x - 4.5 - 2.5 * (parcelHash(gc + 71.0) - 0.5) - t3.w * 0.35 - t5.w * 0.06);
      float hilo = (1.0 - smoothstep(0.008, 0.008 + px * 0.7, corre)) * (1.0 - smoothstep(2.2, 4.0, abs(u.y - 4.5)));
      alb *= 1.0 - 0.5 * hilo * nitido * ve;
    }
    // tapas de cámara, hoyos chicos y manchas de aceite: a lo más una cosa por cuadro de 11 m
    vec2 cc = floor(xz / 11.0), cf = xz - cc * 11.0;
    float k = parcelHash(cc + 203.0);
    vec2 d = cf - 1.5 - 8.0 * vec2(parcelHash(cc + 17.0), parcelHash(cc + 29.0));
    if (k < 0.22) { // tapa de fierro de 62 cm con su aro de hormigón
      float l = length(d);
      alb = mix(alb, vec3(0.105, 0.098, 0.088), (1.0 - smoothstep(0.42 - px, 0.42 + px, l)) * ve * nitido);
      alb = mix(alb, vec3(0.040, 0.036, 0.033) * (1.0 + 0.5 * step(0.5, fract((d.x + d.y) * 9.0)) * step(0.5, fract((d.x - d.y) * 9.0))), (1.0 - smoothstep(0.31 - px, 0.31 + px, l)) * ve);
    } else if (k < 0.30) { // hoyo chico, con el ripio a la vista
      float l = length(d * vec2(1.0, 1.5)) + t5.w * 0.14;
      alb = mix(alb, vec3(0.085, 0.075, 0.060) * (1.0 + t5.w), (1.0 - smoothstep(0.20, 0.23 + px, l)) * ve * nitido);
      alb *= 1.0 - 0.4 * (1.0 - smoothstep(0.0, 0.035 + px, abs(l - 0.23))) * ve * nitido;
    } else if (k < 0.52) // aceite
      alb *= 1.0 - 0.35 * (1.0 - smoothstep(0.1, 0.75, length(d * vec2(0.7, 1.1)) + t4.w * 0.35)) * ve;
  }`;
