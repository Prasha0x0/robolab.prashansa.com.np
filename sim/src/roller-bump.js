// ===== Roller bump: a modular speed-control mat with free-spinning rubber rollers (V15.10.18) =====
// From the stand-alone "1. Roller Bump" configurator: a black studded base plate with chamfered ends, galvanized end
// blocks with bolted flanges and accent corner caps, rubber rollers (anti-slip knurl, circumferential grooves) on steel
// axles with collars, spacers, washers and nuts, reflective tape and iron nails along the long edges, and a low step
// on each approach side. One module is 90 x 60 cm and 9 cm high; on the track it is built at 35 % of that size by
// default (31.5 x 21 cm, 3.2 cm at the roller tops) and two modules lie side by side across the road, under the wheels.
// The rollers turn under the tyres: the robot loses grip and slows down (zone "roller bump").
import * as THREE from 'three';
import {BufferGeometryUtils} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// Each bump has its own settings (Build → Ramps, stairs & gate → Roller bumps), as in the configurator:
// look (variation), n (roller count 3-9), steps (stair steps 1-5), stairs (side stairs on/off), grip (anti-slip
// 0-100 %: knurl depth and the tyre grip on the rollers), tape, bolts (nails & bolts), spin (rollers turn), k (size).
// Size: k = 35 % of the configurator's full-size module by default (31.5 x 21 cm, rollers 3.2 cm high), the largest
// the default rover climbs at full power in the physics test (3.6 cm and up stop it); 30-60 % can be chosen.
// V15.10.21: 30 % by default (rollers 2.7 cm): with the rollers' grip and rolling loss the default rover crosses it at
// full power (keyboard driving, or the speed controller pushing through); at 35 % (3.2 cm) it could not.
export const ROLLER_DEFAULTS={look:'yellowBlack',n:7,steps:1,stairs:true,grip:50,tape:true,bolts:true,spin:true,k:.3,drag:15};
export const ROLLER_K=ROLLER_DEFAULTS.k;   // default module scale on the track (two modules always fit the road)
const kOf=f=>f.k??ROLLER_K;
// V15.10.19: the modules fill the road from fence to fence (f.roadW, m): as many as fit side by side at the chosen
// size, each stretched a little across the road (kx) so they meet the fences exactly
export function rollerFit(f){const W=f.roadW||1.2,k=kOf(f),n=Math.max(1,Math.round(W/(.9*k))),kx=W/(n*.9);
 return{n,kx,centres:Array.from({length:n},(_,i)=>-W/2+(i+.5)*W/n)}}
export const rollerModules=f=>rollerFit(f).centres;   // module centres across the road (m from the centre line)
export const ROLLER_MODULES=rollerModules({});
// tyre on knurled rubber rollers: rubber-on-rubber grip, more with a deeper anti-slip knurl (μ 0.55-0.75), and a
// rolling loss from the turning rollers. (V15.10.18 had μ 0.25-0.45 and 0.12: the rover could not climb on at all.)
// V15.10.22: rolling loss 0.04 (was 0.06): the energy the turning rollers take is now in their own physics (rollerRolls)
export const rollerSurface=f=>({mu:.55+.2*(f.grip??50)/100,crr:.04});
// the surface the physics uses in the "roller bump" zone: the bump the robot is on (set by the track each frame)
export const ROLLER_GRIP={...rollerSurface({})};
export const ROLLER_LOOKS={
 yellowBlack:{a:'#f2b705',b:'#1c1c1e',acc:'#f2b705'},whiteBlack:{a:'#ececec',b:'#1c1c1e',acc:'#e6e6e6'},
 redWhite:{a:'#c0262c',b:'#f0f0f0',acc:'#c0262c'},fullYellow:{a:'#f2b705',b:'#f2b705',acc:'#f2b705'}};

