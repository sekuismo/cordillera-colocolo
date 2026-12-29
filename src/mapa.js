// El mapa grande, con Leaflet (vendor/leaflet): acercar, arrastrar, buscar y viajar a cualquier punto. Se baja recién la
// primera vez que se abre. Abajo va siempre la imagen propia (data/mapa.webp); encima, las calles de OpenStreetMap o la foto
// aérea de Esri, que se piden en vivo: sin internet, el mapa sigue sirviendo con la imagen propia.
import { ESRI_KEY } from './config.js';

const $ = (s) => document.querySelector(s), RAIZ = new URL('../', import.meta.url);
const plano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const seguro = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const TIPO = { cumbres: 'Cumbre', localidades: 'Comuna o pueblo', agua: 'Agua', lugares: 'Lugar', relieve: 'Relieve' };

function carga() {
  if (window.L?.map) return Promise.resolve(window.L);
  return new Promise((ok, mal) => {
    const c = document.createElement('link'); c.rel = 'stylesheet'; c.href = new URL('vendor/leaflet/leaflet.css', RAIZ).href;
    document.head.prepend(c); // antes que los estilos del juego, que así mandan
    const s = document.createElement('script'); s.src = new URL('vendor/leaflet/leaflet.js', RAIZ).href;
    s.onload = () => ok(window.L); s.onerror = () => { s.remove(); c.remove(); mal(new Error('leaflet')); };
    document.head.appendChild(s);
  });
}

export async function creaMapa(ui) { return new Mapa(ui, await carga()); }

