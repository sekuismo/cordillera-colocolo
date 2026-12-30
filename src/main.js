import * as THREE from 'three';
import { Agua } from './agua.js';
import { cargarEspecies } from './arboles.js';
import { Pantalla } from './pantalla.js';
import { quietos } from './quietos.js';
import { cargarMateriales } from './materiales.js';
import { pickQuality, pickAntialias, loadAll, demTexture, normalTexture, albedoTexture, landTexture, pastoVillas, pedidosWorker } from './data.js';
import { activaCache } from './cache.js';
import { detalleLejano } from './detalle.js';
import { Heightfield, makeNoise, noiseTexture, Layer } from './heightfield.js';
import { cargaPoniente } from './poniente.js';
import { Environment, FAR } from './env.js';
import { cargarCerros, Cerros } from './cerros.js';
import { cargarVerde, ArbolesLejos } from './cerros_verde.js';
import { Overlay } from './overlay.js';
import { Terrain } from './terrain.js';
import { Cat } from './cat.js';
import { Condor } from './condor.js';
import { ANIMALS } from './animals.js';
import { GameAudio } from './audio.js';
import { COMMON_VERT } from './shaders.js';
import { Player } from './player.js';
import { Pausa } from './pausa.js';
import { Input } from './input.js';
import { Labels } from './labels.js';
import { UI } from './ui.js';
import { menu } from './menu.js';
import { Props, RiverIndex } from './props.js';
import { Shadows } from './shadows.js';
import { City, HITOS } from './city.js';
import { pistaSki } from './pistas_ski.js';
import { Caida } from './caida.js';
import { SpeedFX } from './speedfx.js';
import { StreetIndex } from './streets.js';
import { Infra } from './infra.js';
import { Defensas } from './defensas.js';
import { ObjetosCalle } from './objetos_calle.js';
import { Descuido } from './descuido.js';
import { CasasVivas } from './casas_vivas.js';
import { FaunaCalle } from './fauna_calle.js';
import { Servicentros } from './servicentros.js';
import { Canchas } from './canchas.js';
import { Monumentos } from './monumentos.js';
import { Estacionamientos } from './estacionamientos.js';
import { Ferias } from './ferias.js';
import { casasFuera } from './casas_fuera.js';
import { Rieles } from './rieles.js';
import { Aeropuerto } from './aeropuerto.js';
import { Equipamiento } from './equipamiento.js';
import { Campo } from './campo.js';
import { Plazas } from './plazas.js';
import { AlturaViva } from './altura_viva.js';
import { Hitos, cargaIndice } from './hitos.js';
import { Rio } from './rio.js';
import { Paisaje, sinCasas } from './paisaje.js';
import { Carve, makeBase, CLASSES as CARVE_CLASSES } from './carve.js';
import { Zones } from './zones.js';
import { corregir } from './correccion.js';
import { Corre } from './corre.js';
import { Sat } from './sat.js';
import { StreetNames } from './streetnames.js';
import { Letreros } from './letreros.js';
import { Carteles } from './carteles.js';
import { Autopistas } from './autopistas.js';
import { Progress } from './progreso.js';
import { Recorrido } from './recorrido.js';
import { corregirCumbres } from './cumbres.js';
import { Senderos } from './senderos.js';
import { Mirador } from './mirador.js';
import { Signs } from './signs.js';
import { Comercios } from './comercios.js';
import { Roadside } from './roadside.js';
import { Veredas } from './veredas.js';
import { Accesos } from './accesos.js';
import { Sombras } from './sombras.js';
import { PlazaSanJose } from './plaza_san_jose.js';
import { PlazaCultura } from './plaza_cultura.js';
import { PlazaPuentePiso } from './plaza_puente_piso.js';
import { PuebloHitos } from './hitos_pueblo.js';
import { PlazaArmas } from './plaza_armas.js';
import { PlazasNunoa } from './plaza_nunoa_norte.js';
import { Cuadras } from './cuadra.js';
import { CUADRAS } from './cuadras_datos.js';
import { Refugios, REFUGIOS } from './refugios.js';
import { Relevados, EDIFICIOS } from './pueblos.js';
import { UrbanSet, DROP } from './urban.js';
import { Conjuntos } from './conjuntos.js';
import { indiceRecortes, aplicarRecortes, origenesRecortes } from './recortes.js';
import { indiceParticiones, origenesParticiones, aplicarParticiones } from './particiones.js';
import { Epoca } from './epoca.js';
import { FrentesLocal } from './frentes_local.js';
import { Vida } from './vida.js';
import { Npcs } from './npcs.js';
import { ESRI_KEY } from './config.js';
import { cargarBorde } from './borde.js';
import { sinFalsas } from './no_construccion.js';
import { Loteo } from './loteo.js';
import { turno } from './turno.js';
import { pideDato } from './desempaca.js';
import { alBoton, yaHayBoton } from './boton.js';
import { CalleViva } from './calle_viva.js';

const $ = (s) => document.querySelector(s);

// Versión del código que está corriendo. version.json se pide sin caché: si no coincide, el navegador tiene archivos
// viejos guardados y se avisa. Hay que cambiar los dos juntos en cada deploy.
const VERSION = '2026-12-30s';
$('#ver').textContent = 'versión ' + VERSION;
fetch(new URL('../version.json', import.meta.url), { cache: 'no-store' }).then((r) => r.json()).then(({ version }) => {
  if (version !== VERSION) { $('#ver').textContent = `Estás viendo una versión guardada (${VERSION}); la publicada es ${version}. Recarga con Ctrl+Shift+R.`; $('#ver').classList.add('old'); }
}).catch(() => {});
const START = { lat: -33.4546, lon: -70.5176, yaw: 1.75 }; // Parque Mahuida, al pie de la Sierra de Ramón, mirando al oriente

function fail(e) {
  console.error(e);
  menu.falla('No se pudo iniciar: ' + (e && e.message ? e.message : e));
}

async function boot() {
  quietos(); new Pantalla();
  const canvas = $('#c');
  let renderer;
  const antialias = pickAntialias();
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference: 'high-performance' }); }
  catch { throw new Error('tu navegador o dispositivo no soporta WebGL2.'); }
  renderer.capabilities.maxTextures = renderer.getContext().getParameter(35661); // el tope de 16 es por etapa y three.js lo aplica a la suma: el terreno usa 14 al pintar y 3 en los vértices (35661: tope de la suma)
  // AgX en vez de ACES: ACES tiñe de morado el cielo y satura los cerros hacia el naranjo. Encima va un "look"
  // propio (algo de saturación y contraste, en espacio de pantalla) porque AgX solo deja el paisaje lavado.
  THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', `