// the module's own measures (full size, metres; x along the rollers = across the road, z = along the road)
const PLATE={x:.43,z:.30,h:.022},WEDGE=.02,USABLE=.51,CY=.06,ROLL_LEN=.67,END={x:.377,w:.04,z:.2875,top:.086},STEP=.07;
const geom=(f)=>{const n=f.n||7,pitch=USABLE/n,r=Math.min(pitch*.42,.034);return{n,pitch,r,nS:f.stairs===false?0:(f.steps??1)}};
export const rollerLength=f=>(2*PLATE.z+2*geom(f).nS*STEP)*kOf(f);
export const rollerTop=f=>(CY+geom(f).r)*kOf(f);   // height of the roller tops (m)
// the rollers along the road, for their physics (V15.10.22): centres (m from the bump's centre, along the road), radius
// (m), the module centres across the road, and the bearing drag of one roller under a tyre: c0 + c1 · load
// (N per m/s of roller surface speed). drag: 0-100 % ("Roller resistance"); 0 = free spinning, 100 = stiff bearings.
export function rollerRolls(f){const K=kOf(f),{n,pitch,r}=geom(f),{centres}=rollerFit(f);
 return{K,r:r*K,half:USABLE/2*K,pitch:pitch*K,z:Array.from({length:n},(_,i)=>(-USABLE/2+pitch*(i+.5))*K),centres,c0:.03,c1:.15+1.35*(f.drag??15)/100}}

// surface height (m above the floor) at d metres into the feature and `o` metres right of the centre line
export function rollerHeight(f,d,o){const K=kOf(f),{n,pitch,r,nS}=geom(f),L=rollerLength(f);if(d<0||d>L)return 0;
 const z=(d-L/2)/K,{kx,centres}=rollerFit(f);let best=0;
 for(const mc of centres){const x=Math.abs(o-mc)/kx;if(x>PLATE.x+WEDGE)continue;let h=0;const az=Math.abs(z);
  // Where the rollers are (V15.10.22): the surface a tyre rides on. A 6.75 cm wheel cannot drop into the gaps between
  // rollers a couple of cm across, so it rides their crests; and it rolls up from the bump's edge to the first crest.
  // So the height is an even ramp from the outer edge of the approach step up to the roller crests in the middle
  // (rounded there) and down again: about 14° at every size, which the default rover climbs. The tyres press into
  // the outer rollers a little. (The exact roller-by-roller profile, sampled by the physics ground every 4 cm, became
  // an irregular row of 2-3 cm steps, and a ramp only to the outermost roller was 31°: both stopped the rover.)
  const edge=PLATE.z+nS*STEP,top=CY+r,b=.06;
  if(x<=ROLL_LEN/2&&az<=edge)h=top*(1-(az<b?b/2+az*az/(2*b):az)/edge);
  else if(az<=PLATE.z){h=x<=PLATE.x?PLATE.h:PLATE.h*(PLATE.x+WEDGE-x)/WEDGE;   // base plate and its chamfered ends
   if(x>=END.x-END.w/2&&x<=END.x+END.w/2&&az<=END.z)h=END.top}               // galvanized end blocks
  else if(az<=edge&&x<=.44){const k=Math.floor((az-PLATE.z)/STEP);h=PLATE.h*(nS-k)/(nS+1)}   // approach steps beside the rollers
  best=Math.max(best,h*K)}
 return best}

