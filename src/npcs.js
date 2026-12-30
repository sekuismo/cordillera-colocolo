// Personas que hablan al acercarse: figuras de cajas con colores por vértice (mismo sombreado que los hitos de pueblo),
// audios pregenerados y subtítulos. El sonido es posicional (PannerNode): el oyente está en el animal y mira hacia donde
// mira la cámara. Quién, dónde, qué dice y con qué archivo sale de data/voces/voces.json: para cambiar una voz (por
// ejemplo, por una grabación con permiso) basta reemplazar su archivo o el nombre en ese JSON, sin tocar el código.
// El índice se pide al empezar a jugar y los audios de cada persona recién al acercarse a ella.
import * as THREE from 'three';
import { SOLID_VERT, SOLID_FRAG } from './roadside.js';

// Las figuras giran: la normal se lleva al mundo antes de iluminar (las mallas fijas del juego no lo necesitan).
const VERT = SOLID_VERT.replace('vN = normal;', 'vN = mat3(modelMatrix) * normal;');
const OIR = 8, SOLTAR = 24, ARMAR = 600, PRECARGA = 30; // metros
const REINTENTO = 15; // segundos
// Lo que el subtítulo no debe tapar, y los anchos que prueba, del más cómodo al más angosto.
const ESTORBAN = '#card, #toast.on, #quiz, #place, #compass, #menu, #mini, #speed, #jump, #ability, #down, #attrib';
const ANCHOS = ['min(36rem,90vw)', 'min(24rem,70vw)', 'min(18rem,56vw)', '13rem', '10.5rem'];
const SKIN = [0.42, 0.22, 0.13], DARK = [0.025, 0.025, 0.03], WOOD = [0.2, 0.11, 0.05], CAL = [0.6, 0.58, 0.52], RED = [0.35, 0.05, 0.04];
const ROPA = { // torso, piernas, sombrero (o null)
  mote: [[0.55, 0.5, 0.42], [0.05, 0.07, 0.14], CAL], lustrabotas: [[0.06, 0.1, 0.18], [0.06, 0.05, 0.04], [0.05, 0.045, 0.04]],
  andinista: [[0.5, 0.12, 0.02], [0.03, 0.035, 0.045], RED], arriero: [[0.16, 0.08, 0.04], [0.09, 0.07, 0.05], [0.36, 0.25, 0.1]],
};

function caja(out, cx, y0, cz, sx, sy, sz, color) {
  const g = new THREE.BoxGeometry(sx, sy, sz).toNonIndexed(); g.translate(cx, y0 + sy / 2, cz);
  const p = g.attributes.position.array, n = g.attributes.normal.array;
  for (let i = 0; i < p.length; i += 3) { out.p.push(p[i], p[i + 1], p[i + 2]); out.n.push(n[i], n[i + 1], n[i + 2]); out.c.push(...color); }
  g.dispose();
}
function malla(out, mat) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(out.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(out.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(out.c, 3));
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
}

