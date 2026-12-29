// ===== Wave bump: a rubber speed-control mat with a smooth sinusoidal profile (V15.10.18) =====
// From the stand-alone "5. Wave bump" configurator: a rounded base plate (8 mm) and on it a wave body whose crests
// run across the road, n waves over the length, the valleys at `valley` % of the height, the edges rounded off
// towards the sides. Painted lines (one or two, solid / dashed / ticks) are draped over the waves: straight along the
// road by default, so they rise and fall with the humps (V15.10.22; the sideways S-curve made the mat look bent),
// optional border lines run along the plate, and iron nails sit along the crests and round the plate edge.
// Settings (Objects tab → Track obstacles): look (variation), double, border, lineStyle, linePath, texture, len
// (m), wid (m), h (total height, m), n (waves), valley (%), round (edge rounding %), nails, nailMat, nailRows,
// nailGap (m), nailSize (m). The ToF sensors and the robot's tyres see the same surface.
import * as THREE from 'three';

export const WAVE_LOOKS={standard:null,yellow:'#f4c542',white:'#e8e8e8',red:'#c0302e'};
export const WAVE_TEX={asphalt:'Textured asphalt',rubber:'Smooth rubber',knurl:'Knurled grip',dots:'Dimpled'};
export const WAVE_NAILS={iron:{c:0x2b2b2d,m:.9,r:.5},steel:{c:0xb9bdc2,m:.95,r:.3},brass:{c:0xb08d3c,m:.9,r:.35},rust:{c:0x7a4a2e,m:.7,r:.7}};
export const WAVE_DEFAULTS={look:'yellow',double:true,border:false,lineStyle:'solid',linePath:'straight',texture:'asphalt',len:1.3,wid:.9,h:.03,n:4,valley:0,round:50,
 nails:true,nailMat:'iron',nailRows:3,nailGap:.12,nailSize:.008};
const M=.08,BASE=.008;   // wave body margin on the plate, plate thickness

// checked settings (saved values outside the ranges fall back to the defaults or are clamped)
export function waveSettings(saved,f={}){const s={...WAVE_DEFAULTS,...f,...(saved||{})};
 if(!(s.look in WAVE_LOOKS))s.look=WAVE_DEFAULTS.look;if(!WAVE_TEX[s.texture])s.texture=WAVE_DEFAULTS.texture;if(!WAVE_NAILS[s.nailMat])s.nailMat=WAVE_DEFAULTS.nailMat;
 if(!['solid','dashed','ticks'].includes(s.lineStyle))s.lineStyle='solid';if(!['wavy','straight'].includes(s.linePath))s.linePath=WAVE_DEFAULTS.linePath;
 for(const[k,a,b,int]of[['len',1,4,0],['wid',.4,1.1,0],['h',.015,.08,0],['n',2,10,1],['valley',0,70,0],['round',0,100,0],['nailRows',1,5,1],['nailGap',.06,.25,0],['nailSize',.004,.014,0]]){
  let v=+s[k];if(!Number.isFinite(v))v=WAVE_DEFAULTS[k];v=Math.min(b,Math.max(a,v));s[k]=int?Math.round(v):v}
 for(const k of['double','border','nails'])s[k]=!!s[k];return s}

// height of the mat (m above the floor) at x along the road (0 at the mat's centre) and z across it
export function waveLocal(f,x,z){const L=f.len,W=f.wid;if(Math.abs(x)>L/2||Math.abs(z)>W/2)return 0;
 const Lr=L-2*M,Wr=W-2*M;if(Math.abs(x)>Lr/2||Math.abs(z)>Wr/2)return BASE;
 const A=Math.max(.01,f.h-BASE),v=f.valley/100,t=f.round/100;
 return BASE+A*(v+(1-v)*(.5-.5*Math.cos(2*Math.PI*f.n*(x+Lr/2)/Lr)))*(1-t*Math.pow(Math.min(Math.abs(2*z/Wr),1),4))}
export const waveSpacing=f=>(f.len-2*M)/f.n;