class Mapa {
  constructor(ui, L) {
    Object.assign(this, { ui, L }); const m = ui.m, C = m.core;
    this.ll = (x, z) => [C.north - z / m.mPerDegLat, C.west + x / m.mPerDegLon];
    this.xz = (p) => [(p.lng - C.west) * m.mPerDegLon, (C.north - p.lat) * m.mPerDegLat];
    const map = (this.map = L.map('mapa', { keyboard: false, zoomControl: false, minZoom: 8, maxZoom: 19, maxBounds: [[C.south - 0.25, C.west - 0.5], [C.north + 0.25, C.east + 0.3]], maxBoundsViscosity: 0.9 }));
    map.attributionControl.setPrefix('<a href="https://leafletjs.com" target="_blank" rel="noopener">Leaflet</a>');
    L.control.zoom({ zoomInTitle: 'Acercar', zoomOutTitle: 'Alejar' }).addTo(map);
    map.createPane('fondo').style.zIndex = 150;
    L.imageOverlay(new URL('data/' + m.map, RAIZ).href, [[C.south, C.west], [C.north, C.east]], { pane: 'fondo' }).addTo(map);
    const calles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>' });
    const foto = ESRI_KEY ? L.tileLayer(`https://ibasemaps-api.arcgis.com/arcgis/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?token=${ESRI_KEY}`, { maxZoom: 19, attribution: 'Powered by <a href="https://www.esri.com" target="_blank" rel="noopener">Esri</a> · Esri, Vantor, Earthstar Geographics y la comunidad GIS' })
      : L.layerGroup([], { attribution: 'Copernicus Sentinel, EOX' });
    const capas = { Calles: calles, Foto: foto }, cual = capas[ui.saved.mapa] ? ui.saved.mapa : 'Calles'; capas[cual].addTo(map);
    L.control.layers(capas, null, { collapsed: false }).addTo(map);
    const botones = L.control({ position: 'topright' });
    botones.onAdd = () => {
      const d = L.DomUtil.create('div', 'leaflet-bar mapa-botones'); L.DomEvent.disableClickPropagation(d);
      for (const [t, f] of [['Dónde estoy', () => this.aqui()], ['Ver todo', () => this.todo()]]) { const b = L.DomUtil.create('button', '', d); b.type = 'button'; b.textContent = t; b.addEventListener('click', f); }
      return d;
    };
    botones.addTo(map);
    // hasta dónde se juega: lo de afuera va oscurecido
    const E = 1700, P = (this.borde = ui.player.poniente), r = [[E, E], [C.sizeX - E, E], [C.sizeX - E, C.sizeZ - E], [E, C.sizeZ - E], ...(P ? [[E, P.z1], [P.x0, P.z1], [P.x0, P.z0], [E, P.z0]] : [])].map(([x, z]) => this.ll(x, z));
    L.polygon([[[-60, -110], [-60, -30], [0, -30], [0, -110]], r], { color: '#ffc83d', weight: 2, fillColor: '#0d1216', fillOpacity: 0.55, interactive: false }).addTo(map);
    const b = ui.border; // límite con Argentina
    if (b) for (let k = 0; k < b.types.length; k++) { const l = []; for (let i = b.offsets[k]; i < b.offsets[k + 1]; i++) l.push(this.ll(b.coords[i * 2], b.coords[i * 2 + 1])); L.polyline(l, { color: '#ff5a46', weight: 2, dashArray: '8 6', interactive: false }).addTo(map); }
    // nombres: sobre la foto hacen falta; el mapa de calles ya trae los suyos
    this.nombres = [8, 10, 12].map(() => L.layerGroup());
    for (const it of ui.labels.items) {
      if (it.far || !(it.group === 'localidades' ? it.rank <= 2 : it.group === 'cumbres' && it.rank <= 1)) continue;
      this._punto(it.x, it.z, it.name, L.marker(this.ll(it.x, it.z), { icon: L.divIcon({ className: 'mapa-nombre g-' + it.group, html: `<span>${seguro(it.name)}</span>`, iconSize: [0, 0] }) })).addTo(this.nombres[it.group === 'cumbres' ? 2 : it.rank]);
    }
    this.lugares = ui.lugares.map((l) => this._punto(l.lx ?? l.x, l.lz ?? l.z, l.n, L.circleMarker(this.ll(l.x, l.z), { radius: 6, weight: 2, color: '#1c1407', fillOpacity: 1, bubblingMouseEvents: false }).bindTooltip(seguro(l.n))).addTo(map));
    this.meta = L.circleMarker([0, 0], { radius: 11, weight: 3, color: '#ffc83d', fill: false, interactive: false }).addTo(map);
    this.linea = L.polyline([], { color: '#ffc83d', weight: 2, dashArray: '6 6', interactive: false }).addTo(map);
    this.alfiler = L.circleMarker([0, 0], { radius: 9, weight: 3, color: '#1c1407', fillColor: '#ffc83d', fillOpacity: 1, interactive: false });
    this.yo = L.marker([0, 0], { interactive: false, zIndexOffset: 1000, icon: L.divIcon({ className: 'mapa-yo', iconSize: [34, 34], html: '<svg viewBox="-20 -20 40 40"><path d="M0-15 11 12 0 6-11 12z" fill="#ffc83d" stroke="#1c1407" stroke-width="2.5" stroke-linejoin="round"/></svg>' }) }).addTo(map);
    this.flecha = null;
    map.on('click', (e) => { const [x, z] = this.xz(e.latlng); this.destino(x, z); });
    map.on('zoomend', () => this._nombres()); map.on('baselayerchange', (e) => { ui.saved.mapa = e.name; ui.save(); this._nombres(); });
    this.capas = capas; this._buscador(); this.aqui(12); this._nombres();
    new ResizeObserver(() => map.invalidateSize({ animate: false })).observe($('#mapa'));
  }
  _punto(x, z, nombre, m) { return m.on('click', () => this.destino(x, z, nombre, true)); }
  _nombres() {
    const z = this.map.getZoom(), on = !this.map.hasLayer(this.capas.Calles);
    this.nombres.forEach((g, i) => { const si = on && z >= [8, 10, 12][i]; if (si !== this.map.hasLayer(g)) si ? g.addTo(this.map) : g.remove(); });
  }
  abre() {
    const u = this.ui; this.map.invalidateSize({ animate: false }); this.suelta(); u.lugares.forEach((l, i) => this.lugares[i].setStyle({ fillColor: u.seen.has(l.id) ? '#ffc83d' : '#fff' }));
    this.cuadro(); if (!this.map.getBounds().contains(this.ll(u.player.x, u.player.z))) this.aqui();
    $('#mapa-buscar').value = ''; this._lista([]);
  }
  aqui(z) { const p = this.ui.player; this.map.setView(this.ll(p.x, p.z), z || Math.max(this.map.getZoom(), 12)); }
  todo() { const C = this.ui.m.core, P = this.borde; this.map.fitBounds([this.ll(P ? P.x0 : 0, 0), this.ll(C.sizeX, C.sizeZ)]); }
  // Lo que cambia mientras está abierto: dónde va el animal y hacia dónde mira.
  cuadro() {
    const p = this.ui.player, a = this.ll(p.x, p.z), n = this.ui.nextPlace;
    this.yo.setLatLng(a); this.flecha ||= this.yo.getElement()?.firstChild; if (this.flecha) this.flecha.style.transform = `rotate(${(Math.PI - p.heading).toFixed(2)}rad)`;
    if (n) this.meta.setLatLng(this.ll(n.x, n.z)); this.meta.setStyle({ opacity: n ? 1 : 0 });
    if (this.a) this.linea.setLatLngs([a, this.ll(this.a.x, this.a.z)]);
  }
  suelta() { this.a = this.ui.target = null; this.alfiler.remove(); this.linea.setLatLngs([]); $('#map-go').hidden = true; $('#map-hint').textContent = 'Toca cualquier punto para viajar ahí, o búscalo arriba.'; }
  // exacto: un lugar con su punto de llegada; si no, se llega a la calle más cercana.
  destino(x, z, nombre = null, exacto = false) {
    const u = this.ui, p = u.player, [a, b] = p._limite(x, z, true), fuera = Math.hypot(a - x, b - z) > 30;
    this.a = u.target = { x: a, z: b, name: nombre, exacto }; this.alfiler.setLatLng(this.ll(a, b)).addTo(this.map); this.cuadro();
    const km = Math.hypot(a - p.x, b - p.z) / 1000, near = nombre ? null : u.labels.nearest(a, b);
    $('#map-hint').textContent = fuera ? 'Hasta ahí no llega el juego: te dejo en el borde.' : `${nombre || (near ? 'Cerca de ' + near.name : 'Este punto')} · a ${km < 1 ? Math.round(km * 1000) + ' m' : km.toFixed(km < 10 ? 1 : 0) + ' km'}`;
    $('#map-go').hidden = false;
  }
  viaja() {
    const t = this.a; if (!t) return;
    const c = t.exacto ? null : this.ui.player.calle?.(t.x, t.z, this.map.getZoom() < 14 ? 120 : 40);
    this.ui.travel(c ? c.x : t.x, c ? c.z : t.z, t.name, c?.yaw);
  }
  // Con el control: salta al pueblo o lugar más cercano en esa dirección.
  salta(dx, dz) {
    const u = this.ui, d = this.a || u.player, C = u.m.core; let mejor = null, bc = Infinity;
    for (const t of u.labels.items.filter((t) => !t.far && t.group === 'localidades' && t.rank <= 2 && t.x > 0 && t.z > 0 && t.x < C.sizeX && t.z < C.sizeZ).concat(u.lugares)) {
      const x = t.x - d.x, z = t.z - d.z, a = x * dx + z * dz, b = Math.abs(x * dz - z * dx); if (a < 400 || b > a * 1.2) continue;
      if (a + b * 2 < bc) { bc = a + b * 2; mejor = t; }
    }
    if (!mejor) return;
    this.destino(mejor.lx ?? mejor.x, mejor.lz ?? mejor.z, mejor.n || mejor.name, !!mejor.id); this.map.panTo(this.ll(mejor.x, mejor.z));
  }