// El frente de la figura es +z.
function figura(id, mat) {
  // La persona (cuerpo y cabeza) gira hacia quien se acerca; sus cosas (carrito, cajón) se quedan donde están.
  const [torso, piernas, sombrero] = ROPA[id] || ROPA.lustrabotas, cuerpo = { p: [], n: [], c: [] }, cabeza = { p: [], n: [], c: [] }, cosas = { p: [], n: [], c: [] };
  for (const s of [-1, 1]) {
    caja(cuerpo, s * 0.11, 0, 0.03, 0.14, 0.1, 0.26, DARK); caja(cuerpo, s * 0.11, 0.08, 0, 0.15, 0.74, 0.17, piernas);
    caja(cuerpo, s * 0.29, 0.86, 0, 0.11, 0.58, 0.13, torso); caja(cuerpo, s * 0.29, 0.76, 0, 0.09, 0.11, 0.1, SKIN);
  }
  caja(cuerpo, 0, 0.8, 0, 0.45, 0.66, 0.25, torso);
  caja(cabeza, 0, 0, 0, 0.23, 0.25, 0.23, SKIN); caja(cabeza, 0, 0.17, -0.02, 0.25, 0.11, 0.25, DARK);
  for (const s of [-1, 1]) caja(cabeza, s * 0.055, 0.12, 0.117, 0.035, 0.03, 0.01, DARK);
  if (sombrero) {
    if (id === 'arriero') { caja(cabeza, 0, 0.23, 0, 0.55, 0.035, 0.55, sombrero); caja(cabeza, 0, 0.26, 0, 0.27, 0.12, 0.27, sombrero); }
    else { caja(cabeza, 0, 0.23, 0, 0.27, 0.1, 0.27, sombrero); caja(cabeza, 0, 0.23, 0.15, 0.2, 0.025, 0.12, sombrero); }
  }
  if (id === 'arriero') caja(cuerpo, 0, 0.82, 0, 0.66, 0.5, 0.31, [0.3, 0.06, 0.03]); // manta
  if (id === 'andinista') { caja(cuerpo, 0, 0.9, -0.24, 0.36, 0.55, 0.22, [0.03, 0.14, 0.12]); caja(cuerpo, 0.42, 0, 0.05, 0.03, 1.1, 0.03, DARK); }
  if (id === 'mote') {
    caja(cuerpo, 0, 0.55, 0.128, 0.36, 0.7, 0.012, CAL); // delantal
    const x = 0.85; // carrito con toldo y dos frascos
    caja(cosas, x, 0.3, 0, 0.8, 0.6, 0.55, CAL); caja(cosas, x, 0.9, 0, 0.88, 0.05, 0.62, WOOD);
    for (const s of [-1, 1]) { caja(cosas, x + s * 0.3, 0, 0, 0.07, 0.3, 0.5, DARK); caja(cosas, x + s * 0.4, 0.95, -0.27, 0.04, 1.15, 0.04, WOOD); caja(cosas, x + s * 0.18, 0.95, 0.04, 0.24, 0.34, 0.24, [0.55, 0.22, 0.02]); }
    for (let i = 0; i < 6; i++) caja(cosas, x - 0.425 + i * 0.17, 2.1, -0.05, 0.17, 0.05, 0.75, i % 2 ? CAL : RED);
  }
  if (id === 'lustrabotas') { // cajón de lustrar y piso
    caja(cosas, 0.55, 0, 0.3, 0.42, 0.28, 0.3, WOOD); caja(cosas, 0.55, 0.28, 0.3, 0.12, 0.08, 0.2, DARK);
    caja(cosas, -0.62, 0.36, 0.05, 0.36, 0.06, 0.36, WOOD); for (const s of [-1, 1]) caja(cosas, -0.62 + s * 0.14, 0, 0.05, 0.05, 0.36, 0.3, WOOD);
  }
  const g = new THREE.Group(), persona = new THREE.Group(), head = malla(cabeza, mat);
  head.position.y = 1.46; persona.add(malla(cuerpo, mat), head); g.add(persona);
  if (cosas.p.length) g.add(malla(cosas, mat));
  return { g, persona, head };
}

