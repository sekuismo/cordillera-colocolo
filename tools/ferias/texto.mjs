// Lee el texto libre del catastro: días, horario y qué calles se nombran.
const sin = (t) => (t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Bits: 0 domingo … 6 sábado. 0 si no se entiende.
export function dias(t) {
  const s = sin(t).replace(/miecoles/g, 'miercoles');
  const N = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const r = s.match(/(lunes|martes|miercoles|jueves|viernes|sabado)\s+a\s+(domingo|lunes|martes|miercoles|jueves|viernes|sabado)/);
  let b = 0;
  if (r) for (let i = N.indexOf(r[1]); ; i = (i + 1) % 7) { b |= 1 << i; if (N[i] === r[2]) break; }
  N.forEach((n, i) => { if (s.includes(n)) b |= 1 << i; });
  return b;
}
// [desde, hasta] en horas, o null.
export function horas(t) {
  const h = [...sin(t).matchAll(/(\d{1,2})\s*[:,.]\s*(\d{2})/g)].map((m) => +m[1] + +m[2] / 60);
  return h.length >= 2 && h[1] > h[0] + 1 ? [h[0], h[1]] : null;
}

const NUMEROS = { uno: '1', primera: '1', dos: '2', tres: '3', cuatro: '4', cinco: '5', seis: '6', siete: '7', ocho: '8', nueve: '9', diez: '10' };
const IGUAL = { sta: 'santa', sto: 'santo', sn: 'san', nte: 'norte', ote: 'oriente', pte: 'poniente', ...NUMEROS };
const SOBRA = new Set('avenida avda av calle pasaje pje psje camino general gral presidente pdte pdt alcalde doctor dr monsenor profesor prof ingeniero ing diputada diputado de del la las los el y'.split(' '));
export const norm = (t) => sin(t).replace(/[^a-z0-9ñ]+/g, ' ').trim().split(' ').map((w) => IGUAL[w] || w).filter((w) => w && !SOBRA.has(w));

function letras(a, b, max) { // ¿a lo más `max` letras de diferencia?
  if (Math.abs(a.length - b.length) > max) return false;
  let f = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const g = [i]; for (let j = 1; j <= b.length; j++) g[j] = Math.min(f[j] + 1, g[j - 1] + 1, f[j - 1] + (a[i - 1] !== b[j - 1])); f = g; }
  return f[b.length] <= max;
}
const parecido = (a, b) => a === b || (a.length > 4 && b.length > 4 && !/\d/.test(a + b) && letras(a, b, a.length > 8 ? 2 : 1));

export const textos = (f) => ({ lugar: (f.lugar || '').replace(/, [^,]*, Chile$/, ''), nombre: f.nombre || '', campos: [f.norte, f.oeste, f.sur, f.este].map((t) => (t || '').replace(/, [^,]*, Chile$/, '')) });

// Qué calles (claves normalizadas) se nombran, y dónde: Map clave → { lugar, lugarPos, nombre, par, primera }
export function menciones(T, claves) {
  const out = new Map(), K = claves.map((k) => [k, k.split(' ')]);
  const busca = (texto) => {
    const w = norm(texto), hallas = [];
    for (const [k, p] of K) {
      let en = -1, largo = 0;
      for (let i = 0; i + p.length <= w.length && en < 0; i++) if (p.every((x, j) => parecido(x, w[i + j]))) { en = i; largo = p.length; }
      // el texto suele acortar el nombre: "Molineros" por "Los Molineros", "Sánchez Fontecilla" por "Mariano Sánchez Fontecilla"
      for (let n = p.length - 1; n >= 1 && en < 0; n--) {
        const cola = p.slice(-n); if (cola.join('').length < 6 || /^(norte|sur|oriente|poniente)$/.test(cola.join(' '))) continue;
        for (let i = 0; i + n <= w.length && en < 0; i++) if (cola.every((x, j) => parecido(x, w[i + j]))) { en = i; largo = n; }
      }
      // o le corta el final: "Salvador Allende" (Gossens), "El Bosque" (de Santiago)
      for (let n = p.length - 1; n >= 1 && en < 0; n--) {
        const cabeza = p.slice(0, n); if (!(p[n] === 'santiago' && cabeza.join('').length >= 6) && !(n >= 2 && cabeza.join('').length >= 10)) continue;
        for (let i = 0; i + n <= w.length && en < 0; i++) if (cabeza.every((x, j) => parecido(x, w[i + j]))) { en = i; largo = n; }
      }
      if (en >= 0) hallas.push({ k, en, largo });
    }
    // si dos calzan en el mismo lugar, queda la que explica más palabras
    return hallas.filter((h) => !hallas.some((q) => q !== h && q.en <= h.en && q.en + q.largo >= h.en + h.largo && q.largo > h.largo)).sort((a, b) => a.en - b.en);
  };
  const de = (k) => { let m = out.get(k); if (!m) out.set(k, (m = { lugar: false, lugarPos: 0, nombre: false, par: false, primera: false, veces: [] })); return m; };
  busca(T.lugar).forEach((h, i) => { const m = de(h.k); m.lugar = true; m.lugarPos = Math.min(1, i); });
  busca(T.nombre).forEach((h) => { de(h.k).nombre = true; });
  const C = T.campos.map(busca), distintos = new Set(T.campos.map((t) => norm(t).join(' ')).filter(Boolean));
  C.forEach((c, i) => c.forEach((h) => de(h.k).veces.push(i)));
  if (distintos.size === 1) { // un mismo texto en los cuatro: "X entre Y y Z"
    const t = T.campos.find((x) => x), c = C.find((x) => x.length);
    out.entre = /^\s*entre\b/i.test(t); // "entre A y B": la calle de la feria no es ni A ni B
    if (c && !out.entre && c[0].en <= 1) { de(c[0].k).primera = true; de(c[0].k).desde = /\b(desde|entre)\b/i.test(t); } // "X entre Y y Z": es por X
    if (c && !out.entre) for (const h of c) { const p = h.k.split(' '), w = ' ' + norm(t).join(' ') + ' '; if (w.split(' ' + p.slice(-h.largo).join(' ') + ' ').length > 2) de(h.k).par = true; } // nombrada dos veces: "X con A hasta X con B"
  } else {
    for (const [k, m] of out) if ((m.veces.includes(0) && m.veces.includes(2)) || (m.veces.includes(1) && m.veces.includes(3))) m.par = true; // la misma por dos lados opuestos: por ahí va
  }
  return out;
}
