// Mide cuánto patina la suela y cuánto se entierra o flota, al andar, girar, partir y subir: QUIEN=josefina node pasos.mjs
import { createRequire } from 'module'; const require=createRequire(process.env.NODE_PATH ? process.env.NODE_PATH + '/' : import.meta.url); import http from 'http'; import fs from 'fs';
const {chromium}=require('playwright'); const RA=new URL('../..',import.meta.url).pathname.replace(/\/$/,'');
const s=http.createServer((q,r)=>{const p=q.url.split('?')[0]; if(p==='/'){r.setHeader('content-type','text/html');return r.end('<script type="importmap">{"imports":{"three":"/vendor/three.module.min.js"}}</script>')} const f=RA+p; r.setHeader('content-type',f.endsWith('js')?'text/javascript':'application/octet-stream'); fs.createReadStream(f).on('error',()=>{r.statusCode=404;r.end()}).pipe(r)}).listen(0);
const b=await chromium.launch(),p=await b.newPage(); p.on('pageerror',e=>console.log(e.stack)); await p.goto('http://localhost:'+s.address().port+'/');
console.log(JSON.stringify(await p.evaluate(async(Q)=>{ const T=await import('three'),{Personaje}=await import('/src/personaje.js');
 const mk=async(suelo)=>{const c=new Personaje({quien:Q,env:{uSunDir:{value:new T.Vector3(.5,.6,.6)}},suelo}); await c.carga(); return c;}; const out={};
 const corre=(c,fv,fy,seg,suelo)=>{ let x=0,z=0,dt=1/60,ant=null,des=[],hund=[],q=new T.Vector3(),mx=0,saltos=[]; c.yaw=null; let cabA=null;
  for(let i=0;i<seg*60;i++){const t=i*dt,v=fv(t),y=fy(t); x+=Math.sin(y)*v*dt; z+=Math.cos(y)*v*dt; c.paso(dt,{x,y:suelo(x,z),z,yaw:y,v,aire:false,sol:1,visible:true,habla:false}); const cs=Math.cos(c.yaw),sn=Math.sin(c.yaw);
   const f=['L','R'].map(l=>{const o=[]; for(const [h,dz] of [['pie',-.045],['punta',.0],['punta',.05]]){const R=c.reposo[h+l]; const m=c.h[h+l].matrixWorld; q.set(R.x,0,R.z+dz).sub(R).applyMatrix4(m); q.multiplyScalar(c.porte||1); const X=x+cs*q.x+sn*q.z,Z=z+cs*q.z-sn*q.x; o.push([X,Z,c.y+q.y-suelo(X,Z)]);} return o;});
   if(ant&&t>.2)for(let k=0;k<2;k++)for(let j=0;j<3;j++){ if(f[k][j][2]<.012&&ant[k][j][2]<.012) des.push(Math.hypot(f[k][j][0]-ant[k][j][0],f[k][j][1]-ant[k][j][1])*60); }
   if(t>.3)hund.push(Math.min(...f.flat().map(a=>a[2]))); ant=f; }
  des.sort((a,b)=>a-b); hund.sort((a,b)=>a-b); const pc=(l,p)=>+(l[Math.floor((l.length-1)*p)]*100).toFixed(1); return {desliza_cm_s:[pc(des,.5),pc(des,.9)],suelo_cm:[pc(hund,.02),pc(hund,.5),pc(hund,.98)]}; };
 const pl=()=>0, ce=(x,z)=>z*.12, c=await mk(pl), d=await mk(ce);
 out.paseo=corre(c,()=>1.5,()=>0,4,pl); out.trote=corre(c,()=>3.4,()=>0,4,pl); out.carrera=corre(c,()=>5.6,()=>0,4,pl); out.quieto=corre(c,()=>0,()=>0,4,pl); out.parte=corre(c,t=>Math.min(1.5,t*3)*(t>2?Math.max(0,1-(t-2)*3):1),()=>0,3,pl); out.giraParado=corre(c,()=>0,t=>t*2,3,pl); out.cerro=corre(d,()=>1.5,()=>0,4,ce);
 const t0=performance.now(); for(let i=0;i<1000;i++)c.paso(1/60,{x:0,y:0,z:0,yaw:0,v:3,sol:1,visible:true}); out.ms_por_cuadro=+((performance.now()-t0)/1000).toFixed(3); out.tri=c.malla.geometry.index.count/3; return out; },process.env.QUIEN||'juanchelo'),null,1).replace(/\n\s+(?=[\d\]])/g,'')); await b.close(); s.close();