  // ---------- buscar ----------
  // Mientras se escribe, solo en los nombres que trae el juego. Las direcciones se piden a OpenStreetMap recién al apretar Enter.
  _buscador() {
    const f = $('#mapa-busca'), i = $('#mapa-buscar'), u = this.ui;
    this.todos = u.lugares.map((l) => ({ n: l.n, t: 'Lugar de la guía', x: l.lx ?? l.x, z: l.lz ?? l.z, e: true, r: 0 }));
    const ya = new Set(this.todos.map((t) => plano(t.n)));
    for (const it of u.labels.items) if (!it.far && it.kind !== 'region' && !ya.has(plano(it.name))) this.todos.push({ n: it.name, t: TIPO[it.group] || 'Lugar', x: it.x, z: it.z, e: false, r: it.rank });
    for (const t of this.todos) t.p = plano(t.n);
    i.addEventListener('input', () => this._lista(this._propios(i.value)));
    f.addEventListener('submit', (e) => { e.preventDefault(); this._direccion(i.value); });
  }
  _propios(q) {
    q = plano(q); if (q.length < 2) return [];
    return this.todos.filter((t) => t.p.includes(q)).sort((a, b) => (b.p.startsWith(q) - a.p.startsWith(q)) || a.r - b.r || a.n.length - b.n.length).slice(0, 7);
  }
  _lista(l, nota = '') {
    const ul = $('#mapa-hallado'); ul.textContent = ''; ul.hidden = !l.length && !nota;
    for (const t of l) { const li = document.createElement('li'), b = document.createElement('button'), s = document.createElement('small'); b.type = 'button'; b.textContent = t.n; s.textContent = t.t; b.appendChild(s); b.addEventListener('click', () => this._elige(t)); li.appendChild(b); ul.appendChild(li); }
    if (nota) { const li = document.createElement('li'); li.className = 'nota'; li.textContent = nota; ul.appendChild(li); }
  }
  _elige(t) { this._lista([]); $('#mapa-buscar').value = t.n; $('#mapa-buscar').blur(); this.map.setView(this.ll(t.x, t.z), Math.max(this.map.getZoom(), t.e || t.r > 1 || t.r === undefined ? 16 : 14)); this.destino(t.x, t.z, t.n, t.e); }
  async _direccion(q) {
    const propios = this._propios(q); if (q.trim().length < 3) return;
    if (propios.length && propios[0].p === plano(q)) return this._elige(propios[0]);
    const n = (this.pedido = (this.pedido || 0) + 1), ahora = performance.now(), espera = Math.max(0, (this.ultima || -1e9) + 1100 - ahora); // a lo más una consulta por segundo
    this.ultima = ahora + espera; this._lista(propios, 'Buscando la dirección…'); if (espera) await new Promise((r) => setTimeout(r, espera)); if (n !== this.pedido) return;
    const C = this.ui.m.core, P = this.borde, o = this.ll(P ? P.x0 : 0, 0)[1];
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=cl&bounded=1&accept-language=es&viewbox=${o},${C.north},${C.east},${C.south}&q=${encodeURIComponent(q)}`);
      if (!r.ok) throw new Error(r.status); const l = await r.json(); if (n !== this.pedido) return;
      const halla = l.map((d) => { const [x, z] = this.xz({ lat: +d.lat, lng: +d.lon }), a = d.display_name.split(', '); const k = /^\d/.test(a[0]) && a[1] ? 2 : 1; return { n: k === 2 ? `${a[1]} ${a[0]}` : a[0], t: a.slice(k, k + 3).join(', '), x, z, e: false }; });
      this._lista([...propios.slice(0, 2), ...halla], halla.length ? '' : 'No apareció esa dirección dentro del mapa.');
    } catch { if (n === this.pedido) this._lista(propios, 'No se pudo buscar: revisa tu conexión.'); }
  }
}