// ----- textures -----
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function surf(type){const S=512,c=cv(S,S),g=c.getContext('2d'),b=cv(S,S),h=b.getContext('2d');
 g.fillStyle={asphalt:'#1d1d1f',rubber:'#212224',knurl:'#1f1f21',dots:'#202022'}[type];g.fillRect(0,0,S,S);h.fillStyle='#808080';h.fillRect(0,0,S,S);
 const speck=(n,r0,r1,lo,hi)=>{for(let i=0;i<n;i++){const x=Math.random()*S,y=Math.random()*S,r=r0+Math.random()*(r1-r0),v=lo+Math.random()*(hi-lo)|0,k=90+Math.random()*130|0;
  g.fillStyle=`rgba(${v},${v},${v},${.35+Math.random()*.5})`;g.beginPath();g.arc(x,y,r,0,7);g.fill();h.fillStyle=`rgb(${k},${k},${k})`;h.beginPath();h.arc(x,y,r,0,7);h.fill()}};
 if(type==='asphalt'){speck(9000,.7,1.7,12,75);speck(1100,1.6,3.4,45,115);speck(600,.8,2,0,10)}
 else if(type==='rubber')speck(6000,.5,1.2,20,55);
 else if(type==='knurl'){speck(2500,.5,1.2,10,40);g.lineWidth=1.6;h.lineWidth=2.4;
  for(let d=-S;d<S*2;d+=8){g.strokeStyle='rgba(78,78,84,.6)';h.strokeStyle='#e0e0e0';for(const[a,bb]of[[0,S],[S,0]]){g.beginPath();g.moveTo(d,a);g.lineTo(d+S,bb);g.stroke();h.beginPath();h.moveTo(d,a);h.lineTo(d+S,bb);h.stroke()}}}
 else{speck(2500,.5,1.2,10,40);for(let y=6,row=0;y<S;y+=12,row++)for(let x=row%2?0:6;x<S;x+=12){g.fillStyle='rgba(0,0,0,.7)';g.beginPath();g.arc(x,y,3,0,7);g.fill();
  g.strokeStyle='rgba(95,95,100,.5)';g.lineWidth=1;g.beginPath();g.arc(x,y,3.8,0,7);g.stroke();h.fillStyle='#202020';h.beginPath();h.arc(x,y,3,0,7);h.fill();h.strokeStyle='#e8e8e8';h.lineWidth=1.4;h.beginPath();h.arc(x,y,3.8,0,7);h.stroke()}}
 return{c,b}}
const MATS={};
export function surfMats(type){if(MATS[type])return MATS[type];const{c,b}=surf(type),mk=cc=>{const t=new THREE.CanvasTexture(cc);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(2.5,2.5);t.anisotropy=8;return t};
 const map=mk(c),bump=mk(b);map.encoding=THREE.sRGBEncoding;const bs={asphalt:2.2,rubber:.7,knurl:3,dots:3}[type];
 return MATS[type]={ridge:new THREE.MeshStandardMaterial({map,bumpMap:bump,bumpScale:bs,roughness:{asphalt:.92,rubber:.72,knurl:.85,dots:.85}[type],metalness:.02,side:THREE.DoubleSide}),
  plate:new THREE.MeshStandardMaterial({map,bumpMap:bump,bumpScale:bs,roughness:.9,metalness:.02,color:0xdddddd})}}
const STRIPES={};
// (shared with the rumble strip, which adds the "hazard" reflective stripe)
export function stripeTex(style,col,rep=1){const id=style+col+'|'+rep.toFixed(2);if(STRIPES[id])return STRIPES[id];const c=cv(512,64),g=c.getContext('2d');g.fillStyle=col;
 if(style==='dashed'){for(let x=0;x<512;x+=128)g.fillRect(x,0,84,64)}else g.fillRect(0,0,512,64);
 if(style==='ticks'){g.fillStyle='rgba(0,0,0,.4)';for(let x=0;x<512;x+=32)g.fillRect(x,0,3,64)}
 if(style==='hazard'){g.fillStyle='rgba(15,15,15,.88)';for(let x=-64;x<576;x+=64){g.beginPath();g.moveTo(x,64);g.lineTo(x+22,0);g.lineTo(x+44,0);g.lineTo(x+22,64);g.fill()}}
 g.globalCompositeOperation='source-atop';for(let i=0;i<1800;i++){const v=Math.random()>.5?255:0;g.fillStyle=`rgba(${v},${v},${v},.07)`;g.fillRect(Math.random()*512,Math.random()*64,2,2)}
 const t=new THREE.CanvasTexture(c);t.wrapS=THREE.RepeatWrapping;t.repeat.set(rep,1);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;return STRIPES[id]=t}