// ----- textures (canvases), shared by every module -----
const cvs=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
const tex=(c,rx=1,ry=1,srgb=true)=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;if(srgb)t.encoding=THREE.sRGBEncoding;return t};
function galvCanvas(){   // galvanized steel: spangle crystals and fine scratches
 const c=cvs(256,256),g=c.getContext('2d'),gr=g.createLinearGradient(0,0,256,256);gr.addColorStop(0,'#c4c8cc');gr.addColorStop(.5,'#aeb3b8');gr.addColorStop(1,'#bfc3c7');g.fillStyle=gr;g.fillRect(0,0,256,256);
 for(let i=0;i<260;i++){const x=Math.random()*256,y=Math.random()*256,r=6+Math.random()*16,n=5+(Math.random()*3|0),rot=Math.random()*6.28;g.beginPath();
  for(let k=0;k<n;k++){const a=rot+k/n*6.283,rr=r*(.7+Math.random()*.5),px=x+Math.cos(a)*rr,py=y+Math.sin(a)*rr;k?g.lineTo(px,py):g.moveTo(px,py)}
  g.closePath();const v=Math.random()>.5?255:60;g.fillStyle=`rgba(${v},${v},${v},${.05+Math.random()*.1})`;g.fill();g.strokeStyle='rgba(60,64,70,.12)';g.stroke()}
 for(let i=0;i<40;i++){g.strokeStyle='rgba(255,255,255,.1)';g.beginPath();const y=Math.random()*256;g.moveTo(0,y);g.lineTo(256,y+(Math.random()-.5)*10);g.stroke()}return c}
function baseCanvas(){   // black base plate: studded anti-slip dots
 const c=cvs(128,128),g=c.getContext('2d');g.fillStyle='#17181a';g.fillRect(0,0,128,128);
 for(let i=0;i<1800;i++){const v=20+Math.random()*30|0;g.fillStyle=`rgb(${v},${v},${v+2})`;g.fillRect(Math.random()*128,Math.random()*128,2,2)}
 for(let y=0;y<4;y++)for(let x=0;x<4;x++){const cx=16+x*32+(y%2?16:0),cy=16+y*32,gr=g.createRadialGradient(cx-1.5,cy-1.5,0,cx,cy,7);gr.addColorStop(0,'#3a3c40');gr.addColorStop(1,'#141517');g.fillStyle=gr;g.beginPath();g.arc(cx,cy,6,0,7);g.fill()}return c}
function rubberCanvas(col){   // rubber roller: diamond knurl and circumferential grooves (also the bump map)
 const c=cvs(256,512),g=c.getContext('2d');g.fillStyle=col;g.fillRect(0,0,256,512);
 for(let i=0;i<4000;i++){const v=Math.random()>.5?255:0;g.fillStyle=`rgba(${v},${v},${v},.05)`;g.fillRect(Math.random()*256,Math.random()*512,2,2)}
 g.strokeStyle='rgba(0,0,0,.10)';g.lineWidth=1;for(let i=-512;i<512;i+=16){g.beginPath();g.moveTo(0,i);g.lineTo(256,i+256);g.stroke();g.beginPath();g.moveTo(0,i+256);g.lineTo(256,i);g.stroke()}
 for(let y=14;y<500;y+=9){g.fillStyle='rgba(0,0,0,.30)';g.fillRect(0,y,256,2);g.fillStyle='rgba(255,255,255,.10)';g.fillRect(0,y+2,256,1)}
 // V15.10.22: six moulded ribs along the roller (across the road), so a turning roller shows it
 for(let k=0;k<6;k++){const x=k*256/6;g.fillStyle='rgba(0,0,0,.72)';g.fillRect(x,0,16,512);g.fillStyle='rgba(255,255,255,.35)';g.fillRect(x+16,0,5,512)}
 g.fillStyle='rgba(0,0,0,.5)';g.fillRect(0,0,256,5);g.fillRect(0,507,256,5);return c}
function tapeCanvas(col){   // reflective tape: micro-prismatic honeycomb
 const c=cvs(64,64),g=c.getContext('2d');g.fillStyle=col;g.fillRect(0,0,64,64);const R=8,h=R*Math.sqrt(3);g.strokeStyle='rgba(255,255,255,.5)';g.lineWidth=1.4;
 for(let row=-1;row<10;row++)for(let k=-1;k<10;k++){const cx=k*R*1.5,cy=row*h+(k%2?h/2:0);g.beginPath();for(let s=0;s<6;s++){const a=s*Math.PI/3;g.lineTo(cx+R*Math.cos(a),cy+R*Math.sin(a))}g.closePath();g.fillStyle='rgba(255,255,255,.08)';g.fill();g.stroke()}return c}
