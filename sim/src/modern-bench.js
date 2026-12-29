// ===== Modern bench: a garden object from the stand-alone "2. Modern Bench" configurator (V15.10.18) =====
// Two solid end blocks (concrete, cast iron or steel) on dark plinths, with optional brushed top caps, panel grooves
// and cap bolts; seat slats (wood, iron or composite) on steel battens with screws; an optional backrest of boards on
// leaning posts with straps and foot plates, and optional armrests on posts. Settings are the configurator's panel;
// its floor, scene, views, labels and spin are not part of the object. The pasted configurator's build line was cut
// off (length, width, seat height, block width, slat count and gap, backrest height and boards): those come from the
// matching sliders. The garden lays the classic bench's photographed finishes on top when they are chosen.
import * as THREE from 'three';
import {cv,rnd,speck,getTex,metalCanvas,slab,CB_WOOD,CB_IRON,CB_COMP} from './curved-bench.js';

export const MB_LEG_MATS={concrete:'🧱 Concrete',iron:'⚙️ Cast iron',steel:'🔩 Steel',concretePhoto:'🏗️ Cast concrete (photo)',castPaint:'🎨 Painted cast iron (photo)',powder:'🖌️ Powder coat (photo)',anodized:'✨ Anodized aluminium (photo)'};
export const MB_LEG_COLS={charcoal:{sw:'#3b3e43',c:0x6e7279},black:{sw:'#1c1d20',c:0x3a3b3f},graphite:{sw:'#55585d',c:0x8d9198},silver:{sw:'#c4c8cc',c:0xf0f2f4},
 sand:{sw:'#cfc3ad',c:0xffefd4},green:{sw:'#3f5f4c',c:0x6a9e83},rust:{sw:'#9a4f2a',c:0xd8763e}};
export const MB_CAP_COLS={steel:{sw:'#b9bfc5',c:0xc2c8ce},black:{sw:'#202124',c:0x303236},bronze:{sw:'#8a6b3a',c:0xb08a4c},white:{sw:'#e8e8e5',c:0xf2f2ef},match:{sw:'linear-gradient(135deg,#3b3e43 50%,#c4c8cc 50%)',c:0}};
export const MB_DEFAULTS={seatMat:'wood',seatWood:'teak',seatIron:'steel',seatComp:'grey',legMat:'concrete',legCol:'charcoal',capCol:'steel',len:160,wid:45,hgt:45,blk:18,
 slats:6,gap:6,thick:4,rad:10,caps:'on',bolts:'on',lines:'on',round:'on',arms:'off',back:'off',bslats:3,bht:45,gloss:35,grain:55,rough:70,weather:0};

function concCanvas(){const W=512,H=512,c=cv(W,H),g=c.getContext('2d');g.fillStyle='#bdbdbb';g.fillRect(0,0,W,H);
 for(let i=0;i<260;i++){const x=rnd(0,W),y=rnd(0,H),r=rnd(20,90),v=Math.random()>.5?255:0,gg=g.createRadialGradient(x,y,0,x,y,r);gg.addColorStop(0,'rgba('+v+','+v+','+v+',.06)');gg.addColorStop(1,'rgba('+v+','+v+','+v+',0)');g.fillStyle=gg;g.fillRect(x-r,y-r,2*r,2*r)}
 for(let i=0;i<1100;i++){g.fillStyle='rgba(40,40,42,'+rnd(.25,.55)+')';g.beginPath();g.arc(rnd(0,W),rnd(0,H),rnd(.5,2.1),0,7);g.fill()}
 speck(g,W,H,12000,70,230,.16);return c}

// each bench its own materials: four seat tints, the legs, the caps, steel fittings, the dark frame, the grooves
export function modernMats(){return{seat:[0,1,2,3].map(()=>new THREE.MeshPhysicalMaterial({})),leg:new THREE.MeshStandardMaterial({}),cap:new THREE.MeshStandardMaterial({}),
 steel:new THREE.MeshStandardMaterial({color:0xc9ced4,metalness:.95,roughness:.28}),frame:new THREE.MeshStandardMaterial({color:0x26282c,metalness:.7,roughness:.55}),groove:new THREE.MeshStandardMaterial({color:0x0c0d0e,roughness:.8})}}