export class Npcs {
  constructor({ hf, env, shadowTex, manifest, urban, audio }) {
    Object.assign(this, { hf, urban, audio }); this.group = new THREE.Group(); this.list = []; this.voz = null; this.fwd = new THREE.Vector3();
    const u = { ...env, uShadow: { value: shadowTex }, uCoreSize: { value: new THREE.Vector2(manifest.core.sizeX, manifest.core.sizeZ) } };
    this.mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: SOLID_FRAG, side: THREE.DoubleSide });
    this.sub = document.createElement('div'); this.sub.id = 'subtitulo'; this.sub.hidden = true; this.proximo = 0; this.sub.setAttribute('aria-live', 'polite');
    this.sub.style.cssText = 'position:fixed;left:50%;top:12%;transform:translateX(-50%);box-sizing:border-box;width:max-content;max-width:min(36rem,90vw);padding:.55em .9em;border-radius:.5em;background:rgba(10,12,16,.78);color:#fff;font:500 1.05rem/1.35 system-ui,sans-serif;text-align:center;pointer-events:none;z-index:4';
    document.body.appendChild(this.sub);
    this.manifest = manifest; this.pedido = false;
  }
  indice() {
    const m = this.manifest; this.pedido = true;
    fetch(new URL('../data/voces/voces.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((d) => {
      this.list = d.npcs.map((n) => ({ ...n, x: (n.lon - m.core.west) * m.mPerDegLon, z: (m.core.north - n.lat) * m.mPerDegLat, i: 0, espera: 0, buf: null }));
    }).catch((e) => console.warn('[voces] sin personajes:', e));
  }
  piso(x, z) { return this.urban && this.urban.dentro(x, z) ? this.urban.suelo(x, z) : this.hf.height(x, z, true); }
  // Cada audio se pide una vez; si falla no se guarda el fallo y se vuelve a pedir pasados REINTENTO segundos.
  carga(n) {
    const c = this.audio.ctx;
    if (!c) return;
    n.buf ??= []; n.tras ??= [];
    const t = performance.now() / 1000;
    n.frases.forEach((f, i) => {
      if (n.buf[i] || t < n.tras[i]) return;
      n.buf[i] = fetch(new URL('../data/voces/' + f.audio, import.meta.url)).then((r) => { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then((b) => c.decodeAudioData(b))
        .catch((e) => { console.warn('[voces] no se pudo cargar', f.audio, e); n.buf[i] = null; n.tras[i] = performance.now() / 1000 + REINTENTO; return null; });
    });
  }
  // Se queda donde está mientras no estorbe; si no, va al hueco más cercano al 12 % del alto. Si no hay ninguno, se
  // oculta y vuelve apenas se libere: la ficha o el aviso mandan.
  acomoda(t) {
    const s = this.sub.style, W = innerWidth, H = innerHeight;
    this.proximo = 0;
    if (document.body.classList.contains('photo')) { s.visibility = 'hidden'; return; }
    const tapas = [...document.querySelectorAll(ESTORBAN)].map((e) => e.getBoundingClientRect()).filter((r) => r.width && r.height);
    const libre = (a) => tapas.every((r) => a.right <= r.left || a.left >= r.right || a.bottom + 4 <= r.top || a.top >= r.bottom + 4);
    const dentro = (a) => a.left >= 0 && a.right <= W && a.top >= 0 && a.bottom <= H;
    if (s.visibility !== 'hidden') { const a = this.sub.getBoundingClientRect(); if (dentro(a) && libre(a)) { this.proximo = t + 0.1; return; } } // diez veces por segundo basta: en cada cuadro medía toda la página
    // La letra sigue a la elegida en Ajustes; si así no cabe en ningún hueco, vuelve a la normal antes que esconderse.
    const letra = +document.documentElement.style.getPropertyValue('--letra') || 1;
    for (const [ancho, k] of (letra > 1 ? [letra, 1] : [1]).flatMap((k) => ANCHOS.map((a) => [a, k]))) {
      s.maxWidth = ancho; s.fontSize = 1.05 * k + 'rem';
      const { width: w, height: h } = this.sub.getBoundingClientRect(), base = H * 0.12;
      for (const x of [(W - w) / 2, 8, W - w - 8]) { // al centro; si no cabe, a un costado
        const y = [base, ...tapas.flatMap((r) => [r.bottom + 8, r.top - h - 8])]
          .filter((y) => y >= 8 && y + h <= H - 8 && libre({ left: x, right: x + w, top: y, bottom: y + h }))
          .sort((a, b) => Math.abs(a - base) - Math.abs(b - base))[0];
        if (y !== undefined) { s.left = x + w / 2 + 'px'; s.top = y + 'px'; s.visibility = 'visible'; return; }
      }
    }
    s.visibility = 'hidden'; this.proximo = t + 0.3;
  }
  async habla(n, t) {
    const f = n.i % n.frases.length; n.i++;
    const v = (this.voz = { n, src: null, pan: null, fin: t + 6 });
    this.sub.textContent = `${n.nombre}: ${n.frases[f].texto}`; this.sub.hidden = false;
    this.sub.style.visibility = 'hidden'; this.acomoda(t); // cada frase vuelve a buscar su lugar
    this.carga(n);
    const buf = n.buf && (await n.buf[f]);
    if (this.voz !== v || !buf || !this.audio.ready) return;
    const c = this.audio.ctx, src = c.createBufferSource(), pan = c.createPanner();
    pan.panningModel = 'equalpower'; pan.distanceModel = 'inverse'; pan.refDistance = 3; pan.rolloffFactor = 1;
    src.buffer = buf; src.connect(pan).connect(this.audio.sfxVol); // pasa por el volumen de efectos y por "Silenciar todo"
    src.onended = () => pan.disconnect(); src.start();
    v.src = src; v.pan = pan; v.fin = performance.now() / 1000 + buf.duration + 0.7;
    this.audio.voz(buf.duration + 0.3);                              // la música baja mientras habla
  }
  calla() { if (this.voz?.src) { this.voz.src.stop(); this.audio.voz(0); } this.voz = null; this.sub.hidden = true; }
  update(player, camera) {
    const t = performance.now() / 1000;
    if (!this.pedido) this.indice();
    let cerca = null, dc = OIR;
    for (const n of this.list) {
      const d = Math.hypot(n.x - player.x, n.z - player.z);
      const alto = n.fig ? Math.abs(player.y - n.y) : 0, d3 = Math.hypot(d, alto); // volando por encima no se oye
      if (!n.fig) {
        if (d > ARMAR) continue;
        n.fig = figura(n.id, this.mat); n.y = this.piso(n.x, n.z); n.fig.g.position.set(n.x, n.y, n.z); n.fig.g.rotation.y = ((n.rumbo || 0) * Math.PI) / 180; this.group.add(n.fig.g);
      }
      n.fig.g.visible = d < ARMAR;
      if (d < PRECARGA) this.carga(n);
      if (d < SOLTAR) n.fig.persona.rotation.y = Math.atan2(player.x - n.x, player.z - n.z) - n.fig.g.rotation.y; // mira a quien se acerca
      n.fig.head.rotation.x = this.voz?.n === n ? Math.sin(t * 9) * 0.07 : 0;
      if (d3 > SOLTAR) n.espera = 0; // al volver saluda de inmediato
      if (d < dc && Math.abs(player.y - n.y) < 4) { cerca = n; dc = d; }
    }
    const v = this.voz;
    if (v) {
      if (Math.hypot(v.n.x - player.x, v.n.y - player.y, v.n.z - player.z) > SOLTAR) this.calla();
      else if (t > v.fin) { v.n.espera = t + 5; this.voz = null; this.sub.hidden = true; }
    } else if (cerca && t > cerca.espera) this.habla(cerca, t);
    if (this.voz && t >= this.proximo) this.acomoda(t);
    if (this.voz?.pan) {
      const c = this.audio.ctx, L = c.listener, n = this.voz.n;
      camera.getWorldDirection(this.fwd);
      const fx = this.fwd.x, fz = this.fwd.z, l = Math.hypot(fx, fz) || 1;
      // Oyente fijo en el origen y fuente en coordenadas relativas: las del mundo son demasiado grandes para precisión simple.
      if (L.forwardX) { L.forwardX.value = fx / l; L.forwardY.value = 0; L.forwardZ.value = fz / l; } else L.setOrientation(fx / l, 0, fz / l, 0, 1, 0);
      const p = this.voz.pan, rx = n.x - player.x, ry = n.y + 1.5 - player.y, rz = n.z - player.z;
      if (p.positionX) { p.positionX.value = rx; p.positionY.value = ry; p.positionZ.value = rz; } else p.setPosition(rx, ry, rz);
    }
  }
}
