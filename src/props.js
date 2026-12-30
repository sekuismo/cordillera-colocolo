// Vegetación, rocas y construcciones instanciadas alrededor de la cámara: es lo que da la escala humana al paisaje.
// La distribución es determinista (hash por celda). Qué crece en cada punto lo decide la cobertura de suelo real
// (ESA WorldCover + polígonos OSM) cruzada con altitud, pendiente y exposición, siguiendo la vegetación de la zona central:
//   nativa   → espinal en el valle; bosque esclerófilo (quillay, litre, peumo) en laderas y quebradas; quiscos en las
//              laderas que miran al norte; ciprés de la cordillera en umbrías altas; neneo y coirón en el piso andino;
//              llareta sobre los 3.000 m; vegas verdes en los humedales de altura.
//   plantada → álamos en hilera en los campos, eucaliptos y pinos en plantaciones, frutales y viñas en cuadrícula,
//              árboles de calle y parque en la ciudad. Lo caduco amarillea en otoño y queda pelado en invierno;
//              lo nativo es siempre verde: esa es la gracia del bosque esclerófilo.
import { rutaZona, sumaPoniente } from './poniente.js';
import * as THREE from 'three';
import { tipoBajo, TIPOS_GLSL, MODULO } from './fachadas_tipos.js';
import { COMMON_VERT, ATMOS_GLSL, PROFUNDO_FRAG } from './shaders.js';
import { PAREDES, COMUNES } from './pueblos.js';
import { casaDe, pegadas, TECHO_GLSL, CASAS_GLSL } from './casas_tipos.js';
import { APAGADO as SIN_CASAS2, casa2, clave as clave2, completa as completa2, piezas as piezas2, C2_VERT, C2_FRAG } from './casas_2.js';
import { tonoVisto } from './muro_color.js';
import { fichaDe } from './casas_fichas.js';
import { MARCA, CARAS, antetecho, esLocal, LOCAL_VERT, LOCAL_GLSL } from './frentes_local.js';
import { anotar, cuadra, frente, jardin, choque, barre } from './cierros.js';
import { cierroVisto } from './cierros_vistos.js';
import { marcaMuros, rayas, MUROS_VARY, MUROS_VERT, MUROS_FRAG } from './muros_vivos.js';
import { portones, porton, FIJO } from './portones.js';
import { entradas } from './entradas.js';
import { cargaPaso, alLado } from './paso.js';
import { rejas, hayRejas, reparte } from './rejas.js';
import { zonaRural, cierreRural } from './zonas_rurales.js';
import { hilera } from './hileras.js';
import { zocalo } from './zocalos.js';
import { cargaGalpones, GALPON_VERT, GALPON_GLSL } from './galpones.js';
import { menosDe } from './dist.js';
import { turno } from './turno.js';
import { ARBOLADO, MAXC, META, especieCalle, calleDe, vueltasAncho, viste, geoBase } from './arbolado.js';
import { COPA_VERT, MATA_VERT, ALTO_VERT, HOJAS_FRAG, COLOR_FRAG, LUZ_FRAG } from './arbolado_glsl.js';

const TYPES = [
  { key: 'pasto', cell: 6, range: 60, per: 14, max: 9000 },
  { key: 'roca', cell: 12, range: 170, per: 3, max: 1500, lod: 55 },
  { key: 'arbusto', cell: 14, range: 300, per: 4, max: 5000, lod: 70 },   // lod: distancia (m) desde la que se usa la malla liviana
  { key: 'arbol', cell: 26, range: 560, per: 4, max: 5000, liviano: 2500, lod: 120 },  // max: un bosque de parque pasa de los 5.000 a 560 m
  { key: 'quisco', cell: 26, range: 420, per: 2, max: 1500 },
  { key: 'casa', cell: 15, range: 560, per: 1, max: 6000 },
  { key: 'alto', cell: 6, range: 520, per: 1, max: 7000, lod: 80 },  // árboles columnares o cónicos; lod 80: copa barata de lejos
  { key: 'vid', cell: 9, range: 190, per: 3, max: 6000 },    // hileras de parra
  { key: 'reja', cell: 15, range: 170, per: 0, max: 5000 },  // cierros de antejardín: solo salen de los edificios reales (ver _step y cierros.js)
  { key: 'palma', cell: 26, range: 560, per: 0, max: 1500 },  // palmeras: solo donde el dato dice que hay una (ver _step)
];
const rehacer = (t) => { t.cx = NaN; t.desde = 0; }; // se borraron celdas: hay que volver a buscarlas todas
const VACIA = new Float32Array(0); // celda sin nada: una sola para todas (no se puede escribir en ella)
// Sobre esta altitud del terreno (m s. n. m.) no se dibuja ningún árbol de los datos; los inventados ya se acaban a
// los 2.300. Los datos no se tocan: con Infinity vuelven a verse.
const TOPE_ARBOLES = 2600;
// Especies (data/arboles_formas.json): cada forma con dato se vuelve [tipo de malla, variante] y sus parámetros van en
// tablas al shader. Las variantes 0, 1, 2 y 4 de las copas son las del paisaje (espino, esclerófilo, peumo, caduco).
const MAXP = 8;
function tablas(formas) {
  const v3 = (n) => Array.from({ length: n }, () => new THREE.Vector3()), v4 = (n, ...d) => Array.from({ length: n }, () => new THREE.Vector4(...d));
  const u = { uCopa: { value: v4(MAXC, 1, 1, 1, 0) }, uHoja: { value: v4(MAXC, 0.27, 0, 0, 0) }, uVerdeA: { value: v3(MAXC) }, uVerdeB: { value: v3(MAXC) }, uOtono: { value: v3(MAXC) },
    uPalma: { value: v4(MAXP, 1, 1, 5, 0) }, uCorteza: { value: v3(MAXP) }, uPalmaA: { value: v3(MAXP) }, uPalmaB: { value: v3(MAXP) } };
  let copa = 5, palma = 0;
  const altos = new Map(); // 'tipo:variante' → [alto mínimo, alto máximo] en metros
  const especies = (formas || []).map((f) => {
    const e = elige(f);
    if (e && f.alto) altos.set(e[0] + ':' + e[1], f.alto);
    return e;
  });
  function elige(f) {
    if (f.kind !== undefined) return [f.tipo === 'cono' ? 6 : 3, f.kind];
    if (f.tipo === 'palma' && palma < MAXP) {
      u.uPalma.value[palma].set(f.tronco, f.corona, f.anillos, 0); u.uCorteza.value[palma].fromArray(f.corteza);
      u.uPalmaA.value[palma].fromArray(f.verde[0]); u.uPalmaB.value[palma].fromArray(f.verde[1]);
      return [9, palma++];
    }
    if (f.tipo === 'copa' && copa < MAXC) {
      u.uCopa.value[copa].set(f.ancho[0], f.ancho[1], f.aplana, f.caduco ? 1 : 0); u.uHoja.value[copa].set((f.huecos ?? 0.27) * (ARBOLADO ? 0.45 : 1), f.parches ? 1 : 0, f.flor && !f.pintas ? 1 : 0, f.cae ? -1 : f.pintas || 0);
      u.uVerdeA.value[copa].fromArray(f.verde[0]); u.uVerdeB.value[copa].fromArray(f.verde[1]); u.uOtono.value[copa].fromArray(f.flor || f.otono || f.verde[0]);
      return [3, copa++];
    }
    return null; // tipo desconocido o tabla llena: ese árbol queda como uno sin especie
  }
  return { uniforms: u, especies, altos };
}
// Radio (m) y densidad máxima de construcciones alrededor de cada localidad OSM, según su tipo.
const URBAN = { ciudad: [4500, 1], pueblo: [950, 0.85], barrio: [1500, 0.8], villa: [430, 0.7], caserio: [150, 0.5] };

// ?profundo=0: como antes, todas las casas y cierros con la profundidad por vértice.
const CERCA = !(typeof location !== 'undefined' && /[?&]profundo=0/.test(location.search)), CERCA_M = 30 + 10.6; // m; 10,6 es la media diagonal de la celda de 15
const VERT = /* glsl */ `
${COMMON_VERT}
${MUROS_VARY}
attribute vec4 iPR;   // posición relativa al ancla (xyz) y rotación en Y
attribute vec2 iSV;   // escala y semilla de variación
uniform vec3 uCamRel; // cámara relativa al ancla
uniform vec2 uAnchor, uCoreSize;
uniform float uTime, uRange;
uniform vec3 uLeaf; // x: hoja en los caducos (0 = invierno), y: color de otoño, z: floración
uniform sampler2D uCoreAlb, uShadow;
#if TYPE == 5
${TECHO_GLSL}
${LOCAL_VERT}
${GALPON_VERT}
#ifdef CASAS2
${C2_VERT}
#endif
#endif
#if TYPE == 3
uniform vec4 uCopa[${MAXC}]; // x, y: ancho abajo y arriba; z: aplanado vertical; w: caduca (tabla de especies, desde la 5)
#ifdef ARBOLADO
uniform vec4 uHoja[${MAXC}];
#endif
varying float vDentro;  // 1: la cámara está metida en la copa de este árbol
#endif
#if TYPE == 9
uniform vec4 uPalma[8]; // x: grosor del tronco, y: tamaño de la corona, z: anillos por metro
#endif
#if TYPE == 3 || TYPE == 9 || (TYPE == 6 && ALAMO_CERCA)
attribute vec4 aC;    // hojas: x, y = esquina o coordenada en la hoja; z = medio ancho de la mata; w = su tono (< 0: corazón de la copa; 2 = fuste del álamo)
varying vec4 vCard;
#endif
#if TYPE == 9
varying float vVeta;
#endif
#if TYPE == 5
uniform highp sampler2DArray uSat; // imagen de alta resolución (sat.js): de ahí sale el color real de cada techo
uniform vec4 uSatA[3];
uniform vec3 uSatB[3];
varying vec4 vRoof;
attribute float iPie;   // metros que baja el muro para llegar al suelo (zocalos.js)
varying vec2 vPie;      // altura sobre el origen de la casa (m); 1 si lleva zócalo
const float MODULO_PANO[${MODULO.length}] = float[${MODULO.length}](${MODULO.map((m) => m.toFixed(1)).join(', ')});
flat varying float vCod; // fachada de 3 y 4 pisos (fachadas_tipos.js); 0 si es casa
varying float vPano; // paños a lo largo del muro
varying float vTipo;
varying float vMat; // material del edificio (materiales.js): 1 + tono × 10 + color de techo; 0 si no hay dato
#endif
varying vec3 vRel, vN, vGround;
varying vec2 vUv;
flat varying float vVar; // semilla de la instancia: sin interpolar, o el hash de puertas y ventanas sale distinto en cada píxel (NVIDIA)
varying float vShade, vAlong;
void main() {
  vec3 p = position, nl = normal;
  vAlong = 0.0;
  vec2 fl = vec2(0.0);
  float fade = 1.0 - smoothstep(uRange * 0.72, uRange, length(iPR.xyz - uCamRel)); // se encoge al borde del alcance: sin "pop"
  float kind = floor(iSV.y), crown = step(0.5, uv.x);
  vec2 sway = vec2(sin(uTime * 0.9 + iPR.x * 0.2), cos(uTime * 0.7 + iPR.z * 0.2)) * 0.03 * crown;
  #if TYPE == 0
    p.xz += uv.y * uv.y * vec2(sin(uTime * 1.7 + iPR.x * 0.6), cos(uTime * 1.3 + iPR.z * 0.6)) * 0.07;
    p *= iSV.x * fade * vec3(1.0, 0.7 + fract(iSV.y) * 0.6, 1.0);
  #elif TYPE == 1
    p *= iSV.x * fade * vec3(1.0, 0.55 + fract(iSV.y * 7.3) * 0.45, 0.7 + fract(iSV.y * 3.1) * 0.5);
  #elif TYPE == 2
    // 0 matorral esclerófilo · 1 neneo (cojín bajo) · 2 llareta (cojín plano) · 3 frutal
    float sy = kind < 0.5 ? 0.85 + fract(iSV.y * 5.7) * 0.4 : kind < 1.5 ? 0.6 : kind < 2.5 ? 0.3 : 1.3;
    if (kind > 2.5) { // frutal: copa redondeada irregular, no rombo; las hileras no se mueven
      float t = clamp(p.y / 1.05, 0.0, 1.0);
      float ang = atan(p.z, p.x);
      float r = 1.0 + 0.16 * sin(ang * 5.0 + iSV.y * 13.0) * smoothstep(0.22, 0.85, t);
      r *= 1.0 - 0.08 * sin(ang * 3.0 + iSV.y * 7.1) * t;
      p.xz *= mix(0.20, r, smoothstep(0.04, 0.20, t));
      p.xz += uv.y * sway;
    }
    p *= iSV.x * fade * vec3(1.0, sy, 1.0);
  #elif TYPE == 3
    // 0 espino (copa ancha y aplanada) · 1 quillay/litre · 2 peumo · 4 árbol urbano caduco
    // De 5 en adelante: especies con dato (data/arboles_formas.json)
    vec3 shape = kind < 0.5 ? vec3(1.25, 0.82, 1.25) : vec3(1.0, 0.9 + fract(iSV.y * 5.7) * 0.35, 1.0);
    vec4 esp = uCopa[int(kind)];
    float deciduo = kind > 4.5 ? esp.w : step(3.5, kind), anchura = 1.0 + 0.12 * mod(floor(iPR.w / 6.2831853), 16.0);
    if (crown > 0.5) { // cada especie deforma la misma copa sin mover su punta: la altura del árbol no cambia
      float t = clamp((p.y - 0.9) / 1.75, 0.0, 1.0);
      p.xz *= kind > 4.5 ? mix(esp.x, esp.y, t) : kind > 3.5 ? 0.96 : 1.0;
      p.xz *= anchura;
      if (kind < 2.5) p.y = 2.65 - (2.65 - p.y) * 1.18;     // nativos: la copa baja casi hasta el suelo
      else if (kind > 4.5) p.y = 2.65 - (2.65 - p.y) * esp.z;
    }
    else if (anchura > 1.05) p.xz *= p.y < 1.1 ? 0.55 : 0.8; // copa ancha sin engordar el tronco
    if (crown > 0.5) { // no hay dos iguales: la copa se estira en un eje y se ladea
      float a1 = fract(iSV.y * 13.7), a2 = fract(iSV.y * 29.3), alto = smoothstep(1.2, 2.3, p.y);
      p.xz *= vec2(0.84 + 0.32 * a1, 1.16 - 0.32 * a1);
      p.xz += (vec2(a2, fract(iSV.y * 41.9)) - 0.5) * 0.4 * alto;
    }
    p.xz += uv.y * sway;
    p.xz *= mix(1.0, 0.6, crown * deciduo * (1.0 - uLeaf.x)); // sin hojas queda solo el ramaje
    p *= iSV.x * fade * shape;
${COPA_VERT}
  #elif TYPE == 5
    // Hastial (el triángulo de cada extremo): es muro, no techo. Va a plomo con él y el techo queda de alero.
    float kc = iSV.x < 0.0 ? floor(floor(max(0.0, floor(0.02 - iPR.w / 6.2831853)) / 200.0 + 0.001) - 9.5) : -1.0; // tipo de casa (casas_tipos.js); desde 19, fachada de local (frentes_local.js)
    bool deLocal = kc > 18.5;
    bool gal = iSV.x < 0.0 && iTipo > 0.5; vG = 0.0; // galpón (galpones.js)
    #ifdef CASAS2 // casas con ficha (casas_2.js): van en su propia malla, y aquí no llega ningún local ni galpón
    deLocal = gal = false; int c2 = int(iTipo + 0.5) - 2; vC2 = float(c2);
    vCara2 = abs(normal.x) > 0.5 ? (normal.x > 0.0 ? 0.0 : 1.0) : normal.z > 0.0 ? 2.0 : 3.0;
    #endif
    float hastial = (deLocal ? 0.0 : 1.0) * step(0.5, uv.x) * step(0.5, abs(normal.x)) * (iSV.x < 0.0 && (gal || mod(-iSV.x, 1000.0) < 80.0) ? 1.0 : 0.0); // solo de menos de 8 m: uno ancho y bajo pintado de muro parece techo de otro color
    #ifdef CASAS2
    hastial *= step(uv.x, 1.5); // las piezas de cerca no son hastial
    #endif
    if (hastial > 0.5) p.x = sign(p.x) * 3.5;
    if (iSV.x < 0.0) { // edificio real (zones.js): el rectángulo de su huella, con sus pisos (o un estimado)
      float q = -iSV.x, L = floor(q / 1000.0) * 0.1, Wd = (q - floor(q / 1000.0) * 1000.0) * 0.1;
      // Ninguna casa mide lo mismo que la del lado: la altura del muro y la pendiente del techo varían de una a otra.
      float floors = iSV.y < 0.95 ? mix(0.68, 0.84, iSV.y / 0.94) : max(1.0, floor(iSV.y)), H = floors * 2.9 + 0.3 + (floors < 2.5 ? (fract(iSV.y * 7.31) - 0.35) * 0.9 : 0.0);
      // Casas con techo a dos aguas; galpones y naves, con poca pendiente; de 3 pisos para arriba, techo plano.
      float roofK = floors > 2.5 ? 0.04 : Wd < 13.0 ? min(1.2, Wd / 5.4) * (0.7 + 0.55 * fract(iSV.y * 3.17)) : min(2.2, Wd * 0.07);
      roofK = techoTipo(kc < 0.0 ? 0 : kc > 14.5 ? (iSV.y >= 2.0 ? 3 : 5) : kc > 13.5 ? 5 : kc > 12.5 ? 1 : kc > 11.5 ? 2 : int(mod(kc, 6.0)) + 1, Wd, roofK); if (kc > 12.5 && kc < 13.5) H *= 1.3; // 12: la casa pareada de epoca.js
      #ifdef CASAS2
      roofK = pend2(c2, Wd);
      #endif
      if (gal) { altoGalpon(L, Wd, iSV.y, H, roofK); vG = H - 0.5; if (uv.x > 0.5) p.xz = clamp(p.xz, -vec2(3.5 + 2.45 / L, 2.7 + 1.9 / Wd), vec2(3.5 + 2.45 / L, 2.7 + 1.9 / Wd)); } // alero de 35 cm: en 60 m de largo salía varios metros
      if (deLocal) { // muro a plomo hasta el antetecho y techo plano, sin alero
        float alto = H + 0.65 + 0.5 * fract(iSV.y * 5.7);
        if (uv.x > 0.5) { p.x = sign(p.x) * 3.5; p.z = clamp(p.z, -2.7, 2.7); }
        p.y = uv.x > 0.5 ? alto + 0.03 + (p.y - 2.7) * 0.08 : position.y > 1.0 ? alto : p.y / 2.7 * H;
      } else p.y = uv.x > 0.5 ? H + (p.y - 2.7) * roofK : p.y / 2.7 * H;
      p *= fade * vec3(L / 7.0, 1.0, Wd / 5.4);
      vAlong = abs(normal.x) > 0.5 ? p.z : p.x; // metros a lo largo del muro: para repartir las ventanas
      if (gal) vPano = abs(normal.x) > 0.5 ? Wd : L; // largo de la cara
      #ifdef CASAS2
      vH2 = max(1.0, H - 0.5);
      if (uv.x > 2.5) { pieza2(p, nl, uv.x, position, c2, L, Wd, H, roofK, floors); p *= fade; } // piezas de cerca
      #endif
    } else {
      float tall = floor(iSV.y); // pisos extra: edificios en el centro de las ciudades
      p *= iSV.x * fade * vec3(1.0 + tall * 0.05, 1.0 + tall * 0.9, 1.0 + tall * 0.05);
    }
    // Zócalo: el borde de abajo del muro baja hasta el suelo. La altura de la fachada se estira lo mismo, y así puerta y ventanas no se mueven.
    float bajo = step(position.y, -0.1) * iPie * fade, altura = uv.y;
    if (bajo > 0.0) { altura *= (p.y - bajo) / p.y; p.y -= bajo; }
    vPie = vec2(p.y / max(fade, 0.01), step(0.001, iPie));
  #elif TYPE == 6
    // 0 álamo de campo · 1 ciprés · 2 eucalipto · 3 pino · 4 álamo rural (zona con "alamos")
    float rural = step(3.5, kind) * step(kind, 4.5);
    float alamoK = max(rural, 1.0 - step(0.5, kind));
    float cone = step(0.5, kind) * step(kind, 1.5) + step(2.5, kind) * step(kind, 3.5);
    float width = kind < 0.5 ? mix(0.55, 0.82, fract(iSV.y * 11.3)) : kind < 1.5 ? 0.7 : kind < 2.5 ? 0.85 : rural > 0.5 ? mix(0.55, 0.82, fract(iSV.y * 11.3)) : 1.0;
    float card = 0.0;
    #if ALAMO_CERCA
    float pieA = step(1.5, aC.w);
    card = step(0.001, aC.z);
    float aFar = smoothstep(48.0, 78.0, length(iPR.xyz - uCamRel));
    if (alamoK < 0.5 && (card > 0.5 || pieA > 0.5)) { p = vec3(0.0); fade = 0.0; }
    else if (alamoK > 0.5 && card < 0.5 && pieA < 0.5 && crown < 0.5 && aFar < 0.97) { p = vec3(0.0); fade = 0.0; }
    else if (alamoK > 0.5 && card < 0.5 && pieA < 0.5 && crown > 0.5) { p *= aFar; if (aFar < 0.08) { p = vec3(0.0); fade = 0.0; } }
    #endif
    float wob = 1.0;
    if (alamoK > 0.5 && crown > 0.5) {
      float ang = atan(p.z, p.x);
      wob = 0.80 + 0.28 * sin(ang * 5.0 + iSV.y * 17.0) * (1.0 - uv.y * 0.5);
      wob *= 0.86 + 0.24 * fract(sin(uv.y * 31.0 + iSV.y * 9.1) * 43758.5);
      wob *= mix(1.0, 0.52, smoothstep(0.62, 1.0, uv.y));
    }
    p.xz *= mix(1.0, width * wob * mix(1.0, mix(1.5, 0.12, smoothstep(0.25, 1.0, uv.y)), cone), crown * (1.0 - card));
    p.xz += uv.y * sway * 2.0;
    p *= iSV.x * fade * vec3(1.0, 0.9 + fract(iSV.y * 5.7) * 0.25, 1.0);
${ALTO_VERT}
  #elif TYPE == 7
    p *= fade * vec3(1.0, mix(0.62, 1.0, uLeaf.x), 1.0); // podada en invierno
  #elif TYPE == 8
    p *= vec3(iSV.x, 2.6, 1.0); fl = vec2(p.x + iSV.x * 0.5, p.y - 0.15); p *= fade; // cierro: iSV.x metros de largo; el alto lo recorta cada dibujo. 15 cm van bajo el suelo
  #elif TYPE == 9
    p.xz *= uv.x < 0.5 ? uPalma[int(kind)].x : uPalma[int(kind)].y;
    p.xz += uv.x > 0.5 ? aC.y * aC.y * sway * 2.0 : vec2(0.0);
    p *= iSV.x * fade;
  #else
    p *= iSV.x * fade * vec3(1.0, 0.85 + fract(iSV.y * 5.7) * 0.4, 1.0);
  #endif
  float giro = iPR.w;
  #if TYPE == 5
    vMat = max(0.0, floor(0.02 - giro / 6.2831853)); giro += 6.2831853 * vMat; vCod = 0.0; vTipo = 0.0; if (vG < 0.1) vPano = 0.0;
    if (vMat > 1999.5) { // desde las 2000 vueltas, tipo de casa (1 a 6, y 8 más si su tono se vio en una foto)
      float k = floor((vMat + 0.5) / 200.0); vMat -= 200.0 * k; k -= 10.0; vTipo = k < 5.5 ? k + 1.0 : k < 11.5 ? k + 3.0 : k < 12.5 ? 18.0 : k < 13.5 ? 17.0 : k < 14.5 ? 21.0 : 32.0 + 8.0 * (k - 15.0) + (iSV.y >= 2.0 ? 3.0 : 5.0); // 18, 17, 21: tipos 2, 1 y 5 con la marca de epoca.js; desde 32, sus clases 6 en adelante
    }
    if (vG > 0.1) vTipo = 0.0;
    if (vTipo > 63.5) { float q = -iSV.x, L = floor(q / 1000.0); vPano = caraLocal(mod(floor((vTipo - 32.0) / 8.0 + 0.01) - 4.0, 11.0), normal) ? (abs(normal.x) > 0.5 ? q - L * 1000.0 : L) * 0.1 : 0.0; } // largo de la cara que da a la calle
    if (vMat > 199.5) { // cada 200 vueltas, un tipo de fachada
      float q = -iSV.x, L = floor(q / 1000.0) * 0.1, W = (q - floor(q / 1000.0) * 1000.0) * 0.1, tp = floor(vMat / 200.0); vMat -= 200.0 * tp; tp -= 1.0;
      float lado = step(0.5, abs(normal.x)), largo = mix(L, W, lado), n = max(1.0, floor(largo / MODULO_PANO[int(tp)] + 0.5));
      float testero = step(min(L, W), 0.75 * max(L, W)) * step(largo, min(18.0, max(L, W) - 0.01));
      if (vG < 0.1) vPano = (0.5 + (normal.z * position.x / 7.0 - normal.x * position.z / 5.4)) * n;
      if (vG < 0.1) vCod = tp + 16.0 * testero + 64.0 * floor(fract(iSV.y * 57.31) * 32.0) + 2048.0 * min(127.0, floor(largo / n * 20.0 + 0.5)) + 262144.0 * floor(iSV.y);
    } // el material viaja en las vueltas completas del giro (ver _step)
    #ifdef CASAS2
    vPano = vCara2 < 1.5 ? mod(-iSV.x, 1000.0) * 0.1 : floor(-iSV.x / 1000.0) * 0.1; // largo de esta cara
    #endif
  #endif
  float c = cos(giro), s = sin(giro);
  p = vec3(c * p.x + s * p.z, p.y, -s * p.x + c * p.z);
  vN = vec3(c * nl.x + s * nl.z, nl.y, -s * nl.x + c * nl.z);
  vec3 wp = p + iPR.xyz;
${MUROS_VERT}
  #if TYPE == 3 || TYPE == 9 || (TYPE == 6 && ALAMO_CERCA)
    vCard = aC;
  #endif
  #if defined(ARBOLADO) && TYPE == 3
    if (crown < 0.5 && aC.w < 2.5) vCard.xy = vec2(p.y, marcas); // tronco: altura y marcas (la cal)
  #endif
  #if TYPE == 3
    float ancha = anchura * iSV.x * (kind < 0.5 ? 1.25 : kind > 4.5 ? max(uCopa[int(kind)].x, uCopa[int(kind)].y) : 1.0);
    vec3 dc = uCamRel - iPR.xyz - vec3(0.0, 1.8 * iSV.x, 0.0);
    vDentro = 1.0 - smoothstep(1.0, 1.35, length(vec3(dc.x / (1.35 * ancha), dc.y / (1.1 * iSV.x), dc.z / (1.35 * ancha))));
  #endif
  #if TYPE == 9
    vVeta = uPalma[int(kind)].z;
  #endif
  #if TYPE == 3
    if (aC.z > 0.0) { // mata de hojas: un cuadrado que siempre mira a la cámara (se recorta en el fragment shader)
      vec3 dir = normalize(wp - uCamRel), rt = normalize(vec3(-dir.z, 0.0, dir.x) + vec3(1e-5, 0.0, 0.0)), upc = cross(rt, dir);
${MATA_VERT}
      wp += (rt * aC.x * grande.x + upc * aC.y * grande.y) * aC.z * step(0.15, fract(aC.w * 7.31 + iSV.y * 3.7)) * iSV.x * fade * (0.5 + 0.5 * anchura) * mix(1.0, mix(0.3, 1.0, uLeaf.x), deciduo);
    }
  #endif
  #if TYPE == 6 && ALAMO_CERCA
    if (aC.z > 0.0) {
      vec3 dir = normalize(wp - uCamRel), rt = normalize(vec3(-dir.z, 0.0, dir.x) + vec3(1e-5, 0.0, 0.0)), upc = cross(rt, dir);
      float aFar = smoothstep(48.0, 78.0, length(iPR.xyz - uCamRel));
      float cerca = 1.0 - smoothstep(1.8, 4.0, length(iPR.xyz - uCamRel));
      wp += (rt * aC.x + upc * aC.y) * aC.z * iSV.x * fade * (1.0 - aFar) * mix(1.0, 0.40, cerca);
    }
  #endif
  vRel = wp - uCamRel; vUv = uv; vVar = iSV.y;
  #if TYPE == 5
    vUv.y = altura; if (hastial > 0.5) vUv.x = 2.0; // hastial
  #endif
  #if TYPE == 8
    vUv = fl; // metros a lo largo y altura
  #endif
  vGround = textureLod(uCoreAlb, (uAnchor + iPR.xz) / uCoreSize, 2.0).rgb;
  vShade = textureLod(uShadow, (uAnchor + iPR.xz) / uCoreSize, 0.0).r; // color del suelo donde está parada
  #if TYPE == 5
    // El techo toma el color que tiene en la foto, promediado sobre unos metros alrededor del centro de la casa.
    vRoof = vec4(0.0);
    for (int i = 1; i >= 0; i--) if (uSatB[i].z > 0.5) {
      vec2 dt = (iPR.xz - uCamRel.xz) * uSatA[i].zw, q = abs(dt + uSatB[i].xy);
      if (max(q.x, q.y) < 3.4) { vec4 s = textureLod(uSat, vec3((uSatA[i].xy + dt) / 8.0, float(i)), i == 0 ? 3.0 : 1.0); if (s.a > 0.9) vRoof = vec4(s.rgb / s.a, 1.0); }
    }
  #endif
  #if TYPE == 6
    if (fade < 0.001) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  #endif
  gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(wp, 1.0));
}`;

