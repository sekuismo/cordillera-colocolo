// Láminas de Juan Chelo sin abrir el juego: node lamina.mjs salida.png '[{"cam":[giro,alza,distancia,altura],"v":1.5,"fase":0.2}]' ancho alto   (también bici, ped, fono, habla, aire, sol)
// QUIEN=josefina para verla a ella.
import { createRequire } from 'module'; const require=createRequire(process.env.NODE_PATH ? process.env.NODE_PATH + '/' : import.meta.url); import http from 'http'; import fs from 'fs';
const {chromium}=require('playwright'); const [,,out,esc,w='1500',hh='800']=process.argv, RA=new URL('../..',import.meta.url).pathname.replace(/\/$/,'');
const s=http.createServer((q,r)=>{const p=q.url.split('?')[0]; if(p==='/'){r.setHeader('content-type','text/html');return r.end('<script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script><body style="margin:0">')} const f=RA+p; r.setHeader('content-type',f.endsWith('js')?'text/javascript':'application/octet-stream'); fs.createReadStream(f).on('error',()=>{r.statusCode=404;r.end()}).pipe(r)}).listen(0);
const b=await chromium.launch(),p=await b.newPage({viewport:{width:+w,height:+hh}}); p.on('console',m=>{const t=m.text(); if(!/GPU stall/.test(t))console.log(t.slice(0,1500))}); p.on('pageerror',e=>console.log(e.stack));
await p.goto('http://localhost:'+s.address().port+'/');
await p.evaluate(async({esc,W,Hh,Q})=>{
 const T=await import('three'), {Personaje}=await import('/src/personaje.js'), {Bici}=await import('/src/historia_cosas.js');
 const r=new T.WebGLRenderer({antialias:true}); r.setSize(W,Hh); r.toneMapping=T.ACESFilmicToneMapping; r.toneMappingExposure=1; document.body.append(r.domElement); r.autoClear=false; r.setClearColor(0x9fb4c8);
 const v=(...a)=>({value:new T.Vector3(...a)}), n=(x)=>({value:x}); const sun=new T.Vector3(.55,.62,.6).normalize();
 const env={uSunDir:{value:sun},uSunColor:v(2.6,2.35,2.0),uSkyZenith:v(.2,.35,.7),uSkyHorizon:v(.6,.7,.8),uAmbient:v(.42,.52,.70),uFogColor:v(.6,.65,.7),uFogDensity:n(0),uTime:n(0),uSnowLine:n(9999),uStorm:n(0),uGreen:n(0),uLeaf:v(0,0,0),uSomb:n(null),uSombR:{value:new T.Vector4()},uLogF:n(2/Math.log2(6e5+1))};
 const per=new Personaje({quien:Q,env,suelo:(x,z)=>x*0}); await per.carga();
 const sc=new T.Scene(); sc.add(per.root); const sm=new T.ShaderMaterial({uniforms:env,vertexShader:'uniform float uLogF; varying vec2 q; void main(){q=position.xz; vec4 c=projectionMatrix*modelViewMatrix*vec4(position,1.); c.z=(log2(max(1e-6,1.+c.w))*uLogF-1.)*c.w; gl_Position=c;}',fragmentShader:'varying vec2 q; void main(){float g=mod(floor(q.x)+floor(q.y),2.); gl_FragColor=vec4(vec3(.42+.05*g),1.);}'});
 const pg=new T.PlaneGeometry(40,40,80,80); pg.rotateX(-Math.PI/2); sc.add(new T.Mesh(pg,sm));
 let bici=null; const N=esc.length; r.clear();
 for(let i=0;i<N;i++){const e=esc[i]; if(e.sol)sun.set(...e.sol).normalize(); const yaw=e.yaw||0; let x=0,z=0,ped=e.ped||0; per.yaw=null; per.v=e.v||0; per.fase=e.fase??0; per.bici=e.bici?1:0; per.aire=e.aire?1:0; per.fono=e.fono?1:0; per.charla=e.habla?1:0; if(e.t)per.t=e.t;
  const pas=e.pasos??2,dt=e.dt??0; let b2=null; if(e.bici){ if(!bici){bici=new Bici({env,shadowTex:new T.DataTexture(new Uint8Array([255,255,255,255]),1,1),manifest:{core:{sizeX:1,sizeZ:1}}}); bici.ruedas.concat(); sc.add(bici.root);} bici.root.visible=true; bici.pedal=ped; bici.anda(0,0,0,0,yaw,0,false,0,0); bici.root.updateMatrixWorld(true); b2={pedal:ped,pend:0,partes:bici.root.children}; } else if(bici)bici.root.visible=false;
  for(let k=0;k<pas;k++) per.paso(dt,{x,y:0,z,yaw,v:e.v||0,aire:!!e.aire,sol:1,visible:true,habla:!!e.habla,conversa:!!e.habla,fono:!!e.fono,mira:e.mira,bici:b2});
  const cols=e.cols||N, w=W/cols, filas=Math.ceil(N/cols), h=Hh/filas, cx=i%cols, cy=Math.floor(i/cols); r.setViewport(cx*w,Hh-(cy+1)*h,w,h); r.setScissor(cx*w,Hh-(cy+1)*h,w,h); r.setScissorTest(true);
  const [a,el,dist,y,fov=30]=e.cam; const cam=new T.PerspectiveCamera(fov,w/h,.1,6e5); cam.position.set(Math.sin(a)*Math.cos(el)*dist,y+Math.sin(el)*dist,Math.cos(a)*Math.cos(el)*dist); cam.lookAt(0,y,0); cam.updateMatrixWorld(); r.clear(true,true,true); r.render(sc,cam);}
},{esc:JSON.parse(esc),W:+w,Hh:+hh,Q:process.env.QUIEN||'juanchelo'}).catch(e=>console.log(e.message)); await p.screenshot({path:out}); await b.close(); s.close();
