// Los 16 puntos donde escuchar. rumbo: 0 = norte, creciendo hacia el este. Se corre con ?dia=3 (miércoles).
const g = (lat, lon) => ({ x: Math.round((lon + 70.8) * 92700), z: Math.round((-33.05 - lat) * 110922) });
export const PUNTOS = [
  { nombre: 'Plaza de Armas (campanas de la Catedral)', ...g(-33.4378, -70.6505), hora: 11.99, rumbo: 270, espera: 'iglesia' },
  { nombre: 'Alameda', ...g(-33.4443, -70.6530), hora: 18, rumbo: 90, espera: 'avenida', camina: true },
  { nombre: 'Pasaje en Ñuñoa', ...g(-33.4600, -70.5900), hora: 17, rumbo: 0, espera: 'pasaje', camina: true },
  { nombre: 'Feria Matta Oriente', x: 16251, z: 44863, hora: 11, rumbo: 0, espera: 'feria' },
  { nombre: 'Parque Forestal', ...g(-33.4356, -70.6430), hora: 9, rumbo: 90, espera: 'parque', camina: true },
  { nombre: 'Orilla del Mapocho', ...g(-33.4330, -70.6480), hora: 16, rumbo: 0, espera: 'rio' },
  { nombre: 'Viaducto de la línea 5', x: 17225, z: 50544, hora: 19, rumbo: 270, espera: 'metro' },
  { nombre: 'Autopista a lo lejos', x: 12100, z: 45300, hora: 8, rumbo: 270, espera: 'autopista' },
  { nombre: 'Obra', x: 13985, z: 42420, hora: 10.5, rumbo: 0, espera: 'obra' },
  { nombre: 'Colegio en recreo (Liceo Comercial de Ñuñoa)', x: 18591, z: 45190, hora: 10.1, rumbo: 0, espera: 'colegio' },
  { nombre: 'Cerro San Cristóbal', ...g(-33.4200, -70.6270), hora: 9, rumbo: 90, espera: 'cerro', camina: true },
  { nombre: 'Cordillera (El Yeso)', ...g(-33.665, -70.095), hora: 13, rumbo: 0, espera: 'cordillera', camina: true },
  { nombre: 'Pileta', x: 16512, z: 43205, hora: 15, rumbo: 0, espera: 'pileta' },
  { nombre: 'Paso a nivel', x: 9573, z: 55720, hora: 8, rumbo: 0, espera: 'tren' },
  { nombre: 'Tránsito en Providencia', ...g(-33.4265, -70.6150), hora: 13, rumbo: 90, espera: 'autos' },
  { nombre: 'Bajo el viaducto de la línea 5', x: 17202, z: 50544, hora: 19, rumbo: 180, espera: 'eco', abajo: true },
];