let M=null;const LOOKM={};
function mats(){if(M)return M;const bt=tex(baseCanvas(),21,15);
 M={galv:new THREE.MeshStandardMaterial({map:tex(galvCanvas()),metalness:.85,roughness:.38}),steel:new THREE.MeshStandardMaterial({color:0x9aa0a6,metalness:.9,roughness:.3}),
  base:new THREE.MeshStandardMaterial({map:bt,bumpMap:bt,bumpScale:.6,roughness:.65,metalness:.1}),
  step:(()=>{const t=tex(baseCanvas(),22,1.75);return new THREE.MeshStandardMaterial({map:t,bumpMap:t,bumpScale:.6,roughness:.7,metalness:.1})})()};return M}
// per variation and anti-slip grip (the knurl's relief: bump scale 0-2, as in the configurator)
function lookMats(key,grip=50){const id=key+'|'+grip;if(LOOKM[id])return LOOKM[id];const V=ROLLER_LOOKS[key]||ROLLER_LOOKS.yellowBlack,rub=col=>{const t=tex(rubberCanvas(col));return new THREE.MeshStandardMaterial({map:t,bumpMap:t,bumpScale:grip/100*2,roughness:.82,metalness:0})};
 const a=rub(V.a);return LOOKM[id]={a,b:V.b===V.a?a:rub(V.b),cap:new THREE.MeshStandardMaterial({color:V.acc,roughness:.5,metalness:.05}),nose:new THREE.MeshStandardMaterial({color:V.acc,roughness:.45}),
  tape:new THREE.MeshStandardMaterial({map:tex(tapeCanvas(V.acc),26,1),metalness:.25,roughness:.28,emissive:new THREE.Color(V.acc),emissiveIntensity:.12})}}

