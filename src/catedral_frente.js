// Portadas de la Catedral, medidas sobre la foto libre citada en los créditos.
// Coordenadas locales de centro.json; d se mide desde la huella hacia la plaza.
export function catedralFrente(m, base, tono) {
  const ax = 666.45, az = 415.2, bx = 662.2, bz = 380.5, L = Math.hypot(bx - ax, bz - az);
  const tx = (bx - ax) / L, tz = (bz - az) / L, nx = .9926, nz = -.1216;
  const piedra = tono('C8C0AE'), sombra = tono('A9A08F'), gris = tono('53565A'), madera = tono('6B4423'), oscuro = tono('3D2B1D');
  const P = (s, y, d) => [ax + tx * (L / 2 + s) + nx * d, base + y, az + tz * (L / 2 + s) + nz * d];
  const face = (p, c) => { for (let i = 1; i + 1 < p.length; i++) for (const q of [p[0], p[i], p[i + 1]]) m.v(...q, [nx, 0, nz], 0, 0, 0, 0, 12, ...c); };
  const rect = (a, b, y, h, d, c) => face([P(a,y,d), P(b,y,d), P(b,y+h,d), P(a,y+h,d)], c);
  const barra = (a, y, b, z, w, d, c) => { const dx=b-a, dy=z-y, l=Math.hypot(dx,dy), u=-dy/l*w/2, v=dx/l*w/2; face([P(a-u,y-v,d),P(b-u,z-v,d),P(b+u,z+v,d),P(a+u,y+v,d)],c); };
  // Zócalo interrumpido por las tres puertas.
  for (const [a,b] of [[-L/2,-14.1],[-10.7,-1.9],[1.9,10.7],[14.1,L/2]]) rect(a,b,0,2.5,.39,gris);
  for (const s of [-16.6,-7.3,-4.9,4.9,7.3,16.6]) { rect(s-.86,s+.86,0,2.65,.51,gris); rect(s-.93,s+.93,2.45,.32,.55,piedra); rect(s-.88,s+.88,15.6,.9,.56,piedra); }
  for (const s of [-12.4,0,12.4]) {
    const w = 1.82, spring = 5.8, top = spring + w;
    // Madera y tímpano semicircular tapan el hueco negro existente.
    rect(s-w,s+w,0,spring,.46,madera);
    const fan = [P(s,spring,.46)]; for (let i=0;i<=16;i++) { const a=Math.PI*i/16; fan.push(P(s+w*Math.cos(a),spring+w*Math.sin(a),.46)); } face(fan,madera);
    rect(s-.035,s+.035,0,spring,.48,oscuro);
    for (const v of [1.0,2.8,4.45]) for (const side of [-1,1]) { const q=s+side*w*.48; rect(q-w*.32,q+w*.32,v,.07,.49,oscuro); }
    // Arquivolta de piedra en medio punto.
    for (let i=0;i<16;i++) { const a=Math.PI*i/16, b=Math.PI*(i+1)/16; face([P(s+w*Math.cos(a),spring+w*Math.sin(a),.52),P(s+w*Math.cos(b),spring+w*Math.sin(b),.52),P(s+(w+.28)*Math.cos(b),spring+(w+.28)*Math.sin(b),.52),P(s+(w+.28)*Math.cos(a),spring+(w+.28)*Math.sin(a),.52)],piedra); }
    for (const side of [-1,1]) { const x=s+side*(w+.55); rect(x-.25,x+.25,.15,top+.55,.65,piedra); rect(x-.34,x+.34,.1,.42,.70,sombra); rect(x-.36,x+.36,top+.4,.38,.70,piedra); }
    const y=top+1.03, half=w+1.05;
    rect(s-half,s+half,y,.3,.68,piedra);
    if (s===0) { barra(s-half,y+.3,s,y+1.85,.3,.7,piedra); barra(s,y+1.85,s+half,y+.3,.3,.7,piedra); }
    else { barra(s-half,y+.3,s-.42,y+1.47,.3,.7,piedra); barra(s+.42,y+1.47,s+half,y+.3,.3,.7,piedra); }
  }
}