const NAILM={};export const nailMat=k=>NAILM[k]||(NAILM[k]=new THREE.MeshStandardMaterial({color:WAVE_NAILS[k].c,metalness:WAVE_NAILS[k].m,roughness:WAVE_NAILS[k].r}));
let NAILGEO=null;export const nailGeo=()=>NAILGEO||(NAILGEO=new THREE.LatheGeometry([[0,0],[1.55,0],[1.55,.1],[1,.14],[1,.5],[.85,.8],[.5,1.02],[0,1.1]].map(([a,b])=>new THREE.Vector2(a,b)),14));

// ----- geometry (local frame: x along the road, z across, y up; the whole mat on the floor) -----
export function roundRect(w,h,r){const s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
 s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s}
const bodyH=f=>{const Lr=f.len-2*M,Wr=f.wid-2*M;return(x,z)=>waveLocal(f,Math.max(-Lr/2,Math.min(Lr/2,x)),Math.max(-Wr/2,Math.min(Wr/2,z)))-BASE};
function waveGeo(H,Lr,Wr,nx,nz){const pos=[],uv=[],nor=[],ix=[],e=.002;
 for(let i=0;i<=nx;i++)for(let k=0;k<=nz;k++){const x=-Lr/2+Lr*i/nx,z=-Wr/2+Wr*k/nz,dx=(H(x+e,z)-H(x-e,z))/(2*e),dz=(H(x,z+e)-H(x,z-e))/(2*e),l=Math.hypot(dx,1,dz);pos.push(x,H(x,z),z);uv.push(x,z);nor.push(-dx/l,1/l,-dz/l)}
 const row=nz+1;for(let i=0;i<nx;i++)for(let k=0;k<nz;k++){const a=i*row+k,b=a+1,c=a+row,d=c+1;ix.push(a,b,c,b,d,c)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);return g}