// the configurator's own seat and leg finishes (the seat is shared with the curved bench's look code)
export function modernLegLooks(M,st){const rough=st.rough/100,grain=st.grain/100,m=st.legMat,c=MB_LEG_COLS[st.legCol].c,L=M.leg;let t;
 if(m==='iron'){t=getTex('cast',()=>metalCanvas('#9a9a9e',false));L.metalness=.65;L.bumpScale=.1+grain*.3}
 else if(m==='steel'){t=getTex('brushedLeg',()=>metalCanvas('#bcbcc0',true));L.metalness=.92;L.bumpScale=.03+grain*.1}
 else{t=getTex('conc',concCanvas);L.metalness=.02;L.bumpScale=.1+grain*.5}
 L.map=t;L.bumpMap=t;L.normalMap=null;L.roughnessMap=null;L.color.setHex(c);L.roughness=m==='steel'?.15+rough*.55:rough;L.needsUpdate=true;
 const cc=MB_CAP_COLS[st.capCol];if(cc.c){const C=M.cap;C.color.setHex(cc.c);C.metalness=.9;C.roughness=.32;C.map=getTex('brushedCap',()=>metalCanvas('#bcbcc0',true));C.needsUpdate=true}}

// build into `parent` (centred, the seat's front towards +z); returns the solid meshes (not screws or grooves)
export function buildModern(parent,st,M){const on=k=>st[k]!=='off',solids=[];
 const L=st.len/100,W=st.wid/100,seatH=st.hgt/100,bw=Math.min(st.blk/100,L/2-.2),n=st.slats,gap=st.gap/1000,th=st.thick/100,r=on('round')?st.rad/1000:.0004;
 const bench=new THREE.Group();parent.add(bench);
 const add=(geo,mat,x,y,z,par,solid=true)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);(par||bench).add(m);if(solid)solids.push(m);return m};
 const capT=on('caps')?.022:0,plinth=.014,blockTop=seatH+.012,mainH=blockTop-capT-plinth,capM=st.capCol==='match'?M.leg:M.cap,bx=L/2-bw/2;
 // end blocks
 for(const s of[-1,1]){const x=s*bx;
  add(slab(bw-.03,W-.03,plinth,.002,true),M.frame,x,plinth/2,0);add(slab(bw,mainH,W,r,false,[.5,.5,.31*s,.5]),M.leg,x,plinth+mainH/2,0);
  if(on('caps'))add(slab(bw+.014,W+.014,capT,Math.min(r*.7,.008),true,[.3,.3,.5,.5]),capM,x,blockTop-capT/2,0);
  if(on('lines'))for(const z of[-1,1]){const zz=z*(W/2+.0004),m=.03,gy0=plinth+m,gy1=plinth+mainH-m,gh=gy1-gy0;
   add(new THREE.BoxGeometry(bw-2*m,.0035,.0012),M.groove,x,gy0,zz,null,false);add(new THREE.BoxGeometry(bw-2*m,.0035,.0012),M.groove,x,gy1,zz,null,false);
   for(const q of[-1,1])add(new THREE.BoxGeometry(.0035,gh,.0012),M.groove,x+q*(bw/2-m),(gy0+gy1)/2,zz,null,false)}
  if(on('bolts')&&on('caps'))for(const a of[-1,1])for(const b of[-1,1])add(new THREE.CylinderGeometry(.0085,.0085,.005,6),M.steel,x+a*(bw/2-.03),blockTop+.0025,b*(W/2-.03),null,false)}
 // seat slats on steel battens
 const m0=.01,wd=(W-2*m0-(n-1)*gap)/n,Ls=L-2*bw+.03,rs=Math.min(r,.012,th/2-.001,wd/2-.001),uvTile=st.seatMat==='wood'?.9:.7;
 for(let i=0;i<n;i++){const v=(i*3+(i>>1))%4,z=-W/2+m0+wd/2+i*(wd+gap);add(slab(Ls,wd,th,rs,true,[uvTile,wd,Math.random(),.5]),M.seat[v],0,seatH-th/2,z)}
 const nb=Math.max(2,Math.ceil((Ls-.1)/.5)),bxs=[];for(let k=0;k<nb;k++)bxs.push(-(Ls/2-.09)+(Ls-.18)*k/(nb-1));
 bxs.forEach(x=>add(new THREE.BoxGeometry(.035,.04,W-2*m0-.01),M.frame,x,seatH-th-.02,0));
 if(on('bolts')){const sg=new THREE.CylinderGeometry(.0055,.0055,.0016,10);for(let i=0;i<n;i++){const z=-W/2+m0+wd/2+i*(wd+gap);bxs.forEach(x=>add(sg,M.steel,x,seatH+.0006,z,null,false))}}
 // back posts, backrest boards, armrests
 const tilt=.13,Hb=st.bht/100,nbB=st.bslats,postW=.055,postD=.05,z0=-W/2+.032,armH=.21;
 const flange=(x,z)=>{add(slab(.09,.09,.006,.002,true),M.steel,x,blockTop+.003,z,null,false);if(on('bolts'))for(const a of[-1,1])for(const b of[-1,1])add(new THREE.CylinderGeometry(.0055,.0055,.003,6),M.steel,x+a*.033,blockTop+.0075,z+b*.033,null,false)};
 const postGeo=h=>slab(postW,h,postD,.006,false,[.5,.5,.7,.5]),topCap=(x,y,z,par)=>add(slab(postW+.008,postD+.008,.006,.002,true),M.steel,x,y,z,par,false),screwG=new THREE.CylinderGeometry(.0055,.0055,.002,10);
 if(on('back')){const hp=Hb+.03,bg=new THREE.Group();bg.position.set(0,blockTop,z0);bg.rotation.x=-tilt;bench.add(bg);
  for(const s of[-1,1]){flange(s*bx,z0);add(postGeo(hp),M.leg,s*bx,hp/2,0,bg);topCap(s*bx,hp+.003,0,bg)}
  const wB=.09,y0=.15,span=Math.max(0,Hb-y0-wB),bl=2*bx+postW,zb=postD/2+.015;
  for(let i=0;i<nbB;i++){const y=y0+wB/2+(nbB>1?span*i/(nbB-1):0);add(slab(bl,wB,.028,.009,false,[.9,wB,Math.random(),.5]),M.seat[(i+1)%4],0,y,zb,bg);
   if(on('bolts'))for(const s of[-1,1])add(screwG,M.steel,s*bx,y,zb+.0147,bg,false).rotation.x=Math.PI/2}
  const mids=Math.max(0,Math.floor(2*bx/.75)-1);
  for(let k=1;k<=mids;k++){const x=-bx+2*bx*k/(mids+1);add(new THREE.BoxGeometry(.04,Hb+.002,.012),M.frame,x,(Hb-.022)/2,.02,bg);add(slab(.06,.075,.005,.002,true),M.steel,x,seatH+.0025,z0+.02,null,false);
   if(on('bolts'))for(const b of[-1,1])add(screwG,M.steel,x,seatH+.0058,z0+.02+b*.025,null,false)}}
 if(on('arms'))for(const s of[-1,1]){const x=s*bx,z1=W/2-.04,yTop=blockTop+armH;flange(x,z1);add(postGeo(armH),M.leg,x,blockTop+armH/2,z1);
  let zBack;if(on('back'))zBack=z0-Math.sin(tilt)*armH-.035;else{flange(x,z0);add(postGeo(armH),M.leg,x,blockTop+armH/2,z0);zBack=z0-.035}
  const zFront=z1+.035,len=zFront-zBack,zc=(zFront+zBack)/2;add(slab(.062,.052,.006,.002,true),M.steel,x,yTop+.003,z1,null,false);
  if(!on('back'))add(slab(.062,.052,.006,.002,true),M.steel,x,yTop+.003,z0,null,false);
  add(slab(len,.072,.036,.011,true,[.9,.072,Math.random(),.5]),M.seat[0],x,yTop+.024,zc).rotation.y=Math.PI/2;
  if(on('bolts'))for(const zz of[zFront-.03,zBack+.03])add(screwG,M.steel,x,yTop+.0428,zz,null,false)}
 return solids}