// One module at full size in its own frame (x along the rollers, z across them, y up). The fixed parts are merged
// into one mesh per material; the rollers are one instanced mesh per colour, turned by spin().
function module(f){const m=mats(),L=lookMats(f.look,f.grip??50),bolts=f.bolts!==false,{n,pitch,r,nS}=geom(f),grp=new THREE.Group(),sets=new Map(),solids=[];
 // (all non-indexed, so boxes, cylinders and the extruded chamfers merge into one geometry)
 const put=(geo,mat,x,y,z)=>{geo.translate(x,y,z);if(geo.index){const g=geo.toNonIndexed();geo.dispose();geo=g}if(!sets.has(mat))sets.set(mat,[]);sets.get(mat).push(geo)};
 const box=(w,h,d,mat,x,y,z)=>put(new THREE.BoxGeometry(w,h,d),mat,x,y,z);
 const cylX=(rad,len,seg,mat,x,y,z)=>{const g=new THREE.CylinderGeometry(rad,rad,len,seg);g.rotateZ(Math.PI/2);put(g,mat,x,y,z)};
 const cylY=(rad,h,seg,mat,x,y,z)=>put(new THREE.CylinderGeometry(rad,rad,h,seg),mat,x,y,z);
 // base plate (86 x 60 cm) with chamfered ends
 box(.86,PLATE.h,.6,m.base,0,PLATE.h/2,0);
 const ws=new THREE.Shape();ws.moveTo(.43,0);ws.lineTo(.45,0);ws.lineTo(.43,PLATE.h);ws.closePath();
 for(const ry of[0,Math.PI]){const g=new THREE.ExtrudeGeometry(ws,{depth:.6,bevelEnabled:false});g.translate(0,0,-.3);g.rotateY(ry);put(g,m.base,0,0,0)}
 // galvanized end blocks with bolted base flanges and accent corner caps
 for(const sx of[-1,1]){box(END.w,.064,.575,m.galv,sx*END.x,.054,0);box(.03,.006,.47,m.galv,sx*.412,.025,0);for(const sz of[-1,1])box(.058,.01,.06,L.cap,sx*.421,.027,sz*.27)}
 // axles, collars, spacers, washers and nuts of every roller (fixed; the rubber bodies turn)
 const zs=[];for(let i=0;i<n;i++)zs.push(-USABLE/2+pitch*(i+.5));
 for(const z of zs){cylX(.0055,.82,12,m.steel,0,CY,z);for(const sx of[-1,1]){cylX(r*.62,.014,20,m.galv,sx*.342,CY,z);cylX(.01,.008,16,m.steel,sx*.353,CY,z);cylX(.014,.002,20,m.steel,sx*.3985,CY,z);cylX(.0095,.008,6,m.steel,sx*.4035,CY,z)}}
 // reflective tape on the long edges, and the small iron nails, bolts, washers, slots and tick marks
 if(f.tape!==false)for(const sz of[-1,1])box(.66,.002,.026,L.tape,0,.023,sz*.2775);
 if(bolts){
 for(let x=-.33;x<=.3301;x+=.03)for(const sz of[-1,1])for(const zz of[.2585,.2935])cylY(.0042,.0018,10,m.galv,x,.0229,sz*zz);
 for(let x=-.33;x<=.3301;x+=.01)for(const sz of[-1,1])box(.0012,.0008,.007,m.steel,x,.0225,sz*.2985);
 const bz=[];for(let i=0;i<=n;i++)bz.push(-USABLE/2+pitch*i);
 for(const sx of[-1,1]){bz.forEach(z=>{cylY(.0115,.0018,16,m.galv,sx*END.x,.0869,z);cylY(.0078,.0055,6,m.steel,sx*END.x,.09055,z);box(.0016,.012,.028,m.base,sx*.3975,.04,z)});
  [-.2,-.1,0,.1,.2].forEach(z=>{cylY(.0115,.0018,16,m.galv,sx*.412,.0289,z);cylY(.0078,.0055,6,m.steel,sx*.412,.03255,z)});
  for(const sz of[-1,1])for(const o of[-.014,.014]){cylY(.0115,.0018,16,m.galv,sx*.421,.0329,sz*.27+o);cylY(.0078,.0055,6,m.steel,sx*.421,.03655,sz*.27+o)}}}
 // approach steps on both long sides, with an accent nosing, galvanized end plates and bolts
 for(const sz of[-1,1])for(let k=0;k<nS;k++){const top=PLATE.h*(nS-k)/(nS+1),zc=sz*(PLATE.z+k*STEP+STEP/2);
  box(.88,top,STEP,m.step,0,top/2,zc);box(.88,.003,.008,L.nose,0,top+.0015,sz*(PLATE.z+(k+1)*STEP-.004));for(const sx of[-1,1])box(.004,top,STEP,m.galv,sx*.442,top/2,zc);
  if(bolts)[-.3,-.15,0,.15,.3].forEach(x=>cylY(.0078,.0055,6,m.steel,x,top+.00275,zc))}
 for(const[mat,list]of sets){const g=BufferGeometryUtils.mergeBufferGeometries(list);list.forEach(x=>x.dispose());const mesh=new THREE.Mesh(g,mat);mesh.castShadow=mesh.receiveShadow=true;grp.add(mesh);solids.push(mesh)}
 // rollers: alternating colours, as instanced meshes
 const body=new THREE.CylinderGeometry(r,r,ROLL_LEN,40);body.rotateZ(Math.PI/2);const spin=[];
 for(const[mat,pick]of[[L.a,i=>i%2===0],[L.b,i=>i%2===1]]){const idx=zs.map((z,i)=>i).filter(pick);if(!idx.length)continue;
  const im=new THREE.InstancedMesh(body,mat,idx.length);im.castShadow=im.receiveShadow=true;im.frustumCulled=false;grp.add(im);solids.push(im);spin.push({im,z:idx.map(i=>zs[i]),idx})}
 return{grp,solids,spin,r}}