vec3 CustomToneMapping(vec3 color) {
  vec3 c = AgXToneMapping(color);
  c = mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, 1.2);
  c = sqrt(max(c, 0.0));
  c = mix(c, c * c * (3.0 - 2.0 * c), 0.55);
  return clamp(c * c, 0.0, 1.0);
}`);
  // Pedir el informe de errores obliga a esperar a que termine de compilar cada sombreador (más de 100 ms): queda solo para desarrollar.
  renderer.debug.checkShaderErrors = /^(localhost|127\.)/.test(location.hostname) && !new URLSearchParams(location.search).has('sinrevisar');
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 0.85;
  const quality = pickQuality(renderer.capabilities.maxTextureSize); quality.antialias = antialias; turno.liviano(quality.tier !== 'hi');

  const veredasP = fetch(new URL('../data/veredas/indice.json', import.meta.url)).then((r) => (r.ok ? r.json() : null)).catch(() => null); // se pide al tiro: está en las precargas de index.html y, pedido tarde, Chrome avisa que no se usó
  const manifest = await (await fetch(new URL('../data/manifest.json', import.meta.url))).json();
  const extra = Promise.all([cargarEspecies(manifest), cargarMateriales(), cargarVerde(quality.props < 1), cargarCerros(), cargarBorde()]);
  const recortesP = fetch(new URL('../data/recortes.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).catch((e) => { console.warn('recortes', e); return []; }); // sin el archivo, las cajas quedan como vienen
  const data = await loadAll(manifest, quality, (p) => menu.avance(p * 0.7));
  const recortes = indiceRecortes(await recortesP);
  const particiones = indiceParticiones(await fetch(new URL('../data/particiones.json', import.meta.url)).then((r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.json(); }).catch((e) => { console.warn('particiones', e); return []; }));
  const [especies, materiales, verde, obras, borde] = await extra; // qué especie es cada árbol y de qué son las casas, donde hay dato
  await new Promise((r) => setTimeout(r, 40)); // deja pintar el estado antes del trabajo pesado (sin rAF: no corre con la pestaña oculta)

  if (borde) borde.suelo(data.land, manifest.core); // antes de subir la cobertura de suelo a la GPU
  const noise = makeNoise();
  const hf = new Heightfield(manifest, data.core, data.ctx, noise);
  const urbanFlat = data.urban ? data.urban.map(({ rect: [x0, z0, x1, z1] }) => ({ x0, z0, x1, z1, drop: DROP })) : null;
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = {
    coreDem: demTexture(data.core), ctxDem: demTexture(data.ctx),
    coreNrm: normalTexture(data.core), ctxNrm: normalTexture(data.ctx),
    coreAlb: albedoTexture(data.coreImg, aniso), ctxAlb: albedoTexture(data.ctxImg, aniso),
    noise: noiseTexture(noise), land: landTexture(data.land),
  };
  // Tallado de caminos y cauces: la CPU lo evalúa directo; la GPU lee una ventana alrededor de la cámara que arma un worker.
  const cN = quality.tier === 'hi' ? 1024 : 512, cS = quality.tier === 'hi' ? 1 : 2, cSnap = 256;
  tex.carve = new THREE.DataTexture(new Uint16Array(cN * cN * 4), cN, cN, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.carve.minFilter = tex.carve.magFilter = THREE.LinearFilter; tex.carve.generateMipmaps = false; tex.carve.needsUpdate = true;
  const qc = new URLSearchParams(location.search).get('cuadra'), explanadas = qc === '0' ? null : CUADRAS.flatMap((c) => { if (!c.libre) return c; if (!c.explanada) return []; const [a, b, p, q] = c.explanada; return { o: [c.o[0] + c.u[0] * a, c.o[1] + c.u[1] * a], u: c.u, largo: b - a, calzada: p, fachada: p + 1.4, hasta: q }; }); // cuadras de Blender: ?cuadra=0 las apaga; ?cuadra=tel usa la versión de teléfono
  const carveWorker = new Worker(new URL('./carve-worker.js', import.meta.url), { type: 'module' });
  const strip = (d) => ({ q: d.q, w: d.w, h: d.h, step: d.step });
  const carveLines = {}; for (const k of CARVE_CLASSES) if (data.lines[k]) carveLines[k] = data.lines[k];
  carveWorker.postMessage({ type: 'init', lines: carveLines, bridges: data.infra && data.infra.bridges, manifest: { core: manifest.core, ctx: manifest.ctx }, core: strip(data.core), ctx: strip(data.ctx), flat: urbanFlat, explanadas, relieves: obras && obras.relieves });
  const carveReady = new Promise((resolve) => { carveWorker.onmessage = ({ data: r }) => resolve(r); });
  const carveState = { busy: false, want: '', have: '', planos: 0, seq: 0, ms: 0, build: 0 };
  const shadows = new Shadows(hf.core); tex.shadow = shadows.tex;
  const env = new Environment(tex.noise, quality.props);
  let shadowDirty = false, shadowAt = 0;
  env.onSunChange = () => { shadowDirty = true; };
  shadows.start(env.uniforms.uSunDir.value);
  // Santiago a nivel de calle (por ahora, el centro): manda sobre el terreno, las casas y las torres dentro de sus rectángulos.
  const reemplaza = new URLSearchParams(location.search).get('conjuntos') === '0' ? [] : await fetch(new URL('../data/conjuntos/indice.json', import.meta.url)).then((r) => r.json()).then((l) => l.flatMap((m) => m.urbano || [])).catch(() => []);
  const urban = data.urban ? new UrbanSet({ data: data.urban.map((d) => ({ ...d, reemplaza })), hf, manifest, env: env.uniforms, noise: tex.noise, coreAlb: tex.coreAlb }) : null;
  hf.urban = urban;
  const overlay = new Overlay(quality);
  overlay.setLines(data.lines, data.land, manifest.core);
  alBoton.then(() => pideDato('cruces.bin')).then((d) => d && overlay.setPasos(d)).catch((e) => console.warn('[cruces]', e)); // pasos de cebra y cruces con semáforo; opcional
  const zones = manifest.zones ? new Zones(manifest, quality) : null;
  if (zones) renderer.initTexture(zones.tex);
  const poniente = zones && await cargaPoniente(); // lo que queda al oeste de x = 0: antes de jugar, solo su índice
  const terrain = new Terrain({ manifest, hf, tex, env: env.uniforms, quality, overlay, zones, poniente });
  // Los tres animales comparten jugador y cámara. El modelo de cada uno se arma recién cuando se elige.
  const models = {};
  const makeModel = (id) => (id === 'condor' ? new Condor(env.uniforms, { scale: ANIMALS.condor.scale }) : new Cat(env.uniforms, { puma: id === 'puma', scale: ANIMALS[id].scale }));
  let cat = null; // el modelo del animal en juego
  const props = new Props({ hf, manifest, env: env.uniforms, coreAlb: tex.coreAlb, land: data.land, streets: new StreetIndex(overlay), amount: quality.props, labels: data.labels, shadowTex: shadows.tex, formas: especies.formas, reglas: especies.reglas, materiales });
  props.origenesEpoca = origenesParticiones(particiones, origenesRecortes(recortes));
  const cuadra = qc === '0' ? null : new Cuadras({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest, aniso, liviana: qc === 'tel' || quality.tier !== 'hi' });
  const conjuntos = new URLSearchParams(location.search).get('conjuntos') === '0' ? null : await Conjuntos.carga({ hf, env: env.uniforms, manifest }); // villas por tipología (data/conjuntos); ?conjuntos=0 las apaga
  if (cuadra) { props.plantado = (x, z) => cuadra.plantado(x, z); props.deFoto = (x, z) => cuadra.deFoto(x, z) || plazaNunoa.despejado(x, z);
    const cls = props._cls; props._cls = (x, z) => cuadra.explanada(x, z) ? 8 : cls.call(props, x, z); }
  const armas = new PlazaArmas({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest, liviana: quality.tier !== 'hi' });
  { const cls = props._cls; props._cls = (x, z) => (armas.dentro(x, z) ? 8 : cls.call(props, x, z)); } // clase 8: ahí no se siembra pasto alto, matas ni piedras
  const plazaNunoa = new PlazasNunoa({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest, liviana: quality.tier !== 'hi' });
  { const cls = props._cls; props._cls = (x, z) => (plazaNunoa.dentro(x, z) ? 8 : cls.call(props, x, z)); }
  if (zones && zones.hasBin.size) {
    props.useZones(); props.zoneSize = zones.size;
    // Los mismos árboles, de lejos: siguen donde props.js los apaga (cerros_verde.js).
    const lejos = (props.lejos = new ArbolesLejos({ hf, env: env.uniforms, manifest, shadowTex: shadows.tex, props }));
    props.group.add(lejos.group);
    // Un filtro por tarea: todos seguidos pasaban de un cuadro.
    const pasos = [(key, d) => especies.marcar(urban ? urban.filtraZona(d) : d), (key, d) => (verde ? verde.sumar(key, d) : d), (key, d) => (obras ? obras.filtraZona(d) : d), (key, d) => (cuadra ? cuadra.filtra(d, especies.formas) : d), (key, d) => armas.filtra(d, especies.formas), (key, d) => plazaNunoa.filtra(d, especies.formas), (key, d) => { props.addZone(key, d); lejos.sumar(key, d); }];
    const sigue = (key, d, i) => {
      const va = (q) => { if (i + 1 < pasos.length) { if (q === d) sigue(key, q, i + 1); else zones.luego(key, () => sigue(key, q, i + 1)); } };
      const q = pasos[i](key, d); if (q?.next) zones.porPartes(key, q, va); else va(q); // los largos vienen como generador
    };
    zones.onBin = (key, d) => sigue(key, d, 0);
    zones.onDrop = (key, d) => { props.dropZone(key, d); lejos.soltar(key); };
    { const poner = zones.onBin; zones.onBin = (key, d) => { const viva = zones.bins.get(key); verde.listo.then(() => { if (zones.bins.get(key) === viva) poner(key, d); }); }; }
  }
  if (data.lines.river) props.river = new RiverIndex(data.lines.river);
  if (data.lines.canal) props.canal = new RiverIndex(data.lines.canal);
  props.urban = urban;
  // bencineras, techos abiertos y copas de agua (data/servicentros/); ?servicentros=0 los apaga
  const servicentros = new URLSearchParams(location.search).get('servicentros') !== '0' ? new Servicentros({ hf, manifest, env: env.uniforms, shadowTex: shadows.tex, calles: props.streets, liviano: quality.tier !== 'hi' }) : null;
  if (servicentros && zones) servicentros.engancha(zones, props);
  if (zones && new URLSearchParams(location.search).get('canchas') !== '0') casasFuera(zones, props); // casas que eran la losa de una cancha
  // el tren (data/rieles/): vías, cierros, cruces, andenes y trenes; ?rieles=0 lo apaga. Saca de las zonas lo que quede encima.
  const rieles = new URLSearchParams(location.search).get('rieles') !== '0' ? new Rieles({ hf, manifest, env, shadowTex: shadows.tex, calles: props.streets, liviano: quality.tier !== 'hi' }) : null;
  if (rieles && zones) rieles.engancha(zones, props);
  // el aeropuerto, los aeródromos y los helipuertos (data/aeropuerto/); ?aeropuerto=0 los apaga
  const aeropuerto = new URLSearchParams(location.search).get('aeropuerto') !== '0' ? new Aeropuerto({ hf, manifest, env, shadowTex: shadows.tex, liviano: quality.tier !== 'hi' }) : null;
  if (aeropuerto && zones) aeropuerto.engancha(zones, props);
  const obras2 = [rieles, aeropuerto].filter(Boolean);
  // cementerios, antenas, subestaciones, plantas solares, invernaderos, silos, estanques, chimeneas, obras y canales (data/campo/); ?campo=0 los apaga
  const campo = new URLSearchParams(location.search).get('campo') !== '0' ? new Campo({ hf, manifest, env: env.uniforms, shadowTex: shadows.tex, calles: props.streets, liviano: quality.tier !== 'hi' }) : null;
  if (campo && zones) campo.engancha(zones, props);
  props.relevados = new Relevados(manifest, [...EDIFICIOS, ...REFUGIOS.filter((r) => r.hito)]);
  // Carteles: los de OpenStreetMap más los de los edificios relevados a mano.
  const signs = new Signs({ env: env.uniforms, hf, props });
  signs.extra = EDIFICIOS.filter((e) => e.cartel).map((e) => ({ n: e.cartel, k: e.tipo ?? 0, x: (e.lon - manifest.core.west) * manifest.mPerDegLon, z: (manifest.core.north - e.lat) * manifest.mPerDegLat }));
  // Locales confirmados del recorrido, en las fachadas.
  const comercios = new Comercios({ env: env.uniforms, hf, props, urban, manifest, skyline: data.skyline, signs });
  await corregir(zones, data.skyline); // pisos por zona, data/correccion
  if (conjuntos && zones) conjuntos.enganchar(zones); // la villa se baja en preBin, antes de las casas genéricas
  if (zones && new URLSearchParams(location.search).get('corre') !== '0') props.corre = new Corre(zones); // casas corridas respecto de las calles (data/corre); ?corre=0 lo apaga
  const skyTodo = data.skyline; if (conjuntos) data.skyline = conjuntos.sinTorres(skyTodo); // city.js no dibuja lo que ya trae el conjunto
  // edificios emblemáticos con su forma (data/hitos/); ?hitos=0 los apaga. Antes de jugar solo se pide el índice.
  const idxHitos = new URLSearchParams(location.search).get('hitos') === '0' ? null : await cargaIndice();
  const emblemas = idxHitos ? new Hitos({ indice: idxHitos, hf, manifest, env: env.uniforms, shadowTex: shadows.tex, liviano: quality.tier !== 'hi' }) : null;
  const torres = cuadra ? cuadra.sinTorres(data.skyline) : data.skyline;
  const city = new City({ hf, manifest, env: env.uniforms, skyline: emblemas ? emblemas.sinTorres(torres) : torres, urban, sinEstadio: !!emblemas });
  data.skyline = skyTodo; if (conjuntos) conjuntos.suma(city); // los demás siguen viendo las huellas; el choque va con el de las torres
  props.pistaSki = pistaSki(data.lines.ski);
  // El teleférico del San Cristóbal lo dibuja paisaje.js: aquí se vacía (sin correr los índices) para que no salga dos veces.
  const propio = (l) => { const t = data.paisaje && data.paisaje.teleferico && data.paisaje.teleferico.linea; return !!t && [0, 1, l.length - 2, l.length - 1].every((k, i) => Math.abs(l[k] - t[i < 2 ? i : t.length - 4 + i]) < 100); };
  const infra = data.infra ? new Infra({ hf, manifest, env: env.uniforms, data: { ...data.infra, lifts: data.infra.lifts.map((l) => (propio(l) ? [] : l)) }, shadowTex: shadows.tex, cauces: data.lines.canal, agua: [data.lines.river, data.lines.canal], calles: props.streets, noise: tex.noise }) : null;
  if (infra && infra.elevados) props.cortado = (ti, x, z, giro, medida, v) => { // lo que un paso sobre nivel atraviesa no se dibuja ni choca
    if (ti === 5) { // casa: el mismo rectángulo con que choca (props.collide)
      const k = 1 + Math.floor(v) * 0.05, q = -medida, hx = medida < 0 ? Math.floor(q / 1000) * 0.05 : 3.5 * medida * k, hz = medida < 0 ? (q - Math.floor(q / 1000) * 1000) * 0.05 : 2.7 * medida * k;
      return infra.cortaRect(x, z, giro, hx - 0.3, hz - 0.3, 2.7 * Math.max(1, Math.floor(v)) + 0.6);
    }
    if (ti === 8) return infra.cortaRect(x, z, giro, medida / 2, 0.1, 1.9); // paño de cierro
    if (ti === 3 || ti === 6 || ti === 9) return infra.corta(x, z, Math.min(1.5, 0.3 * medida), 2.6 * medida); // árbol y su copa
    return infra.corta(x, z, 0.3, 1.2);
  };
  const paisaje = infra && data.paisaje ? new Paisaje({ hf, data: data.paisaje, infra }) : null;
  if (paisaje && infra.elevados) infra.elevados.evita(paisaje.pilasPlanta());
  const estaciones = [...((infra && infra.estaciones) || []), ...(paisaje ? paisaje.estaciones : [])];
  estaciones.push(...city.huellas); // los hitos de la ciudad tampoco comparten lugar con casas
  if (zones && estaciones.length) { const poner = zones.onBin; zones.onBin = (key, d) => { const q = sinCasas(d, estaciones); zones.luego(key, () => poner(key, q)); }; }
  if (zones && conjuntos) { const poner = zones.onBin; zones.onBin = (key, d) => zones.porPartes(key, conjuntos.filtra(d), (q) => zones.luego(key, () => poner(key, q))); } // sin casas genéricas en las huellas del conjunto
  if (zones && emblemas) { const poner = zones.onBin; zones.onBin = (key, d) => { const q = emblemas.sinCasas(d); zones.luego(key, () => poner(key, q)); }; } // ni casas donde va un emblemático
  const frentes = zones && new URLSearchParams(location.search).get('locales') !== '0' ? FrentesLocal.carga(manifest.zones.size) : null; // casas con local a la calle (src/frentes_local.js); ?locales=0 las deja como casas
  if (frentes) { const poner = zones.onBin; zones.onBin = (key, d) => { const viva = zones.bins.get(key); frentes.then((f) => { props.frentes = f; if (zones.bins.get(key) === viva) poner(key, d); }); }; }
  const epoca = zones && new URLSearchParams(location.search).get('epoca') !== '0' ? Epoca.carga(manifest) : null; // época y material de cada casa (SII, src/epoca.js); ?epoca=0 lo apaga
  if (epoca) { const poner = zones.onBin; zones.onBin = (key, d) => { const viva = zones.bins.get(key); epoca.then((e) => { props.epoca = e; return e && e.zona(key); }).then(() => { if (zones.bins.get(key) === viva) poner(key, d); }); }; } // se compara la zona que llegó, no d: un filtro anterior puede devolver un objeto nuevo
  const loteo = zones && new URLSearchParams(location.search).get('loteo') !== '0' ? Loteo.carga() : null; // manzanas fundidas, separadas por sitio (src/loteo.js); ?loteo=0 las deja como venían
  if (loteo) { const poner = zones.onBin, suelta = zones.onDrop; zones.onBin = (key, d) => { const viva = zones.bins.get(key); loteo.then((l) => l && l.trae(key).then((b) => { l.aplica(d, b); if (frentes && d.localesLote) frentes.then((f) => f?.lotes.set(key, d.localesLote)); return epoca && epoca.then((e) => { if (e && d.clasesLote) e.lotes.set(key, d.clasesLote); }); })).then(() => { if (zones.bins.get(key) === viva) poner(key, d); }); }; zones.onDrop = (key, d) => { loteo.then((l) => l?.suelta(key)); suelta?.(key, d); }; }
  if (zones) { const poner = zones.onBin; zones.onBin = (key, d) => { const q = aplicarParticiones(key, aplicarRecortes(key, sinFalsas(d), recortes), particiones); zones.luego(key, () => poner(key, q)); }; } // antes de los demás filtros; preBin ya corrigió los pisos
  if (poniente) poniente.engancha({ hf, Layer, overlay, props, zones, terrain, manifest }); // después de los demás preBin
  const scene = new THREE.Scene();
  const speedfx = new SpeedFX(env.uniforms, $('#rush'), quality.props, env.pu.uPx);
  for (const m of terrain.meshes) m.renderOrder = 60; // al final: es lo más caro por píxel y así no se calcula lo que tapan casas, muros y veredas
  scene.add(terrain.group, props.group, city.mesh, env.sky, env.precip, speedfx.group);
  const qs = new URLSearchParams(location.search).get('sombras'); // sombras de casas, árboles y muros (sombras.js); ?sombras=0 las apaga y ?sombras=1 las prende en calidad liviana, donde falta medirlas en un teléfono de verdad
  const sombras = (qs ? qs !== '0' : quality.tier === 'hi') && Sombras.puede(renderer) ? new Sombras({ env: env.uniforms, props, city, conjuntos, n: quality.tier === 'hi' ? 1024 : 512, lado: quality.tier === 'hi' ? 512 : 320 }) : null;
  if (conjuntos) pastoVillas(tex.land, manifest, conjuntos.indice.filter((m) => m.pasto));
  if (conjuntos) { scene.add(conjuntos.group); signs.muro = (x, z) => conjuntos.muro(x, z); }
  signs.solidos = () => city.solidos; // torres y villas: para saber si un letrero se ve desde la calle
  if (infra) scene.add(infra.group);
  // guardavías y barreras de hormigón de autopistas y enlaces; ?defensas=0 las apaga
  const defensas = new URLSearchParams(location.search).get('defensas') !== '0' ? new Defensas({ hf, manifest, env: env.uniforms, shadowTex: shadows.tex, deck: infra && ((x, z) => infra.deckAt(x, z)), liviano: quality.tier !== 'hi' }) : null;
  if (defensas) scene.add(defensas.group);
  // semáforos, grifos y vallas publicitarias (data/objetos_calle/); ?objetos=0 los apaga
  const objetos = new URLSearchParams(location.search).get('objetos') !== '0' ? new ObjetosCalle({ hf, manifest, env: env.uniforms, shadowTex: shadows.tex, liviano: quality.tier !== 'hi' }) : null;
  if (objetos) scene.add(objetos.group);
  // antenas, platos, chimeneas, cobertizos y planchas de las casas (casas_vivas.js); ?casas_vivas=0 los apaga
  const vivas = new URLSearchParams(location.search).get('casas_vivas') !== '0' ? new CasasVivas({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest, props, liviano: quality.tier !== 'hi' }) : null;
  if (vivas) scene.add(vivas.group);
  // pórticos de TAG, letreros de destino y pantallas acústicas (data/autopistas.bin); ?autopistas=0 los apaga
  const autopistas = new URLSearchParams(location.search).get('autopistas') !== '0' ? new Autopistas({ hf, manifest, env: env.uniforms, shadowTex: shadows.tex, deck: infra && ((x, z) => infra.deckAt(x, z)), renderer, liviano: quality.tier !== 'hi' }) : null;
  if (autopistas) scene.add(autopistas.group);
  const fauna = objetos ? new FaunaCalle({ manifest, env: env.uniforms, shadowTex: shadows.tex, objetos }) : null; // perros y palomas
  if (fauna) scene.add(fauna.group);
  if (servicentros) scene.add(servicentros.group);
  // canchas, juegos infantiles, máquinas de ejercicio y piscinas (data/canchas/); ?canchas=0 las apaga. Antes de jugar solo se pide su
  // índice. Los árboles y matas que caen dentro se dejan de dibujar, como en paso.js: los datos de la zona no cambian.
  const canchas = new URLSearchParams(location.search).get('canchas') !== '0' ? new Canchas({ hf, manifest, env: env.uniforms, shadowTex: shadows.tex, liviano: quality.tier !== 'hi' }) : null;
  if (canchas) { scene.add(canchas.group); props.sinMatas = (x, z) => canchas.ocupado(x, z); props.sinArbol = (x, z) => canchas.tapaArbol(x, z); canchas.alLlegar = (x0, z0) => { if (props.zoneCells) props._invalidate(x0, z0, [0, 1, 2, 3, 4, 6, 7, 9]); }; }
  // estatuas, memoriales, animitas, piletas, banderas y mobiliario de plaza (data/monumentos/); ?monumentos=0 los apaga. Antes de
  // jugar solo se pide su índice. Donde cae una cosa no se dibuja el árbol ni crecen matas.
  const monumentos = new URLSearchParams(location.search).get('monumentos') !== '0' ? new Monumentos({ hf, manifest, env: env.uniforms, shadowTex: shadows.tex, renderer, liviano: quality.tier !== 'hi' }) : null;
  if (monumentos) {
    scene.add(monumentos.group); monumentos.urban = urban;
    const matas = props.sinMatas, arbol = props.sinArbol;
    props.sinMatas = (x, z) => monumentos.ocupado(x, z) || (!!matas && matas(x, z)); props.sinArbol = (x, z) => monumentos.tapaArbol(x, z) || (!!arbol && arbol(x, z));
    monumentos.alLlegar = (x0, z0) => { if (props.zoneCells) props._invalidate(x0, z0, [0, 1, 2, 3, 4, 6, 7, 9]); };
  }
  for (const o of obras2) { scene.add(o.group); o.alLlegar = (x0, z0) => { if (props.zoneCells) props._invalidate(x0, z0, [0, 1, 2, 3, 4, 6, 7, 9]); }; }
  // ferias libres en su calle, el día y a la hora que corresponde (data/ferias/); ?ferias=0 las apaga y ?dia=0..6 elige el día.
  // Antes de jugar solo se pide su índice.
  const qf = new URLSearchParams(location.search);
  const ferias = qf.get('ferias') !== '0' ? new Ferias({ hf, manifest, env, shadowTex: shadows.tex, infra, dia: qf.get('dia'), liviano: quality.tier !== 'hi' }) : null;
  if (ferias) scene.add(ferias.group);
  if (campo) { // como las canchas: ahí no se dibujan los árboles ni las matas que caen encima
    scene.add(campo.group);
    const arbol = props.sinArbol, matas = props.sinMatas;
    props.sinArbol = (x, z) => (!!arbol && arbol(x, z)) || campo.tapaArbol(x, z); props.sinMatas = (x, z) => (!!matas && matas(x, z)) || campo.ocupado(x, z);
    campo.alLlegar = (x0, z0) => { if (props.zoneCells) props._invalidate(x0, z0, [0, 1, 2, 3, 4, 6, 7, 9]); };
  }
  const rio = infra && infra.cadenas.length ? new Rio({ hf, env: env.uniforms, infra, noise: tex.noise, shadowTex: shadows.tex, manifest }) : null; // agua del Mapocho y del canal
  if (rio) { scene.add(rio.group); infra.rio = rio; }
  if (paisaje) scene.add(paisaje.group);
  if (urban) scene.add(urban.group);
  scene.add(signs.mesh, comercios.mesh);
  const roadside = new Roadside({ hf, env: env.uniforms, overlay, shadowTex: shadows.tex, manifest, cls: (x, z) => props._cls(x, z) });
  scene.add(roadside.group);
  if (objetos) objetos.postes = () => roadside.cells; // nada nuevo queda metido en un poste
  const hitos = new PuebloHitos({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest });
  scene.add(hitos.group);
  const cerros = obras && new Cerros({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest, obras });
  if (cerros) { scene.add(cerros.group); signs.ocupado = cerros.ocupado; props.matas = (ti, ix, iz, lado) => cerros.matas(ti, ix, iz, lado); } // los letreros con poste no quedan dentro de lo que hay en la cumbre
  if (cuadra) { scene.add(cuadra.group); signs.omite = hitos.omite = props.omiteCierro = (x, z) => cuadra.tapa(x, z); } // carteles, faroles y pórtico que la cuadra ya trae
  if (cuadra && objetos) objetos.omite = (x, z) => cuadra.tapa(x, z);
  if (borde) { // pircas, setos y plantas junto al camino a San José
    borde.props = props; const matas = props.matas, omite = props.omiteCierro;
    props.matas = (ti, ix, iz, lado) => { const a = matas && (ti === 3 || ti === 9) ? matas(ti, ix, iz, lado) : [], b = ti === 9 ? [] : borde.matas(ti, ix, iz, lado); return b.length ? [...a, ...b] : a; };
    props.omiteCierro = (x, z, visto) => (!visto && borde.omite(x, z)) || (!!omite && omite(x, z));
  }
  const vida = new Vida({ hf, manifest, pasos: (x, z, r) => overlay.cercaDePaso(x, z, r), env: env.uniforms, urban, props, shadows, skyline: data.skyline, urbanData: data.urban, infra, paisaje, liviano: quality.tier !== 'hi' }); // gente, micros y autos en las calles
  vida.extras.push((x, z, y) => hitos.choca(x, z, y));
  // Nadie dentro de los cauces (data/aguas.json): los de muros con su banqueta y, en los esteros, el ancho del agua.
  if (infra) vida.extras.push((x, z) => infra.cauce(x, z), (x, z) => { const r = props.river?.near(x, z); return r && r.d < r.hw + 0.3 && !(infra.deckAt(x, z) > -Infinity) && !props.streets.nearest(x, z, 4) ? [x + r.hw * 2, z] : [x, z]; });
  if (cuadra) { vida.extras.push((x, z, y) => cuadra.choca(x, z, y)); vida.piso = (x, z) => cuadra.piso(x, z); }
  scene.add(vida.group);
  // estacionamientos llenos, patios de micros, automotoras y paraderos de taxi (data/estacionamientos/); ?estac=0 los apaga.
  // Antes de jugar solo se pide su índice. Comparten la flota y las sombras de los estacionados de la calle.
  const estac = new URLSearchParams(location.search).get('estac') !== '0' ? new Estacionamientos({ hf, manifest, env, shadowTex: shadows.tex, liviano: quality.tier !== 'hi' }) : null;
  if (estac) {
    scene.add(estac.group); estac.vida = vida; vida.calle.estac = estac;
    const matas = props.sinMatas; props.sinMatas = (x, z) => (!!matas && matas(x, z)) || estac.ocupado(x, z);
    estac.alLlegar = (x0, z0) => { if (props.zoneCells) props._invalidate(x0, z0, [0, 1, 4, 7]); };
    estac.alTaxi = () => { for (const c of vida.calle.cuadros.values()) c.vieja = true; vida.calle.al_dia = ''; };
    vida.extras.push((x, z, y) => estac.choca(x, z, y));
  }
  if (vida.viva) vida.viva.objetos = objetos; // para que la gente se siente en las bancas
  if (ferias) vida.ponFerias(ferias);
  const letreros = new Letreros({ env: env.uniforms, hf, props, renderer, liviano: quality.tier !== 'hi' }); // placas de calle y señales de tránsito
  scene.add(letreros.group);
  if (monumentos) monumentos.letreros = () => letreros.lista; // nada queda metido en un poste de letrero
  // tránsito con semáforos, PARE, distancia y mezcla por hora (src/transito.js); se pide al partir y ?transito=0 lo apaga
  let pideTransito = new URLSearchParams(location.search).get('transito') !== '0' && (() => { pideTransito = null; import('./transito.js').then(({ Transito }) => { vida.transito = new Transito({ vida, overlay, objetos, letreros, carteles, urban, env, uniforms: env.uniforms, audio, bordes: () => bordes }); }).catch((e) => console.warn('[transito]', e)); });
  // el letrero chico de destino de letreros.js no se repite donde va el grande
  if (autopistas) { const s0 = letreros._senal.bind(letreros); letreros._senal = (o) => (o.k !== 5 && o.k !== 7 ? s0(o) : !autopistas.items ? undefined : autopistas.anuncia(o.x, o.z) ? null : s0(o)); }
  // señales, placas de instituciones y carteles que faltaban (data/carteles/); ?carteles=0 los apaga. Antes de jugar solo se pide su índice.
  const carteles = new URLSearchParams(location.search).get('carteles') !== '0' ? new Carteles({ env: env.uniforms, hf, renderer, liviano: quality.tier !== 'hi' }) : null;
  if (carteles) { letreros.cede = (o) => carteles.cede(o); scene.add(carteles.group); carteles.postesLuz = () => roadside.cells; carteles.sinPlacas = new URLSearchParams(location.search).get('equip') === '0'; if (infra) carteles.tapa = (x, z, alto) => infra.tapa(x, z, alto); if (cuadra) carteles.omite = (x, z) => cuadra.tapa(x, z); }
  scene.add(armas.group, plazaNunoa.group); vida.extras.push((x, z, y) => plazaNunoa.choca(x, z, y));
  // colegios, templos, tiendas, bomberos, salud y otros edificios de uso público (data/equip/); ?equip=0 los apaga. Antes de jugar solo se pide su índice.
  const equip = new URLSearchParams(location.search).get('equip') !== '0' ? new Equipamiento({ hf, manifest, env: env.uniforms, shadowTex: shadows.tex, calles: props.streets, liviano: quality.tier !== 'hi' }) : null;
  if (equip) {
    scene.add(equip.group); equip.engancha(props); vida.extras.push((x, z, y) => equip.choca(x, z, y));
    const omite = signs.omite; signs.omite = (x, z) => (omite ? omite(x, z) : false) || !!equip.edificio(x, z, 1); // el nombre ya va en el edificio
    comercios.omite = (x, z) => !!equip.edificio(x, z, 6);
  }
  if (emblemas) {
    scene.add(emblemas.group); emblemas.engancha(props); vida.extras.push((x, z, y) => emblemas.choca(x, z, y));
    const omite = signs.omite, om2 = comercios.omite; signs.omite = (x, z) => (omite ? omite(x, z) : false) || !!emblemas.despejado(x, z, 1);
    comercios.omite = (x, z) => (om2 ? om2(x, z) : false) || !!emblemas.despejado(x, z, 4);
    if (equip) equip.omite = (o) => emblemas.pisaContorno(o.P);
  }
  const refugios = new Refugios({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest });
  scene.add(refugios.group); signs.refugios = refugios.list;
  const camera = new THREE.PerspectiveCamera(60, 1, 0.12, FAR);
  // Imagen de alta resolución por streaming (si hay clave). En calidad liviana, un solo nivel intermedio.
  let sat = null;
  if (ESRI_KEY) try {
    sat = new Sat(renderer, manifest, ESRI_KEY, quality.tier === 'hi' ? [18, 16, 15] : [16]);
    terrain.uniforms.uSat.value = sat.tex; terrain.uniforms.uSatA.value = sat.A; terrain.uniforms.uSatB.value = sat.B;
    props.setSat(sat); if (urban) urban.setSat(sat);
  } catch (e) { console.warn('[sat] no se pudo iniciar:', e); sat = null; }
  // Pide una ventana nueva cuando la cámara se alejó un cuarto de ella; mientras el worker trabaja, solo una a la vez.
  const requestCarve = (p) => {
    const cx = Math.round(p.x / cSnap) * cSnap, cz = Math.round(p.z / cSnap) * cSnap, key = cx + ',' + cz + ',' + carveState.planos;
    carveState.want = key;
    if (key === carveState.have) return;
    const g = intro?.activa && intro.tallados.get(key); if (g) { carveState.have = key; carveState.seq++; ponTallado(g); return; } // un sector de la introducción que ya se talló
    if (carveState.busy) return;
    carveState.busy = true; carveState.have = carveState.pide = key;
    carveWorker.postMessage({ type: 'window', ox: cx - (cN / 2) * cS, oz: cz - (cN / 2) * cS, N: cN, s: cS, seq: ++carveState.seq });
  };
  // Sombreadores en paralelo y sin bloquear: se piden todos antes del primer cuadro y se espera con la barra andando.
  // Dibujar sin esto los compila uno detrás de otro y congela la página varios segundos.
  // Se piden aquí para que avancen mientras se espera al worker de tallado.
  // Los grupos de `despues` no se ven al partir: se sacan de la escena, se compilan aparte y vuelven cuando están listos.
  const despues = [vida.group, props.lejos?.group, paisaje?.group, letreros.group, ferias?.group, carteles?.group].filter(Boolean).map((g) => ({ g, padre: g.parent }));
  // lo que se ve en los edificios y sus techos (altura_viva.js); ?altura=0 lo apaga. Entra a la escena cuando su sombreador está listo.
  const altura = new URLSearchParams(location.search).get('altura') !== '0' ? new AlturaViva({ hf, manifest, env: env.uniforms, props, city, conjuntos, urban, equip, cuadra, numeros: () => calle?.numeros, liviano: quality.tier !== 'hi', fuera: (x, z) => !!(emblemas?.despejado(x, z, 0.5) || canchas?.ocupado(x, z) || monumentos?.ocupado(x, z) || estac?.ocupado(x, z) || ferias?.tapa(x, z) || campo?.ocupado(x, z)) }) : null;
  if (altura) despues.push({ g: altura.group, padre: scene });
  for (const { g, padre } of despues) padre.remove(g);
  // Materiales cuya malla se arma recién al acercarse (o que solo se asignan de cerca): una malla vacía basta para pedirlos.
  const vacia = new THREE.BufferGeometry(), previos = new THREE.Group();
  for (const m of [roadside.mat, hitos.mat, refugios.mat, ...(urban ? urban.zonas[0].mats : [])]) previos.add(new THREE.Mesh(vacia, m));
  renderer.extensions.get('KHR_parallel_shader_compile');
  previos.add(new THREE.Mesh(vacia, props.alamoCerca()), ...(conjuntos ? conjuntos.muestras() : []));
  const prepara = (g) => renderer.compileAsync(g, camera, scene); if (cuadra) cuadra.prepara = prepara;
  const enteras = new THREE.Group(); for (const m of props.casaEntera()) enteras.add(new THREE.Mesh(vacia, m));
  const entera = renderer.compileAsync(enteras, camera, scene).catch((e) => console.warn('[sombreadores]', e)).then(() => props.ponCasaEntera());
  const hondas = new THREE.Group(); for (const m of [...props.profundas(), ...(props.profundas().length ? [city.profunda()] : [])]) hondas.add(new THREE.Mesh(vacia, m)); // muros y cierros de al lado, con la profundidad por píxel
  const profundas = renderer.compileAsync(hondas, camera, scene).catch((e) => console.warn('[sombreadores]', e)).then(() => { props.ponProfundas(); if (props.profundas().length) city.ponProfunda(); });
  const antes = [renderer.compileAsync(scene, camera), ...(sombras ? [sombras.previa(renderer)] : []), renderer.compileAsync(previos, camera, scene), renderer.compileAsync(speedfx.quadScene, speedfx.quadCam)];
  // Antes de que corra el primer cuadro (la vegetación y los puentes ya se colocan sobre el relieve tallado).
  const ci = await carveReady;
  const carve = (hf.carve = new Carve(ci.init, makeBase(manifest, data.core, data.ctx))); carve.explanadas = explanadas; carveState.build = ci.ms;
  function ponTallado(r) {
    // Textura y ventana de la CPU cambian en el mismo cuadro: la física nunca ve un terreno distinto del dibujado.
    tex.carve.image.data = r.buf; tex.carve.needsUpdate = true; while (planos.length && planos[0].n <= r.op) carve.ponTesela(planos.shift());
    terrain.uniforms.uCarveRect.value.set(r.ox, r.oz, r.s, r.N);
    hf.cwin = { ox: r.ox, oz: r.oz, s: r.s, N: r.N };
  }
  carveWorker.onmessage = ({ data: r }) => {
    carveState.busy = false; carveState.ms = r.ms;
    if (intro?.activa) { intro.tallados.set(carveState.pide, r); if (r.seq !== undefined && r.seq !== carveState.seq) return; }
    ponTallado(r);
  };

  const input = new Input(canvas, $('#stick'));
  const player = new Player(hf, manifest);
  if (poniente) player.poniente = { x0: poniente.ix.x0 + 1800, z0: poniente.ix.z0 + 2500, z1: poniente.ix.z1 - 2500 };
  player.teleport((START.lon - manifest.core.west) * manifest.mPerDegLon, (manifest.core.north - START.lat) * manifest.mPerDegLat, START.yaw);
  // Santiago por teselas (?teselas=1): agrega a `urban` lo que rodea al jugador. Apagado por defecto; si falla, el juego sigue como hoy.
  let teselas = null; const planos = []; // cambios de suelo que el worker de tallado todavía no refleja
  if (urban && new URLSearchParams(location.search).get('teselas') === '1') try {
    const { Teselas } = await import('./teselas/teselas.js'), xz = (e) => [(e.lon - manifest.core.west) * manifest.mPerDegLon, (manifest.core.north - e.lat) * manifest.mPerDegLat];
    const centros = data.urban.flatMap(({ rect: [x0, z0], u, edificios }) => edificios.flatMap(([, , , , rings]) => { const r = rings[0]; let a = 0, x = 0, z = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const c = r[j] * r[i + 1] - r[i] * r[j + 1]; a += c; x += (r[j] + r[i]) * c; z += (r[j + 1] + r[i + 1]) * c; } return a ? [x / (3 * a * u) + x0, z / (3 * a * u) + z0] : []; }));
    teselas = props.teselas = await Teselas.crea({ urban, city, hf, manifest, renderer, camera, props, skyline: data.skyline, hitos: HITOS.map((h) => [h.x, h.z]), relevados: EDIFICIOS.map(xz), centro: centros, formato: data.urban[0].formato,
      onPlano: (op, x, z) => { op.drop = DROP; planos.push(op); carveWorker.postMessage({ type: 'tesela', op }); if (Math.max(Math.abs(x - player.x), Math.abs(z - player.z)) < (cN / 2) * cS + 256 + cSnap) carveState.planos++; } });
  } catch (e) { console.warn('[teselas] no se pudo iniciar:', e); teselas = props.teselas = null; }
  const labels = new Labels($('#labels'), data.labels, hf, manifest, quality.maxLabels);
  const { renombres } = corregirCumbres(labels, manifest); // altitudes y posiciones revisadas de las cumbres emblemáticas
  labels.add(HITOS.map((h) => ({ name: h.n, x: h.x, z: h.z, y: h.top + 8, note: h.nota })));
  if (emblemas) emblemas.alCargar = (l) => labels.add(l.filter((e) => !HITOS.some((h) => Math.hypot(h.x - e.x, h.z - e.z) < 200)).map((e) => ({ ...e, y: hf.base(e.x, e.z) + 30, range: 2600 }))); // el Nacional ya tiene su nombre
  player.collide = (x, z, y) => { const v = vida.choca(x, z, y, 0.1 + 0.25 * (player.animal.cuerpo ?? player.size)), p = player.onDeck && y > hf.height(v[0], v[1]) + 3.5 ? v : props.collide(v[0], v[1]), // arriba de un paso sobre nivel no chocan las casas ni los árboles de abajo
       c = hitos.choca(p[0], p[1], y); return urban ? urban.collide(c[0], c[1], y) : c; };
  // ¿Hay camino de vehículos bajo las patas? (calles, rutas y huellas; los senderos no cuentan.) Turbo e Híper dependen de esto.
  player.road = (x, z) => { if (urban && urban.dentro(x, z)) return urban.via(x, z); const s = props.streets.nearest(x, z, 16); return !!s && s.d < s.hw + 4.5; };
  // La calle más cercana a un punto del mapa (hasta max metros): al viajar se llega ahí y no a un patio entre muros.
  player.calle = (x, z, max = 120) => {
    for (let r = 0; r <= max; r += 20) for (let k = 0; k < (r ? 12 : 1); k++) {
      const a = (k / 12) * Math.PI * 2, qx = x + Math.sin(a) * r, qz = z + Math.cos(a) * r, s = props.streets.nearest(qx, qz, 24); if (!s) continue;
      const c = { x: qx - s.px, z: qz - s.pz, yaw: Math.atan2(s.tx, s.tz) }; if (player.road(c.x, c.z)) return c;
    }
    return null;
  };
  // Veredas fuera del centro y de las teselas: si no están los datos, el juego sigue igual.
  const veredas = await veredasP
    .then((indice) => (indice ? new Veredas({ base: new URL('../data/veredas/', import.meta.url), indice, hf, env: env.uniforms, shadowTex: shadows.tex, manifest,
      alCargar: (x0, z0, lado) => { if (props.zoneCells) props.rehaceZona(x0, z0, lado); } }) : null));
  if (veredas) { veredas.omite = (x, z) => plazaNunoa.sinVereda(x, z); scene.add(veredas.group); props.veredas = veredas; if (props.zoneCells) props.accesos = new Accesos({ veredas, props, urban }); }
  roadside.calles(props.streets, props, data.skyline); // para que los postes no caigan en la calzada ni en un edificio
  if (infra) { const tapa = (x, z, alto) => infra.tapa(x, z, alto); roadside.tapa = tapa; letreros.tapa = tapa; if (objetos) objetos.tapa = tapa; } // nada atraviesa los tableros de los pasos sobre nivel
  roadside.veredas = veredas;
  if (monumentos) { monumentos.veredas = veredas; monumentos.postes = () => roadside.cells; if (infra) monumentos.tapa = (x, z, alto) => infra.tapa(x, z, alto); }
  let descuido = null;
  if (veredas && new URLSearchParams(location.search).get('descuido') !== '0') { descuido = new Descuido({ veredas, props, env: env.uniforms, shadowTex: shadows.tex, manifest, liviano: quality.tier !== 'hi', omite: cuadra ? (x, z) => cuadra.tapa(x, z) : null }); scene.add(descuido.malla); }
  if (objetos) objetos.vereda = veredas; // basureros, bancas, quioscos y animales van sobre ella
  if (infra) { labels.add(infra.labels); }
  player.deck = (x, z) => Math.max(infra ? infra.deckAt(x, z, undefined, undefined, player.y + 1.3) : -Infinity, urban ? urban.techo(x, z) : -Infinity);
  if (veredas) { const debajo = player.deck; player.deck = (x, z) => Math.max(debajo(x, z), veredas.cota(x, z)); }
  // Los cuatro pelda?os dibujados de la Biblioteca tambi?n son apoyo para el gato.
  const bibSuelo = urban?.zonas.find((u) => u.b.some((b) => b.nombre === 'Biblioteca Nacional de Chile'));
  if (bibSuelo) {
    const debajo = player.deck, L = Math.hypot(66, -16.5), tx = 66 / L, tz = -16.5 / L, nx = -tz, nz = tx;
    const base = bibSuelo.cota(1192.6, 939) + bibSuelo.alza;
    player.deck = (x, z) => {
      const dx = x - bibSuelo.x0 - 1159.2, dz = z - bibSuelo.z0 - 945.1, s = dx * tx + dz * tz, d = dx * nx + dz * nz;
      for (let i = 0; i < 4; i++) if (s >= 33.9 - 7.6 + i * 0.12 && s <= 33.9 + 7.6 - i * 0.12 && d >= 0.68 && d <= 1.98 + i * 0.34) return Math.max(debajo(x, z), base + 0.16 - i * 0.04);
      return debajo(x, z);
    };
  }
  // Piso de la plaza, la explanada y las veredas del centro de San José de Maipo.
  if (cuadra) hitos.frente = (x, z) => cuadra.tapa(x, z, true); // frentes continuos de calle Comercio, para sus veredas
  const plaza = new PlazaSanJose({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest, props, hitos });
  scene.add(plaza.group); props.piso = plaza; plaza.armas = armas;
  { const debajo = player.deck; player.deck = (x, z) => Math.max(debajo(x, z), plaza.cota(x, z)); }
  // Adoquín frente a la Estación Mapocho y explanada de atrás.
  const cultura = new PlazaCultura({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest, sigue: plaza });
  scene.add(cultura.group); props.piso = cultura;
  { const debajo = player.deck; player.deck = (x, z) => Math.max(debajo(x, z), cultura.cota(x, z)); }
  const puentePiso = new PlazaPuentePiso({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest, sigue: cultura });
  scene.add(puentePiso.group); props.piso = puentePiso; puentePiso.prepara = prepara;
  { const debajo = player.deck; player.deck = (x, z) => Math.max(debajo(x, z), puentePiso.cota(x, z)); }
  if (monumentos) monumentos.piso = (x, z) => Math.max(plaza.cota(x, z), cultura.cota(x, z), puentePiso.cota(x, z)); // van sobre los pavimentos hechos a mano
  if (urban) { player.airWalls = (x, z, y, nx, nz, r) => urban.vuela(x, z, y, nx, nz, r); player.roofAt = (x, z) => urban.techo(x, z); }
  if (paisaje) { // viaductos de Metro: mismas reglas de choque, puentes y techos
    const { collide, deck, airWalls, roofAt } = player, viaducto = (x, z) => { const y = paisaje.deckAt(x, z); return player.y > y - 1.3 ? y : -Infinity; }; // solo cuenta para quien ya está arriba: abajo puede haber otro puente
    player.collide = (x, z, y) => { const c = collide(x, z, y), h = paisaje.choque(c[0], c[1], y); return h ? [h.x, h.z] : c; };
    player.deck = (x, z) => Math.max(deck(x, z), viaducto(x, z));
    player.roofAt = (x, z) => Math.max(roofAt ? roofAt(x, z) : -Infinity, viaducto(x, z));
    player.airWalls = (x, z, y, nx, nz, r) => (airWalls && airWalls(x, z, y, nx, nz, r)) || paisaje.vuela(x, z, y, nx, nz, r);
  }
  { // hoteles de los centros de esquí y edificios altos de la ciudad: mismas reglas de choque y techos
    const { collide, deck, airWalls, roofAt } = player, S = city.solidos, techo = (x, z) => S.techo(x, z, player.y);
    player.collide = (x, z, y) => {
      const t = S.techo(x, z, y), arriba = y > t - 1.3 && t > hf.height(x, z) + 1; // sobre el techo no cuentan las rocas de abajo
      const c = arriba ? [x, z] : collide(x, z, y), h = S.choque(c[0], c[1], y); return h ? [h.x, h.z] : c;
    };
    player.deck = (x, z) => Math.max(deck(x, z), techo(x, z));
    player.roofAt = (x, z) => Math.max(roofAt ? roofAt(x, z) : -Infinity, techo(x, z));
    player.airWalls = (x, z, y, nx, nz, r) => { const c = airWalls ? airWalls(x, z, y, nx, nz, r) : null; return S.vuela(x, z, y, c ? c.x : nx, c ? c.z : nz, r) || c; };
  }
  if (cuadra) {
    const { collide, deck, airWalls, roofAt } = player, techo = (x, z) => cuadra.techo(x, z, player.y); // muros y techos, con las mismas reglas
    player.collide = (x, z, y) => {
      const t = cuadra.techo(x, z, y); if (t > -Infinity && y > t - 1.3) return cuadra.choca(x, z, y, player.x, player.z); // sobre un techo no cuenta lo de abajo
      const c = collide(x, z, y); return cuadra.choca(c[0], c[1], y, player.x, player.z);
    };
    player.deck = (x, z) => Math.max(deck(x, z), cuadra.piso(x, z), techo(x, z));
    player.roofAt = (x, z) => Math.max(roofAt ? roofAt(x, z) : -Infinity, techo(x, z));
    player.airWalls = (x, z, y, nx, nz, r) => { const c = airWalls ? airWalls(x, z, y, nx, nz, r) : null; return cuadra.vuela(x, z, y, c ? c.x : nx, c ? c.z : nz, r) || c; };
  }
  if (cerros) { // obras de los cerros: muros y edificios, a pie y en vuelo
    const { collide, airWalls } = player;
    player.collide = (x, z, y) => { const c = collide(x, z, y); return cerros.collide(c[0], c[1], y); };
    player.airWalls = (x, z, y, nx, nz, r) => { const c = airWalls ? airWalls(x, z, y, nx, nz, r) : null; return cerros.vuela(x, z, y, c ? c.x : nx, c ? c.z : nz) || c; };
  }
  if (cerros) { // sus techos y escaleras empinadas, como los de las cuadras: se pisan y en ellos se posa el cóndor
    const { deck, roofAt } = player, techo = (x, z) => cerros.techo(x, z, player.y);
    player.deck = (x, z) => Math.max(deck(x, z), techo(x, z));
    player.roofAt = (x, z) => Math.max(roofAt ? roofAt(x, z) : -Infinity, techo(x, z));
  }
  { const { collide, deck } = player; player.collide = (x, z, y) => { const c = collide(x, z, y); const p = armas.choca(c[0], c[1], y); return plazaNunoa.choca(p[0], p[1], y); }; player.deck = (x, z) => Math.max(deck(x, z), armas.piso(x, z), plazaNunoa.piso(x, z)); }
  if (infra && infra.elevados) { // pasos sobre nivel: muros, pilares y barandas
    const { collide, airWalls } = player;
    player.collide = (x, z, y) => { const c = collide(x, z, y), h = infra.choque(c[0], c[1], y, player.x, player.z); return h ? [h.x, h.z] : c; };
    player.airWalls = (x, z, y, nx, nz, r) => { const c = airWalls && airWalls(x, z, y, nx, nz, r), h = infra.vuela(x, z, y, c ? c.x : nx, c ? c.z : nz, r); return h || c; };
  }
  { // cierros de antejardín: atajan a quien va por debajo de su altura, también en un cuadro largo
    const { collide, airWalls } = player;
    player.collide = (x, z, y) => { const c = collide(x, z, y); return props.chocaCierro(c[0], c[1], y); };
    player.airWalls = (x, z, y, nx, nz, r) => { const c = airWalls && airWalls(x, z, y, nx, nz, r), h = props.barreCierro(x, z, y, c ? c.x : nx, c ? c.z : nz); return h || c; };
  }
  if (defensas) { const c0 = player.collide; player.collide = (x, z, y) => { const c = c0(x, z, y); return defensas.choca(c[0], c[1], y); }; }
  if (objetos) { const c0 = player.collide; player.collide = (x, z, y) => { const c = c0(x, z, y); return objetos.choca(c[0], c[1], y); }; }
  if (autopistas) { const c0 = player.collide; player.collide = (x, z, y) => { const c = c0(x, z, y); return autopistas.choca(c[0], c[1], y); }; }
  if (servicentros) { const c0 = player.collide; player.collide = (x, z, y) => { const c = c0(x, z, y); return servicentros.choca(c[0], c[1], y); }; }
  for (const o of obras2) { // se camina sobre el ripio, los andenes y las pistas; chocan cierros, postes, trenes y aviones
    const c0 = player.collide, d0 = player.deck; player.collide = (x, z, y) => { const c = c0(x, z, y); return o.choca(c[0], c[1], y); }; player.deck = (x, z) => Math.max(d0(x, z), o.piso(x, z));
    for (const q of [roadside, letreros, objetos]) if (q) { const antes = q.tapa; q.tapa = (x, z, alto) => (!!antes && antes(x, z, alto)) || o.arbol(x, z); }
  }
  if (equip) {
    const { collide, airWalls, deck } = player;
    player.collide = (x, z, y) => { const c = collide(x, z, y); return equip.choca(c[0], c[1], y); };
    player.airWalls = (x, z, y, nx, nz, r) => { const c = airWalls && airWalls(x, z, y, nx, nz, r), h = equip.barre(x, z, y, c ? c.x : nx, c ? c.z : nz); return h || c; };
    player.deck = (x, z) => Math.max(deck(x, z), equip.techo(x, z, player.y));
  }
  if (emblemas) {
    const { collide, airWalls, deck } = player;
    player.collide = (x, z, y) => { const c = collide(x, z, y); return emblemas.choca(c[0], c[1], y); };
    player.airWalls = (x, z, y, nx, nz, r) => { const c = airWalls && airWalls(x, z, y, nx, nz, r), h = emblemas.barre(x, z, y, c ? c.x : nx, c ? c.z : nz); return h || c; };
    player.deck = (x, z) => Math.max(deck(x, z), emblemas.piso(x, z, player.y));
  }
  if (canchas) {
    canchas.omite = (x, z) => armas.dentro(x, z) || plazaNunoa.dentro(x, z) || puentePiso.pisado(x, z) || (!!cuadra && cuadra.tapa(x, z, true)); // ahí manda lo hecho a mano
    const { collide, airWalls } = player;
    player.collide = (x, z, y) => { const c = collide(x, z, y); return canchas.choca(c[0], c[1], y); };
    player.airWalls = (x, z, y, nx, nz, r) => { const c = airWalls && airWalls(x, z, y, nx, nz, r), h = canchas.barre(x, z, y, c ? c.x : nx, c ? c.z : nz); return h || c; };
  }
  if (monumentos) { const c0 = player.collide; player.collide = (x, z, y) => { const c = c0(x, z, y); return monumentos.choca(c[0], c[1], y); }; }
  if (estac) {
    estac.omite = canchas?.omite || ((x, z) => armas.dentro(x, z) || plazaNunoa.dentro(x, z) || puentePiso.pisado(x, z) || (!!cuadra && cuadra.tapa(x, z, true))); // ahí manda lo hecho a mano
    if (equip) { const antes = estac.omite; estac.omite = (x, z) => antes(x, z) || !!equip.edificio(x, z, 0.5); } // ni autos dentro de un edificio nuevo
    if (emblemas) { const antes = estac.omite; estac.omite = (x, z) => antes(x, z) || !!emblemas.despejado(x, z, 0.5); }
    const c0 = player.collide; player.collide = (x, z, y) => { const c = c0(x, z, y); return estac.choca(c[0], c[1], y); };
  }
  if (ferias) {
    { const c0 = player.collide; player.collide = (x, z, y) => { const c = c0(x, z, y); return ferias.choca(c[0], c[1], y); }; }
    // el nombre de las ferias de hoy, al acercarse
    const nombres = () => { labels.items = labels.items.filter((l) => l.kind !== 'feria'); const hh = (h) => `${Math.floor(h)}${h % 1 ? ':' + String(Math.round((h % 1) * 60)).padStart(2, '0') : ''}`; labels.add(ferias.lista.filter((q) => ferias.hoy(q)).map((q) => ({ kind: 'feria', name: ferias.rotulo(q), note: `${ferias.semana}, ${hh(q.h0)} a ${hh(q.h1)}`, x: q.x, z: q.z, range: 450, lift: 7 }))); };
    ferias.listo.then(nombres); ferias.alCambiar = nombres;
  }
  // número de casa, medidores, carteles, tapas, bolsas, afiches y demás detalles chicos (src/calle_viva.js); ?calle=0 los apaga
  const calle = new URLSearchParams(location.search).get('calle') !== '0' ? new CalleViva({ hf, manifest, env, shadowTex: shadows.tex, props, veredas, roadside, objetos, liviano: quality.tier !== 'hi',
    excluye: (x, z) => !!equip?.edificio(x, z, 0.3) || !!emblemas?.despejado(x, z, 0.3) || obras2.some((o) => o.arbol(x, z)) || !!ferias?.tapa(x, z) || armas.dentro(x, z) || plazaNunoa.dentro(x, z) || puentePiso.pisado(x, z) || (!!cuadra && cuadra.tapa(x, z, true)) }) : null;
  if (calle) { scene.add(calle.group); const c0 = player.collide; player.collide = (x, z, y) => { const c = c0(x, z, y); return calle.choca(c[0], c[1], y); }; }
  if (campo) {
    const { collide, airWalls } = player;
    player.collide = (x, z, y) => { const c = collide(x, z, y); return campo.choca(c[0], c[1], y); };
    player.airWalls = (x, z, y, nx, nz, r) => { const c = airWalls && airWalls(x, z, y, nx, nz, r), h = campo.barre(x, z, y, c ? c.x : nx, c ? c.z : nz); return h || c; };
  }
  // lo de adentro de plazas y parques (data/plazas/); ?plazas=0 lo apaga. Antes de jugar solo pide su índice.
  const plazas = new URLSearchParams(location.search).get('plazas') !== '0' ? new Plazas({ hf, manifest, env: env.uniforms, shadowTex: shadows.tex, liviano: quality.tier !== 'hi' }) : null;
  if (plazas) { despues.push({ g: plazas.group, padre: scene }); plazas.engancha({ player, props, veredas, canchas, estac, rieles, armas, plazaNunoa, puentePiso, cuadra }); }
  if (plazas && emblemas) { const omite = plazas.omite; plazas.omite = (x, z) => omite(x, z) || !!emblemas.despejado(x, z, 1.5); plazas.hechos = (o) => emblemas.enPlaza(o); } // ni bancas ni árboles de plaza donde va un emblemático
  // barandas, bandejones, rejas de recintos y segregadores (data/bordes/, src/bordes.js); ?bordes=0 los apaga. Se pide al partir.
  let bordes = null, pideBordes = new URLSearchParams(location.search).get('bordes') !== '0' && (() => { pideBordes = null; import('./bordes.js').then(({ Bordes }) => {
    bordes = new Bordes({ hf, manifest, env: env.uniforms, shadowTex: shadows.tex, liviano: quality.tier !== 'hi', suave: quality.antialias }); bordes.scene = scene; bordes.veredas = veredas; if (infra) bordes.deck = (x, z) => infra.deckAt(x, z);
    const c0 = player.collide; player.collide = (x, z, y) => { const c = c0(x, z, y); return bordes.choca(c[0], c[1], y); }; if (window.__juego) window.__juego.bordes = bordes;
  }).catch((e) => console.warn('[bordes]', e)); });
  // la vida alrededor de los locales: cortinas, mercadería, pizarras, carros y muros pintados (src/barrio.js); ?barrio=0 lo apaga.
  // Su código se baja recién al jugar.
  let barrio = null;
  if (qf.get('barrio') !== '0') {
    $('#start').addEventListener('click', () => import('./barrio.js').then(({ Barrio }) => {
      barrio = window.__juego.barrio = new Barrio({ hf, env, shadowTex: shadows.tex, manifest, props, veredas, signs, comercios, letreros, objetos, roadside, calle, dia: qf.get('dia'), liviano: quality.tier !== 'hi',
        excluye: (x, z) => !!emblemas?.despejado(x, z, 0.3) || !!equip?.edificio(x, z, 0.3) || obras2.some((o) => o.arbol(x, z)) || !!ferias?.tapa(x, z) || !!canchas?.ocupado(x, z) || !!estac?.ocupado(x, z) || !!monumentos?.ocupado(x, z) || !!campo?.ocupado(x, z) || armas.dentro(x, z) || plazaNunoa.dentro(x, z) || puentePiso.pisado(x, z) || (!!cuadra && cuadra.tapa(x, z, true)) });
      scene.add(barrio.group);
    }).catch((e) => console.warn('[barrio]', e)), { once: true });
    const c0 = player.collide; player.collide = (x, z, y) => { const c = c0(x, z, y); return barrio ? barrio.choca(c[0], c[1], y) : c; };
  }
  // ciudad de lejos, esmog, sombras de torres y miradores del mapa (src/miradores.js); ?miradores=0 los apaga. Se pide al partir.
  let miradores = null, pideMiradores = new URLSearchParams(location.search).get('miradores') !== '0' && (() => { pideMiradores = null; import('./miradores.js').then(({ Miradores }) => {
    miradores = new Miradores({ hf, env, shadowTex: shadows.tex, manifest, skyline: data.skyline }); scene.add(miradores.group); if (window.__juego) window.__juego.miradores = miradores;
  }).catch((e) => console.warn('[miradores]', e)); });
  const streetNames = new StreetNames(labels, hf);
  const audio = new GameAudio();
  const npcs = new Npcs({ hf, env: env.uniforms, shadowTex: shadows.tex, manifest, urban, audio });
  scene.add(npcs.group);
  const setAnimal = (id) => {
    const a = ANIMALS[id] || ANIMALS.colocolo;
    if (!models[a.id]) { models[a.id] = makeModel(a.id); scene.add(models[a.id].root); }
    for (const k in models) models[k].root.visible = k === a.id;
    cat = models[a.id];
    const zoom = player.camDist / player.animal.camDist; // conserva el acercamiento relativo que traía la cámara
    player.setAnimal(a); player.camDist = a.camDist * zoom; terrain.uniforms.uCatR.value = a.scale;
  };
  // El modo historia (historia.js) pone su propio personaje; con null vuelve un animal.
  const ponPersonaje = (modelo, a) => {
    if (!modelo) return setAnimal(a);
    if (!modelo.root.parent) scene.add(modelo.root);
    for (const k in models) models[k].root.visible = false;
    cat = modelo; player.setAnimal(a); terrain.uniforms.uCatR.value = 0.5;
  };
  const ui = new UI({ manifest, player, labels, terrain, env, input, quality, border: data.lines.border, audio, onAnimal: setAnimal, sat, streetNames });
  const progress = (ui.progress = new Progress({ manifest, player, labels, hf, audio, ui, renombres }));
  const mirador = (progress.mirador = new Mirador({ labels, ui, audio, hf, player, progress }));
  const senderos = (ui.senderos = new Senderos({ labels, ui, audio, player, hf, progress }));
  input.on('KeyF', () => {
    if (ui.historia) return ui.historia.boton();
    if (mirador.active) return mirador.mark();
    const c = progress.summitHere();
    if (!c) return ui.toast('El desafío del mirador se juega parado en una cumbre que ya subiste', 2800);
    if (!mirador.start(c)) ui.toast('Desde aquí no se ven cumbres importantes', 2400);
  });
  for (const l of ui.lugares) if (ui.seen.has(l.id)) progress.reveal(l.x, l.z, 2500); // lo descubierto antes de que existiera la niebla
  ui.refreshProgress(); player.free = !!ui.saved.libre;
  let offT = 0;
  ui.pickAnimal(menu.animal, false);
  const recorrido = (ui.recorrido = new Recorrido({ ui, player, hf, audio, input })); // también deja al animal en el punto de partida
  const agua = new Agua({ lagos: data.lines.lake, rios: props.river, calles: props.streets, clase: (x, z) => props._cls(x, z), plano: (x, z) => hf.slope2(x, z) < 2.5e-5 });
  player.agua = (x, z) => agua.hay(x, z);
  const isWater = () => !player.onDeck && agua.hay(player.x, player.z);
  player.onEvent = (n, v) => {
    if (n === 'jump' || n === 'jump2') audio.play(player.animal.fly ? 'flap' : 'jump', { gain: n === 'jump2' ? 0.7 : 1 });
    else if (n === 'land' && v > 3) {
      const water = isWater();
      audio.play(water ? 'splash' : 'land', { gain: Math.min(1.4, v / 14) });
      if (v > 9) input.rumble(Math.min(1, v / 20), 0.3, 140);
      if (!water && v > 6) speedfx.puff(Math.min(36, (v * 1.6) | 0), player.x, player.y + 0.05, player.z, player.vx * 0.2, 0.6, player.vz * 0.2, 1.5 + v * 0.12, 0.25 + 0.3 * player.size, 1.1, dustBright);
    } else if (n === 'tumble') {
      audio.play('tumble', { gain: Math.min(1.5, v / 22) }); input.rumble(1, 0.6, 420);
      ui.toast(v > player.animal.hard * 1.6 ? '¡Tremendo porrazo!' : 'Mala caída: a rodar', 1800);
    } else if (n === 'boom') { audio.play('boom', { gain: v === 2 ? 1.3 : 0.9 }); input.rumble(0.7, 1, v === 2 ? 420 : 260); }
    else if (n === 'crash') {
      audio.play('tumble', { gain: Math.min(1.5, v / 14) }); input.rumble(1, 0.7, 380); ui.bail('¡Choque!');
      speedfx.puff(22, player.x, player.y + 0.2 * player.size, player.z, player.vx * 0.3, 1.2, player.vz * 0.3, 3, 0.2 + 0.3 * player.size, 1, dustBright);
    } else if (n === 'bail') { audio.play('tumble', { gain: 0.9 }); input.rumble(0.9, 0.5, 320); ui.bail('Pirueta a medias: al suelo'); }
    else if (n === 'trick') { audio.play('trick', { gain: Math.min(1.4, 0.7 + 0.2 * (Math.abs(v.flips) + Math.abs(v.halves))) }); input.rumble(0.3, 0.7, 180); ui.trick(v); }
    else if (n === 'death') {
      audio.play('tumble', { gain: 1.5 }); audio.play('error', { gain: 0.8 }); input.rumble(1, 1, 700); progress.death();
      const near = labels.nearest(player.x, player.z);
      ui.death(`Caíste ${Math.round(v.drop)} m${near ? ' en ' + near.name : ''}.`, v.drop);
    } else if (n === 'respawn') ui.death(null);
    else if (n === 'tired') { audio.play('error', { gain: 0.4 }); ui.toast(v > 3200 ? 'Sin aliento: a esta altura el aire no alcanza. Descansa' : 'Sin aliento: descansa un momento', 3000); }
    else if (n === 'air' && started && player.tumble <= 0) ui.toast(`Vuelo de ${v.toFixed(1).replace('.', ',')} s`, 1600);
  };

  // Marca de luz del olfato del colocolo: una columna sobre el próximo lugar sin descubrir, visible desde lejos.
  const beaconGeo = new THREE.CylinderGeometry(4, 12, 1, 16, 1, true); beaconGeo.translate(0, 0.5, 0);
  const beacon = new THREE.Mesh(beaconGeo, new THREE.ShaderMaterial({
    uniforms: { uLogF: env.uniforms.uLogF, uTime: env.uniforms.uTime, uFade: { value: 0 } },
    vertexShader: `${COMMON_VERT}\nvarying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = logDepth(projectionMatrix * modelViewMatrix * vec4(position, 1.0)); }`,
    fragmentShader: 'uniform float uTime, uFade; varying vec2 vUv;\nvoid main() { float a = pow(1.0 - vUv.y, 1.5) * (0.6 + 0.4 * sin(vUv.y * 60.0 - uTime * 5.0)) * uFade; gl_FragColor = vec4(vec3(1.0, 0.7, 0.28) * a, a); }',
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  }));
  beacon.visible = false; beacon.frustumCulled = false; beacon.renderOrder = 80; scene.add(beacon);
  let beaconUntil = 0;
  new Caida({ ui, input, player });
  const ability = () => {
    if (!started) return;
    if (ui.historia) return ui.historia.boton(); // X en el control
    const now = performance.now() / 1000, a = player.animal;
    if (!player.useAbility(now)) { audio.play('error', { gain: 0.5 }); return; }
    audio.play('ability');
    if (a.id === 'colocolo') {
      const l = ui.nextPlace;
      if (!l) { ui.toast('Ya descubriste todos los lugares'); return; }
      const km = Math.hypot(l.x - player.x, l.z - player.z) / 1000;
      beacon.position.set(l.x, hf.height(l.x, l.z, true), l.z); beaconUntil = now + a.ability.dur; audio.play('meow');
      ui.toast(`Olfato: ${l.n}, a ${km.toFixed(km < 10 ? 1 : 0).replace('.', ',')} km. Sigue la luz`, 3600);
    } else if (a.id === 'puma') { audio.play('roar'); input.rumble(0.8, 0.5, 350); ui.toast('¡Embestida!'); }
    else { audio.play('screech'); ui.toast('Térmica: el aire caliente te sube'); }
  };
  input.on('KeyQ', ability);
  // En el menú, la cruceta recorre las opciones y A elige; con un panel abierto, recorre el panel. Jugando, cambia de marcha.
  const enPanel = (panel, solo) => () => { if (!started) pausa.panel ? panel() : solo(); };
  input.on('PadA', enPanel(() => { const a = document.activeElement; if (pausa.panel.contains(a)) a.click(); }, () => menu.elige()));
  input.on('PadUp', enPanel(() => pausa._mueve(-1), () => menu.mueve(-1))); input.on('PadDown', enPanel(() => pausa._mueve(1), () => menu.mueve(1)));
  const izq = enPanel(() => pausa._lado(-1), () => menu.lado(-1)), der = enPanel(() => pausa._lado(1), () => menu.lado(1));
  input.on('PadLeft', () => (started ? input.handlers.GearDown() : izq())); input.on('PadRight', () => (started ? input.handlers.GearUp() : der()));
  // Los navegadores solo dejan sonar después de un gesto: el primer clic o tecla enciende el audio (y la música de la portada).
  const unlock = () => audio.start();
  addEventListener('pointerdown', unlock, { once: true }); addEventListener('keydown', unlock, { once: true });
  const snd = { animal: 'colocolo', slide: 0, speed: 0, grounded: true, flying: false, flap: 0, swimming: false, altitude: 0, snow: false, water: 0, storm: 0, rain: 0, night: 0, rush: 0, menu: true };
  let water = 0, waterTick = 0, dustBright = 1;

  // Resolución adaptativa: si el equipo no da, se baja la densidad de píxeles antes que los cuadros por segundo.
  // Con el cronómetro de GPU (Chrome y Edge) se mide cuánto cuesta de verdad dibujar cada cuadro; sin él, se estima por fps.
  const MIN_SCALE = 0.5, gl = renderer.getContext(), tq = gl.getExtension('EXT_disjoint_timer_query_webgl2'), queries = [];
  let intro = null; // la introducción (intro.js); mientras está activa, ella pone la cámara
  let scale = 1, frames = 0, acc = 0, fps = 60, labelTick = 0, started = false, sink = 0, stalled = false, pendingResize = true, slow = 0, fast = 0, lastW = 0, lastH = 0;
  const gpuL = []; let gpuMs = 0, gpuN = 0, gpuLast = 0, cap = 60, dropFps = 0, dropFrom = 1;
  // Punto de partida prudente (~2 megapíxeles): medido en una gráfica integrada, el cuadro cuesta ~11 ms por megapíxel.
  // Si la GPU da para más, el cronómetro sube la resolución en un par de segundos; partir de arriba son segundos de tirones.
  if (!tq && !quality.antialias) terrain.setLodBias(0.86); // sin cronómetro y en gráfica integrada: malla algo más liviana de entrada
  if (tq) scale = Math.min(1, Math.max(MIN_SCALE, Math.sqrt(2.0e6 / (innerWidth * innerHeight * Math.min(devicePixelRatio, quality.maxPixelRatio) ** 2))));
  const ampliada = () => !!window.visualViewport && visualViewport.scale > 1.01 && innerWidth > innerHeight === lastW > lastH;
  const resize = () => {
    // Con la página ampliada por pellizco, algunos navegadores achican innerWidth: el lienzo sigue siendo el mismo.
    if (!lastW || !ampliada()) { lastW = innerWidth; lastH = innerHeight; }
    const w = lastW, h = lastH;
    renderer.setPixelRatio(Math.min(devicePixelRatio, quality.maxPixelRatio) * scale);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // En el menú, el animal queda a la derecha de las opciones o, en vertical, sobre ellas.
    if (started || intro?.activa) camera.clearViewOffset(); else camera.setViewOffset(w, h, w > h ? -w * 0.2 : 0, w > h ? 0 : h * 0.2, w, h);
    // En pantallas verticales se abre el campo vertical para no perder visión hacia los lados.
    player.baseFov = Math.min(88, Math.max(60, (2 * Math.atan(Math.tan((34 * Math.PI) / 180) / camera.aspect) * 180) / Math.PI));
    camera.updateProjectionMatrix();
    env.pu.uPx.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  // Redimensionar un canvas WebGL lo borra. Si se hace después de dibujar, ese cuadro se ve negro: por eso
  // aquí solo se marca, y el cambio se aplica al comienzo del cuadro siguiente, justo antes de dibujar.
  const askResize = () => { pendingResize = true; };
  addEventListener('resize', askResize); addEventListener('orientationchange', askResize); resize();

  const clock = new THREE.Clock(), pausa = (ui.pausa = new Pausa({ ui, input, player, audio }));
  const idle = { move: { x: 0, y: 0 }, boost: false, lastLook: -10, pointers: new Map() };
  // En cada corte de la introducción la cámara salta de lugar, y lo que se arma de a poco alrededor de ella llegaría tarde. Aquí se pone todo
  // antes de dibujar ese cuadro: las piezas ya se armaron en el ensayo (intro.js), así que solo se copian. `intro.corte`: ms que puede tomar.
  const alCorte = () => {
    const t0 = performance.now(), tope = intro.corte; if (!tope) return; intro.corte = 0; const antes = turno.apuro; turno.apuro = 20;
    for (let n = 0, quieto = 0; n < 400 && quieto < 2 && performance.now() - t0 < tope; n++) {
      const t = performance.now();
      for (const m of [conjuntos, canchas, monumentos, equip, emblemas, estac, ferias, campo, plazas, bordes, servicentros, autopistas, defensas, paisaje, cerros, cuadra, props.lejos, ...(intro.alto ? [] : [calle, roadside])]) if (m) m.update(camera, m === conjuntos || m === cuadra ? env.elevation : undefined);
      props.update(camera, 0); quieto = performance.now() - t < 2 ? quieto + 1 : 0;
    }
    if (intro.gente) for (let n = 0; n < 12; n++) { if (n === 11) for (const l of [vida.gente, vida.autos?.lista]) for (const g of l || []) g.pres = 1; vida.update(0.1, camera, player, env.elevation); } // nadie a medio aparecer
    turno.apuro = antes; intro.tardo = performance.now() - t0;
  };
  const frame = () => {
    if (!pausa.corre()) return;
    const raw = clock.getDelta(), dt = Math.min(raw, 0.1), t = clock.elapsedTime;
    if (raw > 0.4 || document.hidden) stalled = true; // pestaña en segundo plano: el navegador frena los cuadros, no es lentitud real
    // Al girar el teléfono, el evento de orientación a veces llega antes de que cambien las medidas: se comparan en cada cuadro.
    if ((innerWidth !== lastW || innerHeight !== lastH) && !ampliada()) pendingResize = true;
    if (pendingResize) { pendingResize = false; resize(); }
    turno.empieza(dt, player.x, player.z);
    const io = input.poll(dt);
    let fp = false; const cine = intro?.activa, vivo = started || cine, abajo = started || (cine && !intro.alto); // vivo: se ve el mundo y no la portada
    if (cine) { intro.mueve(raw); fp = !intro.conAnimal; }
    else if (started) fp = ui.historia ? ui.historia.mueve(dt, io, camera) : player.update(dt, performance.now() / 1000, input, io, camera);
    else { // portada: la cámara gira lento alrededor del gato
      player.camYaw += dt * 0.05;
      player.update(dt, 0, idle, { lookX: 0, lookY: 0, zoom: 0, jump: false }, camera);
    }
    if (urban && !fp) urban.despeja(camera, player.x, player.y + 0.4 * player.size, player.z);
    cat.root.visible = !fp;
    sink += ((player.swimming ? 0.21 * player.size + Math.sin(t * 2.4) * 0.015 : 0) - sink) * (1 - Math.exp(-dt * 6));
    cat.update(dt, t, { x: player.x, y: player.y - sink, z: player.z, heading: player.heading + player.trickY, speed: player.speed, normal: player.normal, airborne: !player.grounded, vy: player.vy, flap: player.flap, turn: player._turn, spin: player.spin + player.trickP, tuck: player.tricking ? 1 : 0 });
    // Polvo: al correr fuerte, al resbalar y al rodar. Sobre la nieve es blanco; en el agua no hay.
    if (started && player.grounded && !player.swimming && !player.flying) {
      const snowy = player.y > env.snowLine + 60; dustBright = snowy ? 1.9 : 1;
      const rate = (player.tumble > 0 ? 60 : 0) + player.slide * 45 + (player.speed > 11 ? Math.min(70, player.speed * 0.9) : 0);
      if (rate > 0) speedfx.trail(dt, rate, player.x, player.y + 0.04, player.z, player.vx * 0.25, player.vz * 0.25, (0.14 + 0.2 * player.size) * (1 + player.rush * 2.5), dustBright);
    }
    speedfx.updateDust(dt);
    const groundY = hf.height(player.x, player.z), agl = player.y - groundY;
    // La sombra de contacto solo existe cerca del suelo: un cóndor a 300 m no deja una mancha bajo él.
    terrain.uniforms.uCatPos.value.set(player.x - camera.position.x, agl > 6 ? 1e6 : groundY - camera.position.y, player.z - camera.position.z);
    const nowS = performance.now() / 1000;
    const faro = ui.historia?.faro;
    if ((beacon.visible = ui.historia ? !!faro : nowS < beaconUntil)) {
      if (faro) beacon.position.copy(faro);
      const s = Math.min(60, Math.max(1, Math.hypot(beacon.position.x - camera.position.x, beacon.position.z - camera.position.z) / 500)); // de lejos se ensancha, para no perderse
      beacon.scale.set(s, 2600, s); beacon.material.uniforms.uFade.value = Math.min(1, (beaconUntil - nowS) / 1.5);
      if (faro) { const d = Math.hypot(faro.x - player.x, faro.z - player.z), a = 0.07 * Math.max(1, d / 60); beacon.scale.set(a, 260, a); beacon.material.uniforms.uFade.value = Math.min(1, Math.max(0, (d - 5) / 15)); } // delgada, y de cerca se apaga
    }
    // Sonido: el estado del mundo que escucha el animal. El agua cercana se muestrea dos veces por segundo.
    if ((waterTick -= dt) <= 0) {
      waterTick = 0.5; let n = 0;
      for (let i = 0; i < 8; i++) { const a = i * 0.785, r = i & 1 ? 40 : 16; if (agua.hay(player.x + Math.cos(a) * r, player.z + Math.sin(a) * r)) n++; }
      water = Math.max(player.swimming ? 1 : 0, n / 8) * Math.max(0, 1 - agl / 120);
    }
    snd.animal = player.animal.persona ? 'puma' : player.animal.id; snd.speed = player.animal.ruedas || ui.historia?.viaje ? 0 : player.speed; // la persona pisa con el paso pesado
    snd.grounded = player.grounded; snd.flying = player.flying; snd.flap = player.flap; snd.swimming = player.swimming;
    snd.altitude = player.y; snd.snow = player.y > env.snowLine + 120; snd.water = water; snd.storm = env.storm; snd.rain = env.storm > 0.3 && !env.snowingHere ? env.storm : 0;
    snd.night = city.uniforms.uNight.value; snd.rush = player.rush; snd.menu = !vivo; snd.slide = player.slide;
    snd.city = !!(urban && urban.dentro(player.x, player.z));
    if (cine) intro.oye(snd);
    audio.update(dt, snd);
    env.update(camera, t, dt);
    // Las sombras del relieve se recalculan (en un worker) solo cuando el sol se movió.
    if (shadowDirty && t - shadowAt > 0.3) { shadows.start(env.uniforms.uSunDir.value); shadowDirty = false; shadowAt = t; }
    cat.shade.value += (shadows.at(player.x, player.z) - cat.shade.value) * (1 - Math.exp(-dt * 8));
    city.update(camera, env.elevation);
    if (conjuntos) conjuntos.update(camera, env.elevation);
    if (infra) infra.update(camera);
    defensas?.update(camera);
    objetos?.update(camera); descuido?.update(camera);
    if (abajo) calle?.update(camera); // abajo: la cámara anda cerca de la calle; las tomas altas de la introducción no gastan en veredas ni postes
    vivas?.update(camera);
    autopistas?.update(camera);
    if (!cine) fauna?.update(camera, player, dt);
    servicentros?.update(camera);
    rieles?.update(camera, dt);
    aeropuerto?.update(camera, dt);
    if (vivo) canchas?.update(camera);
    if (vivo) monumentos?.update(camera);
    if (vivo) equip?.update(camera);
    if (vivo) emblemas?.update(camera);
    if (vivo) estac?.update(camera);
    if (vivo) ferias?.update(camera);
    if (vivo) campo?.update(camera);
    if (vivo) plazas?.update(camera);
    if (vivo) { if (bordes) bordes.update(camera); else if (pideBordes) pideBordes(); }
    if (abajo) altura?.update(camera, env);
    if (vivo) { if (miradores) miradores.update(camera, dt); else if (pideMiradores) pideMiradores(); }
    if (rio) rio.update(camera, dt, env.year, env.storm);
    if (vivo) npcs.update(cine ? { x: player.x, y: player.y + 1000, z: player.z } : player, camera); // en la introducción nadie se pone a conversar
    if (paisaje) paisaje.update(camera);
    if (urban) urban.update(camera, env.elevation);
    if (vivo && pideTransito) pideTransito();
    if (!cine || intro.gente) vida.update(dt, camera, player, env.elevation);
    if (teselas) teselas.update(player, camera, dt, env.elevation);
    speedfx.update(camera, player.vx, player.vy, player.vz, started && !fp ? player.rush : player.rush * 0.6, dt, player.kick);
    requestCarve(player);
    if (sat) sat.update(dt, camera.position.x, camera.position.z, player.speed);
    poniente?.acerca(player.x);
    if (zones) zones.update(renderer, player.x, player.z);
    overlay.update(renderer, camera.position);
    terrain.update(camera);
    if (cuadra) cuadra.update(camera, env.elevation);
    armas.update(camera, env.elevation); plazaNunoa.update(camera, env.elevation);
    if (vivo) { if (abajo) roadside.update(camera); hitos.update(player.x, player.z); refugios.update(player.x, player.z); plaza.update(player.x, player.z); cultura.update(player.x, player.z); puentePiso.update(player.x, player.z); cerros?.update(camera); }
    props.nearU.value = fp || cine ? 2.3 : Math.hypot(camera.position.x - player.x, camera.position.y - player.y, camera.position.z - player.z) * 0.92;
    props.update(camera, player.speed); props.accesos?.update(); props.lejos?.update(camera); sombras?.update(renderer, camera);
    if (cine) alCorte();
    let q = null;
    if (tq && queries.length < 6) { q = gl.createQuery(); gl.beginQuery(tq.TIME_ELAPSED_EXT, q); }
    renderer.render(scene, camera);
    speedfx.post(renderer); if (cine) intro.retrata();
    if (q) { gl.endQuery(tq.TIME_ELAPSED_EXT); queries.push(q); }
    while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) { // el resultado llega uno o dos cuadros después
      const done = queries.shift();
      if (!gl.getParameter(tq.GPU_DISJOINT_EXT)) gpuL.push(gl.getQueryParameter(done, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(done);
    }

    if (started) {
      if (ui.historia) ui.historia.update(dt);
      else { progress.update(dt); senderos.update(dt); mirador.update(dt, camera); }
      signs.update(dt, player.x, player.z, camera);
      comercios.update(dt, player.x, player.z, camera);
      if (player.offroad && (offT -= dt) <= 0) { offT = 9; ui.toast('Turbo e Híper solo corren por caminos: el cerro se sube a pata', 3200); }
      streetNames.update(dt, player.x, player.z, Math.sin(player.camYaw), Math.cos(player.camYaw), player.speed);
      if ((labelTick -= dt) <= 0) { labelTick = 0.25; labels.refresh(camera); }
      labels.update(camera, lastW, lastH);
      letreros.update(dt, player.x, player.z, camera);
      barrio?.update(camera);
      carteles?.update(camera);
      ui.update(dt, camera);
    } else if (cine && (intro.gente || !intro.parte)) { signs.update(dt, player.x, player.z, camera); comercios.update(dt, player.x, player.z, camera); letreros.update(dt, player.x, player.z, camera); carteles?.update(camera); }
    frames++; acc += dt;
    if (acc >= 1) {
      fps = frames / acc; frames = 0; acc = 0;
      let next = scale;
      { const tope = 3 * [...gpuL].sort((a, b) => a - b)[gpuL.length >> 1]; for (const v of gpuL) if (v <= tope) { gpuMs += v; gpuN++; } gpuL.length = 0; } // un cuadro suelto larguísimo no dice cuánto cuesta la vista: bajaba la resolución sin motivo
      if (gpuN >= 8 && !stalled) {
        // Con cronómetro: el costo es casi proporcional a los píxeles, así que la resolución va directo a la que cabe en
        // el presupuesto (12,5 ms: 60 cuadros con holgura) en vez de tantear de a poco. Y un navegador que limita a 30
        // cuadros (ahorro de batería) no la hace bajar sin motivo, que era lo que dejaba la imagen borrosa.
        const g = (gpuLast = gpuMs / gpuN);
        // En vistas de montaña lo caro no son los píxeles sino los triángulos del relieve (hasta 800 mil): ahí bajar la
        // resolución no arregla nada y solo emborrona. Primero se suelta malla, que casi no se nota (el detalle fino va
        // en el sombreado), y recién después resolución. Al recuperar, en el orden inverso.
        if (g > 14.5) {
          if (terrain.stats.tris > 260000 && terrain.lodBias > 0.79) terrain.setLodBias(terrain.lodBias * 0.9);
          else next = Math.max(MIN_SCALE, scale * Math.min(0.96, Math.max(0.7, Math.sqrt(12.5 / g))));
        } else if (g < 9.5) {
          if (scale < 1) next = Math.min(1, scale * Math.min(1.25, Math.max(1.04, Math.sqrt(11.5 / g))));
          else if (terrain.lodBias < 1) terrain.setLodBias(terrain.lodBias * 1.06);
        }
      } else if (!tq && !stalled) {
        // Sin cronómetro: por cuadros por segundo, con histéresis (2 s lento para bajar, 4 s rápido para subir). Si bajar
        // la resolución no sube los cuadros, el límite no es la GPU (pantalla o navegador a 30 Hz): se devuelve la
        // resolución y ese ritmo pasa a ser el techo esperado.
        if (dropFps && fps < dropFps * 1.07) { cap = fps; next = dropFrom; }
        dropFps = 0;
        slow = fps < Math.min(40, cap * 0.8) ? slow + 1 : 0; fast = fps > Math.min(56, cap * 0.93) ? fast + 1 : 0;
        if (next === scale) {
          if (slow >= 2) { dropFps = fps; dropFrom = scale; next = Math.max(MIN_SCALE, scale * 0.88); }
          else if (fast >= 4 && scale < 1) next = Math.min(1, scale * 1.1);
        }
      }
      gpuMs = gpuN = 0;
      if (Math.abs(next - scale) > 0.004) { scale = next; slow = fast = 0; pendingResize = true; }
      stalled = false;
      $('#stats').textContent = `${fps.toFixed(0)} fps${gpuLast ? ` · GPU ${gpuLast.toFixed(1)} ms` : ''} · ${(terrain.stats.tris / 1000).toFixed(0)} mil triángulos · relieve a ${quality.tier === 'hi' ? 34 : 68} m · escala de render ${(scale * 100).toFixed(0)} %`;
    }
  };
  const listos = Promise.all([...antes, renderer.compileAsync(scene, camera)]); // la segunda pasada suma lo creado después (animal, personajes)
  const avance = setInterval(() => {
    const p = renderer.info.programs, n = p.filter((x) => x.isReady()).length;
    menu.avance(0.7 + (0.3 * n) / p.length);
  }, 200);
  await Promise.race([listos, new Promise((r) => setTimeout(r, 60000))]).catch((e) => console.warn('[sombreadores]', e)); // si algo falla, compila al dibujar, como antes
  clearInterval(avance);

  // Lo que aparece por primera vez con el juego andando se dibuja recién cuando su programa está compilado: compilarlo al dibujar
  // detenía el juego 270 a 470 ms en una gráfica integrada. `espera` es un agregado nuestro a vendor/three (busca y.espera).
  if (new URLSearchParams(location.search).get('espera') !== '0') renderer.espera = camera;
  renderer.setAnimationLoop(frame);
  // Calles interiores, estacionamientos, ciclovías y senderos: recién con el juego andando; opcional (?interiores=0 los apaga).
  if (new URLSearchParams(location.search).get('interiores') !== '0') fetch(new URL('../data/interiores.bin', import.meta.url)).then((r) => (r.ok ? new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : null)).then((d) => d && overlay.setInteriores(d)).catch((e) => console.warn('[interiores]', e));
  // De a uno, para no quitarle procesador al juego.
  (async () => {
    for (const { g, padre } of despues) {
      try { await renderer.compileAsync(g, camera, scene); } catch (e) { console.warn('[sombreadores]', e); }
      padre.add(g);
    }
  })();
  window.__juego = { plazaNunoa, armas, cuadra, vida, npcs, urban, teselas, frame, senderos, mirador, sat, streetNames, progress, signs, comercios, roadside, hitos, refugios, speedfx, zones, carve, carveState, infra, paisaje, props, scene, shadows, city, player, terrain, hf, env, renderer, camera, overlay, labels, ui, get cat() { return cat; }, models, setAnimal, audio, quality, input, start: () => $('#start').click() };
  window.__juego.entera = entera; Object.defineProperty(window.__juego, 'intro', { get: () => intro }); window.__juego.conjuntos = conjuntos; window.__juego.sombras = sombras;

  $('#intro').classList.add('ready'); $('#bar').hidden = true; $('#status').textContent = '';
  window.__juego.letreros = letreros;
  window.__juego.autopistas = autopistas;
  window.__juego.objetos = objetos;
  window.__juego.vivas = vivas;
  window.__juego.fauna = fauna;
  window.__juego.servicentros = servicentros;
  window.__juego.canchas = canchas;
  window.__juego.monumentos = monumentos;
  window.__juego.rieles = rieles;
  window.__juego.aeropuerto = aeropuerto;
  window.__juego.equip = equip;
  window.__juego.emblemas = emblemas;
  window.__juego.carteles = carteles; window.__juego.signs = signs;
  window.__juego.estac = estac;
  window.__juego.ferias = ferias;
  window.__juego.calle = calle;
  window.__juego.campo = campo;
  window.__juego.plazas = plazas; window.__juego.altura = altura;
  window.__juego.cerros = cerros;
  yaHayBoton();
  activaCache(pedidosWorker);
  const grande = quality.xl && manifest.tiers[quality.tier].imgXL; // con el ahorro de datos del navegador, solo si se pide (?img=xl)
  if (grande && (!navigator.connection?.saveData || new URLSearchParams(location.search).get('img') === 'xl')) detalleLejano(renderer, tex.coreAlb, new URL('../data/' + grande.file, import.meta.url), () => zones.loading.size + zones.queue.length > 0).then((ok) => { window.__juego.detalle = ok; });
  // La introducción: sola la primera vez que se entra, y con su botón del menú. Si falla, se sigue al juego.
  let viendo = false;
  const traeIntro = () => import('./intro.js').then((m) => { intro ||= new m.Intro({ player, env, zones, props, hf, camera, audio, manifest, input, renderer, speedfx, sat, roadside, scene, vida, shadows, ocupado: () => carveState.busy, pone: ponPersonaje, prepara: (id) => { if (!models[id]) { models[id] = makeModel(id); models[id].root.visible = false; scene.add(models[id].root); } } }); intro.baja(); });
  const conIntro = async () => { // true si se vio: queda el telón puesto y hay que abrirlo
    viendo = true; audio.start();
    try {
      await traeIntro(); ui.toggle(null); menu.cierra(); pendingResize = true; await intro.ve(); pendingResize = true; return true;
    } catch (e) { console.warn('[intro]', e); if (intro?.activa) intro.salta(); intro?.abre(0); return false; } finally { viendo = false; }
  };
  if (menu.tocaIntro()) traeIntro().catch((e) => console.warn('[intro]', e));
  menu.alIntro = async () => { if (started || viendo) return; if (await conIntro()) intro.abre(3); menu.abre(); };
  const juega = () => {
    started = true; pendingResize = true; ui.toggle(null); menu.cierra(); $('#hud').hidden = false; audio.start(); audio.play('discover', { gain: 0.6 });
    recorrido.comienza(); ui.intro(); recorrido.presenta(); canvas.focus();
  };
  $('#start').addEventListener('click', () => {
    if (started || viendo) return;
    if (menu.tocaIntro()) conIntro().then((vista) => { if (vista) { recorrido.elige(recorrido.inicio); intro.abre(); } juega(); }); else juega();
  });
  // Modo historia: se baja la primera vez que se aprieta su botón.
  let historia = null, entrando = false;
  menu.alHistoria = async () => {
    if (started || entrando) return;
    entrando = true;
    try {
      const { Historia } = await import('./historia.js'); if (started || viendo) { entrando = false; return; }
      const vista = menu.tocaIntro() && await conIntro();
      historia ||= new Historia({ ui, labels, player, input, audio, env, hf, vida, props, equip, zones, scene, camera, manifest, shadows, pone: ponPersonaje });
      started = true; pendingResize = true; ui.toggle(null); menu.cierra(); $('#hud').hidden = false; audio.start(); canvas.focus();
      historia.entra(); window.__juego.historia = historia; if (vista) intro.abre(0); // su telón ya tapa
    } catch (e) { console.warn('[historia]', e); if (menu.espera) menu._espera(false); $('#status').textContent = 'No se pudo abrir el modo historia: revisa tu conexión y prueba de nuevo.'; }
    entrando = false;
  };
  // Desde la pausa: guarda dónde quedó y vuelve al menú, sin recargar la página.
  ui.alMenu = () => {
    const libre = !ui.historia; pausa.sigue(); if (!libre) historia.sale();
    if (mirador.q) mirador.end(true); ui.death(null); ui.queue.length = 0; ui.closeCard();
    ui.started = started = false; pendingResize = true; player.firstPerson = input.auto = false; $('#hud').hidden = true;
    recorrido.alMenu(libre); menu.abre();
  };
  if (menu.queda(ui)) menu.modo === 'historia' ? menu.alHistoria() : $('#start').click(); // apretó Jugar mientras cargaba
}
boot().catch(fail);
