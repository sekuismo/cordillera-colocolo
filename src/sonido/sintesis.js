// Todos los sonidos del lugar, generados por programa (no hay archivos de audio). Sin nada del navegador: lo usan el
// worker del juego y las pruebas en Node. Cada nombre tiene su semilla: siempre sale la misma onda.
// Son imitaciones a oído (SUPUESTO): ninguna es una grabación ni una medición.

export const SR = 22050;
const TAU = Math.PI * 2;

export function azar(s) {
  return () => { let t = (s = (s + 0x6d2b79f5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const semilla = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h | 0; };

const buf = (s) => new Float32Array(Math.round(s * SR));
// Filtro de dos polos (fórmulas de Robert Bristow-Johnson). tipo: 'lp', 'hp' o 'bp'.
function filtro(tipo, f, q) {
  let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const pon = (f, q) => {
    const w = (TAU * Math.min(f, SR * 0.45)) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * q), a0 = 1 + al;
    if (tipo === 'lp') { b0 = b2 = (1 - c) / 2; b1 = 1 - c; } else if (tipo === 'hp') { b0 = b2 = (1 + c) / 2; b1 = -(1 + c); } else { b0 = al; b1 = 0; b2 = -al; }
    b0 /= a0; b1 /= a0; b2 /= a0; a1 = (-2 * c) / a0; a2 = (1 - al) / a0;
  };
  pon(f, q);
  const fn = (x) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  fn.pon = pon;
  return fn;
}
// Envolvente: sube en `a` segundos y cae exponencial hasta -60 dB al final de `d`.
const env = (t, a, d) => (t < 0 || t > d ? 0 : t < a ? t / a : Math.exp((-6.9 * (t - a)) / (d - a)));
const campana = (t, d) => (t < 0 || t > d ? 0 : Math.sin((Math.PI * t) / d)); // subida y bajada suaves
// Suma en `out`, desde el segundo t0, lo que entrega fn(t) durante d segundos.
function pon(out, t0, d, fn) {
  const i0 = Math.max(0, Math.round(t0 * SR)), n = Math.round(d * SR);
  for (let i = 0; i < n && i0 + i < out.length; i++) out[i0 + i] += fn(i / SR, i);
}
// Ruido filtrado con envolvente.
function golpe(out, r, t0, d, tipo, f, q, vol, a = 0.003) { const F = filtro(tipo, f, q); pon(out, t0, d, (t) => F(r() * 2 - 1) * env(t, a, d) * vol); }
// Tono que va de f0 a f1.
function tono(out, t0, d, f0, f1, vol, a = 0.004, arm = null) {
  let fase = 0;
  pon(out, t0, d, (t) => {
    fase += (TAU * (f0 + (f1 - f0) * (t / d))) / SR;
    let v = Math.sin(fase);
    if (arm) for (let k = 0; k < arm.length; k++) v += arm[k] * Math.sin(fase * (k + 2));
    return v * env(t, a, d) * vol;
  });
}
function normaliza(o, pico) {
  let m = 0; for (let i = 0; i < o.length; i++) m = Math.max(m, Math.abs(o[i]));
  if (m > 0) for (let i = 0; i < o.length; i++) o[i] *= pico / m;
  return o;
}
// Bucle sin costura: la cola se funde sobre el comienzo.
function bucle(o, x = 0.35) {
  const n = Math.round(x * SR), L = o.length - n, s = o.slice(0, L);
  for (let i = 0; i < n; i++) { const k = i / n; s[i] = o[i] * Math.sin((k * Math.PI) / 2) + o[L + i] * Math.cos((k * Math.PI) / 2); }
  return s;
}
// Ruido grave y continuo cuya fuerza y color se mecen despacio.
function rumor(r, seg, f0, f1, q, ritmo, tipo = 'lp') {
  const o = buf(seg), F = filtro(tipo, f0, q), a = r() * TAU, b = r() * TAU;
  let m = 0.5, f = f0;
  for (let i = 0; i < o.length; i++) {
    if (!(i & 255)) { const t = i / SR; m = 0.5 + 0.28 * Math.sin(t * ritmo + a) + 0.22 * Math.sin(t * ritmo * 2.7 + b); f = f0 + (f1 - f0) * m; F.pon(f, q); }
    o[i] = F(r() * 2 - 1) * (0.55 + 0.45 * m);
  }
  return o;
}
// Gente a lo lejos: muchas "sílabas" sueltas (pulsos por dos formantes). No se entiende ninguna palabra.
function barullo(r, seg, n, f0a, f0b, gritos) {
  const o = buf(seg);
  for (let k = 0; k < n; k++) {
    let t = r() * seg; const f0 = f0a + r() * (f0b - f0a), vol = 0.2 + r() * r() * 0.8;
    const frase = 2 + ((r() * 7) | 0);
    for (let s = 0; s < frase; s++) {
      const d = 0.09 + r() * 0.13, A = filtro('bp', 350 + r() * 550, 4), B = filtro('bp', 1100 + r() * 1300, 6), sube = 0.9 + r() * 0.25;
      let fase = r();
      pon(o, t, d, (u) => { fase = (fase + (f0 * (1 + (sube - 1) * (u / d))) / SR) % 1; const p = 2 * fase - 1; return (A(p) + B(p) * 0.6) * campana(u, d) * vol; });
      t += d + r() * 0.05;
    }
  }
  for (let k = 0; k < gritos; k++) { const f = 800 + r() * 900; tono(o, r() * (seg - 0.6), 0.18 + r() * 0.35, f, f * (0.8 + r() * 0.6), 0.25 + r() * 0.3, 0.05, [0.4, 0.15]); }
  return o;
}
function paso(r, suelo) {
  const o = buf(suelo === 'agua' ? 0.3 : 0.18), j = () => 0.85 + r() * 0.3;
  if (suelo === 'baldosa') { golpe(o, r, 0, 0.05, 'bp', 2400 * j(), 2.2, 1); golpe(o, r, 0, 0.09, 'lp', 500, 0.8, 0.5); tono(o, 0, 0.04, 900 * j(), 700, 0.12); }
  else if (suelo === 'pasto') for (let k = 0; k < 9; k++) golpe(o, r, k * 0.008 + r() * 0.01, 0.03 + r() * 0.03, 'bp', 3000 + r() * 3000, 1.2, 0.25 + r() * 0.2, 0.008);
  else if (suelo === 'tierra') { golpe(o, r, 0, 0.11, 'lp', 700 * j(), 0.8, 1); for (let k = 0; k < 7; k++) golpe(o, r, 0.005 + r() * 0.07, 0.012, 'bp', 1500 + r() * 2500, 3, 0.35); }
  else if (suelo === 'asfalto') { golpe(o, r, 0, 0.06, 'bp', 1200 * j(), 1, 1); golpe(o, r, 0, 0.08, 'lp', 300, 0.7, 0.8); }
  else if (suelo === 'nieve') for (let k = 0; k < 14; k++) golpe(o, r, k * 0.007 + r() * 0.006, 0.02, 'bp', 1600 + r() * 2200, 2.5, 0.6 * campana(k + 0.5, 14) + 0.1);
  else if (suelo === 'agua') { golpe(o, r, 0, 0.24, 'bp', 1400 * j(), 0.8, 1, 0.012); for (let k = 0; k < 5; k++) tono(o, 0.03 + r() * 0.18, 0.04, 700 + r() * 900, 1600 + r() * 1200, 0.18); }
  else { golpe(o, r, 0, 0.05, 'bp', 800 * j(), 2, 0.7); for (const [f, v] of [[186, 0.5], [437, 0.32], [1130, 0.18]]) tono(o, 0, 0.17, f * j(), f, v); } // techo: la lámina suena
  return normaliza(o, 0.8);
}
function ladrido(r, f, n, rasp) {
  const o = buf(0.2 * n + 0.25);
  for (let k = 0; k < n; k++) {
    const t0 = k * (0.19 + r() * 0.04), d = 0.11 + r() * 0.05, A = filtro('bp', f * 1.9, 3), B = filtro('bp', f * 4.2, 4);
    let fase = 0;
    pon(o, t0, d, (t) => {
      fase = (fase + (f * (1.25 - 0.55 * (t / d))) / SR) % 1;
      const x = (fase < 0.4 ? 1 : -0.6) + (r() * 2 - 1) * rasp;
      return (A(x) + B(x) * 0.7) * env(t, 0.012, d);
    });
  }
  return normaliza(o, 0.8);
}
// Cañas de la flauta del afilador: una escala que sube y baja corriendo, con soplo.
function flauta(r) {
  const o = buf(3.2), esc = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17];
  const F = filtro('bp', 2500, 1);
  let t = 0.05;
  for (const [ini, fin, d] of [[0, 10, 0.075], [10, 0, 0.075], [0, 10, 0.055], [10, 10, 0.5]]) {
    const s = fin >= ini ? 1 : -1;
    for (let k = ini; k !== fin + s; k += s) {
      const f = 880 * Math.pow(2, esc[k] / 12); F.pon(f, 3);
      let fase = 0;
      pon(o, t, d * 1.25, (u) => { fase += (TAU * f) / SR; return (Math.sin(fase) + 0.25 * Math.sin(3 * fase) + F(r() * 2 - 1) * 0.8) * campana(u, d * 1.25); });
      t += d;
    }
    t += 0.09;
  }
  return normaliza(o, 0.7);
}
// Campana de iglesia: parciales que no son armónicos, cada uno con su caída.
function campanazo(r) {
  const o = buf(3.6);
  for (const [k, v, d] of [[0.5, 0.35, 3.6], [1, 1, 3], [1.19, 0.55, 2.4], [1.5, 0.35, 1.8], [2, 0.6, 1.6], [2.51, 0.3, 1.1], [3.01, 0.22, 0.8], [4.1, 0.15, 0.5]]) tono(o, 0, d, 415 * k, 415 * k * 0.999, v, 0.004);
  golpe(o, r, 0, 0.04, 'bp', 2800, 1, 0.8);
  return normaliza(o, 0.8);
}
function gas(r) { // golpes sobre un cilindro: metal hueco, a dos alturas, con el ritmo de quien avisa
  const o = buf(2.6);
  for (const [t, a] of [[0, 1], [0.2, 0.8], [0.62, 1], [0.82, 0.8], [1.02, 0.9], [1.6, 1]]) {
    for (const [f, v, d] of [[523, 1, 0.55], [1315, 0.7, 0.4], [2210, 0.45, 0.25], [3540, 0.25, 0.14]]) tono(o, t + r() * 0.012, d, f * (t % 0.4 > 0.1 ? 1.12 : 1), f, v * a);
    golpe(o, r, t, 0.02, 'hp', 3000, 0.7, a);
  }
  return normaliza(o, 0.8);
}
function motor(r, f0, seg, aspereza, rueda) { // motor más ruido de rodado; en bucle
  const o = rumor(r, seg, 500, 900, 0.7, 4.1), F = filtro('lp', f0 * 9, 0.8);
  let fase = 0, fase2 = 0;
  for (let i = 0; i < o.length; i++) {
    const t = i / SR, f = f0 * (1 + 0.012 * Math.sin(t * TAU * 3));
    fase = (fase + f / SR) % 1; fase2 = (fase2 + (f * 0.5) / SR) % 1;
    o[i] = o[i] * rueda + F((2 * fase - 1) * 0.7 + (fase2 < 0.5 ? 0.3 : -0.3) * aspereza + (r() * 2 - 1) * 0.15 * aspereza);
  }
  return normaliza(bucle(o), 0.7);
}

const SONIDOS = {
  // ---------- fondos en bucle
  motores: (r) => { const o = rumor(r, 6, 120, 420, 0.8, 0.9), h = rumor(r, 6, 700, 1500, 0.5, 1.7, 'bp'); for (let i = 0; i < o.length; i++) o[i] += h[i] * 0.3; return normaliza(bucle(o), 0.6); },
  autopista: (r) => { const o = rumor(r, 6, 380, 650, 0.5, 0.5), h = rumor(r, 6, 900, 1300, 0.6, 0.8, 'bp'); for (let i = 0; i < o.length; i++) o[i] += h[i] * 0.25; return normaliza(bucle(o), 0.55); },
  ciudad: (r) => normaliza(bucle(rumor(r, 5, 160, 300, 0.6, 0.45)), 0.45),
  murmullo: (r) => normaliza(bucle(barullo(r, 6, 70, 100, 250, 0)), 0.6),
  recreo: (r) => normaliza(bucle(barullo(r, 6, 80, 260, 420, 16)), 0.6),
  rio: (r) => {
    const o = rumor(r, 5, 500, 1100, 0.6, 1.3, 'bp');
    for (let k = 0; k < 260; k++) { const f = 300 + r() * r() * 1500; tono(o, r() * 4.9, 0.03 + r() * 0.05, f, f * (1.3 + r()), 0.05 + r() * 0.14, 0.008); }
    return normaliza(bucle(o), 0.6);
  },
  pileta: (r) => {
    const o = rumor(r, 4, 2200, 3400, 0.5, 2.3, 'bp');
    for (let k = 0; k < 500; k++) { const f = 900 + r() * 2600; tono(o, r() * 3.9, 0.012 + r() * 0.02, f, f * 1.5, 0.06 + r() * 0.1, 0.002); }
    return normaliza(bucle(o), 0.6);
  },
  hojas: (r) => { const o = rumor(r, 6, 2500, 5200, 0.6, 1.1, 'bp'); for (let i = 0; i < o.length; i++) { const t = i / SR, g = 0.35 + 0.65 * Math.max(0, Math.sin((t * TAU) / 5.65) * Math.sin((t * TAU) / 2.825 + 1)); o[i] *= g; } return normaliza(bucle(o), 0.5); },
  ventolera: (r) => { // ráfagas sobre el cerro, con un silbido entre las matas
    const o = rumor(r, 7, 200, 750, 0.7, 0.9), s = rumor(r, 7, 900, 1700, 14, 0.7, 'bp');
    for (let i = 0; i < o.length; i++) o[i] += s[i] * 1.6;
    return normaliza(bucle(o, 0.8), 0.65);
  },
  aire: (r) => { const o = rumor(r, 2.4, 700, 750, 0.6, 1); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = o[i] * 0.7 + Math.sin(TAU * 100 * t) * 0.18 + Math.sin(TAU * 200 * t) * 0.09 + Math.sin(TAU * 47 * t) * 0.12; } return normaliza(bucle(o), 0.5); },
  parlante: (r) => { // una cumbia cualquiera (ritmo y bajo inventados) oída a través de dos muros: solo graves
    const o = buf(4.8), bajo = [55, 55, 82, 73, 65, 65, 98, 82];
    for (let k = 0; k < 16; k++) {
      const t = k * 0.3;
      if (!(k & 1)) tono(o, t, 0.16, 100, 45, 1);
      tono(o, t + 0.15, 0.13, bajo[(k >> 1) % 8], bajo[(k >> 1) % 8], 0.7, 0.01);
      golpe(o, r, t + 0.15, 0.06, 'bp', 700, 2, 0.5);
    }
    const F = filtro('lp', 260, 0.7), G = filtro('lp', 420, 0.7);
    for (let i = 0; i < o.length; i++) o[i] = G(F(o[i]));
    return normaliza(o, 0.7);
  },
  auto: (r) => motor(r, 62, 2.4, 0.5, 1.1),
  micro: (r) => motor(r, 38, 2.8, 1.4, 0.8),
  camion: (r) => motor(r, 31, 2.4, 1.6, 0.25),
  tren: (r) => { // Metro o tren: retumbo, chillido leve y el golpe de las juntas
    const o = rumor(r, 4, 180, 600, 0.8, 2), a = rumor(r, 4, 2300, 2700, 10, 1.3, 'bp');
    for (let i = 0; i < o.length; i++) o[i] += a[i] * 0.3;
    for (let t = 0.1; t < 3.8; t += 0.62) for (const u of [0, 0.11]) { golpe(o, r, t + u, 0.06, 'lp', 900, 1, 1.4); tono(o, t + u, 0.05, 210, 140, 0.5); }
    return normaliza(bucle(o), 0.75);
  },
  barrera: (r) => { // campanilla del paso a nivel
    const o = buf(1);
    for (const t of [0, 0.5]) { for (const [f, v] of [[1180, 1], [2390, 0.5], [3120, 0.3]]) tono(o, t, 0.45, f, f, v); golpe(o, r, t, 0.01, 'hp', 4000, 0.7, 0.6); }
    return normaliza(o, 0.6);
  },
  sirena: () => { // dos tonos que suben y bajan
    const o = buf(4); let fase = 0;
    for (let i = 0; i < o.length; i++) { const t = i / SR; fase += (TAU * (900 - 350 * Math.cos((TAU * t) / 4))) / SR; o[i] = Math.sin(fase) + 0.3 * Math.sin(2 * fase) + 0.15 * Math.sin(3 * fase); }
    return normaliza(o, 0.6);
  },
  alarma: () => {
    const o = buf(2.4);
    for (let k = 0; k < 6; k++) tono(o, k * 0.2, 0.17, 1500, 2300, 0.8, 0.01, [0.3, 0.2]);
    for (let k = 0; k < 8; k++) tono(o, 1.25 + k * 0.14, 0.11, k & 1 ? 1250 : 1850, k & 1 ? 1250 : 1850, 0.8, 0.005, [0.3, 0.2]);
    return normaliza(o, 0.6);
  },
  // ---------- sucesos sueltos
  perro1: (r) => ladrido(r, 430, 2, 0.6), perro2: (r) => ladrido(r, 620, 3, 0.4), perro3: (r) => ladrido(r, 260, 1, 0.8),
  paloma: () => { // arrullo: "cu-cuuu-cu"
    const o = buf(1.7);
    for (const [t, d, f] of [[0, 0.22, 470], [0.32, 0.62, 540], [1.08, 0.36, 450]]) { let fase = 0; pon(o, t, d, (u) => { fase += (TAU * f * (1 + 0.05 * campana(u, d))) / SR; return (Math.sin(fase) + 0.12 * Math.sin(2 * fase)) * campana(u, d) * (0.75 + 0.25 * Math.sin(TAU * 26 * u)); }); }
    return normaliza(o, 0.6);
  },
  aleteo: (r) => { const o = buf(0.9); for (let k = 0; k < 11; k++) golpe(o, r, k * 0.065 + r() * 0.02, 0.05, 'bp', 1500 + r() * 900, 0.9, 1 - k / 14, 0.012); return normaliza(o, 0.6); },
  tordo: (r) => { // silbidos cortos y un chirrido metálico
    const o = buf(1.3); let t = 0;
    for (let k = 0; k < 4; k++) { const f = 1800 + r() * 2000; tono(o, t, 0.09 + r() * 0.08, f, f * (r() < 0.5 ? 1.5 : 0.7), 0.7, 0.01, [0.35]); t += 0.14 + r() * 0.07; }
    const F = filtro('bp', 3600, 5); let fase = 0;
    pon(o, t, 0.35, (u) => { fase = (fase + 190 / SR) % 1; return F(fase < 0.2 ? 1 : -0.25) * campana(u, 0.35) * 2.5; });
    return normaliza(o, 0.6);
  },
  chincol: (r) => { // dos silbos largos y un trino
    const o = buf(1.6);
    tono(o, 0, 0.3, 4300, 3900, 0.8, 0.05); tono(o, 0.38, 0.28, 3400, 4700, 0.9, 0.04);
    for (let k = 0; k < 6; k++) tono(o, 0.75 + k * 0.085, 0.06, 5100 + r() * 200, 3600, 0.7, 0.008);
    return normaliza(o, 0.55);
  },
  queltehue: (r) => { // gritos ásperos y repetidos
    const o = buf(2); let t = 0;
    for (let k = 0; k < 8; k++) {
      const d = 0.11 + r() * 0.05, f = 1350 + r() * 200 + (k > 2 ? 220 : 0); let fase = 0;
      pon(o, t, d, (u) => { fase += (TAU * f * (1 + 0.35 * campana(u, d))) / SR; return (Math.sin(fase) + 0.8 * Math.sin(2 * fase) + 0.5 * Math.sin(3 * fase)) * (0.7 + 0.3 * Math.sin(TAU * 130 * u)) * env(u, 0.012, d); });
      t += k < 2 ? 0.34 : 0.19;
    }
    return normaliza(o, 0.7);
  },
  tiuque: (r) => { // chillido nasal que se acelera y baja
    const o = buf(2.2); let t = 0;
    for (let k = 0; k < 9; k++) {
      const d = 0.2 - k * 0.011, f = 2300 - k * 90; let fase = 0;
      pon(o, t, d, (u) => { fase += (TAU * f * (1 - 0.18 * (u / d))) / SR; return (Math.sin(fase) + 0.6 * Math.sin(2 * fase) + (r() * 2 - 1) * 0.35) * env(u, 0.015, d); });
      t += d + 0.035;
    }
    return normaliza(o, 0.65);
  },
  condor: (r) => { // no canta: el aire en las plumas cuando pasa cerca
    const o = buf(2.4), F = filtro('bp', 600, 2);
    for (let i = 0; i < o.length; i++) { const t = i / SR; if (!(i & 127)) F.pon(350 + 900 * campana(t, 2.4), 2.5); o[i] = F(r() * 2 - 1) * campana(t, 2.4) ** 2; }
    return normaliza(o, 0.6);
  },
  cajon1: (r) => { const o = buf(0.3); golpe(o, r, 0, 0.09, 'bp', 900, 3, 1); tono(o, 0, 0.14, 240, 190, 0.6); golpe(o, r, 0.11, 0.06, 'bp', 1400, 3, 0.5); return normaliza(o, 0.7); },
  cajon2: (r) => { const o = buf(0.4); for (const t of [0, 0.07, 0.2]) { golpe(o, r, t + r() * 0.02, 0.07, 'bp', 600 + r() * 900, 4, 0.9); tono(o, t, 0.08, 330, 260, 0.3); } return normaliza(o, 0.7); },
  cajon3: (r) => { const o = buf(0.5); golpe(o, r, 0, 0.45, 'bp', 3200, 0.7, 0.4, 0.1); for (let k = 0; k < 14; k++) golpe(o, r, r() * 0.35, 0.02, 'bp', 1000 + r() * 3000, 3, 0.5); return normaliza(o, 0.55); },
  martillo: (r) => { const o = buf(2); for (let k = 0; k < 4; k++) { const t = k * 0.44 + r() * 0.03; golpe(o, r, t, 0.05, 'bp', 1900, 2, 1); for (const [f, v] of [[820, 0.5], [2130, 0.35], [3410, 0.2]]) tono(o, t, 0.28, f, f, v); } return normaliza(o, 0.75); },
  sierra: (r) => {
    const o = buf(2.2), F = filtro('bp', 3200, 1.5); let fase = 0;
    for (let i = 0; i < o.length; i++) { const t = i / SR, carga = t > 0.5 && t < 1.7 ? 1 : 0, f = 190 - 45 * carga * campana(t - 0.5, 1.2); fase = (fase + f / SR) % 1; o[i] = (F((2 * fase - 1) + (r() * 2 - 1) * (0.2 + 0.8 * carga))) * Math.min(1, t / 0.25, (2.2 - t) / 0.3); }
    return normaliza(o, 0.55);
  },
  reversa: () => { const o = buf(2.4); for (let k = 0; k < 4; k++) pon(o, k * 0.6, 0.3, (t) => Math.sin(TAU * 1050 * t) * Math.min(1, t * 80, (0.3 - t) * 80)); return normaliza(o, 0.45); },
  bocina: () => { const o = buf(0.8); for (const [t, d] of [[0, 0.18], [0.27, 0.42]]) for (const f of [415, 525]) pon(o, t, d, (u) => (Math.sin(TAU * f * u) + 0.5 * Math.sin(TAU * f * 2 * u) + 0.3 * Math.sin(TAU * f * 3 * u)) * Math.min(1, u * 60, (d - u) * 40)); return normaliza(o, 0.6); },
  frenos: (r) => { // la micro llega: chillido corto, el soplido del aire y las puertas
    const o = buf(3.2);
    tono(o, 0, 0.5, 2700, 2500, 0.15, 0.2); golpe(o, r, 0.45, 0.8, 'hp', 2500, 0.7, 0.9, 0.02);
    golpe(o, r, 1.6, 0.6, 'bp', 3500, 0.8, 0.5, 0.05); golpe(o, r, 2.2, 0.12, 'lp', 600, 1, 1); tono(o, 2.2, 0.15, 160, 90, 0.5);
    for (const t of [1.55, 1.78]) tono(o, t, 0.16, 1480, 1480, 0.18, 0.005);
    return normaliza(o, 0.7);
  },
  campana: (r) => campanazo(r), gas: (r) => gas(r), afilador: (r) => flauta(r),
  timbre: () => { const o = buf(2.2); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = (Math.sin(TAU * 1700 * t) + 0.6 * Math.sin(TAU * 2410 * t)) * (0.6 + 0.4 * Math.sin(TAU * 28 * t)) * Math.min(1, t * 50, (2.2 - t) * 12); } return normaliza(o, 0.45); },
  mata: (r) => { const o = buf(0.5); for (let k = 0; k < 16; k++) golpe(o, r, r() * 0.35, 0.04 + r() * 0.05, 'bp', 2200 + r() * 4000, 1.4, 0.3 + r() * 0.5 * campana(k + 0.5, 16), 0.01); return normaliza(o, 0.6); },
};
export const SUELOS = ['baldosa', 'pasto', 'tierra', 'asfalto', 'nieve', 'agua', 'techo'];
for (const s of SUELOS) for (let k = 0; k < 3; k++) SONIDOS[`paso_${s}${k}`] = (r) => paso(r, s);

export const NOMBRES = Object.keys(SONIDOS);
export const genera = (nombre) => SONIDOS[nombre](azar(semilla(nombre)));
// Reverberación corta de un pasaje o de la losa de un viaducto: pocos rebotes duros y una cola de medio segundo.
export function impulso() {
  const r = azar(semilla('impulso')), o = buf(0.55);
  let lp = 0;
  for (let i = 0; i < o.length; i++) { const x = i / o.length; lp += (0.6 - 0.4 * x) * (r() * 2 - 1 - lp); o[i] = lp * Math.exp(-6 * x) * 0.5; }
  for (const [t, a] of [[0.011, 0.9], [0.019, 0.7], [0.031, 0.6], [0.047, 0.45], [0.068, 0.3], [0.094, 0.22]]) for (let j = 0; j < 30; j++) o[Math.round(t * SR) + j] += a * (r() * 2 - 1) * (1 - j / 30);
  return o;
}
