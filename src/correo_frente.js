// Detalles del Correo Central, medidos sobre la fachada existente de centro.json.
export function correoFrente(m, base, tono) {
  const ax = 674.1, az = 363.95, bx = 706, bz = 359.7, L = Math.hypot(bx-ax,bz-az), tx = (bx-ax)/L, tz = (bz-az)/L, nx = -tz, nz = tx;
  const marfil=tono('E3DFD4'), luz=tono('F0ECE2'), sombra=tono('B7B2A7'), gris=tono('606268'), hueco=tono('55595A'), vidrio=tono('8A999A'), metal=tono('444A4B'), pizarra=tono('48505C');
  const P=(s,y,d)=>[ax+tx*(L/2+s)+nx*d,base+y,az+tz*(L/2+s)+nz*d];
  const face=(q,c,n=[nx,0,nz])=>{for(let i=1;i<q.length-1;i++)for(const v of [q[0],q[i],q[i+1]])m.v(...v,n,0,0,0,0,12,...c);};
  const rect=(a,b,y,h,d,c)=>face([P(a,y,d),P(b,y,d),P(b,y+h,d),P(a,y+h,d)],c);
  const bar=(a,y,b,z,w,d,c)=>{const dx=b-a,dy=z-y,l=Math.hypot(dx,dy),u=-dy/l*w/2,v=dx/l*w/2;face([P(a-u,y-v,d),P(b-u,z-v,d),P(b+u,z+v,d),P(a+u,y+v,d)],c);};
  const arc=(s,y,r,th,d,c,ry=r)=>{for(let i=0;i<16;i++){const a=Math.PI*i/16,b=Math.PI*(i+1)/16;face([P(s+r*Math.cos(a),y+ry*Math.sin(a),d),P(s+r*Math.cos(b),y+ry*Math.sin(b),d),P(s+(r+th)*Math.cos(b),y+(ry+th)*Math.sin(b),d),P(s+(r+th)*Math.cos(a),y+(ry+th)*Math.sin(a),d)],c);}};
  const disc=(s,y,rx,ry,d,c)=>{const q=[];for(let i=0;i<20;i++){const a=i*Math.PI*2/20;q.push(P(s+rx*Math.cos(a),y+ry*Math.sin(a),d));}face(q,c);};
  const column=(s,y,h,r,d)=>{for(let i=0;i<12;i++){const a=i*Math.PI*2/12,b=(i+1)*Math.PI*2/12;const n=[tx*Math.sin((a+b)/2)+nx*Math.cos((a+b)/2),0,tz*Math.sin((a+b)/2)+nz*Math.cos((a+b)/2)];face([P(s+r*Math.sin(a),y,d+r*Math.cos(a)),P(s+r*Math.sin(b),y,d+r*Math.cos(b)),P(s+r*Math.sin(b),y+h,d+r*Math.cos(b)),P(s+r*Math.sin(a),y+h,d+r*Math.cos(a))],marfil,n);}rect(s-r-.1,s+r+.1,y-.12,.16,d+r+.05,luz);rect(s-r-.16,s+r+.16,y+h,.19,d+r+.07,luz);};
  const bal=(s,w,y,d)=>{rect(s-w/2,s+w/2,y,.13,d,luz);rect(s-w/2,s+w/2,y+.55,.12,d,luz);for(let j=0;j<8;j++){const x=s-w/2+.12+j*(w-.24)/7;rect(x-.04,x+.04,y+.12,.43,d+.02,luz);}};
  // Base y paramentos cubren las ventanas genéricas únicamente en esta fachada.
  rect(-L/2,L/2,0,11.3,.09,marfil); rect(-L/2,L/2,0,1.0,.16,gris);
  for(let y=1.25;y<10.8;y+=.55)rect(-L/2,L/2,y,.025,.13,sombra);
  // Pórtico central: plano oscuro hundido y columnas adelantadas.
  rect(-3.5,3.5,0,10.1,.23,sombra); rect(-3.0,3.0,.18,9.45,.26,hueco);
  rect(-1.55,1.55,.15,4.6,.31,metal); rect(-1.7,1.7,4.7,.18,.36,luz); rect(-1.7,-1.52,.2,4.5,.36,luz); rect(1.52,1.7,.2,4.5,.36,luz);
  for(const x of [-1.05,0,1.05])rect(x-.04,x+.04,.25,4.35,.38,sombra);
  rect(-1.55,1.55,3.2,.07,.39,sombra); rect(-1.55,1.55,1.65,.07,.39,sombra);
  rect(-1.7,1.7,6.15,2.1,.32,vidrio); const fan=[P(0,8.25,.32)]; for(let i=0;i<=16;i++){const a=i*Math.PI/16;fan.push(P(1.7*Math.cos(a),8.25+1.25*Math.sin(a),.32));}face(fan,vidrio);arc(0,8.25,1.7,.19,.36,luz,1.25);
  for(const x of [-1.05,0,1.05])rect(x-.035,x+.035,6.15,3.0,.38,metal);bal(0,3.25,5.7,.48);
  for(const s of [-2.9,2.9]){column(s,.95,8.6,.47,.62);rect(s-.43,s+.43,1.0,8.5,1.12,marfil);rect(s-.42,s-.30,1.0,8.5,1.14,sombra);rect(s+.21,s+.32,1.0,8.5,1.14,luz);rect(s-.7,s+.7,0,1.0,1.15,gris);rect(s-.7,s+.7,9.55,.42,1.15,luz);}
  // Cuatro ventanas bajas en arco y dos puertas laterales con óculo.
  for(const s of [-13.1,-9.2,9.2,13.1]){rect(s-.78,s+.78,1,3.1,.22,hueco);const fan=[P(s,4.1,.22)];for(let i=0;i<=16;i++){let a=i*Math.PI/16;fan.push(P(s+.78*Math.cos(a),4.1+.78*Math.sin(a),.22));}face(fan,hueco);arc(s,4.1,.78,.16,.27,luz);rect(s-.94,s-.78,1,3.1,.27,luz);rect(s+.78,s+.94,1,3.1,.27,luz);for(const x of [-.45,0,.45])rect(s+x-.025,s+x+.025,1,3.7,.3,metal);for(const y of [1.6,2.4,3.2])rect(s-.75,s+.75,y,.035,.31,metal);}
  for(const s of [-5.6,5.6]){rect(s-.75,s+.75,0,3.2,.23,hueco);disc(s,4.25,.54,.8,.26,luz);disc(s,4.25,.38,.62,.29,hueco);}
  // Seis ventanas superiores y balaustres.
  for(const s of [-13.1,-9.2,-5.6,5.6,9.2,13.1]){rect(s-.9,s+.9,6.15,3.15,.19,luz);rect(s-.70,s+.70,6.35,2.8,.23,vidrio);rect(s-.035,s+.035,6.35,2.8,.28,metal);rect(s-.7,s+.7,7.75,.06,.28,metal);bal(s,1.8,6.0,.32);rect(s-1,s+1,9.45,.22,.31,luz);}
  for(const s of [-15.3,-7.4,-3.85,3.85,7.4,15.3]){rect(s-.22,s+.22,1,9.2,.35,luz);rect(s-.4,s+.4,9.8,.45,.42,luz);}
  // Entablamento, dentículos y rótulo geométrico sin textura.
  rect(-L/2,L/2,10.25,.25,.42,sombra);rect(-L/2,L/2,10.5,.8,.44,luz);rect(-L/2,L/2,11.3,.24,.48,luz);
  for(let x=-15.5;x<15.5;x+=.48)rect(x,x+.18,11.05,.2,.52,sombra);
  rect(-3.65,3.65,10.55,.52,.51,marfil);
  const glyph={C:['111','100','100','100','111'],O:['111','101','101','101','111'],R:['110','101','110','101','101'],E:['111','100','110','100','111'],N:['101','111','111','111','101'],T:['111','010','010','010','010'],A:['010','101','111','101','101'],L:['100','100','100','100','111']};
  for(const [i,ch] of [...'CORREO CENTRAL'].entries()){if(ch===' ')continue;for(let y=0;y<5;y++)for(let x=0;x<3;x++)if(glyph[ch][y][x]==='1')rect(-3.26+i*.48+x*.11,-3.18+i*.48+x*.11,10.92-y*.07,.05,.55,sombra);}
  // Lucarnes: la cubierta y la cúpula que ya existen se conservan detrás.
  for(const s of [-13.1,-9.2,9.2,13.1]){rect(s-1.0,s+1.0,11.75,2.45,.9,luz);rect(s-.68,s+.68,12.05,1.8,.96,vidrio);rect(s-.035,s+.035,12.05,1.8,.99,metal);rect(s-1.06,s+1.06,14.15,.22,.98,luz);bal(s,1.65,11.55,1.03);}
  // Triple lucarna central y coronamiento con ocho ojos.
  rect(-3.05,3.05,11.65,3.75,.45,luz);rect(-2.8,2.8,11.9,3.35,.5,sombra);
  for(const s of [-1.85,0,1.85]){rect(s-.62,s+.62,12.0,2.0,.56,vidrio);const fan=[P(s,14,.56)];for(let i=0;i<=12;i++){const a=i*Math.PI/12;fan.push(P(s+.62*Math.cos(a),14+.62*Math.sin(a),.56));}face(fan,vidrio);arc(s,14,.62,.13,.6,luz);rect(s-.03,s+.03,12,2.4,.62,luz);}
  rect(-3.15,3.15,15.25,.22,.58,luz);bar(-3.15,15.45,0,16.65,.22,.6,luz);bar(0,16.65,3.15,15.45,.22,.6,luz);
  rect(-4.5,4.5,16.65,.8,.18,luz);for(let i=0;i<8;i++){const x=-3.85+i*1.1;disc(x,17.05,.28,.28,.22,sombra);disc(x,17.05,.18,.18,.25,pizarra);}
}
