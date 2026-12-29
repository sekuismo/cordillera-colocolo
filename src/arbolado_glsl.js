// Lo que arbolado.js agrega a los sombreadores de los árboles (props.js). Todo va bajo #ifdef ARBOLADO.

// Copa redonda (tipo 3): después de darle forma y antes de girarla. p en metros, con el árbol parado en el origen (15 cm bajo el suelo).
export const COPA_VERT = /* glsl */ `
  #ifdef ARBOLADO
    float marcas = floor(floor(iPR.w / 6.2831853) / 16.0), alto = 2.65 * iSV.x * shape.y, deLaForma = kind > 4.5 ? uHoja[int(kind)].w : 0.0;
    bool columna = kind > 4.5 && esp.x < 0.6, mata = kind > 4.5 && esp.z > 1.8;
    if (aC.w > 2.5) { // base: taza de tierra y tutores de los árboles nuevos
      float hay = mod(marcas, 2.0) * step(0.5, fade);
      if (aC.w < 3.5) p = vec3(aC.x * 0.6, 0.335, aC.y * 0.6) * hay;
      else p = vec3(aC.y * 0.27 + (position.x * 0.028), position.y * min(1.7, alto * 0.45), 0.0) * hay * step(alto, 4.6);
    } else if (crown < 0.5) { // tronco: ni un plátano viejo pasa de 70 cm; abajo se abre en las raíces
      float r = 0.12 * iSV.x * (anchura > 1.05 ? 0.55 : 1.0);
      p.xz *= min(1.0, 0.25 / max(r, 0.001)) * (position.y < 0.0 ? 1.3 : 1.0);
    } else {
      if (!columna && !mata && kind > 2.5) p.y = max(p.y - max(0.0, alto - p.y) * 0.34, min(p.y, 0.25 * alto)); // copa algo más honda, sin mover la punta
      if (mod(floor(marcas / 4.0), 2.0) > 0.5) { // poda en V: se abre por donde pasan los cables (eje x, a lo largo de la calle)
        float sube = smoothstep(0.3 * alto, 0.95 * alto, p.y), lado = p.z < 0.0 ? -1.0 : 1.0;
        p.y = min(p.y, 0.46 * alto + abs(p.z) * 1.1 + 0.25 * fract(aC.w * 17.0));
        p.z += lado * sube * 0.22 * alto;
      } else if (marcas > 7.5) p.y = min(p.y, alto * (0.7 + 0.05 * fract(aC.w * 23.0))); // mocha
      if (deLaForma < -0.5) p.y -= min(length(p.xz) * 0.3, max(0.0, p.y - 1.6)) * (0.4 + fract(aC.w * 5.0)); // ramas colgantes
      if (!columna && !mata && (kind > 2.5 || marcas > 15.5) && alto > 3.9) { // por debajo pasa una persona
        float libre = min(2.05 + (deLaForma < -0.5 ? 1.5 : 1.3) * aC.z * iSV.x * (0.5 + 0.5 * anchura) + 0.35 * fract(aC.w * 13.0), 0.72 * alto);
        p.y = max(p.y, libre);
      }
    }
  #endif`;

// La mata: más grande y, en las especies colgantes, alargada hacia abajo.
export const MATA_VERT = /* glsl */ `
  #ifdef ARBOLADO
      vec2 grande = uHoja[int(kind)].w < -0.5 && kind > 4.5 ? vec2(1.05, 1.6) : vec2(1.46);
  #else
      vec2 grande = vec2(1.0);
  #endif`;

// Árboles altos (tipo 6): troncos a escala de árbol y ciprés con follaje desde abajo.
export const ALTO_VERT = /* glsl */ `
  #ifdef ARBOLADO
    if (crown < 0.5) p.xz *= min(1.0, 0.3 / max(0.11 * iSV.x, 0.001));
    else if (kind > 0.5 && kind < 1.5) {
      float m = iSV.x * fade * (0.9 + fract(iSV.y * 5.7) * 0.25);
      p.y = mix(0.25, 4.9 * m, clamp((p.y - 0.9 * m) / max(4.0 * m, 0.001), 0.0, 1.0));
    }
  #endif`;

// Hojas sueltas de borde irregular en la orilla de cada mata, de cerca. q: coordenada en la mata (-1 a 1).
export const HOJAS_FRAG = /* glsl */ `
  #ifdef ARBOLADO
        if (fino > 0.0 && dot(q, q) > 0.3) {
          float g = vCard.w * 6.2831; vec2 r = mat2(cos(g), -sin(g), sin(g), cos(g)) * q * 6.5, c = floor(r), d = fract(r) - 0.5;
          float h = hash(vec3(c, vCard.w * 71.0)) * 6.2831; vec2 e = vec2(cos(h) * d.x + sin(h) * d.y, cos(h) * d.y - sin(h) * d.x);
          if (length(e * vec2(1.0, 1.9)) > 0.62 + 0.5 * (1.0 - fino)) discard;
        }
  #endif`;

// Color: flores o fruto de la especie, polvo del verano; tronco encalado, taza y tutores.
export const COLOR_FRAG = /* glsl */ `
  #ifdef ARBOLADO
    if (vUv.x < 0.5) {
      if (vCard.w > 3.5) col = vec3(0.19, 0.125, 0.065) * (0.8 + 0.4 * speck);
      else if (vCard.w > 2.5) { // taza: tierra con hojas secas y su solerilla
        float b = max(abs(vCard.x), abs(vCard.y));
        col = b > 0.78 ? vec3(0.23, 0.22, 0.2) * (0.8 + 0.3 * speck) : mix(vec3(0.085, 0.056, 0.034), vec3(0.17, 0.12, 0.06), step(0.7, vnoise(wp * 13.0))) * (0.6 + 0.8 * speck);
        wrap = 0.0;
      } else {
        if (parches > 0.5) col = mix(vec3(0.3, 0.28, 0.19), vec3(0.47, 0.44, 0.32), smoothstep(0.46, 0.54, vnoise(wp * vec3(9.0, 4.5, 9.0))));
        if (mod(floor(floor(vCard.y + 0.5) / 2.0), 2.0) > 0.5 && vCard.x < 1.25 + 0.06 * speck) col = vec3(0.56, 0.55, 0.5) * (0.82 + 0.28 * speck);
      }
    } else {
      float pintas = kind > 4.5 ? uHoja[int(kind)].w : 0.0;
      if (pintas > 0.0 && vCard.z > 0.0 && fract(vCard.w * 11.7) < pintas) col = uOtono[int(kind)] * tonoHoja * (0.8 + 0.4 * speck) * uLeaf.x + col * (1.0 - uLeaf.x);
      col = mix(col, vec3(dot(col, vec3(0.3, 0.6, 0.1))) * vec3(1.12, 1.03, 0.86), 0.08 * fract(vVar * 31.7) * uLeaf.x); // polvo del verano
    }
  #endif`;

// A contraluz la hoja se enciende de verde amarillo.
export const LUZ_FRAG = /* glsl */ `
  #if defined(ARBOLADO) && TYPE == 3
  if (vUv.x > 0.5) { float contra = max(dot(vRel / dcam, uSunDir), 0.0); c += col * vec3(1.5, 1.8, 0.6) * uSunColor * contra * contra * contra * vShade * mix(0.5, 1.0, caeSombra) * 0.3; }
  #endif`;