// build the feature's modules on the track. at(s,d): track frame; parent: the track group; solid(mesh): register for
// the ToF sensors and contacts. Returns spin(dt, speed) to turn the rollers (speed: m/s of the tyres on them).
// frame {x, z, tx, tz}: the bump's centre and the road's direction there. It is built straight; on a bend the track
// lays it along the road (bend.js), and the rollers are then set with each one's userData.bendPre
export function buildRollerBump(f,{frame:c,parent,solid}){const mods=[],nx=-c.tz,nz=c.tx;
 const{kx,centres}=rollerFit(f);
 for(const mc of centres){const md=module(f);md.grp.scale.set(kx,kOf(f),kOf(f));md.grp.position.set(c.x+nx*mc,0,c.z+nz*mc);   // scale x: across the road (fills it); y, z: the chosen size
  md.grp.rotation.y=-Math.atan2(c.tz,c.tx)+Math.PI/2;   // module z along the road, x across it
  md.grp.traverse(o=>{if(o.isMesh){o.userData.label='roller bump';o.userData.visualAsset=true}});parent.add(md.grp);md.solids.forEach(solid);mods.push(md)}
 // V15.10.22: every roller turns on its own (angle and spin rate per module and roller). update(dt, contacts):
 // contacts [{m, i, w}] give the spin rate w (rad/s, + turns the top towards the road's direction) of the rollers a
 // tyre is on, from the physics (the force the tyre puts into them); the others coast down on their bearings.
 const O=new THREE.Object3D(),BM=new THREE.Matrix4(),n=geom(f).n,ang=mods.map(()=>new Float32Array(n)),om=mods.map(()=>new Float32Array(n)),COAST=1.2;
 const draw=()=>{mods.forEach((md,m)=>{for(const s of md.spin){const pre=s.im.userData.bendPre;s.z.forEach((z,j)=>{O.position.set(0,CY,z);O.rotation.set(ang[m][s.idx[j]],0,0);O.updateMatrix();s.im.setMatrixAt(j,pre?BM.multiplyMatrices(pre[j],O.matrix):O.matrix)});s.im.instanceMatrix.needsUpdate=true}})};
 draw();let moving=false;
 return{n,mods,draw,update(dt,contacts=[]){if(!dt||f.spin===false)return;const set=new Set();
  for(const c of contacts)if(c.m>=0&&c.m<mods.length&&c.i>=0&&c.i<n){om[c.m][c.i]=c.w;set.add(c.m*n+c.i)}
  if(!set.size&&!moving)return;let any=false;const decay=Math.exp(-dt/COAST);
  for(let m=0;m<mods.length;m++)for(let i=0;i<n;i++){if(!set.has(m*n+i))om[m][i]*=decay;if(Math.abs(om[m][i])<.02)om[m][i]=0;else any=true;ang[m][i]+=om[m][i]*dt}
  moving=any;draw()},
  rate:(m,i)=>om[m]?.[i]||0}}

// saved settings of the roller bumps on a track (by order along the track), checked against the allowed ranges
export function rollerSettings(saved,f){const s={...ROLLER_DEFAULTS,look:f.look||ROLLER_DEFAULTS.look,n:f.n||7,steps:f.steps??1,...(saved||{})};
 if(!ROLLER_LOOKS[s.look])s.look=ROLLER_DEFAULTS.look;
 for(const[k,a,b,int]of[['n',3,9,1],['steps',1,5,1],['grip',0,100,0],['k',.3,.6,0],['drag',0,100,0]]){let v=+s[k];if(!Number.isFinite(v))v=ROLLER_DEFAULTS[k];v=Math.min(b,Math.max(a,v));s[k]=int?Math.round(v):v}
 for(const k of['stairs','tape','bolts','spin'])s[k]=s[k]!==false;return s}
