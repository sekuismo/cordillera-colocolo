// Un audio corto por ambiente, renderizado con OfflineAudioContext con el mismo motor y director del juego, más su
// espectrograma y su nivel. Los volúmenes son los que salen en el juego con los Ajustes de fábrica.
//   node tools/sonido/render.mjs [ambiente…]   (necesita ffmpeg)
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { servir, RAIZ } from '../pruebas_gpu/servidor.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');

const SEG = 20, SR = 32000, DIR = path.join(RAIZ, 'tools/sonido/audios');
const TODOS = ['avenida', 'pasaje', 'feria', 'parque', 'rio', 'metro', 'autopista', 'obra', 'colegio', 'cerro', 'cordillera', 'fuentes', 'pasos'];
const pide = process.argv.slice(2).length ? process.argv.slice(2) : TODOS;
const PUERTO = +process.env.PUERTO || 8142, servidor = await servir(PUERTO, 'HEAD');
const nav = await chromium.launch();

async function una(amb) {
  const pag = await nav.newPage();
  pag.on('pageerror', (e) => console.log('ERR', amb, e.message));
  await pag.goto(`http://localhost:${PUERTO}/tools/sonido/render.html`);
  const b64 = await pag.evaluate(async ({ amb, SEG, SR }) => {
    const S = await import('/src/sonido/sintesis.js'), { Motor } = await import('/src/sonido/motor.js'), { Director, escenaVacia } = await import('/src/sonido/director.js');
    const c = new OfflineAudioContext(2, SEG * SR, SR), sal = c.createGain(); sal.gain.value = 0.8 * 0.8 * 0.9; sal.connect(c.destination); // maestro × efectos × ambiente
    const M = new Motor(c, sal); M.prepara();
    const D = new Director(M), E = escenaVacia();
    M.carga('_impulso', S.impulso(), S.SR); for (const n of S.NOMBRES) M.carga(n, S.genera(n), S.SR);
    const HORA = { pasaje: 17, feria: 11, parque: 9, obra: 10, colegio: 10.1, cerro: 9, cordillera: 12, metro: 19 };
    E.hora = HORA[amb] ?? 13; E.ciudad = ['cerro', 'cordillera', 'pasos'].includes(amb) ? 0 : 1;
    const P = (o, x, y, z) => { o.x = x; o.y = y; o.z = z; if ('en' in o) o.en = true; };
    if (E.peso[amb] !== undefined) E.peso[amb] = 1;
    if (amb === 'avenida') P(E.punto.avenida, 0, 0, -10);
    if (amb === 'feria') P(E.punto.feria, 4, 0, -8);
    if (amb === 'rio') P(E.punto.rio, -14, -4, -6);
    if (amb === 'autopista') P(E.punto.autopista, 60, 0, -120);
    if (amb === 'obra') P(E.punto.obra, 15, 3, -30);
    if (amb === 'colegio') P(E.punto.colegio, -10, 1, -25);
    if (amb === 'pasaje') { P(E.calle, 0, 0, -6); E.encierro = 0.55; }
    if (amb === 'metro') { P(E.via, 0, 8, -22); E.peso.avenida = 0.3; P(E.punto.avenida, 0, 0, -20); }
    // cada audio muestra pronto lo que en el juego llega cada tanto
    const lejos = -1e9;
    const paso = (t) => {
      if (amb === 'avenida' || amb === 'metro') {
        const lista = amb === 'avenida' ? [[13, -7, 0, false, 1], [-11, -11, 4, true, 2], [9, -15, 9, false, 3]] : [];
        lista.forEach(([v, z, t0, micro, id], i) => { const a = E.autos[i], x = (t - t0 - 4) * v; a.en = Math.abs(x) < 70; a.id = id; a.x = x; a.y = 0.8; a.z = z; a.vx = v; a.vz = 0; a.micro = micro; });
        if (amb === 'avenida' && t > 11 && !D._freno) { D._freno = true; E.sucesos.push({ nombre: 'frenos', x: 6, y: 1, z: -11, vol: 0.6, ref: 10 }); }
      }
      if (amb === 'pasaje' && t > 1 && !D._gas) { D._gas = true; D._movil(E, t, 'camion', -40, 1, -8, 3, 0, 19, 0.3, 10); D._movil(E, t, 'gas', -40, 1.5, -8, 3, 0, 19, 0.55, 18, 4.2); }
      if (amb === 'metro' && t > 0.5 && !D._tren) { D._tren = true; D.esp.metro = 1e9; D._movil(E, t, 'tren', -150, 8, -22, 15, 0, 19, 0.6, 22); }
      if (amb === 'fuentes') {
        const una = (k, t0, f) => { if (t >= t0 && !D['_' + k]) { D['_' + k] = true; f(); } };
        for (const k in D.esp) D.esp[k] = 1e9;
        una('c', 0.2, () => D._en(E, t, 'campana', 30, 20, -50, 0.55, 60, 5)); una('c2', 2.3, () => D._en(E, t, 'campana', 30, 20, -50, 0.55, 60, 5));
        una('s', 3, () => D._movil(E, t, 'sirena', -200, 2, -150, 22, 0, 8, 0.4, 90));
        una('a', 6, () => D._en(E, t, 'alarma', 20, 1, -15, 0.35, 15, 2));
        una('g', 8.5, () => D._en(E, t, 'gas', -10, 1, -12, 0.55, 18, 4));
        una('f', 11.3, () => D._en(E, t, 'afilador', 10, 1, -12, 0.42, 18, 4));
        E.barrera.en = t > 14 && t < 16.5; E.barrera.x = -12; E.barrera.z = -15;
        E.pileta.en = t > 16.5 && t < 18.5; E.pileta.x = 4; E.pileta.z = -6;
        E.aire.en = t > 18.5; E.aire.x = 1; E.aire.y = 2; E.aire.z = -2;
      }
      if (amb === 'pasos') {
        const i = Math.floor(t / 0.3), s = S.SUELOS[Math.floor(i / 9)];
        if (s && i !== D._i) { D._i = i; if (i % 9 < 8) M.pon(`paso_${s}${i % 3}`, { t, vol: 0.45, tono: 1, prio: 8 }); }
        return;
      }
      D.paso(t, 0.066, E);
    };
    void lejos;
    paso(0);
    for (let k = 1; k * 0.064 < SEG - 0.1; k++) c.suspend(k * 0.064).then(() => { paso(k * 0.064); c.resume(); });
    const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), o = new Int16Array(L.length * 2);
    for (let i = 0; i < L.length; i++) { o[2 * i] = Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))); o[2 * i + 1] = Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))); }
    let pico = 0, sum = 0, sat = 0; for (const a of [L, R]) for (const v of a) { pico = Math.max(pico, Math.abs(v)); sum += v * v; if (Math.abs(v) >= 0.999) sat++; }
    let bin = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 0x8000) bin += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return { pcm: btoa(bin), pico, rms: Math.sqrt(sum / (2 * L.length)), sat, voces: M.maximo };
  }, { amb, SEG, SR });
  await pag.close();
  const pcm = Buffer.from(b64.pcm, 'base64'), wav = Buffer.alloc(44);
  wav.write('RIFF', 0); wav.writeUInt32LE(36 + pcm.length, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(2, 22);
  wav.writeUInt32LE(SR, 24); wav.writeUInt32LE(SR * 4, 28); wav.writeUInt16LE(4, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(pcm.length, 40);
  const tmp = path.join(DIR, amb + '.wav'), ogg = path.join(DIR, amb + '.ogg');
  fs.writeFileSync(tmp, Buffer.concat([wav, pcm]));
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-c:a', 'libvorbis', '-b:a', '48k', ogg]);
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', tmp, '-lavfi', 'showspectrumpic=s=640x256:mode=combined:scale=log:fscale=lin', '-q:v', '5', path.join(DIR, amb + '.jpg')]);
  fs.unlinkSync(tmp);
  const db = (v) => +(20 * Math.log10(v || 1e-9)).toFixed(1);
  return { rms_dBFS: db(b64.rms), pico_dBFS: db(b64.pico), saturadas: b64.sat, voces: b64.voces, KB: +(fs.statSync(ogg).size / 1024).toFixed(1) };
}

fs.mkdirSync(DIR, { recursive: true });
const f = path.join(DIR, 'niveles.json'), R = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {};
const res = await Promise.all(pide.map(una));
pide.forEach((a, i) => { R[a] = res[i]; console.log(a, JSON.stringify(res[i])); });
fs.writeFileSync(f, JSON.stringify(R, null, 1));
await nav.close(); servidor.close();