const FRAG = /* glsl */ `
${ATMOS_GLSL}
${PROFUNDO_FRAG}
uniform vec3 uCamRel;
uniform float uCamY, uNear;
${MUROS_VARY}
${MUROS_FRAG}
varying vec3 vRel, vN, vGround;
varying vec2 vUv;
flat varying float vVar; // semilla de la instancia: sin interpolar, o el hash de puertas y ventanas sale distinto en cada píxel (NVIDIA)
varying float vShade, vAlong;
#if TYPE == 3 || TYPE == 9 || (TYPE == 6 && ALAMO_CERCA)
varying vec4 vCard;
#endif
#if TYPE == 3
uniform vec4 uHoja[${MAXC}]; // x: huecos entre las hojas, y: corteza a parches
uniform vec4 uCopa[${MAXC}];
uniform vec3 uVerdeA[${MAXC}], uVerdeB[${MAXC}], uOtono[${MAXC}];
#endif
#if TYPE == 3
varying float vDentro;
#endif
#if TYPE == 9
uniform vec3 uCorteza[8], uPalmaA[8], uPalmaB[8];
varying float vVeta;
#endif
#if TYPE == 5
varying vec4 vRoof;
varying vec2 vPie;
flat varying float vCod;
varying float vPano;
varying float vMat, vTipo;
uniform vec3 uTecho[10];
flat varying float vG;
#endif
// Hash sin seno: el moteado del follaje llama a esto 16 veces por píxel.
float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
#if TYPE == 5
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
${TIPOS_GLSL}
const vec3 PAL[${PAREDES.length}] = vec3[${PAREDES.length}](${PAREDES.map((p) => `vec3(${p.map((c) => c.toFixed(3)).join(', ')})`).join(', ')});
#ifndef BOCETO
${CASAS_GLSL}
#ifdef CASAS2
${C2_FRAG}
#else
${LOCAL_GLSL}
${GALPON_GLSL}
#endif
#endif
#endif
void main() {
  // La cámara en tercera persona se mete a cada rato dentro de un arbusto o una copa: lo que queda a menos de
  // ~2 m se deshace en un tramado en vez de tapar toda la pantalla.
  // Arbustos y copas, además, se deshacen en todo el tramo entre la cámara y el animal (uNear): nunca lo tapan.
  HONDURA
  float dcam = length(vRel);
  #if TYPE == 2 || TYPE == 3 || TYPE == 6 || TYPE == 9
    float nearD = max(2.3, uNear);
  #else
    float nearD = 2.3;
  #endif
  float near0 = 0.5;
  #if TYPE == 3
    if (vUv.x >= 0.5) { near0 = mix(near0, 4.5, vDentro); nearD = mix(nearD, max(nearD, 8.0), vDentro); } // dentro de una copa se abre antes: no tapa la pantalla
  #endif
  float dither = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  if (dcam < nearD && (dcam - near0) / (nearD - near0) < dither) discard;
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  vec3 col; float wrap = 0.0, sol = 1.0;
  vec3 wp = vRel + uCamRel;
  float kind = floor(vVar), v = fract(vVar);
  #if TYPE == 3
  // Recorte de hojas, antes que todo lo demás: buena parte de los píxeles de una mata se bota, y así no se calculan. Los huecos se
  // cierran con la distancia: de lejos centellearían, y así el paso a la malla liviana no se nota.
  float tono = 1.0;
  if (vUv.x >= 0.5) {
    float lejos = smoothstep(35.0, 115.0, dcam);
    if (vCard.z > 0.0) {
      vec2 q = vCard.xy;
      #ifdef ARBOLADO
      const float finura = 1.4; // las matas son más grandes: las hojas, del mismo porte
      #else
      const float finura = 1.0;
      #endif
      float fino = 1.0 - smoothstep(14.0, 55.0, dcam), tope = 0.82 + 0.08 * lejos, resto = 0.35 * (1.0 - lejos) + 0.55 * fino; // resto: lo más que pueden bajar los ruidos que faltan
      float borde = dot(q, q) + (vnoise(vec3(q * 5.6 * finura, vCard.w * 37.0)) - 0.5) * 1.5;
      if (borde - resto > tope) discard;
      float n2 = vnoise(vec3(q * 15.0 * finura, vCard.w * 91.0)); borde += (n2 - 0.5) * 0.7 * (1.0 - lejos);
      if (borde - 0.55 * fino > tope) discard;
      float n3 = fino > 0.0 ? vnoise(vec3(q * 31.0, vCard.w * 53.0)) : 0.5; // de cerca, hojas sueltas y no manchones
      if (borde + (n3 - 0.5) * 1.1 * fino > tope) discard;
${HOJAS_FRAG}
      if (n2 + (n3 - 0.5) * 0.55 * fino < mix(kind < 0.5 ? 0.42 : kind > 4.5 ? uHoja[int(kind)].x : 0.27, 0.0, lejos)) discard; // el espino es ralo
      tono = (0.74 + 0.5 * fract(vCard.w * 7.13)) * (0.82 + 0.36 * n2) * (0.9 + 0.2 * (q.y + 1.0) * 0.5) * (1.0 + (n3 - 0.5) * 0.9 * fino);
    } else if (vCard.w < 0.0) {
      if ((kind > 4.5 ? uCopa[int(kind)].w : step(3.5, kind)) * (1.0 - uLeaf.x) > 0.02 + 0.96 * dither) discard; // sin hojas, sin corazón: queda el ramaje
      tono = 0.76; // corazón de la copa, en sombra
    } else { // malla liviana: orilla deshilachada
      float n = vnoise(wp * 2.3);
      if (abs(dot(N, vRel)) / dcam < (n - 0.3) * 0.9) discard;
      tono = 0.62 + 0.76 * n;
    }
  }
  #endif
  float speck = vnoise(wp * 7.0) * 0.6 + vnoise(wp * 23.0) * 0.4;
  // Follaje caduco: verde → amarillo de otoño → ramaje gris en invierno → brote verde claro en primavera.
  vec3 decid = mix(mix(vec3(0.075, 0.062, 0.05), mix(vec3(0.04, 0.095, 0.022), vec3(0.075, 0.14, 0.035), v), uLeaf.x), vec3(0.36, 0.25, 0.035), uLeaf.y * 0.85);
  #if TYPE == 0      // coirón en champas (paja) y pasto verde en vegas, parques y campos regados
    vec3 straw = mix(vec3(0.15, 0.13, 0.055), vec3(0.30, 0.25, 0.10), vUv.y);
    vec3 green = mix(vec3(0.045, 0.09, 0.025), vec3(0.13, 0.22, 0.06), vUv.y);
    col = mix(straw, green, max(step(0.5, kind), uGreen * 0.65 * (1.0 - smoothstep(1500.0, 2700.0, wp.y)))) * (0.75 + v * 0.5);
    col = mix(col, vGround * 1.25, 0.25); wrap = 0.6; N = normalize(N + vec3(0.0, 1.4, 0.0));
  #elif TYPE == 1    // roca: toma el color del suelo, más gris
    float g = dot(vGround, vec3(0.33));
    col = mix(vGround, vec3(g), 0.45) * (1.0 + v * 0.55) * (0.85 + 0.3 * speck); wrap = 0.3;
    col = mix(col, vec3(0.27, 0.265, 0.25) * (0.75 + v * 0.6) * (0.85 + 0.3 * speck), step(0.5, kind) * 0.8); // bolón de río: granito gris lavado
  #elif TYPE == 2
    vec3 base = kind < 0.5 ? mix(vec3(0.03, 0.042, 0.016), vec3(0.075, 0.08, 0.032), v)   // matorral esclerófilo: oliva oscuro
      : kind < 1.5 ? mix(vec3(0.10, 0.105, 0.035), vec3(0.17, 0.155, 0.05), v)             // neneo: cojín amarillento del piso andino
      : kind < 2.5 ? mix(vec3(0.06, 0.14, 0.025), vec3(0.10, 0.19, 0.035), v)              // llareta: verde intenso, casi una roca viva
      : mix(vec3(0.038, 0.062, 0.024), vec3(0.07, 0.10, 0.038), v);                        // frutal: oliva, no fosforescente
    col = base * (0.55 + 0.9 * speck) * (0.6 + 0.5 * vUv.y); wrap = 0.5;
    if (kind > 2.5) col = mix(vec3(0.18, 0.13, 0.08) * (0.7 + 0.5 * speck), col, smoothstep(0.12, 0.28, vUv.y));
    col = mix(col, vec3(0.62, 0.50, 0.52), uLeaf.z * step(2.5, kind) * smoothstep(0.45, 0.7, speck)); // frutales en flor
  #elif TYPE == 3
    vec3 leaf = kind < 0.5 ? mix(vec3(0.075, 0.088, 0.042), vec3(0.115, 0.125, 0.06), v)  // espino: verde grisáceo, copa rala
      : kind < 1.5 ? mix(vec3(0.026, 0.040, 0.021), vec3(0.055, 0.070, 0.036), v)           // quillay y litre
      : kind < 2.5 ? mix(vec3(0.022, 0.043, 0.018), vec3(0.045, 0.07, 0.03), v)            // peumo: el más oscuro, en quebradas
      : mix(mix(vec3(0.075, 0.062, 0.05), mix(vec3(0.023, 0.037, 0.018), vec3(0.046, 0.060, 0.030), v), uLeaf.x), vec3(0.30, 0.20, 0.035), uLeaf.y * 0.85); // árbol urbano sin especie conocida: verde oscuro, no el del pasto
    float parches = 0.0;
    if (kind > 4.5) { // con especie conocida: su verde y, si es caduca, su invierno y su otoño
      int e = int(kind);
      vec3 green = mix(uVerdeA[e], uVerdeB[e], v) * mix(1.0, 0.48, uCopa[e].w); // las caducas de la tabla salían verde limón
      leaf = mix(green, mix(mix(vec3(0.075, 0.062, 0.05), green, uLeaf.x), uOtono[e], uLeaf.y * 0.85), uCopa[e].w);
      parches = uHoja[e].y;
    }
    if (vUv.x < 0.5) {
      col = vec3(0.075, 0.055, 0.038) * (0.7 + 0.6 * speck);
      if (parches > 0.5) col = mix(vec3(0.16, 0.14, 0.09), vec3(0.34, 0.31, 0.22), smoothstep(0.42, 0.56, vnoise(wp * vec3(5.0, 2.4, 5.0)))); // corteza a parches del plátano
    } else {
      if (kind > 4.5 && uHoja[int(kind)].z > 0.5) { // arbusto con flor: buganvilia, y también rojo o blanco rosado
        float q = fract(v * 57.3), cuanta = vCard.z > 0.0 ? step(fract(vCard.w * 11.7), 0.5) : 0.35;
        leaf = mix(leaf, q < 0.55 ? uOtono[int(kind)] : q < 0.8 ? vec3(0.30, 0.028, 0.022) : vec3(0.36, 0.29, 0.28), cuanta * 0.9);
      }
      float clump = vnoise(wp * 1.4 + v * 17.0);
      col = leaf * tono * (0.75 + 0.5 * speck) * (0.72 + 0.55 * vUv.y) * (0.8 + 0.4 * clump);
      col = mix(col, vec3(dot(col, vec3(0.3, 0.6, 0.1))), 0.14) // hoja mate, no plástico
        * (0.78 + 0.4 * fract(vVar * 17.3)) * mix(vec3(1.05, 1.0, 0.9), vec3(0.92, 1.0, 1.12), fract(vVar * 7.7)); // y cada árbol con su tono
      N = normalize(vN + vec3(clump - 0.5, 0.3, speck - 0.5) * 0.8); // las matas se iluminan como un volumen, las mire quien las mire
    }
    #ifdef ARBOLADO
    float tonoHoja = (0.72 + 0.55 * vUv.y) * (vCard.z > 0.0 ? 0.74 + 0.5 * fract(vCard.w * 7.13) : 0.8);
    #endif
${COLOR_FRAG}
    wrap = vUv.x < 0.5 ? 0.0 : 0.55; // a contraluz la hoja deja pasar luz: no se ve negra
  #elif TYPE == 4    // quisco: cactus columnar con costillas
    float rib = 0.72 + 0.28 * abs(sin(vUv.x * 37.7));
    col = vec3(0.075, 0.12, 0.06) * rib * (0.8 + 0.4 * v); wrap = 0.25;
  #elif TYPE == 5 && defined(CASAS2) && !defined(BOCETO) // casas con ficha (casas_2.js). Programa propio: junto con las demás fachadas no cabía en los registros de una gráfica Intel
    vec3 wall = PAL[int(min(v, 0.999) * 16.0)], roof = v < 0.45 ? vec3(0.30, 0.31, 0.32) : v < 0.7 ? vec3(0.25, 0.10, 0.065) : v < 0.88 ? vec3(0.21, 0.13, 0.09) : vec3(0.13, 0.13, 0.14);
    int mat = int(vMat + 0.5) - 1, techoM = mat < 170 ? mat % 10 : (mat - 170) % 7, codigo = int(vTipo + 0.5), cod = int(vC2 + 0.5), f2 = cod & 31;
    if (mat >= 0) { wall = PAL[mat < 170 ? mat / 10 : 17 + (mat - 170) / 7]; roof = uTecho[techoM] * (0.88 + 0.24 * fract(v * 41.0)); }
    float tw = clamp(vUv.y * 4.1 / 2.7, 0.0, 1.0), fl = max(1.0, kind), aw = fwidth(vAlong) + 1e-4, aPie = fwidth(vPie.x), isWall = step(abs(N.y), 0.5);
    if (mat >= 70 && mat < 184) { // tabla pintada
      float junta = 1.0 - smoothstep(0.01, 0.035, min(fract(vAlong / 0.16), 1.0 - fract(vAlong / 0.16)) * 0.16);
      wall *= 0.86 + 0.16 * (1.0 - junta) * (1.0 - smoothstep(0.04, 0.14, aw - 1e-4));
    }
    roof = mix(roof, vRoof.rgb * 0.62, vRoof.a * 0.85);
    if (mat < 0) roof = mix(techoLiso2(f2, fract(v * 29.77)), vRoof.rgb * 0.62, vRoof.a * 0.85);
    if ((vUv.x > 0.5 && vUv.x < 1.5) || (vUv.x > 2.5 && vUv.x < 5.5)) { // techo, losas y pilares: sin calcular la fachada
      col = vUv.x > 2.5 ? color2(cod, vUv.x, roof, speck) : roof * (0.85 + 0.3 * speck) * techo2(cod, vAlong, vPie.x, aw, aPie);
    } else if (vUv.x < 0.5 && vPie.y > 0.5 && vPie.x < 0.0 && isWall > 0.5) { // zócalo de piedra, el mismo de las demás casas
      float hil = floor(vPie.x / 0.35), pz = (vAlong + hash(vec3(hil, floor(v * 97.0), 3.0)) * 0.6) / 0.62, jx = min(fract(pz), 1.0 - fract(pz)) * 0.62, jy = min(fract(vPie.x / 0.35), 1.0 - fract(vPie.x / 0.35)) * 0.35;
      float junta = 1.0 - smoothstep(0.012, 0.03 + aw, min(jx, jy)), cerca = 1.0 - smoothstep(0.03, 0.15, aw);
      col = vec3(0.20, 0.185, 0.16) * (0.8 + 0.25 * speck + cerca * 0.35 * (hash(vec3(floor(pz), hil, v * 31.0)) - 0.5)) * (1.0 - 0.4 * junta * cerca);
    } else {
      col = fachada2(cod, vAlong, vPano, tw, fl, v, aw, aPie, speck, (cod & 16384) != 0, wall, codigo >= 32 ? codigo / 8 - 3 : 0);
      if (vUv.x > 2.5) col = color2(cod, vUv.x, roof, speck); // chimenea: usa el color del muro
      else if (vUv.x > 1.5) { // hastial
        col = gMuro * (0.94 + 0.12 * speck);
        if (((C2_PIEZAS[f2] & 4) != 0 || C2_DET[f2].w == 1.0) && fract(v * 67.31) < (fl > 1.5 ? 0.25 : 0.5))
          col = (fract(v * 23.17) < 0.7 ? vec3(0.20, 0.11, 0.06) : vec3(0.30, 0.26, 0.20)) * (0.85 + 0.3 * speck) * (1.0 - 0.45 * (1.0 - smoothstep(0.02, 0.1, aw)) * step(fract(vAlong / 0.24), 0.12));
        if ((C2_MAS[f2] & 4) != 0) col = mix(col, vec3(0.06, 0.035, 0.022), max(t2(-0.08, 0.08, mod(vAlong, 1.1) - 0.08, aw), t2(-0.09, 0.09, mod(vPie.x, 1.0) - 0.09, aPie + 1e-3))); // entramado
      }
    }
  #elif TYPE == 5    // casas: muros estucados blancos, crema, ocre o adobe; techos de zinc (lo más común), teja o zinc oxidado
    // El color del muro sale de una paleta de 16 tonos (pueblos.js): la semilla de cada casa elige el suyo. Las casas
    // relevadas a mano traen la semilla que corresponde a su color real.
    vec3 wall = PAL[int(min(v, 0.999) * 16.0)];
    vec3 roof = v < 0.45 ? vec3(0.30, 0.31, 0.32) : v < 0.7 ? vec3(0.25, 0.10, 0.065) : v < 0.88 ? vec3(0.21, 0.13, 0.09) : vec3(0.13, 0.13, 0.14);
    int mat = int(vMat + 0.5) - 1, techoM = mat < 170 ? mat % 10 : (mat - 170) % 7; // ver codigoMuro
    if (mat >= 0) { wall = PAL[mat < 170 ? mat / 10 : 17 + (mat - 170) / 7]; roof = uTecho[techoM] * (0.88 + 0.24 * fract(v * 41.0)); } // con dato de la zona: su muro y su techo
    if (mat >= 70 && mat < 184) { // tabla pintada (zonas rurales: tono de PAREDES ≥ 7); el adobe ocre y el azul (19 y 20) son lisos
      float junta = 1.0 - smoothstep(0.01, 0.035, min(fract(vAlong / 0.16), 1.0 - fract(vAlong / 0.16)) * 0.16);
      wall *= 0.86 + 0.16 * (1.0 - junta) * (1.0 - smoothstep(0.04, 0.14, fwidth(vAlong)));
    }
    if (vCod > 0.5) { // ladrillo y grafito, desde el suelo
      float tp = mod(vCod, 16.0), h = fract(v * 91.7);
      if (tp == 1.0 || tp == 8.0) wall = h < 0.4 ? vec3(0.29, 0.15, 0.09) : h < 0.7 ? vec3(0.26, 0.165, 0.13) : vec3(0.125, 0.08, 0.065); else if (tp == 6.0) wall = vec3(0.24, 0.215, 0.19);
    }
    // Fachada: un vano por tramo de muro y por piso (una franja corrida hace ver bloques de oficinas), con marco,
    // vidrio que refleja algo de cielo, cortinas en algunas, una puerta cada tantos tramos y zócalo. Los bordes se
    // suavizan según cuántos metros abarca cada píxel, así de lejos no centellean. El modelo mide 4,1 de alto y el muro 2,7.
    float tw = clamp(vUv.y * 4.1 / 2.7, 0.0, 1.0), fl = max(1.0, kind), isWall = step(abs(N.y), 0.5);
    float ruralC = step(kind, 0.949) + step(69.5, float(mat));
    float along = vAlong / mix(3.4, 4.3, clamp(ruralC, 0.0, 1.0)) + v * 3.0, up = tw * fl, aw = fwidth(vAlong) + 1e-4;
    vec2 wv = vec2(fract(along), fract(up));
    float hb = fract(sin(floor(along) * 12.9898 + floor(up) * 4.1 + v * 78.233) * 43758.5453);
    float ex = aw / 3.4 * 1.2, ey = fwidth(up) * 1.2 + 1e-4;
    float isDoor = step(hb, 0.2) * step(up, 1.0);
    // Cada casa tiene sus ventanas: angostas o anchas, más altas o más bajas. Rural (kind<0,95 o tabla): paño chico y cruz.
    float wh = mix(0.11 + 0.13 * fract(v * 5.3), 0.07 + 0.04 * fract(v * 5.3), clamp(ruralC, 0.0, 1.0)), w0 = 0.47 - wh, w1 = 0.47 + wh, s0 = mix(0.33, 0.40, clamp(ruralC, 0.0, 1.0)) + 0.08 * fract(v * 9.1), s1 = mix(0.75, 0.68, clamp(ruralC, 0.0, 1.0)) + 0.05 * fract(v * 3.3);
    float win = smoothstep(w0 - ex, w0 + ex, wv.x) * (1.0 - smoothstep(w1 - ex, w1 + ex, wv.x)) * smoothstep(s0 - ey, s0 + ey, wv.y) * (1.0 - smoothstep(s1 - ey, s1 + ey, wv.y)) * isWall * (1.0 - isDoor);
    float frame = smoothstep(w0 - 0.03 - ex, w0 - 0.03 + ex, wv.x) * (1.0 - smoothstep(w1 + 0.03 - ex, w1 + 0.03 + ex, wv.x)) * smoothstep(s0 - 0.04 - ey, s0 - 0.04 + ey, wv.y) * (1.0 - smoothstep(s1 + 0.04 - ey, s1 + 0.04 + ey, wv.y)) * isWall * (1.0 - isDoor);
    float door = isDoor * smoothstep(0.36 - ex, 0.36 + ex, wv.x) * (1.0 - smoothstep(0.6 - ex, 0.6 + ex, wv.x)) * (1.0 - smoothstep(0.86 - ey, 0.86 + ey, wv.y)) * isWall; // la casa va hundida 0,5 m: así la puerta queda de unos 2,1 m
    vec3 glass = mix(vec3(0.03, 0.04, 0.05), vec3(0.15, 0.19, 0.24), smoothstep(0.38, 0.78, wv.y) * 0.8);
    glass = mix(glass, vec3(0.40, 0.38, 0.33), step(0.62, hb) * 0.6);                          // cortinas
    glass = mix(glass, vec3(0.02, 0.022, 0.02), step(0.5, fract(v * 11.7)) * step(fract(wv.x * 24.0), 0.2) * (1.0 - smoothstep(0.012, 0.04, aw)) * 0.85); // protecciones de fierro
    if (ruralC > 0.5) glass = mix(glass, wall * 0.45, max(step(abs(wv.x - 0.5), 0.035), step(abs(wv.y - 0.5), 0.04))); // ventana dividida
    vec3 wc = wall * (0.86 + 0.14 * tw) * (0.94 + 0.12 * speck);
    wc *= 1.0 - 0.28 * (1.0 - smoothstep(0.1, 0.16, up));                                      // zócalo
    wc *= 1.0 - 0.2 * smoothstep(0.9, 0.97, tw);                                               // la sombra del alero
    wc = mix(wc, wall * 1.22 + 0.03, clamp(frame - win, 0.0, 1.0) * 0.8);                      // marco
    wc = mix(wc, glass, win * 0.95);
    wc = mix(wc, vec3(0.15, 0.095, 0.06) * (0.75 + 0.5 * fract(hb * 7.0)), door);
    // Techo: los nervios de la calamina (o las hileras de teja), solo de cerca.
    float rib = 1.0 + 0.06 * sin(vAlong * 27.0) * (1.0 - smoothstep(0.02, 0.07, aw)) * (mat >= 0 && techoM > 7 ? 0.0 : 1.0); // la losa es lisa
    roof = mix(roof, vRoof.rgb * 0.62, vRoof.a * 0.85); // el color que ese techo tiene de verdad
    if (vPie.y > 0.5 && vPie.x < 0.0 && isWall > 0.5) { // zócalo de piedra: hiladas de unos 35 cm, cada piedra con su tono
      float hil = floor(vPie.x / 0.35), pz = (vAlong + hash(vec3(hil, floor(v * 97.0), 3.0)) * 0.6) / 0.62, jx = min(fract(pz), 1.0 - fract(pz)) * 0.62, jy = min(fract(vPie.x / 0.35), 1.0 - fract(vPie.x / 0.35)) * 0.35;
      float junta = 1.0 - smoothstep(0.012, 0.03 + aw, min(jx, jy)), cerca = 1.0 - smoothstep(0.03, 0.15, aw);
      wc = vec3(0.20, 0.185, 0.16) * (0.8 + 0.25 * speck + cerca * 0.35 * (hash(vec3(floor(pz), hil, v * 31.0)) - 0.5)) * (1.0 - 0.4 * junta * cerca);
    }
    #ifndef BOCETO // sin las fachadas por tipo, que son lo que más demora en compilar (casaEntera)
    if (vCod > 0.5 && vUv.x < 0.5 && isWall > 0.5 && up >= 1.0) { // del segundo piso hacia arriba; el primero queda como estaba, con sus puertas y vitrinas
      float luces = 0.0; wc = wall * (0.94 + 0.12 * speck);
      fachadaTipo(vec2(vPano, up * 3.1 + 1.5), vCod, vRel / dcam, normalize(vN), wc, N, sol, luces);
    }
    int codigo = int(vTipo + 0.5), tipoC = codigo - (codigo / 8) * 8; float aPie = fwidth(vPie.x);
    if (codigo > 63) { // local a la calle (frentes_local.js)
      if (!(vPie.y > 0.5 && vPie.x < 0.0)) wc = fachadaLocal(vAlong, vPie.x - 0.5, vPano, tw, fl, v, aw, aPie, (ey - 1e-4) / (1.2 * fl), speck, codigo > 151 && mat >= 0, wall);
      if (mat < 0) roof = mix(fract(v * 29.77) < 0.6 ? vec3(0.27, 0.28, 0.28) : vec3(0.20, 0.19, 0.18), vRoof.rgb * 0.62, vRoof.a * 0.85);
    } else if (tipoC > 0) { // uno de los seis tipos de casas_tipos.js; el zócalo de piedra de las laderas se mantiene
      vec3 pared = casaTipo(tipoC, vAlong, up, tw, fl, v, aw, speck, codigo >= 8 && codigo < 16, mat >= 0, wall, roof, codigo >= 16 && codigo < 32, codigo >= 32 ? codigo / 8 - 3 : 0);
      if (!(vPie.y > 0.5 && vPie.x < 0.0)) wc = pared;
      if (mat < 0) roof = mix(roof, vRoof.rgb * 0.62, vRoof.a * 0.85);
    }
    if (vG > 0.1) { vec3 g = galpon(vAlong, vPie.x - 0.5, vG, v, vPano, aw, aPie, speck, roof, vRoof); if (!(vPie.y > 0.5 && vPie.x < 0.0)) wc = g; rib = 1.0; } // su propia fachada y su techo
    #endif
    col = vUv.x > 0.5 ? roof * (0.85 + 0.3 * speck) * rib : wc;
    if (vUv.x > 1.5) { // hastial: del color del muro o de tablas (en 41 vistos en fotos, la mitad de los de un piso y 1 de 4 de dos)
      #ifdef BOCETO
      col = wall * (0.94 + 0.12 * speck);
      #else
      col = (tipoC > 0 || vG > 0.1 ? gMuro : wall) * (0.94 + 0.12 * speck);
      #endif
      if (vG < 0.1 && fract(v * 67.31) < (fl > 1.5 ? 0.25 : 0.5))
        col = (fract(v * 23.17) < 0.7 ? vec3(0.20, 0.11, 0.06) : vec3(0.30, 0.26, 0.20)) * (0.85 + 0.3 * speck) * (1.0 - 0.45 * (1.0 - smoothstep(0.02, 0.1, aw)) * step(fract(vAlong / 0.24), 0.12));
    }
  #elif TYPE == 8    // cierro del antejardín (cierros.js): 0 reja, 1 muro, 2 tablas; portones: 3 de reja, 4 de plancha, 5 de tablas; 6 muro bajo con reja (0, 3 y 6 pueden ir tapadas por detrás); 7 alambre bajo; 8 cerco vivo; 9 pirca, baja o alta (v sobre 0,5)
    float al = vUv.x, hg = vUv.y, nuevo = floor((v - 0.998) * 2000.0), tono = nuevo < -0.5 ? fract(v * 7.31) : nuevo < 0.5 ? 0.8 : 0.4, // nuevo: 0 a 3, tonos vistos en foto que el sorteo no alcanza (cierros.js)
      alto = (kind > 6.5 ? 1.12 : kind > 0.5 && kind < 1.5 ? 2.15 : 1.95) + 0.1 * fract(v * 3.7);
    float pil = step(abs(fract(al / 2.6 + 0.5) - 0.5) * 2.6, 0.13), fino = 1.0 - smoothstep(14.0, 45.0, dcam);
    vec3 muro = (tono < 0.3 ? vec3(0.33, 0.318, 0.29) : tono < 0.55 ? vec3(0.27, 0.262, 0.245) : tono < 0.75 ? vec3(0.36, 0.30, 0.215) : tono < 0.9 ? vec3(0.185, 0.095, 0.065) : vec3(0.21, 0.19, 0.165)) * (0.84 + 0.2 * speck + 0.1 * vnoise(wp * 0.9));
    vec3 visto = nuevo < 0.5 ? vec3(0.145, 0.058, 0.046) : nuevo < 1.5 ? vec3(0.045, 0.062, 0.052) : nuevo < 2.5 ? vec3(0.036, 0.036, 0.039) : vec3(0.235, 0.095, 0.052); // ladrillo, verde oscuro, negro, café rojizo
    bool murete = kind > 5.5 && kind < 6.5 && nuevo > 0.5 && nuevo < 1.5; // verde en un muro bajo con reja: solo los barrotes
    if (murete) muro *= 0.78; else if (nuevo > -0.5) muro = visto * (0.84 + 0.2 * speck + 0.1 * vnoise(wp * 0.9));
    if (nuevo < -0.5 && vClase < 1.5) muro = pintura(v, tono) * (0.84 + 0.2 * speck + 0.1 * vnoise(wp * 0.9));
    muro *= 0.72 + 0.28 * smoothstep(0.0, 0.35, hg); // el pie, sucio de tierra
    vec3 fierro = tono < 0.70 ? vec3(0.036, 0.036, 0.039) : tono < 0.84 ? vec3(0.045, 0.047, 0.05) : tono < 0.91 ? vec3(0.022, 0.052, 0.034) : tono < 0.95 ? vec3(0.42, 0.42, 0.40) : vec3(0.085, 0.03, 0.022);
    if (nuevo > 0.5 && nuevo < 1.5) fierro = visto;
    vec3 madera = (tono < 0.5 ? vec3(0.13, 0.075, 0.042) : vec3(0.17, 0.125, 0.085)) * (0.7 + 0.6 * fract(sin(floor(al * 7.0) * 91.7 + v * 13.0) * 43758.5)) * (0.85 + 0.3 * speck);
    if (nuevo > -0.5) madera = visto * (0.7 + 0.6 * fract(sin(floor(al * 7.0) * 91.7 + v * 13.0) * 43758.5)) * (0.85 + 0.3 * speck);
    float px = max(length(vec2(dFdx(al), dFdy(al))), 1e-5), py = max(length(vec2(dFdx(hg), dFdy(hg))), 1e-5); // metros de paño por píxel
    // Enredadera: uno de cada catorce cierros (no portones, cerco vivo ni lo visto en foto) lleva una mancha de hojas que baja desde arriba.
    float mata = nuevo < -0.5 && kind < 6.5 && !(kind > 2.5 && kind < 5.5) && fract(v * 173.3) < 0.071 ? step(1.0 - hg / alto + 0.1, 1.25 * vnoise(vec3(wp.xz * 0.55, v * 40.0)) + 0.28 * (vnoise(wp * 7.0) - 0.5)) : 0.0;
    float zoc = kind > 5.5 && kind < 6.5 ? 1.05 : 0.0, calado = 0.0; // 1: aquí solo hay barrotes
    if (kind > 8.5) { // 9: pirca, piedras de unos 20 a 30 cm sin mortero, con el canto de arriba disparejo
      vec2 g = vec2(al / 0.27, hg / 0.17), c = floor(g), f = g - c; float d1 = 9.0, d2 = 9.0, id = 0.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 q = c + vec2(i, j), h = fract(sin(vec2(dot(q, vec2(127.1, 311.7)), dot(q, vec2(269.5, 183.3))) + floor(v * 97.0)) * 43758.5453); float d = length(vec2(i, j) + 0.15 + 0.7 * h - f); if (d < d1) { d2 = d1; d1 = d; id = h.x; } else if (d < d2) d2 = d; }
      if (hg > (v > 0.5 ? 1.58 : 0.98) + 0.16 * vnoise(wp * 2.7) + 0.06 * id) discard;
      float junta = mix(1.0, smoothstep(0.0, 0.16, d2 - d1), fino);
      col = mix(vec3(0.120, 0.106, 0.090), vec3(0.265, 0.245, 0.215), id) * (0.7 + 0.45 * speck) * (0.38 + 0.62 * junta) * (0.7 + 0.3 * smoothstep(0.0, 0.3, hg));
    } else if (kind > 7.5) { if (hg > 1.95 + 0.1 * fract(v * 3.7) - 0.16 * vnoise(wp * 5.0)) discard; col = vec3(0.042, 0.058, 0.034) * (0.55 + 0.5 * vnoise(wp * 9.0) + 0.4 * fino * vnoise(wp * 31.0)); } // 8: cerco vivo
    else if (kind > 6.5 && kind < 7.5) {
      if (hg > alto + 0.08 * pil) discard;
      if (pil > 0.5) col = madera;
      else {
        float hilo = min(abs(hg - 0.28), min(abs(hg - 0.58), abs(hg - 0.88)));
        if (hilo > max(0.016, py * 0.55)) discard;
        col = fierro * 1.4;
      }
    } else if (kind < 0.5 || kind > 5.5 || (kind > 2.5 && kind < 3.5)) {
      float porton = step(2.5, kind) * step(kind, 3.5), zocalo = kind > 5.5 ? 1.05 : porton > 0.5 ? 0.06 : 0.12 + 0.35 * step(0.5, fract(v * 11.3)), sol = max(step(hg, zocalo), pil * (1.0 - porton));
      if (hg > alto + 0.12 * pil * (1.0 - porton)) discard;
      if (nuevo < -0.5 && fract(v * 500.0) > 0.5 && tono > 0.84 && tono < 0.95) fierro = vec3(0.040, 0.036, 0.034); // tapada: sin barrotes verdes ni blancos
      calado = 1.0 - sol; col = sol > 0.5 && (hg < zocalo || fract(v * 5.3) > 0.65) ? muro : fierro; // dos de cada tres con pilares de fierro
    } else if (kind < 1.5) {
      float pua = 0.0;
      if (hg > alto + 0.05) { if (!(nuevo < -0.5 && vClase < 1.5 && fract(v * 61.3) < (vClase > 0.5 ? 0.03 : 0.10) && puas(al, hg - alto - 0.03, v, px, py, dcam))) discard; pua = 1.0; }
      float hilada = tono < 0.55 ? 0.5 : 0.09; // placas de hormigón o ladrillo
      col = muro * (hg > alto - 0.04 ? 0.78 : 1.0) * (1.0 - 0.22 * fino * step(fract(hg / hilada), 0.05 / hilada * 0.35)) * (1.0 - 0.12 * pil);
      if (pua > 0.5) col = vec3(0.17, 0.175, 0.18);
      else if (nuevo < -0.5 && vClase < 1.5) col = rayado(col, muro, vCorre, hg, v, vClase, false, px, py);
    } else if (kind < 2.5) {
      if (hg > alto - 0.12 || (fino > 0.0 && fract(al * 7.0) < 0.06)) discard;
      col = madera;
    } else {
      if (hg > alto + 0.04 || hg < 0.05) discard;
      float marco = max(step(abs(hg - alto), 0.06), step(hg, 0.12));
      col = kind < 4.5 ? mix(fierro * 1.25, fierro, max(marco, fino * step(fract(al * 4.0), 0.1))) * (0.9 + 0.2 * speck) : mix(madera, fierro, marco);
    }
    if (calado > 0.5) { // barrotes cada 12 cm y travesaños, nunca más finos que un píxel: donde ya no caben, van quedando la mitad, un cuarto, un octavo
      float cada = 0.12 * exp2(clamp(ceil(log2(px * 3.6 / 0.12)), 0.0, 4.0));
      float raya = max(step(abs(fract(al / cada) - 0.5) * cada, max(0.012, px * 0.52)), max(step(abs(hg - alto + 0.12), max(0.025, py * 0.52)), step(abs(hg - max(zoc + 0.12, 0.62)), max(0.025, py * 0.52))));
      if (raya < 0.5 && mata < 0.5) {
        if (nuevo > -0.5 || fract(v * 500.0) < 0.5) discard;
        // reja tapada (cierros.js): detrás de los barrotes, plancha, lamas de madera o malla
        float m = fract(v * 53.7), q = fract(v * 29.3);
        if (m < 0.55) col = (q < 0.34 ? vec3(0.040, 0.041, 0.043) : q < 0.58 ? vec3(0.075, 0.078, 0.080) : q < 0.78 ? vec3(0.060, 0.034, 0.022) : q < 0.90 ? vec3(0.115, 0.035, 0.026) : vec3(0.34, 0.34, 0.325)) * (0.86 + 0.28 * speck) * (1.0 - 0.35 * fino * step(fract(al * (q < 0.5 ? 9.0 : 4.0)), 0.15));
        else if (m < 0.75) { float lama = hg / 0.13; col = (q < 0.45 ? vec3(0.135, 0.060, 0.032) : q < 0.8 ? vec3(0.098, 0.062, 0.038) : vec3(0.20, 0.14, 0.085)) * (0.72 + 0.56 * fract(sin(floor(lama) * 91.7 + v * 13.0) * 43758.5)) * (1.0 - 0.6 * fino * step(fract(lama), 0.13)); }
        else col = (q < 0.45 ? vec3(0.030, 0.046, 0.034) : q < 0.7 ? vec3(0.040, 0.041, 0.043) : vec3(0.185, 0.140, 0.082)) * (0.68 + 0.64 * mix(0.5, vnoise(wp * vec3(23.0, 3.0, 23.0)), fino));
      }
    }
    if (nuevo < -0.5 && vClase < 1.5 && (kind > 3.5 && kind < 4.5 || kind > 5.5 && kind < 6.5 && calado < 0.5)) col = rayado(col, muro, vCorre, hg, v, vClase, true, px, py);
    if (mata > 0.5) col = mix(vec3(0.024, 0.037, 0.016), vec3(0.066, 0.084, 0.036), vnoise(wp * 19.0) * 0.6 + vnoise(wp * 43.0) * 0.4 * fino) * (0.75 + 0.5 * vnoise(wp * 3.0));
    wrap = 0.2;
  #elif TYPE == 6
    vec3 alamo = mix(vec3(0.035, 0.055, 0.022), vec3(0.07, 0.09, 0.032), fract(v * 4.1));
    alamo = mix(alamo, mix(vec3(0.16, 0.14, 0.04), decid, 0.35), step(0.82, fract(v * 9.7)) * uLeaf.y);
    vec3 leaf = (kind < 0.5 || kind > 3.5) ? alamo
      : kind < 1.5 ? mix(vec3(0.014, 0.032, 0.016), vec3(0.03, 0.055, 0.026), v)
      : kind < 2.5 ? mix(vec3(0.04, 0.062, 0.05), vec3(0.075, 0.10, 0.08), v)
      : mix(vec3(0.016, 0.035, 0.016), vec3(0.035, 0.06, 0.026), v);
    vec3 bark = (kind < 0.5 || kind > 3.5) ? vec3(0.34, 0.33, 0.31) : kind > 1.5 && kind < 2.5 ? vec3(0.22, 0.20, 0.17) : vec3(0.06, 0.045, 0.032);
    #if ALAMO_CERCA
    if (vCard.z > 0.0) {
      float lejos = smoothstep(35.0, 80.0, dcam);
      float cerca = 1.0 - smoothstep(1.8, 4.0, dcam);
      vec2 q = vCard.xy;
      float n = vnoise(vec3(q * mix(5.6, 12.0, cerca), vCard.w * 37.0)), n2 = vnoise(vec3(q * mix(14.0, 22.0, cerca), vCard.w * 91.0));
      float borde = dot(q, q) + (n - 0.5) * 1.4 + (n2 - 0.5) * 0.65 * (1.0 - lejos);
      if (borde > 0.80 + 0.12 * lejos) discard;
      if (n2 < mix(0.22, 0.0, lejos) + 0.14 * cerca) discard;
      col = leaf * (0.70 + 0.5 * fract(vCard.w * 7.13)) * (0.8 + 0.4 * n2) * (0.55 + 0.7 * speck);
      wrap = 0.55;
    } else {
    #endif
      if ((kind < 0.5 || kind > 3.5) && vUv.x > 0.5) {
        float hueco = vnoise(vec3(vUv * 8.5, v * 41.0));
        if (hueco < 0.14 + 0.22 * vUv.y) discard;
      }
      col = vUv.x < 0.5 ? bark * (0.7 + 0.6 * speck) : leaf * (0.5 + 1.0 * speck) * (0.5 + 0.6 * vUv.y);
      wrap = vUv.x < 0.5 ? 0.0 : 0.5;
    #if ALAMO_CERCA
    }
    #endif
  #elif TYPE == 9    // palmeras
    int e = int(kind);
    if (vUv.x < 0.5) { // tronco anillado
      float aro = 0.82 + 0.18 * step(0.45, fract(wp.y * vVeta)) * (1.0 - smoothstep(30.0, 70.0, dcam));
      col = uCorteza[e] * aro * (0.75 + 0.5 * speck);
    } else { // hoja pinnada: folíolos recortados a cada lado del raquis
      float lejos = smoothstep(30.0, 100.0, dcam), x = abs(vCard.x), y = vCard.y;
      float diente = fract(y * 29.0 - x * 3.0 + vnoise(wp * 3.0) * 0.6);
      if ((x > 0.14 && diente > mix(0.70, 1.0, lejos)) || x > 1.0 - 0.3 * step(0.45, diente)) discard; // y la orilla dentada
      vec3 g = mix(uPalmaA[e], uPalmaB[e], v);
      col = mix(g * (0.75 + 0.35 * y) * (0.85 + 0.3 * speck) * (0.8 + 0.4 * fract(vCard.w * 7.13)), vec3(0.12, 0.13, 0.05), 1.0 - smoothstep(0.04, 0.09, x)); // raquis
      N = normalize(N + vec3(0.0, 0.5, 0.0)); wrap = 0.7;
    }
  #else              // parra en espaldera
    vec3 vine = mix(mix(vec3(0.09, 0.07, 0.05), mix(vec3(0.04, 0.10, 0.02), vec3(0.08, 0.15, 0.035), v), uLeaf.x), vec3(0.33, 0.14, 0.03), uLeaf.y * 0.9);
    col = mix(vec3(0.07, 0.055, 0.04), vine, smoothstep(0.25, 0.5, vUv.y)) * (0.55 + 0.9 * speck); wrap = 0.5;
  #endif
  // Nieve sobre la línea de nieve de la estación: se posa en lo que mira hacia arriba.
  float sn = smoothstep(uSnowLine - 40.0, uSnowLine + 220.0, wp.y) * smoothstep(-0.1, 0.65, N.y);
  col = mix(col, vec3(0.64, 0.68, 0.74), sn * 0.88);
  float ndl = clamp((dot(N, uSunDir) + wrap) / (1.0 + wrap), 0.0, 1.0) * sol;
  // Luz ambiente: cielo (menos azul de lo que es, o los muros blancos se ven celestes) más el rebote cálido del suelo asoleado.
  vec3 amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * (0.55 + 0.45 * N.y);
  #if TYPE == 3 || TYPE == 6 || TYPE == 9 // la copa ya se oscurece sola por dentro: su propia sombra pesa la mitad
  float caeSombra = vUv.x > 0.5 ? mix(0.55, 1.0, sombraDe(vRel + vec3(0.0, 0.4, 0.0))) : sombraDe(vRel);
  #elif TYPE == 5 || TYPE == 8
  float caeSombra = sombraDe(vRel + N * 0.7);
  #else
  float caeSombra = sombraDe(vRel);
  #endif
  #if TYPE == 3 || TYPE == 6
  if (vUv.x > 0.5) { // la hoja deja pasar luz: por debajo la copa no es negra. Medido contra la vegetación de 200 fotos de calle de la región
    #if defined(ARBOLADO) && TYPE == 3
    col = mix(col, vec3(dot(col, vec3(0.3, 0.6, 0.1))), 0.08);
    #else
    col = mix(col, vec3(dot(col, vec3(0.3, 0.6, 0.1))), 0.3);
    #endif
    amb = mix(uAmbient, vec3(dot(uAmbient, vec3(0.333))), 0.4) * 0.8 + uSunColor * vec3(1.0, 1.06, 0.8) * 0.125 * vShade * caeSombra * sol;
  }
  #endif
  vec3 c = col * (uSunColor * ndl * vShade * caeSombra + amb + vGround * uSunColor * (0.5 - 0.5 * N.y) * max(uSunDir.y, 0.0) * 0.35 * vShade);
${LUZ_FRAG}
  c = applyFog(c, uCamY, vRel, dcam);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ---------- geometrías base (y = 0 en el suelo) ----------
function blob(detail, jitter, seed, squash = 1, smooth = false) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position;
  const h = (x, y, z) => { const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + seed) * 43758.5453; return s - Math.floor(s); };
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (h(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50)) - 0.5) * jitter;
    p.setXYZ(i, x * k, y * k * squash, z * k);
  }
  g.computeVertexNormals();
  if (smooth) { // follaje: normal de esfera, para que no se vean las caras
    const n = g.attributes.normal, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.set(p.getX(i), p.getY(i) / squash, p.getZ(i)).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  }
  return g;
}
function merge(parts) { // [{geo, part}] → una geometría indexada; uv.x = parte, uv.y = altura normalizada
  const pos = [], nrm = [], uv = [], index = [], seen = new Map(), cards = [];
  const conC = parts.some((q) => q.geo.attributes.aC || q.core);
  let top = 0;
  for (const { geo } of parts) { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) top = Math.max(top, p.getY(i)); }
  for (const { geo, part, ang, core } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, n = g.attributes.normal, a = g.attributes.aC;
    for (let i = 0; i < p.count; i++) {
      const v = [p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i), ang ? Math.atan2(p.getZ(i) - ang[1], p.getX(i) - ang[0]) / (Math.PI * 2) + 0.5 : part, p.getY(i) / top];
      // Vértices idénticos (posición, normal y uv) se comparten: una copa de normales suaves baja de 240 a 42 vértices,
      // y el vertex shader, que es donde se va el tiempo de la vegetación, corre casi 6 veces menos.
      const c = a ? [a.getX(i), a.getY(i), a.getZ(i), a.getW(i)] : [0, 0, 0, core === 2 ? 2 : core ? -1 : 0];
      const key = v.concat(c).map((x) => Math.round(x * 2000)).join(',');
      let k = seen.get(key);
      if (k === undefined) { k = pos.length / 3; seen.set(key, k); pos.push(v[0], v[1], v[2]); nrm.push(v[3], v[4], v[5]); uv.push(v[6], v[7]); cards.push(...c); }
      index.push(k);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (conC) out.setAttribute('aC', new THREE.Float32BufferAttribute(cards, 4));
  out.setIndex(index);
  return out;
}
// Copa de árbol: matas de hojas repartidas por un elipsoide. Cada mata son dos triángulos con los cuatro vértices en su
// centro; el vertex shader los abre de cara a la cámara. Con 48 matas, el árbol cuesta menos triángulos que con las bolas.
function matas(n, cy, rx, ry, half) {
  const pos = [], nrm = [], ac = [], idx = [];
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.39996, f = (i * 0.61803399) % 1, k = 0.62 + 0.38 * Math.sqrt((i * 0.7548777) % 1);
    const d = [Math.cos(a) * r, y, Math.sin(a) * r], h = half * (0.82 + 0.36 * ((i * 0.5698403) % 1));
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(d[0] * rx * k, cy + d[1] * ry * k, d[2] * rx * k); nrm.push(...d); ac.push(u, v, h, f); }
    idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(ac, 4)); g.setIndex(idx);
  return g;
}
// Copa de árbol de calle: las mismas matas, agrupadas en ramos separados, para que la silueta sea irregular y se vea cielo entre ellos.
const RAMOS = [[0.04, 2.3, -0.06], [0.6, 1.98, 0.18], [-0.56, 2.04, 0.26], [0.14, 1.9, -0.64], [-0.34, 1.62, -0.3], [0.36, 1.58, 0.5]];
function alamoHojas(n) { // columna de matas recortadas: huecos de cielo, más angosta arriba, desde ~1 m
  const pos = [], nrm = [], ac = [], idx = [];
  let m = 0;
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, y = 0.42 + t * 4.12, rad = (0.50 * (1.0 - t * t) + 0.12) * (0.72 + 0.4 * ((i * 0.61803399) % 1));
    const a = i * 2.39996, x = Math.cos(a) * rad, z = Math.sin(a) * rad, h = 0.20 + 0.11 * ((i * 0.5698403) % 1), f = (i * 0.7548777) % 1;
    for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(x, y, z); nrm.push(x, 0.15, z); ac.push(u, v, h, f); }
    const b = m * 4; idx.push(b, b + 1, b + 2, b, b + 2, b + 3); m++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aC', new THREE.Float32BufferAttribute(ac, 4)); g.setIndex(idx);
  return g;
}
function armaAltoCerca() {
  const tallTrunk = new THREE.CylinderGeometry(0.06, 0.11, 1.4, 6, 1, true); tallTrunk.translate(0, 0.6, 0);
  const tallCrown = blob(1, 0.28, 5.5, 1, true); tallCrown.scale(0.62, 2.0, 0.62); tallCrown.translate(0, 2.9, 0);
  const aTrunk = new THREE.CylinderGeometry(0.034, 0.050, 4.7, 5, 1, true); aTrunk.translate(0, 2.22, 0);
  const aRamas = [0, 1, 2, 3, 4].map((i) => {
    const g = new THREE.CylinderGeometry(0.009, 0.020, 1.45, 3, 1, true);
    g.translate(0, 0.68, 0); g.rotateZ(0.10); g.rotateY(i * 1.256 + 0.18); g.translate(0, 0.92 + i * 0.50, 0);
    return { geo: g, part: 0, core: 2 };
  });
  return merge([{ geo: tallTrunk, part: 0 }, { geo: tallCrown, part: 1 }, { geo: aTrunk, part: 0, core: 2 }, ...aRamas, { geo: alamoHojas(32), part: 1 }]);
}
function marcaAC(geo, w) {
  const n = geo.attributes.position.count, a = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) a[i * 4 + 3] = w;
  geo.setAttribute('aC', new THREE.BufferAttribute(a, 4));
  return geo;
}
function ramos(n, half) {
  const g = matas(n, 0, 1, 1, half), p = g.attributes.position, m = n / RAMOS.length;
  for (let i = 0; i < n; i++) {
    const r = RAMOS[i % RAMOS.length], j = Math.floor(i / RAMOS.length), y = 1 - (2 * (j + 0.5)) / m, q = Math.sqrt(1 - y * y), a = j * 2.39996 + i, k = 0.55 + 0.45 * ((i * 0.7548777) % 1);
    for (let v = 0; v < 4; v++) p.setXYZ(i * 4 + v, r[0] + Math.cos(a) * q * 0.45 * k, r[1] + y * 0.3 * k, r[2] + Math.sin(a) * q * 0.45 * k);
  }
  return g;
}
// Palmera: tronco y una corona de hojas arqueadas, cada una una tira de tres tramos. Punta a 2,65, como los demás árboles.
function palma() {
  const trunk = new THREE.CylinderGeometry(0.085, 0.11, 2.05, 7, 1, true); trunk.translate(0, 0.93, 0);
  const bulbo = new THREE.CylinderGeometry(0.15, 0.085, 0.22, 7, 1, true); bulbo.translate(0, 2.02, 0);
  const pos = [], nrm = [], ac = [], idx = [], N = 24;
  for (let i = 0; i < N; i++) {
    const a = i * 2.39996, el = [1.2, 0.8, 0.4, 0.05][i % 4] + ((i * 0.618) % 1) * 0.2, L = 1.18 + 0.22 * ((i * 0.754) % 1), dx = Math.cos(a), dz = Math.sin(a), base = pos.length / 3;
    for (let s = 0; s <= 3; s++) {
      const t = s / 3, rad = L * t * Math.cos(el * (1 - 0.35 * t)), y = 2.1 + L * (t * Math.sin(el) * 0.62 - t * t * 0.42), w = [0.08, 0.27, 0.22, 0.02][s];
      for (const side of [-1, 1]) { pos.push(dx * rad - dz * w * side, y - w * 0.3, dz * rad + dx * w * side); nrm.push(dx * 0.35, 0.9, dz * 0.35); ac.push(side, t, 0, i / N); }
      if (s < 3) { const q = base + s * 2; idx.push(q, q + 1, q + 3, q, q + 3, q + 2); }
    }
  }
  let top = 0; for (let i = 1; i < pos.length; i += 3) top = Math.max(top, pos[i]);
  for (let i = 1; i < pos.length; i += 3) if (pos[i] > 2.1) pos[i] = 2.1 + (pos[i] - 2.1) * (0.55 / (top - 2.1));
  const f = new THREE.BufferGeometry();
  f.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); f.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  f.setAttribute('aC', new THREE.Float32BufferAttribute(ac, 4)); f.setIndex(idx);
  return merge([{ geo: trunk, part: 0 }, { geo: bulbo, part: 0 }, { geo: f, part: 1 }]);
}
function geometries() {
  // Champa de coirón: abanico de hojas triangulares.
  const pos = [], nrm = [], uv = [];
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + (i % 3) * 0.3, lean = 0.25 + (i % 4) * 0.16, w = 0.035, hgt = 0.75 + (i % 3) * 0.2;
    const dx = Math.cos(a), dz = Math.sin(a), px = -dz * w, pz = dx * w, bx = dx * 0.05, bz = dz * 0.05;
    pos.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, bx + dx * lean, hgt, bz + dz * lean);
    for (let k = 0; k < 3; k++) nrm.push(dx * 0.5, 0.85, dz * 0.5);
    uv.push(0, 0, 0, 0, 0, 1);
  }
  const pasto = new THREE.BufferGeometry();
  pasto.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  pasto.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  pasto.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));

  const rock = blob(1, 0.42, 1.7); rock.translate(0, 0.35, 0);
  const bush = blob(1, 0.5, 4.2, 0.72, true); bush.translate(0, 0.5, 0);
  const trunk = new THREE.CylinderGeometry(0.065, 0.12, 1.75, 6, 1, true); trunk.translate(0, 0.72, 0);
  // Tres ramas que entran en la copa: se ven entre las hojas y son lo que queda en invierno.
  const ramas = [0, 1, 2].map((i) => { const g = new THREE.CylinderGeometry(0.016, 0.058, 0.92, 3, 1, true); g.translate(0, 0.46, 0); g.rotateZ(0.66); g.rotateY(i * 2.094 + 0.4); g.translate(0, 1.18 + i * 0.13, 0); return { geo: g, part: 0 }; });
  const corazon = blob(0, 0.35, 9.1, 0.8, true); corazon.scale(0.4, 0.4, 0.4); corazon.translate(0, 1.95, 0);
  const hojas = ramos(48, 0.33);
  // Casa: caja + techo a dos aguas (prisma triangular).
  const walls = new THREE.BoxGeometry(7, 3.2, 5.4); walls.translate(0, 1.1, 0);
  const rp = [-3.8, 2.7, -3.0, 3.8, 2.7, -3.0, -3.8, 2.7, 3.0, 3.8, 2.7, 3.0, -3.8, 4.1, 0, 3.8, 4.1, 0];
  const ri = [0, 4, 1, 1, 4, 5, 2, 3, 4, 3, 5, 4, 0, 2, 4, 1, 5, 3, 0, 1, 2, 1, 3, 2], rpos = []; // los dos últimos: el alero por debajo
  for (const i of ri) rpos.push(rp[i * 3], rp[i * 3 + 1], rp[i * 3 + 2]);
  const roofGeo = new THREE.BufferGeometry(); roofGeo.setAttribute('position', new THREE.Float32BufferAttribute(rpos, 3)); roofGeo.computeVertexNormals();
  const fence = new THREE.BoxGeometry(1, 1, 0.09); fence.translate(0, 0.5, 0);
  // Árbol alto: tronco + copa alargada. En el vertex shader se vuelve columna (álamo) o cono (ciprés, pino).
  const tallTrunk = new THREE.CylinderGeometry(0.06, 0.11, 1.4, 6, 1, true); tallTrunk.translate(0, 0.6, 0);
  const tallCrown = blob(1, 0.28, 5.5, 1, true); tallCrown.scale(0.62, 2.0, 0.62); tallCrown.translate(0, 2.9, 0);
  const vineRow = new THREE.BoxGeometry(0.6, 1.5, 9); vineRow.translate(0, 0.75, 0);
  const far = (g, x, y, z, sx = 1, sy = 1, sz = 1) => { g.scale(sx, sy, sz); g.translate(x, y, z); return g; };
  const col = (r, h, x, y, z) => { const g = new THREE.CapsuleGeometry(r, h, 3, 9); g.translate(x, y + h / 2 + r * 0.3, z); return g; };
  return {
    pasto: merge([{ geo: pasto, part: 0 }]),
    roca: merge([{ geo: rock, part: 0 }]),
    arbusto: merge([{ geo: bush, part: 1 }]),
    arbol: merge([{ geo: trunk, part: 0 }, ...ramas, { geo: corazon, part: 1, core: true }, { geo: hojas, part: 1 }, ...(ARBOLADO ? [{ geo: geoBase(), part: 0 }] : [])]),
    palma: palma(),
    quisco: merge([{ geo: col(0.17, 2.4, 0, -0.2, 0), ang: [0, 0] }, { geo: col(0.13, 1.3, 0.42, 0.5, 0.05), ang: [0.42, 0.05] }, { geo: col(0.12, 0.9, -0.3, 0.9, -0.22), ang: [-0.3, -0.22] }]),
    casa: merge([{ geo: walls, part: 0 }, { geo: roofGeo, part: 1 }]),
    casaCerca: SIN_CASAS2 ? null : merge([{ geo: walls, part: 0 }, { geo: roofGeo, part: 1 }, ...piezas2(THREE)]), // casas_2.js
    reja: merge([{ geo: fence, part: 0 }]),
    alto: merge([{ geo: tallTrunk, part: 0 }, { geo: tallCrown, part: 1 }]),
    // Versiones livianas para lejos: icosaedro sin subdividir (20 caras) y tronco de 4 lados. A más de 100 m no se nota.
    rocaFar: merge([{ geo: far(blob(0, 0.42, 1.7), 0, 0.35, 0), part: 0 }]),
    arbustoFar: merge([{ geo: far(blob(0, 0.5, 4.2, 0.72, true), 0, 0.5, 0), part: 1 }]),
    arbolFar: merge([{ geo: far(new THREE.CylinderGeometry(0.065, 0.12, 1.75, 4, 1, true), 0, 0.72, 0), part: 0 }, { geo: far(blob(0, 0.75, 9.1, 0.8, true), 0, 1.96, 0, 1.05, 0.92, 1.05), part: 1 }]),
    altoFar: merge([{ geo: far(new THREE.CylinderGeometry(0.06, 0.11, 1.4, 4, 1, true), 0, 0.6, 0), part: 0 }, { geo: far(blob(0, 0.52, 5.5, 1, true), 0, 2.9, 0, 0.62, 2.0, 0.62), part: 1 }]),
    vid: merge([{ geo: vineRow, part: 1 }]),
  };
}

// Especie y fracción acumulada de la mezcla de vereda (supuesta).
const VEREDA = [['platano', 0.22], ['liquidambar', 0.37], ['acacio', 0.54], ['parasol', 0.64], ['pimiento', 0.74], ['esclerofilo_redondo', 0.84], ['siempreverde_urbano', 0.9], ['caduco_medio', 1]];
const hash2 = (ix, iz, k) => { let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(k + 1, 2147483647); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// Giro de un árbol de copa redonda con el ancho de la copa sumado como vueltas completas: 12 % más por vuelta (ver TYPE 3).
const giroAncho = (r, n) => 0.01 + r * 6.26 + n * 2 * Math.PI;
// Desplazamientos (dx, dz) del cuadrado de radio R, del centro hacia afuera.
function anillos(R) {
  const o = [];
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) o.push([dx, dz]);
  return Int16Array.from(o.sort((a, b) => a[0] * a[0] + a[1] * a[1] - b[0] * b[0] - b[1] * b[1]).flat());
}
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ¿Cae (x, z) en alguna caja [x0, z0, x1, z1] o franja { puntos, ancho } de la zona?
function enZona(Z, x, z) {
  const C = Z.cajas, N = Z.lineas; // por índice y sin Math.hypot: se pregunta por cada árbol y casa, y dejaba basura
  for (let k = 0; k < C.length; k++) { const c = C[k]; if (x >= c[0] && x < c[2] && z >= c[1] && z < c[3]) return true; }
  for (let k = 0; k < N.length; k++) {
    const p = N[k].puntos, ancho = N[k].ancho;
    for (let i = 0; i + 1 < p.length; i++) {
      const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], t = Math.min(1, Math.max(0, ((x - p[i][0]) * dx + (z - p[i][1]) * dz) / (dx * dx + dz * dz)));
      if (menosDe(x - p[i][0] - dx * t, z - p[i][1] - dz * t, ancho)) return true;
    }
  }
  return false;
}

// Índice espacial de los ríos (tramos por celda): a qué distancia está el eje del río más cercano y su semiancho.
export class RiverIndex {
  constructor(c, cell = 128) {
    this.c = c; this.cell = cell; this.map = new Map(); this._o = { d: 0, hw: 0 };
    for (let k = 0; k < c.types.length; k++) {
      if (c.tapado && c.tapado[k]) continue; // bajo tierra no estorba a nadie
      const hw = c.types[k] / 20, pad = hw * 2.4 + 10;
      for (let i = c.offsets[k]; i < c.offsets[k + 1] - 1; i++) {
        const x0 = c.coords[i * 2], z0 = c.coords[i * 2 + 1], x1 = c.coords[i * 2 + 2], z1 = c.coords[i * 2 + 3];
        for (let cz = Math.floor((Math.min(z0, z1) - pad) / cell); cz <= Math.floor((Math.max(z0, z1) + pad) / cell); cz++)
          for (let cx = Math.floor((Math.min(x0, x1) - pad) / cell); cx <= Math.floor((Math.max(x0, x1) + pad) / cell); cx++) {
            const key = cx * 65536 + cz; let a = this.map.get(key); if (!a) this.map.set(key, (a = [])); a.push(i, hw);
          }
      }
    }
    for (const [key, a] of this.map) this.map.set(key, a.slice()); // al tamaño justo
  }
  near(x, z) {
    const a = this.map.get(Math.floor(x / this.cell) * 65536 + Math.floor(z / this.cell)); if (!a) return null;
    const c = this.c.coords, o = this._o; o.d = Infinity;
    for (let j = 0; j < a.length; j += 2) {
      const i = a[j], x0 = c[i * 2], z0 = c[i * 2 + 1], dx = c[i * 2 + 2] - x0, dz = c[i * 2 + 3] - z0;
      const t = Math.min(1, Math.max(0, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz + 1e-9))), d = Math.hypot(x - x0 - dx * t, z - z0 - dz * t);
      if (d < o.d) { o.d = d; o.hw = a[j + 1]; }
    }
    return o;
  }
  // Cuánto hay que correr un rectángulo (centro, giro y semilados) para que no pise el cauce ni su talud (m metros más allá del
  // fondo): [dx, dz], con ceros si no lo toca, o null si habría que moverlo más de tope metros.
  libra(x, z, rot, hx, hz, m = 2.6, tope = 6) {
    const P = this.c.coords, C = this.cell, co = Math.cos(rot), si = Math.sin(rot), R = Math.hypot(hx, hz) + m; let sx = 0, sz = 0;
    for (let v = 0; v < 4; v++) {
      let peor = 0.05, mx = 0, mz = 0; const X = x + sx, Z = z + sz;
      for (let cx = Math.floor((X - R) / C); cx <= (X + R) / C; cx++) for (let cz = Math.floor((Z - R) / C); cz <= (Z + R) / C; cz++) {
        const a = this.map.get(cx * 65536 + cz); if (!a) continue;
        for (let j = 0; j < a.length; j += 2) {
          const i = a[j], ex = P[i * 2 + 2] - P[i * 2], ez = P[i * 2 + 3] - P[i * 2 + 1], L = Math.hypot(ex, ez); if (L < 0.01) continue;
          const tx = ex / L, tz = ez / L, ox = X - P[i * 2], oz = Z - P[i * 2 + 1], u = ox * tx + oz * tz, d = ox * -tz + oz * tx;
          const lt = Math.abs(co * tx - si * tz) * hx + Math.abs(si * tx + co * tz) * hz; if (u < -lt - a[j + 1] || u > L + lt + a[j + 1]) continue;
          const pisa = a[j + 1] + m + Math.abs(co * tz + si * tx) * hx + Math.abs(si * tz - co * tx) * hz - Math.abs(d);
          if (pisa > peor) { peor = pisa; const q = d < 0 ? -pisa : pisa; mx = -tz * q; mz = tx * q; }
        }
      }
      if (!mx && !mz) return [sx, sz];
      sx += mx; sz += mz; if (Math.hypot(sx, sz) > tope) return null;
    }
    return null;
  }
}

const CERO = [0, 0];
const zonaDe = (x, z, S) => Math.floor(x / S) * 1024 + Math.floor(z / S);
// Tono de muro y color de techo en un número bajo 199: tono * 10 + color. Desde el tono 17 quedan 28 lugares: cuatro tonos por siete colores (los de casa).
const codigoMuro = (tono, color) => (tono < 17 ? tono * 10 + color : 170 + (tono - 17) * 7 + Math.min(6, color));
export class Props {
  constructor({ hf, manifest, env, coreAlb, land, amount, labels, shadowTex, streets, formas, reglas, materiales }) {
    this._c = [0, 0]; this._alamoOn = false; this.streets = streets; this.river = null; this.canal = null; this.urban = null; this.relevados = null; this.zoneVersion = 0; // relevados: edificios descritos a mano (pueblos.js) // RiverIndex: para sembrar bolones en el lecho
    this.nearU = { value: 2.3 }; // distancia cámara–animal: la vegetación más cerca que eso se hace transparente
    this.satU = { uSat: { value: null }, uSatA: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, uSatB: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] } };
    this.hf = hf; this.m = manifest; this.land = land; this.amount = amount;
    this._buildUrban(labels);
    this.group = new THREE.Group();
    const geos = geometries(), nrm = new THREE.Vector3();
    this._n = nrm;
    const tabla = tablas(formas); this.especies = tabla.especies; this.altos = tabla.altos;
    this.copaDe = (kind) => tabla.uniforms.uCopa.value[kind]; this.grupo = formas?.grupo || null;
    this.idForma = new Map((formas || []).map((f, i) => [tabla.especies[i]?.join(':'), f.id]));
    this.anchoCopa = (kind) => { const c = tabla.uniforms.uCopa.value[kind]; return Math.max(c.x, c.y); };
    this.mata0 = Math.min(...(formas || []).map((f, i) => (f.id.startsWith('arbusto') && tabla.especies[i] ? tabla.especies[i][1] : Infinity)));
    this.materiales = materiales || null; this.reglas = reglas || null; this.porForma = new Map((formas || []).map((f, i) => [f.id, tabla.especies[i]])); this.urbF = new Map();
    this.types = TYPES.map((t, i) => {
      const range = t.range * (0.6 + 0.4 * amount), max = amount < 1 && t.liviano ? t.liviano : Math.ceil(t.max * amount);
      const uniforms = { ...env, ...this.satU, ...tabla.uniforms, uTecho: { value: Array.from({ length: 10 }, (_, k) => new THREE.Vector3(...((materiales && materiales.colores[k]) || [0.3, 0.31, 0.32]))) }, uNear: this.nearU, uCamRel: { value: new THREE.Vector3() }, uAnchor: { value: new THREE.Vector2() }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) }, uRange: { value: range }, uCoreAlb: { value: coreAlb }, uShadow: { value: shadowTex }, uCamY: { value: 0 } };
      if (t.key === 'reja') uniforms.uRayas = rayas(); // muros_vivos.js
      const material = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, defines: { TYPE: i, ...(ARBOLADO && (i === 3 || i === 6) ? { ARBOLADO: 1 } : {}), ...(i === 6 ? { ALAMO_CERCA: 0 } : {}), ...(i === 5 ? { BOCETO: 1 } : {}) }, side: i === 0 || t.key === 'palma' ? THREE.DoubleSide : THREE.FrontSide });
      const level = (geo, mat = material) => { // un nivel de detalle = una malla instanciada con sus propios búferes
        const g = new THREE.InstancedBufferGeometry();
        for (const k of ['position', 'normal', 'uv', 'aC']) if (geo.attributes[k]) g.setAttribute(k, geo.attributes[k]);
        g.setIndex(geo.index);
        const iPR = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), iSV = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2);
        iPR.setUsage(THREE.DynamicDrawUsage); iSV.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('iPR', iPR); g.setAttribute('iSV', iSV); g.instanceCount = 0;
        const iPie = t.key === 'casa' ? new THREE.InstancedBufferAttribute(new Float32Array(max), 1) : null; if (iPie) { iPie.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iPie', iPie); }
        const iTipo = t.key === 'casa' ? new THREE.InstancedBufferAttribute(new Float32Array(max), 1) : null; if (iTipo) { iTipo.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iTipo', iTipo); }
        const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; this.group.add(mesh);
        return { mesh, iPR, iSV, iPie, iTipo, n: 0 };
      };
      const lods = [level(geos[t.key])];
      if (t.lod && geos[t.key + 'Far']) lods.push(level(geos[t.key + 'Far']));
      if (CERCA && (t.key === 'casa' || t.key === 'reja')) lods.push(level(geos[t.key])); // las de al lado: pasan a profundidad por píxel en ponProfundas()
      const junto = !t.lod && lods.length > 1;
      let c2 = null; // las casas con ficha (casas_2.js), en su propia malla y con su propio programa: [de lejos, de cerca]
      if (t.key === 'casa' && !SIN_CASAS2) {
        const m2 = new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader: FRAG, defines: { ...material.defines, CASAS2: 1 }, side: material.side });
        c2 = [level(geos.casa, m2)]; if (junto) c2.push(level(geos.casaCerca, m2)); lods.push(...c2);
      }
      return { ...t, range, max, mesh: lods[0].mesh, lods, junto, c2, uniforms, cache: new Map(), cx: NaN, cz: NaN, ax: 0, az: 0 };
    });
  }

  // Clase de cobertura de suelo en un punto (ver CLASES en tools/build_landcover.mjs).
  _cls(x, z) {
    if (x < 0 && this.poniente) return this.poniente.clase(x, z);
    const l = this.land, i = Math.floor((x / this.m.core.sizeX) * l.w), j = Math.floor((z / this.m.core.sizeZ) * l.h);
    return i < 0 || j < 0 || i >= l.w || j >= l.h ? 0 : l.data[j * l.w + i];
  }

  _patio(x, z) { // suelo de manzana (data.js, patioUrbano)
    if (x < 0 && this.poniente) return this.poniente.patio(x, z) > 200;
    const l = this.land, i = Math.floor((x / this.m.core.sizeX) * l.w), j = Math.floor((z / this.m.core.sizeZ) * l.h);
    return !!l.patio && i >= 0 && j >= 0 && i < l.w && j < l.h && l.patio[j * l.w + i] > 200; // 128 es el pasto junto al camino (borde.js)
  }

  // Grilla de densidad urbana (100 m) a partir de las localidades OSM.
  _buildUrban(labels) {
    const G = 100, W = (this.uw = Math.ceil(this.m.core.sizeX / G)), H = Math.ceil(this.m.core.sizeZ / G);
    // Dos grillas: pueblos chicos (se confía en el nodo OSM, porque WorldCover no siempre los marca como urbanos) y
    // ciudades/barrios (solo deciden dónde van los edificios altos; la mancha urbana misma viene de la cobertura).
    const small = (this.urbanSmall = new Uint8Array(W * H)), big = (this.urbanBig = new Uint8Array(W * H));
    for (const [, k, x, z] of labels.items) {
      const cfg = URBAN[labels.kinds[k]]; if (!cfg) continue;
      const [R, peak] = cfg, r = Math.ceil(R / G), ci = Math.floor(x / G), cj = Math.floor(z / G), u = R > 1000 ? big : small;
      for (let j = Math.max(0, cj - r); j <= Math.min(H - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(W - 1, ci + r); i++) {
        const d = Math.hypot(i - ci, j - cj) / r; if (d >= 1) continue;
        const val = 255 * peak * (1 - d * d); if (val > u[j * W + i]) u[j * W + i] = val;
      }
    }
  }
  _urbanAt(x, z, big) { return x < 0 ? 0 : ((big ? this.urbanBig : this.urbanSmall)[Math.floor(z / 100) * this.uw + Math.floor(x / 100)] || 0) / 255; }

  // ---------- Árboles y edificios reales (zones.js) ----------
  // Donde hay datos por zonas, los árboles (tipos 3 y 6) y las casas (5) dejan de inventarse: cada árbol detectado en
  // la altura de dosel y cada huella de edificio se pone en su lugar. Qué especie es cada árbol sigue saliendo de la
  // cobertura de suelo, la altitud y la exposición, pero ahora con su altura real.
  useZones() { this.real = { 2: new Map(), 3: new Map(), 5: new Map(), 6: new Map(), 8: new Map(), 9: new Map() }; this.zoneCells = new Map(); this.jobs = []; }
  // ¿Cae en una vía, un andén, una pista o una losa? (rieles.js, aeropuerto.js)
  _enVia(x, z) { const V = this.vias; if (V) for (let i = 0; i < V.length; i++) if (V[i].arbol(x, z)) return true; return false; }
  // Locales a la calle de una zona: comercios, comida y servicios con nombre de OpenStreetMap (los mismos de los letreros).
  async _locales(x0, z0) {
    const P = 4096, S = this.zoneSize, ruta = (f) => new URL(rutaZona('pois', `${f}.json`), import.meta.url), lee = (f) => fetch(ruta(f)).then((r) => (r.ok ? r.json() : [])).catch(() => []);
    const hay = sumaPoniente(new Set(await (this.indiceLocales ||= lee('index'))), 'pois'), o = [], pide = [];
    for (let ix = Math.floor((x0 - 9) / P); ix <= Math.floor((x0 + S + 9) / P); ix++) for (let iz = Math.floor((z0 - 9) / P); iz <= Math.floor((z0 + S + 9) / P); iz++) {
      if (hay.has(ix + '_' + iz)) pide.push(lee(ix + '_' + iz).then((l) => { for (const [, k, x, z] of l) if (k <= 2) o.push(x + ix * P, z + iz * P); }));
    }
    await Promise.all(pide); return o;
  }
  // Cierros del frente de cuadra sin casa de una zona (cierros.js, frente). Sin archivo, no se agrega nada.
  async _frentes(key) {
    const lee = (f) => fetch(new URL(`../data/cierres_cuadra/${f}`, import.meta.url)).then((r) => (r.ok ? r : null)).catch(() => null);
    const hay = await (this.indiceFrentes ||= lee('indice.json').then(async (r) => new Set(r ? await r.json() : [])));
    const r = hay.has(key) && await lee(key + '.bin');
    return r ? new DataView(await r.arrayBuffer()) : null;
  }
  // Donde hay local a la calle no va cierro: la casa que recibe su letrero (la más cercana a menos de 9 m, como en
  // signs.js) queda con la fachada libre. Manda la foto: si ahí se vio un cierro (cierro con dato), se deja.
  // 16 de cada 100 conservan una reja que deja ver: así son 327 locales de la región con foto de calle. En cuál va es sorteo fijo.
  *_abreLocales(c, locales) { // generador: se corta para no pasarse del plazo (ver _cierra)
    const G = 32, celdas = new Map(), llave = (i, j) => i * 65536 + j;
    for (let k = 0; k < c.length; k += 7) { const g = llave(Math.floor(c[k] / G), Math.floor(c[k + 1] / G)); let l = celdas.get(g); if (!l) celdas.set(g, (l = [])); l.push(k); }
    for (let n = 0; n < locales.length; n += 2) {
      if (n % 64 === 0) yield;
      const x = locales[n], z = locales[n + 1], i = Math.floor(x / G), j = Math.floor(z / G); let mejor = -1, d = 9;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const k of celdas.get(llave(i + a, j + b)) || []) {
        const co = Math.cos(c[k + 2]), si = Math.sin(c[k + 2]), ox = x - c[k], oz = z - c[k + 1], e = Math.hypot(Math.max(Math.abs(co * ox - si * oz) - c[k + 3] / 2, 0), Math.max(Math.abs(si * ox + co * oz) - c[k + 4] / 2, 0));
        if (e < d) { d = e; mejor = k; }
      }
      if (mejor >= 0 && c[mejor + 5] == null) c[mejor + 5] = !c[mejor + 6] && hash2(Math.round(c[mejor] * 4), Math.round(c[mejor + 1] * 4), 57) < 0.16 ? 'reja' : 'ninguno';
    }
  }
  // Una zona trae decenas de miles de árboles y edificios: se clasifican de a poco (≈3 ms por cuadro) para no dar tirones.
  addZone(key, data) { // la lista de galpones llega antes de repartir las casas
    if (this.esGalpon === undefined) { (this.esperan ||= new Set()).add(key); (this.listaG ||= cargaGalpones().then((g) => { this.esGalpon = g; })).then(() => { if (this.esperan.delete(key)) this.addZone(key, data); }); return; }
    this.paso ||= cargaPaso().then(() => { for (const t of this.types) { t.cache.clear(); rehacer(t); } }); this.jobs.push({ key, data, t: 0, b: 0, put: [], casas: [], centros: [] }); } // centros: el original de cada casa, para que su cierro no se sortee de nuevo
  _work(budget) {
    const t0 = performance.now();
    while (this.jobs.length && performance.now() - t0 < budget) {
      // Primero la zona donde está la cámara: sus casas y árboles, y enseguida sus cierros; las demás, por cercanía. Los cierros de una
      // zona esperan solo a las casas de las que quedan a menos de 150 m: si no, al llegar demoraban unos 10 segundos en aparecer.
      const S = this.zoneSize, dist = ({ x0, z0 }) => Math.hypot(Math.max(x0 - this.camX, 0, this.camX - x0 - S), Math.max(z0 - this.camZ, 0, this.camZ - z0 - S));
      // En la introducción: lo que se ve, después lo de la toma que viene, y al final los cierros y el resto.
      const O = this.otra, L = this.lejana, de = (P, { x0, z0 }) => Math.hypot(Math.max(x0 - P.x, 0, P.x - x0 - S), Math.max(z0 - P.z, 0, P.z - z0 - S));
      const lejos = (j) => { const d = dist(j.data); return (j.lotes ? (j.locales ? (O ? 3000 : 150) : 1e9) : 0) + (O && d > 700 ? 700 + Math.min(d, de(O, j.data), 300 + de(L, j.data)) : d); };
      const cual = this.jobs.reduce((m, j, i) => (lejos(j) < lejos(this.jobs[m]) ? i : m), 0), job = this.jobs[cual];
      if (job.lotes && !job.locales) break; // aún llegan sus locales
      if (job.lotes) { if (this._cierra(job, t0 + budget)) { this.jobs.splice(cual, 1); this._ajusta(job.key); } continue; }
      if (this._step(job, t0 + budget)) {
        const casas = job.casas.length; if (this.streets && (casas || hayRejas(job.key))) { const q = { key: job.key, data: job.data, put: job.put, casas: job.casas, centros: job.centros, lotes: new Map(), c: 0, cuadras: null, locales: null }; this.jobs.push(q); Promise.all([casas ? this._locales(job.data.x0, job.data.z0) : [], casas ? this._frentes(job.key) : null, casas ? portones(job.key) : null, entradas(job.key), rejas(job.key).catch((e) => (console.warn('[rejas]', e), null))]).then(([l, f, p, e, r]) => { q.frentes = f; q.portones = p; q.entradas = e; q.rejas = r; q.locales = l; }); } this.jobs.splice(cual, 1); this.zoneCells.set(job.key, job.put); this._invalidate(job.data.x0, job.data.z0); this.zoneVersion++; if (!this.jobs.some((q) => q.key === job.key)) this._ajusta(job.key);
      }
    }
  }
  // Las listas por celda crecen de a saltos (parten con 17 lugares aunque guarden 5): con la zona lista, se copian al tamaño justo.
  _ajusta(key, k = 0, put = this.zoneCells.get(key)) {
    if (!put || this.zoneCells.get(key) !== put) return; // la zona se soltó
    for (const fin = Math.min(put.length, k + 4000); k < fin; k += 2) { const m = this.real[put[k]], l = m.get(put[k + 1]); if (l) m.set(put[k + 1], l.slice()); }
    if (k < put.length) setTimeout(() => this._ajusta(key, k, put), 0); // de a 2.000 celdas, para no dar un tirón
    else this.zoneCells.set(key, put.slice());
  }
  _step(job, fin) { // trabaja hasta la hora `fin`, mirando el reloj cada pocos elementos; true cuando terminó la zona
    const { data, put } = job, hf = this.hf, A = this.amount;
    const ultima = [], lista = []; // la última celda usada de cada tipo: los elementos vienen en orden y casi siempre es la misma
    const push = (ti, x, z, rot, sc, vk) => {
      if ((ti === 3 || ti === 6 || ti === 9) && this._enVia(x, z)) return;
      const C = this.types[ti].cell, ck = Math.floor(x / C) * 65536 + Math.floor(z / C);
      let l = lista[ti];
      if (ultima[ti] !== ck) { const m = this.real[ti]; l = m.get(ck); if (!l) { m.set(ck, (l = [])); put.push(ti, ck); } ultima[ti] = ck; lista[ti] = l; }
      l.push(x, z, rot, sc, vk);
    };
    const partidos = this.origenesEpoca; // solo las cajas partidas o recortadas a mano tienen origen: se descarta por x sin armar el texto
    const conOrigen = partidos?.size ? (this.xPartidos ||= new Set([...partidos.keys()].map((k) => +k.split(',')[0]))) : null;
    const T = data.trees; let n = job.t;
    for (; n < T.length; n += 4) {
      if (n % 128 === 0 && n > job.t && performance.now() > fin) break; // cada 32 árboles
      const x = T[n], z = T[n + 1], h = T[n + 2], r = hash2(Math.round(x * 4), Math.round(z * 4), 11), v = hash2(Math.round(z * 4), Math.round(x * 4), 12);
      if (h < 8 && r > A) continue; // calidad liviana: la mitad de los árboles bajos
      if (hf.base(x, z) > TOPE_ARBOLES) continue; // sobre esa cota el dosel satelital confunde roca y nieve con árboles
      const c = this._cls(x, z), alt = hf.base(x, z), south = (hf.slope2(x, z), hf._s[1]);
      let ti = 3, kind = 1;
      if (c === 13) { ti = 6; kind = alt > 1400 ? 3 : 2; }                                                         // plantación: eucalipto o pino
      else if (c === 4 || c === 10 || c === 11) { if (h >= 9) { ti = 6; kind = 0; } else kind = 4; }                // álamos en el campo
      else if (c === 5 || c === 12) kind = c === 12 && r < 0.4 ? 1 : 4;                                             // ciudad: la altura no dice la especie
      else if (c === 8 || c === 9) { if (h >= 8) { ti = 6; kind = 0; } else kind = 4; }                             // sauces y álamos junto al agua
      else if (alt > 1050 && alt < 2300 && south > 0.12 && h >= 6 && r < 0.5) { ti = 6; kind = 1; }                // ciprés de la cordillera
      else if (h >= 15 && alt < 1200) { ti = 6; kind = 2; }                                                        // eucaliptos sueltos
      else kind = alt < 1100 && h < 6 && south <= 0.1 ? 0 : south > 0.1 ? 2 : 1;                                   // espino, peumo, quillay
      const regla = this.reglas && this._regla(x, z, c, alt, h);
      if (regla) [ti, kind] = regla;
      const ruAr = zonaRural(x, z);
      if (ruAr && ruAr.alamos && alt <= 2600 && h >= 8 && !(T[n + 3] < 0)) { ti = 6; kind = 4; } // álamos rurales: kind 4; no pisa especie OSM ni hitos
      const esp = T[n + 3] < 0 && this.especies[-T[n + 3] - 1]; // especie que dice OpenStreetMap (urban.js); manda sobre lo supuesto
      if (T[n + 3] < 0) (this.fijos ||= new Set()).add(x + ',' + z); // visto en foto u OSM: paso.js no lo corre
      if (esp && this._cabe(esp, h)) [ti, kind] = esp;
      // Árbol de ciudad sin especie conocida (casi todos): una mezcla de las comunes de vereda. Supuesto, no dato: en cada
      // cuadra de unos 90 m predomina una.
      else if (!ARBOLADO && !regla && (c === 5 || c === 12) && h < 18 && !(T[n + 3] >= 100)) {
        const cuadra = hash2(Math.floor(x / 90), Math.floor(z / 90), 41), u = hash2(Math.round(x * 4), Math.round(z * 4), 42) < 0.6 ? cuadra : hash2(Math.round(x * 4), Math.round(z * 4), 43);
        let q = 0; while (q < VEREDA.length - 1 && u >= VEREDA[q][1]) q++;
        const e = this.porForma.get(VEREDA[q][0]); if (e && this._cabe(e, h)) [ti, kind] = e;
      }
      else if (ARBOLADO && !regla && !esp && (c === 5 || c === 12) && !(T[n + 3] >= 100)) [ti, kind] = this._deCalle(x, z, h) || [ti, kind];
      // La altura es la medida y no se toca: si la forma elegida no llega a ese alto, el árbol es de otra que sí.
      if (!this._cabe([ti, kind], h, true)) [ti, kind] = this._alta(h, c === 5 || c === 12, hash2(Math.round(x * 4), Math.round(z * 4), 33)) || [ti, kind];
      if (ARBOLADO && ti === 6 && kind === 2) [ti, kind] = this.porForma.get('eucalipto_hoja'); // el huso liso sobre un tronco gris parecía un ciprés gigante
      const vk = v * 0.999 + kind, f = (vk * 5.7) % 1;
      const sc = ti === 9 ? h / 2.65 : ti === 6 ? h / (4.9 * (0.9 + f * 0.25)) : h / (2.65 * (kind === 0 ? 0.76 : 0.9 + f * 0.35));
      const medida = T[n + 3] >= 16 && T[n + 3] < 32 ? T[n + 3] - 16 : 0; // radio de copa medido en el mapa de copas de 2026 (m)
      if (medida) data.medidas = true;
      const copa = ti === 3 && T[n + 3] >= 100 ? T[n + 3] - 100 : 0; // árbol de parque o bosque (cerros_verde.js): 0 a 3 cuartos más ancho
      let giro = medida && ti === 3 ? giroAncho(r, this._vueltasCopa(kind, Math.max(0.4, sc), medida)) : copa ? giroAncho(r, copa * 2) : ti === 3 && (c === 5 || c === 12) ? giroAncho(r, 2) : r * 6.283; // en la ciudad, copas más anchas
      if (ARBOLADO && ti === 3 && (c === 5 || c === 12)) giro = giroAncho(r, this._anchoEspecie(kind, f, Math.floor(giro / (2 * Math.PI)), medida ? 0.85 : 1));
      push(ti, x, z, giro, Math.max(0.4, sc), vk);
      if (ti === 6 && kind === 4 && ruAr && ruAr.alamos && ruAr.alamos.grupo && this._bordeAlamo(x, z)) {
        const g0 = ruAr.alamos.grupo[0], g1 = ruAr.alamos.grupo[1], nG = g0 + Math.floor(v * (g1 - g0 + 1));
        for (let e = 1; e < nG; e++) {
          const xx = x + (hash2(Math.round(x * 4), Math.round(z * 4), 82 + e) - 0.5) * 8;
          const zz = z + (hash2(Math.round(z * 4), Math.round(x * 4), 92 + e) - 0.5) * 8;
          this._plantaAlamo(push, xx, zz, hash2(Math.round(xx * 4), Math.round(zz * 4), 70 + e), ruAr);
        }
      }
    }
    const antes = job.t; job.t = n; if (n < T.length || (n > antes && performance.now() > fin)) return false; // las casas parten en otro cuadro
    const B = data.bld;
    if (!job.pegada) { // quién está pegado a quién: se arma de a poco, antes de la primera casa
      job.arma ||= pegadas(B);
      let r; while (!(r = job.arma.next()).done) if (performance.now() > fin) return false;
      job.pegada = r.value; job.arma = null;
    }
    for (n = job.b; n < B.length; n += 6) {
      if (n % 48 === 0 && n > job.b && performance.now() > fin) break; // cada 8 casas
      if (B[n + 5] >= 5) { if (!data.cierros?.some((q) => Math.hypot(q[0] - B[n], q[1] - B[n + 1]) < Math.min(q[3], q[4]) / 2)) job.casas.push(B[n], B[n + 1], -B[n + 4], B[n + 2], B[n + 3], cierroVisto(B[n], B[n + 1]), !cierroVisto(B[n], B[n + 1])), job.centros.push(B[n], B[n + 1]); continue; } // los edificios altos están en el skyline (city.js), que se dibuja a cualquier distancia
      const x = B[n], z = B[n + 1], L = B[n + 2], W = B[n + 3], area = L * W;
      const origen = conOrigen?.has(x) ? partidos.get([x, z, L, W].join(',')) : undefined, partido = (origen?.[4] ?? 0) > 0, sx = partido ? origen[0] : x, sz = partido ? origen[1] : z;
      const sl = partido ? origen[2] : L, sw = partido ? origen[3] : W, areaSemilla = partido ? sl * sw : area, r = hash2(Math.round(sx * 4), Math.round(sz * 4), 13);
      // Sin dato de pisos (casi todo lo que no es OSM): un piso. Solo en ciudad una parte de las casas medianas tiene dos.
      // Una huella grande no es un edificio alto: es un galpón, un colegio o varias casas pareadas fundidas en una.
      let floors = B[n + 5] || (areaSemilla > 110 && areaSemilla < 320 && r < 0.3 && this._cls(sx, sz) === 5 && hf.base(sx, sz) < 900 ? 2 : 1);
      const zr = zonaRural(sx, sz);
      if (zr && zr.casa && !B[n + 5]) floors = 1; // un piso salvo que el dato de la huella ya traiga dos
      // Edificio relevado a mano: sus pisos y el tono real de su muro. Los demás sortean entre los tonos comunes.
      const rv = this.relevados && this.relevados.at(sx, sz, sl, sw, -B[n + 4]);
      if (rv && rv.hito) continue; // los hitos (la iglesia) se construyen aparte, a mano: hitos_pueblo.js
      if (rv && rv.pisos) floors = rv.pisos;
      // Tipo de casa (casas_tipos.js): por comuna, tamaño y si está pegada a otra. Los edificios relevados quedan como se vieron.
      const peg = !rv && !partido && job.pegada(n);
      const casa = rv ? { tipo: 0, pisos: floors } : casaDe(sx, sz, { area: areaSemilla, pisos: floors, pegada: peg, sinDato: !B[n + 5], u: hash2(Math.round(sx * 4), Math.round(sz * 4), 71), w: hash2(Math.round(sx * 4), Math.round(sz * 4), 72) });
      const areaEpoca = partido ? areaSemilla : area, ficha = fichaDe(sx, sz);
      // Pisos del SII (epoca.js): mandan sobre el sorteo, sin cambiar el tipo ni el color. No en casas relevadas, rurales o con tono visto.
      const ps = !rv && !(zr && zr.casa) && this.epoca && casa.pisos <= 2 && areaEpoca >= 16 && areaEpoca <= 420 && tonoVisto(sx, sz) < 0 ? this.epoca.pisos(...(origen ? [origen[0], origen[1]] : [sx, sz])) : 0;
      if (ps) casa.pisos = ps;
      const te = !rv && !(zr && zr.casa) && this.epoca && areaEpoca >= 16 && areaEpoca <= 420 ? this.epoca.tipoDe(sx, sz, casa.pisos, this.streets, sl, sw, B[n + 4], origen) : null; // una partición conserva la época y el tipo de su caja original
      if (te && !(te[1] > 14 && tonoVisto(sx, sz) >= 0)) { casa.tipo = te[0]; casa.epoca = te[1]; } // clases 6 en adelante: una casa con tono visto queda como estaba
      const cara = !rv && !ficha && !partido && !(zr && zr.casa) && this.frentes && casa.pisos <= 2 ? this.frentes.cara(x, z) : -1; if (cara >= 0) { casa.tipo = casa.pisos > 1 ? 3 : 5; casa.epoca = MARCA + cara + (tonoVisto(sx, sz) >= 0 ? CARAS : 0); } // casa con local a la calle
      floors = casa.pisos;
      const seed = rv && rv.tono >= 0 ? (rv.tono + 0.15 + r * 0.7) / 16 : (r * COMUNES) / 16;
      // El material va sumado al giro como vueltas completas: no cambia ni la forma ni el tamaño de ninguna casa.
      const mt = this.materiales && this.materiales.en(sx, sz, { area: areaSemilla, pisos: floors, tono: rv ? rv.tono : -1 });
      const kc = casa.tipo ? 200 * (casa.epoca && (cara >= 0 || tonoVisto(sx, sz) < 0) ? 10 + casa.epoca : 9 + casa.tipo + (tonoVisto(sx, sz) >= 0 ? 6 : 0)) : 0; // 22: clase 1 y 2 de epoca.js
      const vueltas = (mt ? 1 + codigoMuro(mt.tono < 0 ? Math.floor(seed * 16) : mt.tono, mt.color) : 0) + kc;
      const co = this.corre ? this.corre.en(job.key, origen ? origen[0] : x, origen ? origen[1] : z) : CERO, px = x + co[0], pz = z + co[1]; // la huella viene corrida (corre.js): se dibuja en su lugar y se busca por su centro original
      const li = this.canal ? this.canal.libra(px, pz, -B[n + 4], L / 2, W / 2) : CERO; if (!li) continue; // encima de un cauce entre muros no hay casas
      if (this.falsa?.(px + li[0], pz + li[1])) continue; // era la losa de una cancha o una piscina (casas_fuera.js)
      const altoCasa = zr && zr.casa && floors < 2 ? 0.72 + r * 0.16 : Math.min(99, floors) + seed * 0.999;
      const gira = ficha && ficha.gira && L < 99, Lc = gira ? W : L, Wc = gira ? L : W; // gira: la cumbrera va por el otro lado de la huella
      // Galpón: no lo relevado, con ficha, partido a mano, con local o con color visto en foto.
      let esG = false;
      if (this.esGalpon && L * W >= 150 && floors <= 2 && !rv && !ficha && !partido && cara < 0 && tonoVisto(sx, sz) < 0 && this.esGalpon(x, z)) {
        const k = Math.fround(px + li[0]) + ',' + Math.fround(pz + li[1]); esG = true; (this.galpones ||= new Set()).add(k); let l = (this.galponesZona ||= new Map()).get(job.key); if (!l) this.galponesZona.set(job.key, (l = [])); l.push(k);
      }
      if (!this.tapada?.(px + li[0], pz + li[1]) && !this.vias?.some((v) => v.casa(px + li[0], pz + li[1], -B[n + 4], L, W))) // bajo un techo de bencinera, marquesina o copa no se dibuja casa (servicentros.js), ni sobre una vía, un andén o una pista
      push(5, px + li[0], pz + li[1], (gira ? -((B[n + 4] + Math.PI / 2) % Math.PI) : -B[n + 4]) - (vueltas + 200 * (tipoBajo(sx, sz, sl, sw, floors, !!rv) + 1)) * 2 * Math.PI, -(Math.min(3200, Math.round(Lc * 10)) * 1000 + Math.min(999, Math.round(Wc * 10))), altoCasa);
      if (zr && zr.alamos && hf.base(x, z) <= 2600) {
        const g0 = (zr.alamos.grupo || [2, 4])[0], g1 = (zr.alamos.grupo || [2, 4])[1];
        const nG = g0 + Math.floor(r * (g1 - g0 + 1));
        const rad = Math.hypot(L, W) * 0.5 + 4.2;
        for (let e = 0; e < nG; e++) {
          const ang = (e / nG) * 6.283 + r * 1.7, d = rad + hash2(Math.round(x * 4), Math.round(z * 4), 61 + e) * 5.5;
          this._plantaAlamo(push, x + Math.cos(ang) * d, z + Math.sin(ang) * d, hash2(Math.round(x * 4), e, 63), zr);
        }
      }
      if (!SIN_CASAS2 && Math.max(L, W) > 60) { let l = (this.grandes ||= new Map()).get(job.key); if (!l) this.grandes.set(job.key, (l = [])); l.push(px + li[0], pz + li[1], -B[n + 4], -(Math.min(3200, Math.round(L * 10)) * 1000 + Math.min(999, Math.round(W * 10))), 0); }
      // Tipo santiaguino (casas_2.js): lo relevado, con ficha, con local, galpones y zonas rurales con reglas propias quedan igual.
      if (!SIN_CASAS2 && !rv && !ficha && cara < 0 && !(zr && zr.casa)) {
        const gx = px + li[0], gz = pz + li[1], cl = this.epoca ? this.epoca.clase(origen ? origen[0] : sx, origen ? origen[1] : sz) & 31 : 0;
        const cod = esG ? 0 : casa2(gx, gz, L, W, floors, peg, casa.epoca === 14 ? 5 : cl === 5 ? 0 : cl);
        if (cod) { const k = zonaDe(gx, gz, this.zoneSize); let m = (this.casas2 ||= new Map()).get(k); if (!m) this.casas2.set(k, (m = new Map())); m.set(clave2(gx, gz), cod + (tonoVisto(sx, sz) >= 0 ? 16384 : 0)); }
      }
      // Cierro del antejardín: se arma después, por cuadra, cuando ya están las casas de la zona (ver _cierra).
      const cierre = (partido && origen[4] > 1 ? 'ninguno' : null) || (rv && rv.cierre) || cierreRural(x, z) || cierroVisto(x, z) || (casa.epoca === 13 ? 'ninguno' : null) || (cara >= 0 ? (hash2(Math.round((px + li[0]) * 4), Math.round((pz + li[1]) * 4), 57) < 0.16 ? 'reja' : 'ninguno') : null); // el local, como en _abreLocales; el adobe de fachada continua no tiene antejardín ni reja
      job.casas.push(px + li[0], pz + li[1], -B[n + 4], L, W, cierre, !cierre && (floors > 4 || area > 2500)); job.centros.push(x + li[0], z + li[1]);
    }
    job.b = n; if (n < B.length) return false;
    for (const q of data.cierros || []) { job.casas.push(...q, false); job.centros.push(q[0], q[1]); } // edificios con ficha y cierro visto en foto
    return true;
  }
  // Cierros de una zona (cierros.js): primero se anota cada casa en sus calles y después se arma cada cuadra, partiendo por
  // las más cercanas a la cámara; esas se muestran apenas están. Trabaja hasta la hora `fin`; true cuando terminó.
  _cierra(job, fin) {
    const c = job.casas, S = this.streets;
    const hasta = (paso) => { while (!paso.next().done) if (performance.now() > fin) return false; return true; }; // sigue un generador mientras quede tiempo
    if (!job.abiertas) { if (!hasta((job.abre ||= this._abreLocales(c, job.locales)))) return false; job.abiertas = true; job.abre = null; }
    while (job.c < c.length) { for (let k = 0; k < 20 && job.c < c.length; k++, job.c += 7) anotar(job.lotes, S, c[job.c], c[job.c + 1], c[job.c + 2], c[job.c + 3], c[job.c + 4], c[job.c + 5], c[job.c + 6], c, job.centros[job.c / 7 * 2], job.centros[job.c / 7 * 2 + 1]); if (performance.now() > fin) return false; }
    if (!job.cuadras) { // en dos cuadros: medir las distancias y ordenar
      const d = (g) => Math.hypot(g.t.x0 + g.t.tx * g.t.len / 2 - this.camX, g.t.z0 + g.t.tz * g.t.len / 2 - this.camZ);
      if (!job.porOrdenar) { job.porOrdenar = [...job.lotes.values()].map((g) => [d(g), g]); return false; }
      job.cuadras = job.porOrdenar.sort((a, b) => b[0] - a[0]); job.porOrdenar = null; job.cerca = job.cuadras.some((q) => q[0] < 260);
      return false;
    }
    const C = this.types[8].cell, m = this.real[8], pone = (x, z, giro, largo, v) => { if (this.vias?.some((q) => q.cierro(x, z, giro, largo))) return; const k = Math.floor(x / C) * 65536 + Math.floor(z / C); let l = m.get(k); if (!l) { m.set(k, (l = [])); job.put.push(8, k); } l.push(x, z, giro, largo, v); }, pon = (x, z, giro, largo, v, visto, osm) => { if (this.abreCierro?.(x, z, giro, largo)) return; const rj = job.rj; if (rj && !osm) { if (visto) rj.visto(x, z, giro, largo); else if (rj.tapa(x, z, giro, largo)) return; } if (this.omiteCierro) { const ax = Math.cos(giro) * largo, az = Math.sin(giro) * largo; if (this.omiteCierro(x + ax * 0, z - az * 0, visto) || this.omiteCierro(x + ax * -0.45, z - az * -0.45, visto) || this.omiteCierro(x + ax * 0.45, z - az * 0.45, visto)) return; } if (visto) (this.vistos ||= new Set()).add(Math.fround(v)); const t = job.entradas && job.entradas.corta(x, z, giro, largo, visto); if (!t) pone(x, z, giro, largo, v); else for (const [px, pz, l] of t) pone(px, pz, giro, l, v); }; // donde entra un auto no va cierro (entradas.js)
    if (job.rejas && !job.rj) { // rejas y muros de OSM (rejas.js)
      job.arma ||= reparte(job.rejas, job.data.x0, job.data.z0, job.casas, job.centros);
      let r; while (!(r = job.arma.next()).done) if (performance.now() > fin) return false;
      job.rj = r.value; job.arma = null;
    }
    const ciudad = (x, z) => { const q = this._cls(x, z); return q === 5 || q === 12 || this._urbanAt(x, z, false) > 0.4; };
    const hay = (x, z, radio) => [3, 6, 9].some((ti) => { // ¿hay un árbol medido a menos de radio metros?
      const D = this.types[ti].cell, i = Math.floor(x / D), j = Math.floor(z / D);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const l = this.real[ti].get((i + a) * 65536 + j + b); if (l) for (let k = 0; k < l.length; k += 5) if (Math.hypot(l[k] - x, l[k + 1] - z) < radio) return true; }
      return false;
    });
    const arbol = (x, z, id, h, v) => {
      if ((this.deFoto && this.deFoto(x, z)) || this._enVia(x, z)) return;
      const [ti, kind] = this.porForma.get(id) || [3, 4], vk = v * 0.999 + kind, D = this.types[ti].cell, k = Math.floor(x / D) * 65536 + Math.floor(z / D), l = this.real[ti];
      if (this.amount < 1 && v > 0.35 + 0.65 * this.amount) return; // calidad liviana: hileras más ralas
      if (!l.has(k)) { l.set(k, []); job.put.push(ti, k); }
      const f = (vk * 5.7) % 1;
      l.get(k).push(x, z, giroAncho(v, ARBOLADO && ti === 3 ? this._anchoEspecie(kind, f, 3, 1) : 3), h / (2.65 * (0.9 + f * 0.35)), vk);
    };
    const planta = (x, z, giro, alto, v) => { // plantas del frente (ver _verdes)
      if (this._enVia(x, z)) return;
      if (this.amount < 1 && (v * 7.3) % 1 > 0.35 + 0.65 * this.amount) return;
      const D = this.types[3].cell, k = Math.floor(x / D) * 65536 + Math.floor(z / D), l = this.real[2]; if (!l.has(k)) { l.set(k, []); job.put.push(2, k); }
      l.get(k).push(x, z, giro, alto, v);
    };
    while (job.cuadras.length && performance.now() < fin) {
      const [d, g] = job.cuadras.pop(), portones = cuadra(g, S, pon); jardin(g, portones, planta);
      if (!job.data.medidas) hilera(g, portones, S, ciudad, hay, arbol); // con copas medidas sobra la regla: ponía árboles donde no hay
      if (job.cerca && d >= 260) { job.cerca = false; this._invalidate(job.data.x0, job.data.z0, [3, 8]); }
    }
    if (job.cuadras.length) return false;
    for (const b = job.frentes; b && (job.f || 0) * 10 < b.byteLength; job.f = (job.f || 0) + 1) { if (performance.now() > fin) return false; frente(b, job.f || 0, job.data.x0, job.data.z0, (x, z, giro, largo, v) => pon(x, z, giro, largo, v, false)); }
    for (const rj = job.rj; rj && rj.i < rj.n; rj.i++) { if (performance.now() > fin) return false; rj.tramo(rj.i, (x, z, giro, largo, v) => pon(x, z, giro + FIJO, largo, v, false, true)); }
    if (job.entradas) job.entradas.portones(pone);
    for (let b = job.portones, n = 0; b && n * 10 < b.byteLength; n++) porton(b, n, job.data.x0, job.data.z0, (x, z, giro, largo, v) => { if (this.vias?.some((q) => q.cierro(x, z, giro, largo))) return; const k = Math.floor(x / C) * 65536 + Math.floor(z / C); let l = m.get(k); if (!l) { m.set(k, (l = [])); job.put.push(8, k); } l.push(x, z, giro, largo, v); });
    this.alCerrar?.(job.data.x0, job.data.z0); // equipamiento.js quita de lo ya armado lo que queda bajo sus edificios
    this._invalidate(job.data.x0, job.data.z0, [3, 8]); return true;
  }
  // Recorrido vitrina (data/arboles_reglas.json): [tipo, variante] o null si vale la regla general de arriba.
  // Es una deducción por zona: acierta en la mezcla, no en cada árbol.
  // Vueltas de giroAncho para que la copa dibujada tenga el radio medido (1,05 = radio de la malla de copa a escala 1).
  _vueltasCopa(kind, sc, radio) {
    const e = kind > 4 ? this.anchoCopa(kind) : kind === 0 ? 1.25 : 0.96;
    return Math.max(1, Math.min(9, Math.round((radio / (1.05 * sc * e) - 1) / 0.12))); // desde 1: así el tronco sale delgado, como en las demás copas anchas
  }
  // Qué especie va en esa calle (arbolado.js): según el grupo de comunas, el ancho de la calle y la edad del barrio.
  _deCalle(x, z, h) {
    const st = this.streets && this.streets.nearest(x, z, 20), P = this.porForma;
    const cuadra = hash2(Math.floor(x / 90), Math.floor(z / 90), 41), u = calleDe(st) < 3 && hash2(Math.round(x * 4), Math.round(z * 4), 42) < 0.6 ? cuadra : hash2(Math.round(x * 4), Math.round(z * 4), 43);
    const id = especieCalle(x, z, st, this.grupo ? this.grupo(x, z) : 1, u, (i) => { const e = P.get(i); return !!e && this._cabe(e, h); });
    return id ? P.get(id) : null;
  }
  // Vueltas de ancho para que la copa no quede más angosta que la de su especie (arbolado.js).
  _anchoEspecie(kind, f, n, parte) {
    const id = this.idForma.get('3:' + kind), meta = META[id] ?? (kind === 4 ? META.caduco_medio : kind === 1 ? META.quillay : kind === 2 ? META.peumo : 0);
    if (!meta) return id === 'tuya' ? Math.min(n, 2) : n;
    const c = kind > 4 ? this.copaDe(kind) : null, e = c ? c.x + (c.y - c.x) * 0.45 : kind === 4 ? 0.96 : 1;
    return vueltasAncho(meta, e, 0.9 + f * 0.35, n, parte);
  }
  _cabe([ti, kind], h, soloTope) {
    const a = this.altos.get(ti + ':' + kind);
    return !a || (h <= a[1] && (soloTope || h >= a[0]));
  }
  // Un árbol demasiado alto para su forma: copa alta y angosta hasta 22 m (caduca en la ciudad, siempreverde en el
  // campo); sobre eso, álamo o eucalipto, que son los que de verdad llegan.
  _alta(h, ciudad, s) {
    const id = h <= 22 ? (ciudad ? 'caduco_alto' : 'perenne_alto') : ciudad && h <= 28 && s < 0.5 ? 'columna' : 'eucalipto';
    return this.porForma.get(id) || null;
  }
  _regla(x, z, c, alt, h) {
    const R = this.reglas, ciudad = c === 5 || c === 12, natural = c === 1 || c === 2 || c === 3 || c === 6;
    if (!(ciudad || natural) || !enZona(R.plaza, x, z)) return null;
    const hf = this.hf, pend = Math.sqrt(hf.slope2(x, z)), sur = pend > 0.08 ? hf._s[1] / pend : 0;
    // Plazas y veredas que la cobertura llama bosque: planas y rodeadas de ciudad, se tratan como ciudad.
    if (natural && pend <= 0.15 && this._urbano(x, z) > 0.35) return [3, 4];
    if (!enZona(R.silvestre, x, z) || (ciudad && pend <= 0.15)) return null; // en la ciudad, solo los cerros
    if (ciudad) { // cerro dentro de la ciudad: además, algo de aromo y otras exóticas siempreverdes, y de coníferas (supuesto)
      const ex = hash2(Math.round(x * 4), Math.round(z * 4), 32);
      if (ex < 0.18) return this.porForma.get(ex < 0.12 ? 'siempreverde_urbano' : 'conifera_cono') || null;
    }
    let b = 0; while (b < R.bandas.length - 2 && alt >= R.bandas[b + 1]) b++;
    const tpi = alt - (hf.base(x - 370, z) + hf.base(x + 370, z) + hf.base(x, z - 370) + hf.base(x, z + 370)) / 4;
    const e = sur < -0.35 ? 0 : sur > 0.35 ? 2 : 1, t = tpi < -15 ? 0 : tpi > 15 ? 2 : 1;
    let total = 0; const peso = R.arboles.map((a) => { const w = h >= a.alto[0] && h <= a.alto[1] ? a.n * a.alt[b] * a.exp[e] * a.rel[t] : 0; total += w; return w; });
    let u = hash2(Math.round(x * 4), Math.round(z * 4), 31) * total, i = 0;
    while (i < peso.length - 1 && u >= peso[i]) u -= peso[i++];
    // Ninguna nativa de la tabla admite ese alto a esa altitud: esclerófilo redondo (y si es más alto, _alta).
    return this.porForma.get(total ? R.arboles[i].forma : 'esclerofilo_redondo') || null;
  }
  _urbano(x, z) { // fracción de ciudad en ~500 × 500 m, guardada por cuadro de 100 m
    const k = Math.floor(x / 100) * 65536 + Math.floor(z / 100); let f = this.urbF.get(k);
    if (f === undefined) {
      const cx = (Math.floor(x / 100) + 0.5) * 100, cz = (Math.floor(z / 100) + 0.5) * 100; let n = 0;
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (this._cls(cx + i * 80, cz + j * 80) === 5) n++;
      this.urbF.set(k, (f = n / 49));
    }
    return f;
  }
  dropZone(key) {
    this.esperan?.delete(key); for (const k of this.galponesZona?.get(key) || []) this.galpones.delete(k); this.galponesZona?.delete(key);
    if (this.casas2) { const [i, j] = key.split('_'); this.casas2.delete(i * 1024 + +j); } this.grandes?.delete(key);
    for (const j of this.jobs) if (j.key === key) for (let k = 0; k < j.put.length; k += 2) this.real[j.put[k]].delete(j.put[k + 1]);
    this.jobs = this.jobs.filter((j) => j.key !== key);
    const put = this.zoneCells.get(key); if (!put) return;
    for (let k = 0; k < put.length; k += 2) this.real[put[k]].delete(put[k + 1]);
    this.zoneCells.delete(key);
  }
  _invalidate(x0, z0, tipos = [3, 5, 6, 8, 9]) { // las celdas ya armadas sobre la zona se rehacen con los datos reales
    const S = this.zoneSize; this._previa = null;
    for (const ti of tipos) {
      const t = this.types[ti], C = t.cell;
      for (const k of [...t.cache.keys()]) { const cx = Math.floor(k / 65536) * C, cz = (k - Math.floor(k / 65536) * 65536) * C; if (cx + C > x0 && cx < x0 + S && cz + C > z0 && cz < z0 + S) t.cache.delete(k); }
      rehacer(t);
    }
  }
  rehace(x0, z0, S) { // las celdas ya armadas sobre ese cuadrado se rehacen (al montar o soltar una tesela de ciudad)
    for (const t of this.types) { const C = t.cell; let n = 0; for (const k of [...t.cache.keys()]) { const cx = Math.floor(k / 65536) * C, cz = (k - Math.floor(k / 65536) * 65536) * C; if (cx + C > x0 && cx < x0 + S && cz + C > z0 && cz < z0 + S) { t.cache.delete(k); n++; } } if (n) rehacer(t); }
  }
  _realCell(ti, ix, iz) {
    const l = this.real[ti].get(ix * 65536 + iz);
    const hf = this.hf, out = [];
    if (!l) {
      if (ti === 6) this._siembraAlamos(ix, iz, out);
      if (ti === 3) this._verdes(ix, iz, out);
      return out.length ? new Float32Array(out) : VACIA;
    }
    for (let k = 0; k < l.length; k += 5) {
      const x = l[k], z = l[k + 1], T = this.teselas;
      if (T && (ti === 5 ? l[k + 3] < 0 && T.ocupa(x, z, Math.floor(-l[k + 3] / 1000) / 10, (-l[k + 3] % 1000) / 10, l[k + 2]) : T.enTesela(x, z) && !this.urban.libre(x, z, 0.6))) continue; // ahí dibuja la tesela
      let y = hf.height(x, z, true);
      const fijo = ti === 8 && l[k + 2] > FIJO / 2; // portón de pasaje: va en plena calzada
      if (ti !== 5 && !fijo && hf.lastW > 0.95 && !(this.plantado && this.plantado(x, z)) && !(this.piso && this.piso.orilla(x, z))) continue; // sobre la calzada o dentro del cauce (salvo los que pone una cuadra modelada)
      y -= ti === 5 ? 0.5 : 0.15;
      // árboles a la franja y cierres detrás de la vereda (el filtro de arriba se decide con el sitio original)
      const m = ti !== 5 && !fijo && this.veredas ? this.veredas.mover(ti, x, z) : null;
      let px = m ? m[0] : x, pz = m ? m[1] : z;
      if (ti === 6 && Math.floor(l[k + 4]) === 4) { const q = this._apartaCalle(px, pz); px = q[0]; pz = q[1]; }
      if (this.cortado?.(ti, px, pz, l[k + 2], l[k + 3], l[k + 4])) continue; // lo atraviesa un paso sobre nivel (infra.js)
      if ((ti === 2 || ti === 3 || ti === 6 || ti === 9) && this._enVia(x, z)) continue;
      if ((ti === 3 || ti === 6 || ti === 9) && this.sinArbol?.(x, z)) continue; // dentro de una cancha, una piscina o un juego (canchas.js)
      if ((ti === 3 || ti === 6 || ti === 9) && !this.fijos?.has(x + ',' + z) && !this.plantado?.(x, z)) { // en medio de una entrada: al costado (paso.js)
        const q = alLado(px, pz, (X, Z) => this._cabeAlLado(X, Z)); if (q === false) continue; if (q) [px, pz] = q;
      }
      const giro = ARBOLADO && ti === 3 ? this._viste(px, pz, l[k + 2], l[k + 3], l[k + 4]) : l[k + 2];
      if (px !== x || pz !== z) out.push(px, hf.height(px, pz, true) - 0.15, pz, giro, l[k + 3], l[k + 4]);
      else out.push(x, y, z, giro, l[k + 3], l[k + 4]);
    }
    if (ti === 6) this._siembraAlamos(ix, iz, out);
    if (ti === 3) this._verdes(ix, iz, out);
    return out.length ? new Float32Array(out) : VACIA;
  }
  // Taza, cal y poda del árbol ya puesto en su sitio (arbolado.js): van en el giro.
  _viste(x, z, giro, sc, vk) {
    const c = this._cls(x, z); if (c !== 5 && c !== 12) return giro;
    const h = sc * 2.65 * (0.9 + ((vk * 5.7) % 1) * 0.35), st = this.streets && this.streets.nearest(x, z, 16);
    return viste(x, z, giro, h, st, this.grupo ? this.grupo(x, z) : 1, this.idForma.get('3:' + Math.floor(vk)), () => !!this.buildingNear(x, z, 0.75, 24) || this.streets.pisa(x, z, 0.68)); // la taza, ni en una casa ni en otra calzada
  }
  // Plantas del frente de las casas (cierros.js, jardin), con la malla de hojas de los árboles y la copa hasta el suelo: la 4 queda
  // detrás del cierro, ya corrido al fondo de la vereda; la 5, en la franja, si la hay y no está pavimentada. Nunca dentro de una
  // casa, en la vereda ni en la calzada.
  _verdes(ix, iz, out) {
    const l = this.real[2].get(ix * 65536 + iz), hf = this.hf, verde = this.porForma.get('arbusto'), flor = this.porForma.get('arbusto_flor'); if (!l || !verde || !flor) return;
    for (let k = 0; k < l.length; k += 5) {
      let x = l[k], z = l[k + 1], alto = l[k + 3]; const g = l[k + 2], v = l[k + 4], u = v % 1, T = this.teselas, p = this.veredas && this.veredas.en(x, z), radio = 0.45 * alto;
      if ((T && T.enTesela(x, z)) || (this.urban && this.urban.dentro(x, z)) || (this.piso && this.piso.pisado(x, z))) continue;
      if (v < 5) { const d = (p ? p.total + 0.15 - p.s : 0) + 0.25 + 0.85 * radio, nx = p ? p.nx : Math.cos(g), nz = p ? p.nz : Math.sin(g); x += nx * d; z += nz * d; if (this.buildingNear(x, z, 0.45 * radio, 24)) continue; }
      else { if (!p || p.pav || p.franja < 0.9) continue; const d = p.franja * 0.5 - p.s; x += p.nx * d; z += p.nz * d; alto = Math.min(alto, 1.3 * p.franja); }
      const st = this.streets && this.streets.nearest(x, z, 12); if (st && st.d < st.hw + 0.35) continue;
      const w = this.veredas && this.veredas.en(x, z); if (w && (v < 5 || w.pav || w.s > w.franja)) continue;
      const q = alLado(x, z, (X, Z) => this._cabeAlLado(X, Z)); if (q === false) continue; if (q) [x, z] = q; // ni las matas en medio de una entrada
      const y = hf.height(x, z, true); if (v < 5 && hf.lastW > 0.95) continue; // lastW: peso del aplanado de la calle, que en la franja siempre es 1
      const vk = u * 0.999 + ((u * 91.7) % 1 < 0.2 ? flor : verde)[1];
      out.push(x, y + (w ? 0.05 : -0.08), z, giroAncho((u * 33.1) % 1, v < 5 ? 0 : 2), alto / (2.65 * (0.9 + ((vk * 5.7) % 1) * 0.35)), vk);
    }
  }

  _cabeAlLado(x, z) { // ¿se puede dejar ahí algo corrido del paso? ni sobre una casa ni en la calzada
    if (this.buildingNear(x, z, 0.3, 24)) return false;
    const st = this.streets && this.streets.nearest(x, z, 12); return !st || st.d > st.hw + 0.3;
  }
  _apartaCalle(x, z) {
    if (!this.streets) return [x, z];
    const st = this.streets.nearest(x, z, 18);
    if (st && st.d < st.hw + 3) { const k = st.hw + 3.05 - st.d; return [x + st.nx * k, z + st.nz * k]; }
    return [x, z];
  }
  // Las casas parten con un sombreador corto (BOCETO: muro, ventanas, puerta y techo) y pasan al completo cuando la tarjeta
  // termina de compilarlo: solo él tomaba más de la mitad de la primera apertura. main.js compila casaEntera() sin esperarlo.
  _casas() { const t = this.types[5]; return [t.lods[0], ...(t.c2 ? [t.c2[0]] : [])]; } // las corrientes y las que tienen ficha
  casaEntera() { return this._casas().map((l) => { const b = l.mesh.material, { BOCETO, ...defines } = b.defines; return new THREE.ShaderMaterial({ uniforms: b.uniforms, vertexShader: b.vertexShader, fragmentShader: b.fragmentShader, defines, side: b.side }); }); }
  // Casas y cierros a menos de CERCA_M metros van en una malla aparte, con la profundidad calculada en cada píxel (ver
  // COMMON_VERT). Parten con el mismo material que el resto; main.js compila estos sin esperarlos y después los pone.
  profundas() {
    if (!CERCA) return [];
    return (this._hondas ||= [...this._casas(), this.types[8].lods[0]].map((l) => { const b = l.mesh.material, { BOCETO, ...defines } = b.defines; return new THREE.ShaderMaterial({ uniforms: b.uniforms, vertexShader: b.vertexShader, fragmentShader: b.fragmentShader, defines: { ...defines, PROFUNDO: 1 }, side: b.side }); }));
  }
  ponProfundas() { const t = this.types[5], l = [t.lods[1], ...(t.c2 ? [t.c2[1]] : []), this.types[8].lods[1]]; this.profundas().forEach((m, k) => { l[k].mesh.material = m; }); }
  ponCasaEntera() { for (const l of this._casas()) { const m = l.mesh.material; if (m.defines.BOCETO) { delete m.defines.BOCETO; m.needsUpdate = true; } } } // el programa ya existe: el cambio es inmediato
  alamoCerca() { const b = this.types[6].mesh.material; return new THREE.ShaderMaterial({ uniforms: b.uniforms, vertexShader: b.vertexShader, fragmentShader: b.fragmentShader, defines: { ...b.defines, ALAMO_CERCA: 1 }, side: b.side }); } // para compilar esa variante antes del primer álamo
  _activaAlamoCerca() {
    if (this._alamoOn) return;
    this._alamoOn = true;
    const t = this.types[6], full = armaAltoCerca(), g = t.lods[0].mesh.geometry;
    for (const l of t.lods) { l.mesh.material.defines.ALAMO_CERCA = 1; l.mesh.material.needsUpdate = true; }
    for (const k of ['position', 'normal', 'uv', 'aC']) if (full.attributes[k]) g.setAttribute(k, full.attributes[k]);
    g.setIndex(full.index);
  }
  _sitioAlamo(x, z, out) {
    const ru = zonaRural(x, z);
    if (!ru || !ru.alamos) return false;
    if (this.piso && this.piso.pisado(x, z)) return false;
    if (this.hf.base(x, z) > 2600) return false;
    const c = this._cls(x, z); if (c === 8 || c === 14) return false;
    [x, z] = this._apartaCalle(x, z);
    if (this.streets) { const st = this.streets.nearest(x, z, 12); if (st && st.d < st.hw + 3) return false; }
    if (this.river) { const rv = this.river.near(x, z); if (rv && rv.d < rv.hw + 4) return false; }
    if (this.canal) { const cn = this.canal.near(x, z); if (cn && cn.d < cn.hw + 4) return false; }
    if (this.buildingNear && this.buildingNear(x, z, 2.2)) return false;
    if (out) {
      for (let k = 0; k < out.length; k += 6) { const dx = out[k] - x, dz = out[k + 2] - z; if (dx * dx + dz * dz < 4.8) return false; }
    } else if (this.real && this.real[6]) {
      const D = this.types[6].cell, i = Math.floor(x / D), j = Math.floor(z / D);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = this.real[6].get((i + a) * 65536 + j + b); if (!l) continue;
        for (let k = 0; k < l.length; k += 5) if (Math.hypot(l[k] - x, l[k + 1] - z) < 2.2) return false;
      }
      if (this.real[3]) {
        const D3 = this.types[3].cell, i3 = Math.floor(x / D3), j3 = Math.floor(z / D3);
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const l = this.real[3].get((i3 + a) * 65536 + j3 + b); if (!l) continue;
          for (let k = 0; k < l.length; k += 5) if (Math.hypot(l[k] - x, l[k + 1] - z) < 2.6) return false;
        }
      }
    }
    const y = this.hf.height(x, z, true);
    if (this.hf.lastW > 0.3) return false;
    return y;
  }
  _plantaAlamo(push, x, z, ve, ru) {
    [x, z] = this._apartaCalle(x, z);
    if (!this._sitioAlamo(x, z, null)) return;
    const a0 = ru.alamos.alto_m[0], a1 = ru.alamos.alto_m[1], f = (ve * 5.7) % 1;
    const sc = (a0 + ve * (a1 - a0)) / (4.9 * (0.9 + f * 0.25));
    push(6, x, z, ve * 6.283, sc, ve * 0.999 + 4);
  }
  _bordeAlamo(x, z) {
    const casa = this.buildingNear && this.buildingNear(x, z, 16);
    const st = this.streets && this.streets.nearest(x, z, 20);
    const orilla = st && st.d > st.hw + 3 && st.d < st.hw + 14;
    const rv = this.river && this.river.near(x, z);
    const agua = rv && rv.d > rv.hw + 4 && rv.d < rv.hw + 16;
    const cn = this.canal && this.canal.near(x, z);
    const cauce = cn && cn.d > cn.hw + 4 && cn.d < cn.hw + 14;
    return !!(casa || orilla || agua || cauce);
  }
  _siembraAlamos(ix, iz, out) {
    const C = this.types[6].cell, cx = (ix + 0.5) * C, cz = (iz + 0.5) * C;
    const ru = zonaRural(cx, cz);
    if (!ru || !ru.alamos || this.hf.base(cx, cz) > 2600) return;
    if (this.hf.slope2(cx, cz) > 0.055) return;
    if (!this._bordeAlamo(cx, cz)) return; // terreno abierto casi vacío
    if (hash2(Math.floor(ix / 5), Math.floor(iz / 5), 55) > 0.38) return; // manchones, no una grilla
    if (hash2(ix, iz, 77) > ru.alamos.densidad) return;
    const g = ru.alamos.grupo || [1, 1], nG = g[0] + Math.floor(hash2(ix, iz, 81) * (g[1] - g[0] + 1));
    for (let e = 0; e < nG; e++) {
      let x = cx + (hash2(ix, iz, 82 + e) - 0.5) * C * 0.86, z = cz + (hash2(ix, iz, 92 + e) - 0.5) * C * 0.86;
      [x, z] = this._apartaCalle(x, z);
      const y = this._sitioAlamo(x, z, out); if (y === false) continue;
      const ve = hash2(ix, iz, 70 + e), a0 = ru.alamos.alto_m[0], a1 = ru.alamos.alto_m[1], f = (ve * 5.7) % 1;
      const sc = (a0 + ve * (a1 - a0)) / (4.9 * (0.9 + f * 0.25));
      out.push(x, y - 0.15, z, ve * 6.283, sc, ve * 0.999 + 4);
    }
  }

  _cell(t, ti, ix, iz) {
    if (this.real && (ti === 3 || ti === 5 || ti === 6 || ti === 8 || ti === 9)) return this._realCell(ti, ix, iz);
    const hf = this.hf, out = [], C = t.cell;
    for (let k = 0; k < t.per; k++) {
      const h0 = hash2(ix, iz, k * 5 + ti * 101), h1 = hash2(ix, iz, k * 5 + 1 + ti * 101);
      const jit = ti === 5 ? 0.3 : 1; // las casas van una por celda, casi centradas: así no se enciman
      let x = (ix + 0.5 + (h0 - 0.5) * jit) * C, z = (iz + 0.5 + (h1 - 0.5) * jit) * C;
      if (x < (this.poniente ? this.poniente.ix.x0 : 0) || z < 0 || x > this.m.core.sizeX || z > this.m.core.sizeZ) continue;
      if (this.urban && this.urban.dentro(x, z)) continue;      // la ciudad a nivel de calle trae lo suyo
      if ((ti <= 2 || ti === 3 || ti === 6) && this.piso && this.piso.pisado(x, z)) continue; // sobre un piso construido no hay matas, piedras ni álamos
      const c = this._cls(x, z);
      if (c === 8 || c === 14) continue;                        // agua y glaciar: nada
      const r = hash2(ix, iz, k * 5 + 2 + ti * 101), v = hash2(ix, iz, k * 5 + 3 + ti * 101);
      const s2 = hf.slope2(x, z);
      if (s2 < 2.5e-5) continue;                                // superficie perfectamente plana = lago
      // Dentro de las manzanas de Santiago no crecen matas ni hay piedras de campo (salvo en el lecho de un río).
      if (ti <= 2 && s2 < 0.02 && this._patio(x, z) && !(ti === 1 && this.river && this.river.near(x, z))) continue;
      const south = hf._s[1];                                   // > 0: ladera que mira al sur (umbría); < 0: al norte (solana)
      const alt = hf.base(x, z), steep = sm(0.12, 0.5, s2);
      let dens = 0, scale = 1, rot = v * 6.283, kind = 0;
      if (ti === 0) {         // pastos
        dens = [0.25, 0.3, 0.6, 0.9, 0, 0.04, 0.12, 0, 0, 1, 0.12, 0.2, 0.55, 0.15][c] * (1 - steep) * (1 - sm(3500, 4100, alt));
        kind = c >= 9 && c <= 12 ? 1 : 0; scale = 0.28 + v * 0.3;
        const ruP = zonaRural(x, z);
        if (ruP && ruP.suelo && ruP.suelo.pasto != null) {
          dens *= ruP.suelo.pasto;
          if (ruP.alamos && hash2(ix, iz, 77) < ruP.alamos.densidad) dens = Math.max(dens, 0.28); // pasto solo bajo los árboles
        }
      } else if (ti === 1) {  // rocas
        const cn = this.canal && this.canal.near(x, z); if (cn && cn.d < cn.hw + 3) continue; // el cauce entre muros va limpio
        dens = (0.1 + 0.55 * sm(0.04, 0.35, s2) + 0.25 * sm(2300, 3300, alt)) * [1, 0.5, 0.8, 0.7, 0.05, 0.03, 1.2, 1, 0, 0.2, 0.03, 0.03, 0.1, 0.4][c];
        scale = 0.14 + v * v * v * 1.3 + (v > 0.985 ? 1.4 : 0);
        // Lecho del río: bolones redondeados, muchos y más grandes que la piedra suelta del cerro.
        const rv = this.river && this.river.near(x, z);
        if (rv && rv.d < rv.hw * 2.4 + 8) { dens = 1.5; scale = 0.22 + v * v * 1.5 + (v > 0.95 ? 1.2 : 0); kind = 1; }
        const ruPi = zonaRural(x, z); if (ruPi && ruPi.suelo && ruPi.suelo.piedra) dens *= ruPi.suelo.piedra;
      } else if (ti === 2) {  // arbustos, cojines andinos y frutales
        if (c === 11) { // frutales: marco de plantación de 7 m
          x = (ix + ((k % 2) + 0.5) / 2) * C; z = (iz + (Math.floor(k / 2) + 0.5) / 2) * C;
          if (this._cls(x, z) !== 11) continue;
          kind = 3; dens = 0.96; scale = 1.45 + v * 0.35;
        } else {
          const cover = [0.25, 0.5, 0.85, 0.3, 0, 0.05, 0.12, 0, 0, 0.3, 0, 0, 0.25, 0.3][c];
          if (alt > 2950 + h0 * 400) { kind = 2; dens = (c === 6 ? 0.22 : cover * 0.4) * (1 - sm(3900, 4350, alt)); scale = 0.5 + v * 0.9; }
          else if (alt > 1900 + h1 * 350) { kind = 1; dens = Math.max(cover, c === 6 ? 0.3 : 0) * 0.8; scale = 0.35 + v * 0.5; }
          else { dens = cover * (1 - steep * 0.6); scale = 0.45 + v * 0.75; }
        }
        const dc = Math.hypot(x - 15450, z - 41630);
        if (c !== 11 && dc < 1300 && alt > 605 && alt < 835) {
          dens = Math.max(dens, 0.42 * (1 - steep)); scale = Math.min(scale, 0.38 + v * 0.42); // matorral liviano en las laderas del cerro
        }
        const ruS = zonaRural(x, z); if (ruS && ruS.suelo) dens *= ruS.suelo.arbusto;
      } else if (ti === 3) {  // árboles de copa redonda
        const low = 1 - sm(1600, 2050, alt);
        if (c === 5 || c === 12) { // en la ciudad los árboles van en la vereda, no en la calzada
          const st = this.streets && this.streets.nearest(x, z, 20);
          if (st && st.d < st.hw + 1.6) { x += st.nx * (st.hw + 1.6 - st.d); z += st.nz * (st.hw + 1.6 - st.d); }
        }
        if (c === 1 && s2 < 0.004 && alt < 1000) { kind = 4; dens = 0.5; scale = 1.6 + v * 1.5; }                              // arboleda en el plano del valle: plantada
        else if (c === 1) { kind = south > 0.1 ? 2 : 1; dens = 0.9 * low; scale = 1.6 + v * 1.9; }                             // bosque esclerófilo
        else if (c === 2) { if (alt < 1150) { dens = 0.2; scale = 1.3 + v * 1.0; } else { kind = 1; dens = (0.1 + (south > 0.12 ? 0.22 : 0)) * low; scale = 1.4 + v * 1.4; } } // espinal abajo; esclerófilo en umbrías
        else if (c === 3 && alt < 1100) { dens = 0.06; scale = 1.3 + v * 0.9; }                                                // espinos sueltos en la pradera
        else if (c === 5) { kind = 4; dens = 0.3; scale = 1.5 + v * 1.4; }                                                     // árboles de calle
        else if (c === 12) { kind = v > 0.4 ? 4 : 1; dens = 0.55; scale = 1.7 + v * 1.6; }                                     // parques
        else if (c === 4) { kind = 4; dens = 0.015; scale = 1.8 + v; }
        dens *= (1 - steep * 0.8) * (1 - sm(2000, 2300, alt)); // sobre los 2.200 m ya no crecen árboles, ni plantados
        const ruR = zonaRural(x, z); if (ruR && ruR.suelo) dens *= ruR.suelo.arbusto;
      } else if (ti === 4) {  // quiscos: laderas de solana, bajo los 1.900 m
        dens = c === 2 || c === 3 || c === 6 || c === 1 ? sm(0.12, 0.3, -south) * 0.75 * (1 - sm(1500, 1950, alt)) : 0; scale = 0.8 + v * 1.1;
      } else if (ti === 5) {  // construcciones: solo en terreno poco inclinado; en las ciudades siguen la cuadrícula de calles
        const urban = Math.max(this._urbanAt(x, z, false), c === 5 ? 0.8 : 0), center = c === 5 ? this._urbanAt(x, z, true) : 0;
        dens = urban * 0.8 * (1 - sm(0.02, 0.07, s2)); scale = 0.8 + v * 0.35;
        rot = Math.round(hash2(ix, iz, k * 5 + 4) * 4) * 1.5708 + (urban > 0.6 ? 0.1 : v * 0.8);
        kind = center > 0.86 ? Math.floor(hash2(iz, ix, k + 9) ** 2 * 8) : 0;
        // Con calles reales cerca, la casa se pone paralela a su calle y retirada de la calzada (antejardín incluido).
        const st = this.streets && this.streets.nearest(x, z, 45);
        if (st) {
          rot = Math.atan2(-st.tz, st.tx);
          const back = st.hw + 2.7 * scale * (1 + kind * 0.05) + 2.2;
          if (st.d < back) { x += st.nx * (back - st.d); z += st.nz * (back - st.d); }
          dens *= 1.15;
        }
        const li = this.canal ? this.canal.libra(x, z, rot, 3.5 * scale * (1 + kind * 0.05), 2.7 * scale * (1 + kind * 0.05)) : CERO; if (!li) continue;
        x += li[0]; z += li[1];
      } else if (ti === 6) {  // árboles altos
        if (c === 13) { kind = alt > 1400 ? 3 : 2; dens = 0.5; scale = 2.6 + v * 1.7; }                                       // plantaciones: eucalipto abajo, pino arriba
        else if (c === 4 || c === 10 || c === 11) { // álamos en hilera (cortavientos) cada ~220 m, con tramos que existen y tramos que no
          const lx = Math.round(x / 220) * 220, lz = Math.round(z / 260) * 260;
          if (Math.abs(x - lx) < C / 2 && hash2(Math.round(x / 220), Math.floor(z / 450), 77) > 0.45) { x = lx; dens = 0.95; }
          else if (Math.abs(z - lz) < C / 2 && hash2(Math.floor(x / 450), Math.round(z / 260), 78) > 0.6) { z = lz; dens = 0.95; }
          scale = 3.4 + v * 1.0;
        } else if (c === 1 && s2 < 0.004 && alt < 1000) { kind = v > 0.55 ? 2 : 0; dens = 0.07; scale = 3 + v * 1.4; }         // eucaliptos y álamos entre las arboledas del valle
        else if (c === 1 && alt > 1050 && alt < 2250 && south > 0.12) { kind = 1; dens = 0.05; scale = 1.7 + v * 1.5; }        // ciprés de la cordillera
        else if (c === 9 && alt < 2000) { dens = 0.06; scale = 2.8 + v; }                                                      // álamos y sauces junto al agua
        else if (c === 5) { kind = 2; dens = 0.004; scale = 3 + v * 1.5; }
        else if (c === 12) { kind = v > 0.5 ? 2 : 3; dens = 0.03; scale = 2.6 + v * 1.4; }
        dens *= (1 - steep * 0.7) * (1 - sm(2000, 2300, alt));
        const ruA = zonaRural(x, z);
        if (ruA && ruA.alamos && alt <= 2600 && c !== 8 && c !== 14) {
          kind = 4;
          const stA = this.streets && this.streets.nearest(x, z, 28);
          const cnA = this.canal && this.canal.near(x, z);
          const rvA = this.river && this.river.near(x, z);
          if (rvA && rvA.d < rvA.hw + 4) dens = 0;
          else if (stA && stA.d < stA.hw + 1.6) dens = 0;
          else {
            dens = ruA.alamos.densidad;
            if (stA && stA.d < stA.hw + 16) { dens = Math.min(1.2, dens * 1.35); x += stA.nx * (stA.hw + 6.5 - stA.d); z += stA.nz * (stA.hw + 6.5 - stA.d); }
            else if (cnA && cnA.d < 18) dens = Math.min(1.2, dens * 1.25);
            const a0 = ruA.alamos.alto_m[0], a1 = ruA.alamos.alto_m[1];
            scale = (a0 + v * (a1 - a0)) / (4.9 * (0.9 + (v * 5.7 % 1) * 0.25));
          }
        }
      } else {                // viñas: hileras cada 3 m
        if (c !== 10) continue;
        x = (ix + (k + 0.5) / 3) * C; z = (iz + 0.5) * C; rot = 0; dens = 1.1 / Math.max(this.amount, 0.5);
      }
      if (r > dens * this.amount) continue;
      if (ti !== 5 && ((this.sinMatas && this.sinMatas(x, z)) || this._enVia(x, z))) continue; // canchas, juegos y piscinas (canchas.js); vías y pistas
      // Nada crece en la calzada ni en las huellas de vehículos (las casas ya se retiran solas de su calle).
      if (ti !== 5 && this.streets) { const st = this.streets.nearest(x, z, 12); if (st && st.d < st.hw + (ti === 0 ? 0.4 : ti >= 3 ? 1.6 : 0.9)) continue; }
      if (ti !== 5 && ti !== 1 && this.canal) { const cn = this.canal.near(x, z); if (cn && cn.d < cn.hw + (ti >= 3 ? 4 : 2.4)) continue; } // ni en los muros de un cauce
      if (ti !== 5 && this.pistaSki && this.pistaSki(x, z)) continue; // pista de esquí despejada
      if (ti !== 5) { const q = alLado(x, z, (X, Z) => this._cabeAlLado(X, Z)); if (q === false || (q && ti === 0)) continue; if (q) [x, z] = q; } // vías interiores: el pasto se quita, lo demás se corre
      let y = hf.height(x, z, true);
      if (hf.lastW > 0.3 && ti !== 1 && ti !== 5) continue;        // taludes y cauces tallados: tierra desnuda (las piedras sí)
      if (ti === 1) y -= scale * 0.12; else if (ti === 5) y -= 0.5; else if (ti === 7) y -= 0.1; else if (ti >= 3) y -= 0.15;
      out.push(x, y, z, rot, scale, v * 0.999 + kind);
      if (ti === 6) {
        const ruG = zonaRural(x, z);
        if (ruG && ruG.alamos && ruG.alamos.grupo) {
          const g0 = ruG.alamos.grupo[0], g1 = ruG.alamos.grupo[1], nG = g0 + Math.floor(hash2(ix, iz, 81) * (g1 - g0 + 1));
          for (let e = 1; e < nG; e++) {
            const xx = x + (hash2(ix, iz, 82 + e) - 0.5) * 7, zz = z + (hash2(ix, iz, 92 + e) - 0.5) * 7;
            if (this.piso && this.piso.pisado(xx, zz)) continue;
            if (this.streets) { const st = this.streets.nearest(xx, zz, 12); if (st && st.d < st.hw + 1.6) continue; }
            if (this.river) { const rvn = this.river.near(xx, zz); if (rvn && rvn.d < rvn.hw + 4) continue; }
            if (hf.base(xx, zz) > 2600) continue;
            const ve = hash2(ix, iz, 70 + e), a0 = ruG.alamos.alto_m[0], a1 = ruG.alamos.alto_m[1];
            const sc = (a0 + ve * (a1 - a0)) / (4.9 * (0.9 + ((ve * 5.7) % 1) * 0.25));
            out.push(xx, hf.height(xx, zz, true) - 0.15, zz, ve * 6.283, sc, ve * 0.999 + 4);
          }
        }
      }
    }
    return new Float32Array(out);
  }

  // Llegaron las veredas de ese cuadrado: árboles y cierres ya puestos se vuelven a colocar.
  rehaceZona(x0, z0, S) {
    for (const ti of [3, 6, 8, 9]) {
      const t = this.types[ti], C = t.cell;
      for (const k of [...t.cache.keys()]) { const cx = Math.floor(k / 65536) * C, cz = (k - Math.floor(k / 65536) * 65536) * C; if (cx + C > x0 && cx < x0 + S && cz + C > z0 && cz < z0 + S) t.cache.delete(k); }
      rehacer(t);
    }
  }

  // Edificio real más cercano a (x, z), midiendo hasta su muro: { x, z, rot, L, W, floors } o null. Para apoyar carteles.
  // alcance: hasta dónde buscar centros de edificios; los muy grandes tienen el muro lejos de su centro.
  buildingNear(x, z, max, alcance = max + 40) {
    if (!this.real) return null;
    const C = this.types[5].cell, m = this.real[5], n = Math.ceil(alcance / C);
    let lista = null, en = 0, bd = max;
    for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) {
      const l = m.get((Math.floor(x / C) + dx) * 65536 + Math.floor(z / C) + dz); if (!l) continue;
      for (let k = 0; k < l.length; k += 5) {
        const q = -l[k + 3], L = Math.floor(q / 1000) * 0.1, W = (q - Math.floor(q / 1000) * 1000) * 0.1, rot = l[k + 2] % (2 * Math.PI), co = Math.cos(rot), si = Math.sin(rot);
        const ox = x - l[k], oz = z - l[k + 1], lx = co * ox - si * oz, lz = si * ox + co * oz, a = Math.max(Math.abs(lx) - L / 2, 0), b = Math.max(Math.abs(lz) - W / 2, 0);
        if (a * a + b * b > bd * bd * 1.000001) continue; // Math.hypot deja basura en cada llamada: solo para las que pueden ganar (dist.js)
        const d = Math.hypot(a, b);
        if (d < bd) { bd = d; lista = l; en = k; }
      }
    }
    if (!lista) return null;
    const q = -lista[en + 3], v = lista[en + 4];
    return { x: lista[en], z: lista[en + 1], rot: lista[en + 2] % (2 * Math.PI), L: Math.floor(q / 1000) * 0.1, W: (q - Math.floor(q / 1000) * 1000) * 0.1, floors: Math.floor(v), semilla: v, alza: esLocal(lista[en + 2]) ? antetecho(v) : 0 };
  }
  _tipos(c) { const o = new Float32Array(c.length / 6); if (this.galpones) for (let i = 0; i < c.length; i += 6) if (this.galpones.has(c[i] + ',' + c[i + 2])) o[i / 6] = 1; if (this.casas2) for (let i = 0; i < c.length; i += 6) if (!o[i / 6]) { const q = this.casas2.get(zonaDe(c[i], c[i + 2], this.zoneSize))?.get(clave2(c[i], c[i + 2])); if (q) o[i / 6] = completa2(q, c[i], c[i + 2], c[i + 3], c[i + 4], this.streets, this.real[5], this.types[5].cell, this.veredas, this.grandes?.values()); } return o; }
  setSat(sat) { this.satU.uSat.value = sat.tex; this.satU.uSatA.value = sat.A; this.satU.uSatB.value = sat.B; }

  // Colisiones contra lo que tiene cuerpo: casas (caja orientada), troncos, quiscos y rocas grandes.
  // Usa las mismas celdas ya generadas para dibujar; devuelve la posición corregida.
  collide(x, z) {
    let nx = x, nz = z;
    for (const ti of [1, 3, 4, 5, 6, 9]) {
      const t = this.types[ti], cx = Math.floor(nx / t.cell), cz = Math.floor(nz / t.cell);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const c = t.cache.get((cx + dx) * 65536 + (cz + dz)); if (!c) continue;
        for (let i = 0; i < c.length; i += 6) {
          const ox = nx - c[i], oz = nz - c[i + 2], sc = c[i + 4];
          if (ti === 5) {
            const k = 1 + Math.floor(c[i + 5]) * 0.05, q = -sc, L = Math.floor(q / 1000) * 0.1;
            const hx = sc < 0 ? L / 2 + 0.35 : 3.5 * sc * k + 0.35, hz = sc < 0 ? (q - Math.floor(q / 1000) * 1000) * 0.05 + 0.35 : 2.7 * sc * k + 0.35;
            const co = Math.cos(c[i + 3]), si = Math.sin(c[i + 3]);
            let lx = co * ox - si * oz, lz = si * ox + co * oz;
            if (Math.abs(lx) >= hx || Math.abs(lz) >= hz) continue;
            if (hx - Math.abs(lx) < hz - Math.abs(lz)) lx = Math.sign(lx || 1) * hx; else lz = Math.sign(lz || 1) * hz;
            nx = c[i] + co * lx + si * lz; nz = c[i + 2] - si * lx + co * lz;
          } else {
            let r = ti === 1 ? (sc > 0.75 ? sc * 0.8 : 0) : ti === 4 ? 0.2 * sc + 0.22 : (ti === 3 && c[i + 3] > 6.2832 ? 0.066 : 0.12) * sc + 0.28;
            if (ARBOLADO && (ti === 3 || ti === 6)) r = Math.min(r, 0.64); // el tronco dibujado no pasa de 70 cm
            const d = Math.hypot(ox, oz);
            if (r && d < r && d > 1e-4) { nx = c[i] + (ox / d) * r; nz = c[i + 2] + (oz / d) * r; }
          }
        }
      }
    }
    this._c[0] = nx; this._c[1] = nz; return this._c;
  }

  // Cierros: choque a pie y trayecto rápido (main.js los encadena con los del centro). y: altura de las patas.
  chocaCierro(x, z, y) {
    const p = [x, z], t = this.types[8], cx = Math.floor(x / t.cell), cz = Math.floor(z / t.cell);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const c = t.cache.get((cx + dx) * 65536 + cz + dz); if (c && c.length) choque(c, p, y, 0.33); }
    return p;
  }
  barreCierro(x, z, y, qx, qz) {
    let hit = null; const t = this.types[8], n = Math.ceil(Math.hypot(qx - x, qz - z) / 2 / t.cell) + 1, cx = Math.floor((x + qx) / 2 / t.cell), cz = Math.floor((z + qz) / 2 / t.cell);
    for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) { const c = t.cache.get((cx + dx) * 65536 + cz + dz); if (c && c.length) hit = barre(c, x, z, y, qx, qz, hit); }
    return hit && { x: x + (qx - x) * hit.f + hit.nx * 0.34, z: z + (qz - z) * hit.f + hit.nz * 0.34, nx: hit.nx, nz: hit.nz };
  }

  update(camera, speed) {
    // La introducción fija un centro por toma (con la cámara andando no alcanzaba a armarse) y pide más ms por cuadro justo tras el corte.
    const cam = camera.position, C = this.centro || cam, prisa = this.prisa || 0; this.camX = C.x; this.camZ = C.z;
    const inicio = performance.now();
    if (this.jobs && this.jobs.length) this._work(prisa || turno.pide('casas', this.amount < 1 ? 4 : 3.5, 2)); // ms: cada trozo corta a la hora
    if (this.otra && this.jobs && !this.faltan) this._adelanta(this.otra, performance.now() + 3);
    const fin = prisa ? performance.now() + prisa : this.faltan ? performance.now() + turno.pide('celdas', 2, 2) : inicio + 2; // celdas nuevas
    let rehecho = false; // y pasado el plazo, un solo tipo más por cuadro: rehacerlos todos juntos pasaba de 10 ms
    this.faltan = false; this.hizo = false;
    // Cada cuadro parte un tipo distinto: así, cuando no alcanza, a todos les llega su turno.
    const N = this.types.length, parte = (this.parte = ((this.parte || 0) + 1) % N);
    for (let n = 0; n < N; n++) {
      const ti = (parte + n) % N, t = this.types[ti];
      const cx = Math.floor(C.x / t.cell), cz = Math.floor(C.z / t.cell);
      if (cx !== t.cx || cz !== t.cz) {
        // A velocidad Turbo/Híper el pasto y las rocas chicas no alcanzan a verse: no vale la pena regenerarlos.
        if (speed > 45 && ti < 2 && Math.abs(cx - t.cx) + Math.abs(cz - t.cz) < 6) { /* espera a frenar */ }
        // Los árboles altos llegan a 520 m con celdas de 6: andando, rehacerlos cada 12 m en vez de cada 6 no se nota.
        else if (speed > 2 && t.range > 80 * t.cell && Math.abs(cx - t.cx) <= 1 && Math.abs(cz - t.cz) <= 1) { /* todavía sirve */ }
        else if (this._prepara(t, ti, cx, cz, fin) && (!rehecho || t.ax === undefined || performance.now() < fin)) { this._rebuild(t, ti, cx, cz); rehecho = true; }
        else this.faltan = true;
      }
      t.uniforms.uCamRel.value.set(cam.x - t.ax, cam.y, cam.z - t.az);
      t.uniforms.uCamY.value = cam.y;
    }
  }
  // Deja en la caché las celdas de otro lugar (la toma que viene en la introducción), casas primero. Al llegar solo queda dibujarlas.
  _adelanta(O, fin) {
    const S = this.zoneSize, P = this._previa?.O === O ? this._previa : (this._previa = { O, i: 0, n: 0 }), orden = [5, 3, 6, 9, 8];
    if (this.jobs.some((j) => !j.lotes && Math.hypot(Math.max(j.data.x0 - O.x, 0, O.x - j.data.x0 - S), Math.max(j.data.z0 - O.z, 0, O.z - j.data.z0 - S)) < 700)) return; // aún falta repartir sus zonas
    for (; P.i < orden.length; P.i++, P.n = 0) {
      const ti = orden[P.i], t = this.types[ti], cx = Math.floor(O.x / t.cell), cz = Math.floor(O.z / t.cell), R = Math.ceil(t.range / t.cell), l = (t.orden ||= anillos(R));
      for (; P.n < l.length; P.n += 2) {
        const dx = l[P.n], dz = l[P.n + 1]; if (dx * dx + dz * dz > (R + 0.5) * (R + 0.5) || t.cache.has((cx + dx) * 65536 + cz + dz)) continue;
        if (performance.now() > fin) return; this._nueva(t, ti, cx + dx, cz + dz);
      }
    }
  }
  _pies(c) { // cuánto baja el muro de cada casa de una celda (zocalos.js)
    const pie = new Float32Array(c.length / 6), alto = (x, z) => this.hf.height(x, z, true);
    for (let i = 0; i < c.length; i += 6) pie[i / 6] = Math.max(0, zocalo(alto, c[i], c[i + 1], c[i + 2], c[i + 3], c[i + 4], c[i + 5]));
    return pie;
  }
  _nueva(t, ti, ix, iz) { // una celda que no está en la caché
    let c = this._cell(t, ti, ix, iz); const m = this.matas && (ti === 3 || ti === 6 || ti === 8 || ti === 9) ? this.matas(ti, ix, iz, t.cell) : null; if (m && m.length) c = Float32Array.from([...c, ...m]); /* arbustos de la cumbre (cumbre.js) y borde del camino (borde.js) */ if (ti === 5 && c.length) { c.pie = this._pies(c); c.tipo = this._tipos(c); } if (ti === 8 && c.length) c.vivo = marcaMuros(c, this.real && this.real[5], ix, iz, this.types[5].cell, this.vistos); t.cache.set(ix * 65536 + iz, c);
    return c;
  }
  // Las celdas que faltan para dibujar de nuevo, de a pocas y las cercanas primero: rehacerlas todas en un cuadro tomaba
  // decenas de ms. true cuando están todas. Las de menos de 30 m (choques) van siempre al tiro, y al partir, todo de una vez.
  // Al aparecer lejos también se reparte: mientras tanto queda dibujado lo del lugar anterior, que no se ve.
  _prepara(t, ti, cx, cz, fin) {
    if (t.ax === undefined) return true;
    const R = Math.ceil(t.range / t.cell), tope = (R + 0.5) * (R + 0.5), cerca = Math.ceil(30 / t.cell), orden = (t.orden ||= anillos(R));
    // Se sigue donde quedó: repasar en cada cuadro las 24 mil celdas de los árboles altos tomaba varios milisegundos. Y las
    // que ya estaban en lo dibujado (alrededor de t.cx, t.cz) no hace falta buscarlas; con t.cx en NaN, se buscan todas.
    if (t.pcx !== cx || t.pcz !== cz) { t.pcx = cx; t.pcz = cz; t.desde = 0; }
    const ex = cx - t.cx, ez = cz - t.cz;
    for (let n = t.desde; n < orden.length; n += 2) {
      const dx = orden[n], dz = orden[n + 1]; if (dx * dx + dz * dz > tope || (dx + ex) * (dx + ex) + (dz + ez) * (dz + ez) <= tope || t.cache.has((cx + dx) * 65536 + cz + dz)) continue;
      // lejos y pasado el plazo, queda para después; una celda por cuadro se hace siempre
      if (this.hizo && Math.max(Math.abs(dx), Math.abs(dz)) > cerca && performance.now() > fin) { t.desde = n; return false; }
      this._nueva(t, ti, cx + dx, cz + dz); this.hizo = true;
    }
    t.desde = orden.length;
    return true;
  }
  _rebuild(t, ti, cx, cz) {
    t.cx = cx; t.cz = cz;
    const R = Math.ceil(t.range / t.cell), ax = (cx + 0.5) * t.cell, az = (cz + 0.5) * t.cell;
    const cache = t.cache, lods = t.lods; let celdas = 0; const far2 = lods.length > 1 && t.lod ? t.lod * t.lod : Infinity, junto = t.junto;
    for (const l of lods) l.n = 0;
    const orden = ti === 3 ? (t.orden ||= anillos(R)) : null, lado = 2 * R + 1; // los árboles, de cerca a lejos: lo tapado por una copa no se calcula
    for (let e = 0; e < lado * lado; e++) {
      const dx = orden ? orden[2 * e] : (e % lado) - R, dz = orden ? orden[2 * e + 1] : Math.floor(e / lado) - R;
      if (dx * dx + dz * dz > (R + 0.5) * (R + 0.5)) continue;
      const key = (cx + dx) * 65536 + (cz + dz);
      const c = cache.get(key) || this._nueva(t, ti, cx + dx, cz + dz); celdas++;
      if (ti === 6 && !this._alamoOn) {
        for (let i = 5; i < c.length; i += 6) { const k = Math.floor(c[i]); if (k === 0 || k === 4) { this._activaAlamoCerca(); break; } }
      }
      for (let i = 0; i < c.length; i += 6) {
        const rx = c[i] - ax, rz = c[i + 2] - az, mata = ti === 3 && c[i + 5] >= this.mata0, k = rx * rx + rz * rz > (mata ? 2500 : far2) || (junto && Math.sqrt(rx * rx + rz * rz) < CERCA_M + (ti === 8 ? c[i + 4] * 0.5 : c[i + 4] < 0 ? Math.hypot(Math.floor(-c[i + 4] / 1000), -c[i + 4] % 1000) * 0.05 : 10)) ? 1 : 0, dos = t.c2 && c.tipo && c.tipo[i / 6] > 1.5, l = dos ? t.c2[k] : lods[k], n = l.n;
        if (n + (t.c2 ? (dos ? lods : t.c2)[k].n : 0) >= t.max || (mata && rx * rx + rz * rz > 22500)) continue; // de lejos una planta de antejardín no se ve: no gasta cupo de árboles
        const pr = l.iPR.array, sv = l.iSV.array;
        pr[n * 4] = rx; pr[n * 4 + 1] = c[i + 1]; pr[n * 4 + 2] = rz; pr[n * 4 + 3] = c[i + 3] + (c.vivo ? c.vivo[i / 6] : 0);
        sv[n * 2] = c[i + 4]; sv[n * 2 + 1] = c[i + 5]; if (c.pie) l.iPie.array[n] = c.pie[i / 6]; if (l.iTipo) l.iTipo.array[n] = c.tipo ? c.tipo[i / 6] : 0; l.n++;
      }
    }
    // Se sueltan las celdas que quedaron fuera del alcance. Copiar las demás a un Map nuevo costaba varios milisegundos por paso.
    if (cache.size > celdas && !this.otra) for (const k of cache.keys()) { const i = Math.round(k / 65536), dx = i - cx, dz = k - i * 65536 - cz; if (dx * dx + dz * dz > (R + 0.5) * (R + 0.5)) cache.delete(k); }
    t.ax = ax; t.az = az;
    for (const l of lods) {
      l.mesh.geometry.instanceCount = l.n; l.mesh.visible = l.n > 0;
      l.iPR.clearUpdateRanges(); l.iPR.addUpdateRange(0, l.n * 4); l.iPR.needsUpdate = true;
      l.iSV.clearUpdateRanges(); l.iSV.addUpdateRange(0, l.n * 2); l.iSV.needsUpdate = true;
      if (l.iPie) { l.iPie.clearUpdateRanges(); l.iPie.addUpdateRange(0, l.n); l.iPie.needsUpdate = true; }
      if (l.iTipo) { l.iTipo.clearUpdateRanges(); l.iTipo.addUpdateRange(0, l.n); l.iTipo.needsUpdate = true; }
      l.mesh.position.set(ax, 0, az); l.mesh.updateMatrixWorld();
    }
    t.uniforms.uAnchor.value.set(ax, az);
  }
}