function wallGeo(H,Lr,Wr,nx,nz,ends){const pos=[],uv=[],nor=[],ix=[];let v=0;
 const strip=(pts,nn)=>{pts.forEach(p=>{pos.push(p[0],0,p[2],p[0],p[1],p[2]);uv.push(p[3],0,p[3],p[1]);nor.push(nn[0],0,nn[2],nn[0],0,nn[2])});for(let i=0;i<pts.length-1;i++){const a=v+2*i;ix.push(a,a+1,a+2,a+1,a+3,a+2)}v+=2*pts.length};
 [-1,1].forEach(s=>{const z=s*Wr/2,pts=[];for(let i=0;i<=nx;i++){const x=-Lr/2+Lr*i/nx;pts.push([x,H(x,z),z,x])}strip(pts,[0,0,s])});
 if(ends)[-1,1].forEach(s=>{const x=s*Lr/2,pts=[];for(let k=0;k<=nz;k++){const z=-Wr/2+Wr*k/nz;pts.push([x,H(x,z),z,z])}strip(pts,[s,0,0])});
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);return g}
function ribbonGeo(H,Lr,zc,amp,lam,ws){const nS=Math.max(60,Math.round(Lr/.01)),pos=[],uv=[],ix=[];let s=0,pv=null;
 for(let i=0;i<=nS;i++){const x=-Lr/2+Lr*i/nS,ph=2*Math.PI*x/lam,z=zc+amp*Math.sin(ph),dz=amp*Math.cos(ph)*2*Math.PI/lam,nn=Math.hypot(dz,1);if(pv)s+=Math.hypot(x-pv[0],z-pv[1]);pv=[x,z];
  for(const sg of[-1,1]){const px=x+sg*(-dz/nn)*ws/2,pz=z+sg*(1/nn)*ws/2;pos.push(px,H(px,pz)+.0012,pz);uv.push(s/.25,sg<0?0:1)}}
 for(let i=0;i<nS;i++){const a=2*i;ix.push(a,a+1,a+2,a+1,a+3,a+2)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g}

// the mat on the track: frame {x, z, tx, tz} (centre and road direction); parent: the track group; solid(mesh):
// register for the ToF sensors. Materials are shared (cached), the line materials are the mat's own.
export function buildWaveBump(f,{frame,parent,solid}){const S=surfMats(f.texture),grp=new THREE.Group(),L=f.len,W=f.wid,Lr=L-2*M,Wr=W-2*M,H=bodyH(f),own=[];
 grp.position.set(frame.x,0,frame.z);grp.rotation.y=-Math.atan2(frame.tz,frame.tx);   // local x along the road
 const pg=new THREE.ExtrudeGeometry(roundRect(L,W,.03),{depth:BASE-.006,bevelEnabled:true,bevelThickness:.003,bevelSize:.003,bevelSegments:2,curveSegments:8});pg.rotateX(-Math.PI/2);pg.translate(0,.003,0);
 const plate=new THREE.Mesh(pg,S.plate);grp.add(plate);
 const nx=Math.max(120,Math.round(Lr/.01)),top=new THREE.Mesh(waveGeo(H,Lr,Wr,nx,32),S.ridge),walls=new THREE.Mesh(wallGeo(H,Lr,Wr,nx,32,f.valley>.1),S.ridge);
 for(const o of[top,walls]){o.position.y=BASE;grp.add(o)}
 const col=WAVE_LOOKS[f.look];
 if(col){const zs=f.double?[-.16*Wr,.16*Wr]:[0],amp=f.linePath==='wavy'?.12*Wr:0,lam=Lr/f.n;
  for(const zc of zs){const mat=new THREE.MeshStandardMaterial({map:stripeTex(f.lineStyle,col),alphaTest:.5,roughness:.5,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});own.push(mat);
   const o=new THREE.Mesh(ribbonGeo(H,Lr,zc,amp,lam,.028),mat);o.position.y=BASE;o.userData.noShadow=true;grp.add(o)}
  if(f.border){const ws=.016,offs=f.double?[-.0165,.0165]:[0],zc=Wr/2+M*.45;
   const bm=new THREE.MeshStandardMaterial({map:stripeTex(f.lineStyle,col,(L-.05)/.25),alphaTest:.5,roughness:.55,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});own.push(bm);
   for(const sg of[-1,1])for(const o of offs){const s=new THREE.Mesh(new THREE.BoxGeometry(L-.05,.003,ws),bm);s.position.set(0,BASE+.0016,sg*zc+o);s.userData.noShadow=true;grp.add(s)}}}
 if(f.nails){const up=new THREE.Vector3(0,1,0),items=[],nrm=(x,z)=>{const e=.002;return new THREE.Vector3(-(H(x+e,z)-H(x-e,z))/(2*e),1,-(H(x,z+e)-H(x,z-e))/(2*e)).normalize()};
  for(let k=0;k<f.nailRows;k++){const z=f.nailRows===1?0:Wr*(-.36+.72*k/(f.nailRows-1));for(let x=-Lr/2+.06;x<=Lr/2-.05;x+=f.nailGap)items.push([new THREE.Vector3(x,BASE+H(x,z)-.0008,z),nrm(x,z),1])}
  const ez=W/2-.014,ex=L/2-.014;for(let x=-L/2+.05;x<=L/2-.04;x+=.22)for(const s of[-1,1])items.push([new THREE.Vector3(x,BASE,s*ez),up,.8]);
  for(let z=-W/2+.27;z<=W/2-.2;z+=.22)for(const s of[-1,1])items.push([new THREE.Vector3(s*ex,BASE,z),up,.8]);
  for(const a of[-1,1])for(const b of[-1,1])items.push([new THREE.Vector3(a*ex,BASE,b*ez),up,1.35]);
  const ni=new THREE.InstancedMesh(nailGeo(),nailMat(f.nailMat),items.length),q=new THREE.Quaternion(),mt=new THREE.Matrix4(),r=f.nailSize/2;ni.frustumCulled=false;
  items.forEach((it,i)=>{q.setFromUnitVectors(up,it[1]);const sc=r*it[2];mt.compose(it[0],q,new THREE.Vector3(sc,sc,sc));ni.setMatrixAt(i,mt)});ni.userData.noShadow=true;ni.userData.sharedGeometry=true;grp.add(ni)}
 // (the line materials are the mat's own: the track disposes them on a rebuild, as ownMaterial)
 grp.traverse(o=>{if(o.isMesh){o.castShadow=!o.userData.noShadow;o.receiveShadow=true;o.userData.label='wave bump';o.userData.visualAsset=true;if(own.includes(o.material))o.userData.ownMaterial=true}});
 parent.add(grp);[plate,top,walls].forEach(solid);
 return{dispose(){own.forEach(m=>m.dispose())}}}
