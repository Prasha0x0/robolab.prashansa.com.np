// ===== Curved bench: a garden object from the stand-alone "3. Curved Bench" configurator (V15.10.18) =====
// Curved seat slats (wood, iron or composite) on two curved steel rails, pedestal legs, end plates, an optional curved
// backrest of boards on leaning posts with straps, optional armrests on front posts, screws and bolts, rounded edges.
// The bench faces the centre of its arc (or away from it). Settings are the configurator's panel (Seat & backrest
// boards, Steel frame, Curve & size, Seat slats, Backrest & armrests, Options, Finish); its floor, scene, views, labels
// and spin are not part of the object. The pasted configurator left some names undefined (seat height, slat count,
// arc angle, board count, armrest height); they are taken from the matching sliders.
import * as THREE from 'three';

export const CB_SEAT_MATS={wood:'🪵 Wood',iron:'⚙️ Iron',composite:'🧱 Composite'};
export const CB_WOOD={teak:{sw:'#c47e3e',stops:['#d38e4a','#c47e3e','#b46f33'],grain:'110,60,20',knots:.2},oak:{sw:'#c9a06a',stops:['#d8ad74','#cc9f64','#bd9158'],grain:'120,80,40',knots:.2},
 walnut:{sw:'#5d4028',stops:['#6b4a2c','#5c3d22','#4e331c'],grain:'25,14,6',knots:.2},cedar:{sw:'#a65a3a',stops:['#b8683f','#a65a3a','#94502f'],grain:'80,30,15',knots:.3},
 ash:{sw:'#d8c3a0',stops:['#e4d1af','#d8c3a0','#cab590'],grain:'150,120,80',knots:.1},ebony:{sw:'#2c2018',stops:['#372a20','#2c2018','#21170f'],grain:'8,5,2',knots:.05},
 greywash:{sw:'#9a9893',stops:['#a6a49f','#9a9893','#8d8b86'],grain:'70,68,62',knots:.15},
 // the classic bench's photographed teak and cedar (visual/materials/bench; laid on by the garden, with weathering)
 teakPhoto:{sw:'#b07a3e',stops:['#d38e4a','#c47e3e','#b46f33'],grain:'110,60,20',knots:0,photo:'teak'},cedarPhoto:{sw:'#8e4a2e',stops:['#b8683f','#a65a3a','#94502f'],grain:'80,30,15',knots:0,photo:'cedar'}};
export const CB_IRON={steel:{sw:'#b4b9bf',c:0xc4c9cf},black:{sw:'#2a2c30',c:0x3a3d42},green:{sw:'#3b6b49',c:0x5f9a74},corten:{sw:'#a2552b',c:0xd0733a},white:{sw:'#e6e6e2',c:0xf4f4f0}};
export const CB_COMP={grey:{sw:'#8d9094',c:0xc2c5c9},brown:{sw:'#6b4f38',c:0xa07a58},sand:{sw:'#cdbb98',c:0xf0dcb4},black:{sw:'#2b2c2f',c:0x55575c},teak:{sw:'#b8743a',c:0xe3a468}};
// the last three are the classic bench's photographed frame finishes (painted sand-cast iron, powder coat, anodized)
export const CB_FR_MATS={steel:'⬛ Coated steel',cast:'⚙️ Cast iron',stainless:'🔩 Stainless',corten:'🟫 Corten',castPaint:'🎨 Painted cast iron (photo)',powder:'🖌️ Powder coat (photo)',anodized:'✨ Anodized aluminium (photo)'};
export const PHOTO_FRAMES=['castPaint','powder','anodized'];
export const CB_FR_COLS={black:{sw:'#1d1e21',c:0x4a4c50},graphite:{sw:'#44474c',c:0x7a7e85},anthracite:{sw:'#2f3a45',c:0x5d7088},bronze:{sw:'#6b5a42',c:0xa89070},
 green:{sw:'#34513f',c:0x5f8f72},white:{sw:'#e8e8e5',c:0xfafaf7},silver:{sw:'#b9bec4',c:0xe6eaee},rust:{sw:'#9a4f2a',c:0xdc7a42}};
export const CB_DEFAULTS={seatMat:'wood',seatWood:'teak',seatIron:'steel',seatComp:'grey',frMat:'steel',frCol:'black',rad:180,ang:62,dep:46,hgt:44,slope:3,slats:8,gap:7,thick:3,edge:6,
 back:'on',bslats:5,bht:40,tilt:14,arms:'on',armH:21,inward:'on',plates:'on',bolts:'on',round:'on',gloss:35,grain:55,rough:55};

// ----- textures (cached canvases) -----
export const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
export const rnd=(a,b)=>a+Math.random()*(b-a),TX={};
const mkTex=c=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;t.encoding=THREE.sRGBEncoding;return t};
export function speck(g,W,H,n,lo,hi,a){for(let i=0;i<n;i++){const v=rnd(lo,hi)|0;g.fillStyle='rgba('+v+','+v+','+v+','+a+')';g.fillRect(Math.random()*W,Math.random()*H,rnd(1,2.2),rnd(1,2.2))}}
function woodCanvas(p){const W=1024,H=256,c=cv(W,H),g=c.getContext('2d'),gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,p.stops[0]);gr.addColorStop(.5,p.stops[1]);gr.addColorStop(1,p.stops[2]);g.fillStyle=gr;g.fillRect(0,0,W,H);
 for(let i=0;i<16;i++){const y=rnd(0,H),h=rnd(6,42);g.fillStyle=Math.random()>.5?'rgba(255,238,205,'+rnd(.03,.08)+')':'rgba('+p.grain+','+rnd(.04,.09)+')';g.fillRect(0,y,W,h)}
 for(let i=0;i<170;i++){const y0=rnd(0,H),amp=rnd(.6,4),fq=rnd(.004,.02),ph=rnd(0,6.3);g.strokeStyle='rgba('+p.grain+','+rnd(.05,.26)+')';g.lineWidth=rnd(.4,2.2);g.beginPath();
  for(let x=0;x<=W;x+=14){const y=y0+Math.sin(x*fq+ph)*amp+Math.sin(x*fq*3.1+ph)*amp*.35;x?g.lineTo(x,y):g.moveTo(x,y)}g.stroke()}
 for(let i=0;i<900;i++){const x=rnd(0,W),y=rnd(0,H);g.strokeStyle='rgba('+p.grain+','+rnd(.08,.22)+')';g.lineWidth=rnd(.6,1.3);g.beginPath();g.moveTo(x,y);g.lineTo(x+rnd(3,14),y+rnd(-.5,.5));g.stroke()}
 if(Math.random()<p.knots){const kx=rnd(150,W-150),ky=rnd(50,H-50);for(let r=26;r>2;r-=3){g.strokeStyle='rgba('+p.grain+','+(.1+(26-r)*.012)+')';g.lineWidth=1.4;g.beginPath();g.ellipse(kx,ky,r*1.9,r*.8,0,0,7);g.stroke()}
  g.fillStyle='rgba('+p.grain+',.55)';g.beginPath();g.ellipse(kx,ky,4,2.2,0,0,7);g.fill()}return c}
export function metalCanvas(base,brushed){const W=512,H=512,c=cv(W,H),g=c.getContext('2d');g.fillStyle=base;g.fillRect(0,0,W,H);
 if(brushed){for(let i=0;i<650;i++){const y=rnd(0,H),x=rnd(-40,W),l=rnd(60,320),v=Math.random()>.5?255:0;g.strokeStyle='rgba('+v+','+v+','+v+','+rnd(.03,.11)+')';g.lineWidth=rnd(.5,1.4);g.beginPath();g.moveTo(x,y);g.lineTo(x+l,y+rnd(-.6,.6));g.stroke()}}
 else{for(let i=0;i<200;i++){const x=rnd(0,W),y=rnd(0,H),r=rnd(10,60),v=Math.random()>.5?255:0,gg=g.createRadialGradient(x,y,0,x,y,r);gg.addColorStop(0,'rgba('+v+','+v+','+v+',.07)');gg.addColorStop(1,'rgba('+v+','+v+','+v+',0)');g.fillStyle=gg;g.fillRect(x-r,y-r,2*r,2*r)}
  for(let i=0;i<500;i++){g.fillStyle='rgba(20,20,20,'+rnd(.2,.5)+')';g.beginPath();g.arc(rnd(0,W),rnd(0,H),rnd(.5,1.6),0,7);g.fill()}}
 speck(g,W,H,6000,90,220,.18);return c}
function coatCanvas(){const W=256,H=256,c=cv(W,H),g=c.getContext('2d');g.fillStyle='#b4b4b4';g.fillRect(0,0,W,H);for(let i=0;i<5200;i++){const v=rnd(120,235)|0,r=rnd(.6,1.8);g.fillStyle='rgba('+v+','+v+','+v+',.35)';g.beginPath();g.arc(rnd(0,W),rnd(0,H),r,0,7);g.fill()}return c}
function rustCanvas(){const W=512,H=512,c=cv(W,H),g=c.getContext('2d');g.fillStyle='#b5b5b5';g.fillRect(0,0,W,H);
 for(let i=0;i<320;i++){const x=rnd(0,W),y=rnd(0,H),r=rnd(10,70),v=Math.random()>.45?255:60,gg=g.createRadialGradient(x,y,0,x,y,r);gg.addColorStop(0,'rgba('+v+','+(v*.8|0)+','+(v*.6|0)+',.12)');gg.addColorStop(1,'rgba(0,0,0,0)');g.fillStyle=gg;g.fillRect(x-r,y-r,2*r,2*r)}
 speck(g,W,H,9000,70,230,.22);return c}
export function wpcCanvas(){const W=512,H=256,c=cv(W,H),g=c.getContext('2d');g.fillStyle='#b4b4b4';g.fillRect(0,0,W,H);
 for(let y=0;y<H;y+=8){g.fillStyle='rgba(0,0,0,.32)';g.fillRect(0,y,W,1.4);g.fillStyle='rgba(255,255,255,.16)';g.fillRect(0,y+1.6,W,1)}
 for(let i=0;i<260;i++){g.strokeStyle='rgba(0,0,0,'+rnd(.03,.08)+')';g.lineWidth=rnd(.5,1.2);const y=rnd(0,H),x=rnd(0,W);g.beginPath();g.moveTo(x,y);g.lineTo(x+rnd(20,120),y+rnd(-1,1));g.stroke()}
 speck(g,W,H,5000,80,230,.16);return c}
export const getTex=(key,fn)=>TX[key]||(TX[key]=mkTex(fn()));
export const woodTex=(k,v)=>getTex('w'+k+v,()=>woodCanvas(CB_WOOD[k]));

// ----- materials (each bench its own: four seat tints, the frame, the screws) -----
export const TINT=[1,.93,.97,.9];
export function curvedMats(){return{seat:[0,1,2,3].map(()=>new THREE.MeshPhysicalMaterial({side:THREE.DoubleSide})),frame:new THREE.MeshStandardMaterial({side:THREE.DoubleSide}),
 steel:new THREE.MeshStandardMaterial({color:0xc9ced4,metalness:.95,roughness:.28})}}
export function curvedLooks(M,st){seatLooks(M.seat,st);frameLooks(M.frame,st)}
// seat and backrest boards (also the modern bench's): wood (procedural), brushed iron or composite
export function seatLooks(seat,st){const gloss=st.gloss/100,grain=st.grain/100,m=st.seatMat;
 seat.forEach((mt,i)=>{mt.color.setHex(0xffffff);mt.normalMap=null;mt.roughnessMap=null;
  if(m==='wood'){const t=woodTex(st.seatWood,i);mt.map=t;mt.bumpMap=t;mt.bumpScale=.03+grain*.3;mt.color.multiplyScalar(TINT[i]);mt.metalness=0;mt.roughness=.85-gloss*.6;mt.clearcoat=gloss*.7;mt.clearcoatRoughness=.25}
  else if(m==='iron'){const t=getTex('brushed',()=>metalCanvas('#b8b8bc',true));mt.map=t;mt.bumpMap=t;mt.bumpScale=.02+grain*.12;mt.color.setHex(CB_IRON[st.seatIron].c);mt.metalness=.92;mt.roughness=.6-gloss*.4;mt.clearcoat=0}
  else{const t=getTex('wpc',wpcCanvas);mt.map=t;mt.bumpMap=t;mt.bumpScale=.05+grain*.35;mt.color.setHex(CB_COMP[st.seatComp].c);mt.metalness=0;mt.roughness=.8-gloss*.35;mt.clearcoat=0}
  mt.needsUpdate=true})}
function frameLooks(f,st){const grain=st.grain/100,rough=st.rough/100,fm=st.frMat;let t;f.normalMap=null;f.roughnessMap=null;
 if(fm==='steel'){t=getTex('coat',coatCanvas);f.metalness=.45;f.bumpScale=.05+grain*.1;f.roughness=.25+rough*.6}
 else if(fm==='cast'){t=getTex('cast',()=>metalCanvas('#9a9a9e',false));f.metalness=.6;f.bumpScale=.1+grain*.3;f.roughness=.35+rough*.6}
 else if(fm==='stainless'){t=getTex('brushedFr',()=>metalCanvas('#c0c0c4',true));f.metalness=.95;f.bumpScale=.03+grain*.1;f.roughness=.15+rough*.5}
 else{t=getTex('rust',rustCanvas);f.metalness=.3;f.bumpScale=.1+grain*.35;f.roughness=.55+rough*.4}
 f.map=t;f.bumpMap=t;f.color.setHex(CB_FR_COLS[st.frCol].c);f.needsUpdate=true}

// ----- geometry helpers (the configurator's) -----
export function rrShape(w,h,cr){const x=-w/2,y=-h/2,s=new THREE.Shape();if(cr<1e-4){s.moveTo(x,y);s.lineTo(x+w,y);s.lineTo(x+w,y+h);s.lineTo(x,y+h);s.closePath();return s}
 s.moveTo(x+cr,y);s.lineTo(x+w-cr,y);s.quadraticCurveTo(x+w,y,x+w,y+cr);s.lineTo(x+w,y+h-cr);s.quadraticCurveTo(x+w,y+h,x+w-cr,y+h);s.lineTo(x+cr,y+h);s.quadraticCurveTo(x,y+h,x,y+h-cr);s.lineTo(x,y+cr);s.quadraticCurveTo(x,y,x+cr,y);return s}
export function slab(len,wid,thick,r,flat,uv){r=Math.max(0,Math.min(r,len/2-.001,wid/2-.001,thick/2-.001));let g;
 if(r<.0008){g=new THREE.ExtrudeGeometry(rrShape(len,wid,0),{depth:thick,bevelEnabled:false});g.translate(0,0,-thick/2)}
 else{const cr=Math.max(0,Math.min(r*.8,(len-2*r)/2-.0002,(wid-2*r)/2-.0002));g=new THREE.ExtrudeGeometry(rrShape(len-2*r,wid-2*r,cr),{depth:thick-2*r,bevelEnabled:true,bevelThickness:r,bevelSize:r,bevelOffset:0,bevelSegments:3,curveSegments:5});g.translate(0,0,-(thick/2-r))}
 if(flat)g.rotateX(-Math.PI/2);if(uv){const a=g.attributes.uv;for(let i=0;i<a.count;i++)a.setXY(i,a.getX(i)/uv[0]+uv[2],a.getY(i)/uv[1]+uv[3])}return g}
function rrProfile(w,h,cr,a0,b0){cr=Math.max(.0006,Math.min(cr,w/2-.0005,h/2-.0005));const out=[],n=4;
 [[1,1,0],[-1,1,Math.PI/2],[-1,-1,Math.PI],[1,-1,Math.PI*1.5]].forEach(([sx,sy,t0])=>{const cx=sx*(w/2-cr),cy=sy*(h/2-cr);for(let k=0;k<=n;k++){const t=t0+Math.PI/2*k/n,c=Math.cos(t),s=Math.sin(t);out.push([a0+cx+cr*c,b0+cy+cr*s,c,s])}});return out}
function sweep(o){const seg=Math.max(8,Math.ceil(Math.abs(o.p1-o.p0)*o.Rc/.035)),pr=o.profile,np=pr.length,P=[],N=[],UV=[],I=[],ct=Math.cos(o.tilt||0),st=Math.sin(o.tilt||0);
 for(let i=0;i<=seg;i++){const ph=o.p0+(o.p1-o.p0)*i/seg,s=Math.sin(ph),c=Math.cos(ph);
  for(let j=0;j<np;j++){const[a,b,na,nb]=pr[j],rad=a*ct+b*st,up=-a*st+b*ct,R=o.Rc+o.sgn*rad;P.push(R*s,o.y0+up+(o.fy?o.fy(R):0),-R*c);
   const nr=o.sgn*(na*ct+nb*st),nu=-na*st+nb*ct;N.push(nr*s,nu,-nr*c);UV.push(ph*o.Rc/o.uTile+(o.uOff||0),(a*nb*nb+b*na*na)/o.vSpan+.5)}}
 const tri=(i0,i1,i2)=>{const ax=P[i1*3]-P[i0*3],ay=P[i1*3+1]-P[i0*3+1],az=P[i1*3+2]-P[i0*3+2],bx=P[i2*3]-P[i0*3],by=P[i2*3+1]-P[i0*3+1],bz=P[i2*3+2]-P[i0*3+2];
  const nx=ay*bz-az*by,ny=az*bx-ax*bz,nz=ax*by-ay*bx,d=nx*(N[i0*3]+N[i1*3]+N[i2*3])+ny*(N[i0*3+1]+N[i1*3+1]+N[i2*3+1])+nz*(N[i0*3+2]+N[i1*3+2]+N[i2*3+2]);d>=0?I.push(i0,i1,i2):I.push(i0,i2,i1)};
 for(let i=0;i<seg;i++)for(let j=0;j<np;j++){const a=i*np+j,b=i*np+(j+1)%np,c=a+np,d=b+np;tri(a,b,c);tri(b,d,c)}
 for(const end of[0,1]){const ph=end?o.p1:o.p0,tx=Math.cos(ph),tz=Math.sin(ph),sg=end?1:-1,base=P.length/3;let ca=0,cb=0;pr.forEach(q=>{ca+=q[0];cb+=q[1]});ca/=np;cb/=np;
  const rr=(a,b)=>{const rad=a*ct+b*st,up=-a*st+b*ct,R=o.Rc+o.sgn*rad;return[R*Math.sin(ph),o.y0+up+(o.fy?o.fy(R):0),-R*Math.cos(ph)]};
  [[ca,cb],...pr.map(q=>[q[0],q[1]])].forEach(([a,b])=>{const v=rr(a,b);P.push(v[0],v[1],v[2]);N.push(sg*tx,0,sg*tz);UV.push(a/o.vSpan+.5,b/o.vSpan+.5)});
  for(let j=0;j<np;j++)tri(base,base+1+j,base+1+(j+1)%np)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(N,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));g.setIndex(I);return g}

// Build the bench into `parent` (centred on the arc's middle, the seat facing +z when it faces the centre).
// Returns the solid meshes (seat, rails, legs, plates, posts, boards, armrests; not the screws).
export function buildCurved(parent,st,M){const on=k=>st[k]!=='off';
 const Rs=st.rad/100,TH=st.ang*Math.PI/180,D=st.dep/100,seatH=st.hgt/100,tanS=Math.tan(st.slope*Math.PI/180),n=st.slats,gap=st.gap/1000,th=st.thick/100;
 const nbB=st.bslats,Hb=st.bht/100,tilt=st.tilt*Math.PI/180,armH=st.armH/100;
 const dir=on('inward')?1:-1,Rin=Math.max(.15,Rs-D/2),Rout=Rin+D,Rc=(Rin+Rout)/2,rE=on('round')?st.edge/1000:.0008,half=TH/2,solids=[];
 const bench=new THREE.Group();parent.add(bench);
 const distF=r=>dir>0?(r-Rin):(Rout-r),yTop=r=>seatH-tanS*distF(r),slopeY=R=>-tanS*distF(R);
 const add=(geo,mat,x,y,z,par,solid=true)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);(par||bench).add(m);if(solid)solids.push(m);return m};
 const polar=(r,ph)=>[r*Math.sin(ph),-r*Math.cos(ph)];
 const frameAt=(ph,r,y,tl)=>{const g=new THREE.Group();g.rotation.order='YXZ';const p=polar(r,ph);g.position.set(p[0],y,p[1]);g.rotation.y=-ph;g.rotation.x=tl||0;bench.add(g);return g};
 // seat slats
 const m0=.008,wd=(D-2*m0-(n-1)*gap)/n;
 for(let i=0;i<n;i++){const rc=Rin+m0+wd/2+i*(wd+gap),v=(i*3+(i>>1))%4,prof=rrProfile(wd,th,Math.min(rE,wd/2-.001,th/2-.001),0,0);
  add(sweep({Rc:rc,p0:-half,p1:half,sgn:1,tilt:0,y0:seatH-th/2,fy:slopeY,profile:prof,uTile:st.seatMat==='wood'?.9:.7,uOff:Math.random(),vSpan:wd}),M.seat[v],0,0,0)}
 // curved steel rails under the slats
 const railR=[Rin+.085,Rout-.085],railH=.045;
 railR.forEach(r=>add(sweep({Rc:r,p0:-half+.004,p1:half-.004,sgn:1,tilt:0,y0:seatH-th-railH/2,fy:slopeY,profile:rrProfile(.05,railH,.004,0,0),uTile:.5,vSpan:.05}),M.frame,0,0,0));
 if(on('bolts')){const sg=new THREE.CylinderGeometry(.0055,.0055,.0016,10),sm=[],dm=new THREE.Object3D();
  railR.forEach(r=>{const cnt=Math.max(2,Math.round(r*TH/.38));for(let k=0;k<cnt;k++){const ph=-half+.1/r+(TH-.2/r)*k/Math.max(1,cnt-1),p=polar(r,ph);dm.position.set(p[0],yTop(r)+.0006,p[1]);dm.updateMatrix();sm.push(dm.matrix.clone())}});
  const im=new THREE.InstancedMesh(sg,M.steel,sm.length);sm.forEach((q,i)=>im.setMatrixAt(i,q));im.frustumCulled=false;bench.add(im)}
 // pedestal legs
 const arc=Rc*TH,nLeg=Math.max(2,Math.round(arc/1.25)+1),insetA=.14/Rc,legT=.1,legD=Math.max(.2,D*.62),yRailBot=yTop(Rc)-th-railH;
 for(let i=0;i<nLeg;i++){const ph=-half+insetA+(TH-2*insetA)*i/(nLeg-1),gr=frameAt(ph,Rc,0,0),hb=yRailBot-.024;
  add(slab(legT+.03,.012,legD+.05,.003,false),M.frame,0,.006,0,gr).rotation.x=Math.PI/2;
  add(slab(legT,hb,legD,Math.min(rE,.012),false,[.5,.5,Math.random(),.5]),M.frame,0,.012+hb/2,0,gr);
  add(slab(legT+.05,.008,D-.1,.003,false),M.frame,0,yRailBot-.004,0,gr).rotation.x=Math.PI/2;
  if(on('bolts'))for(const a of[-1,1])for(const b of[-1,1])add(new THREE.CylinderGeometry(.008,.008,.006,6),M.steel,a*(legT/2+.005),.015,b*(legD/2+.012),gr,false)}
 // end plates
 if(on('plates'))for(const s of[-1,1]){const gr=frameAt(s*(half+.006/Rc),Rc,0,0),ht=th+.07;add(slab(D,ht,.012,.004,false),M.frame,0,yTop(Rc)-ht/2,0,gr).rotation.y=Math.PI/2}
 // back posts, backrest boards, armrests
 const back=on('back'),arms=on('arms'),postW=.05,postD=.05,tb=.026,sOff=.012+postW/2+.004;
 const Rpiv=dir>0?Rout+.012+postD/2:Rin-.012-postD/2,yRearTop=seatH-tanS*D,yP=yRearTop-.07,b0=.16,tl=back?tilt:0;
 const phiP=half+sOff/Rpiv,hp=b0+(back?Hb:armH+.07)+.04;
 if(back||arms)for(const s of[-1,1]){const gp=frameAt(s*phiP,Rpiv,yP,-dir*tl);
  add(slab(postW,hp,postD,.006,false,[.5,.5,.7,.5]),M.frame,0,hp/2,0,gp);add(slab(postW+.008,postD+.008,.006,.002,true),M.steel,0,hp+.003,0,gp,false);
  const tab=frameAt(s*phiP,Rpiv,yTop(dir>0?Rout:Rin)-th-railH/2,0),rr=dir>0?Rout-.085:Rin+.085,tl2=Math.abs(Rpiv-rr)+.03;
  add(slab(.04,railH*.6,tl2,.003,false),M.frame,0,0,dir*(Rpiv-rr)*.5,tab)}
 if(back){const hb=Math.min(.09,(Hb-(nbB-1)*.016)/nbB),pitch=nbB>1?(Hb-hb)/(nbB-1):0,ac=-(postD/2+tb/2),pe=phiP+postW/2/Rpiv;
  for(let i=0;i<nbB;i++)add(sweep({Rc:Rpiv,p0:-pe,p1:pe,sgn:dir,tilt,y0:yP,profile:rrProfile(tb,hb,Math.min(rE,.009,hb/2-.001,tb/2-.001),ac,b0+hb/2+i*pitch),uTile:.9,uOff:Math.random(),vSpan:hb}),M.seat[(i+1)%4],0,0,0);
  const span=2*phiP*Rpiv,mids=Math.max(0,Math.ceil(span/.85)-1);
  for(let k=1;k<=mids;k++){const ph=-phiP+2*phiP*k/(mids+1),gp=frameAt(ph,Rpiv,yP,-dir*tilt);add(new THREE.BoxGeometry(.04,b0+Hb,.012),M.frame,0,(b0+Hb)/2,-dir*(-postD/2+.006),gp)}
  if(on('bolts')){const sg=new THREE.CylinderGeometry(.0055,.0055,.002,10);for(const s of[-1,1]){const gp=frameAt(s*phiP,Rpiv,yP,-dir*tilt);
   for(let i=0;i<nbB;i++)add(sg,M.steel,0,b0+hb/2+i*pitch,dir*(postD/2+tb+.001),gp,false).rotation.x=Math.PI/2}}}
 if(arms)for(const s of[-1,1]){const Rf=dir>0?Rin+.04:Rout-.04,aT=.034,phiA=half+sOff/Rc,phiF=half+sOff/Rf,yArmB=yTop(Rf)+armH,ga=frameAt(s*phiA,Rc,0,0);
  const bArm=(yArmB-yP)/Math.cos(tl),radBack=Rpiv+dir*bArm*Math.sin(tl),zb=-(radBack+dir*.03-Rc),zf=-(Rf-dir*.03-Rc),len=Math.abs(zf-zb),zc=(zf+zb)/2;
  add(slab(len,.072,aT,Math.min(.012,rE*1.6),true,[.9,.072,Math.random(),.5]),M.seat[0],0,yArmB+aT/2,zc,ga).rotation.y=Math.PI/2;
  const gf=frameAt(s*phiF,Rf,0,0);add(slab(.045,yArmB,.045,.005,false,[.5,.5,.2,.5]),M.frame,0,yArmB/2,0,gf);
  add(slab(.062,.052,.006,.002,true),M.steel,0,yArmB+.003,0,gf,false);add(slab(.14,.012,.14,.003,false),M.frame,0,.006,0,gf).rotation.x=Math.PI/2;
  if(on('bolts')){for(const a of[-1,1])for(const b of[-1,1])add(new THREE.CylinderGeometry(.0065,.0065,.004,6),M.steel,a*.048,.014,b*.048,gf,false);
   for(const zz of[zf,zb])add(new THREE.CylinderGeometry(.0055,.0055,.002,10),M.steel,0,yArmB+aT+.0008,zz+(zz===zf?Math.sign(zb-zf)*.03:-Math.sign(zb-zf)*.03),ga,false)}}
 // centre the bench on its object origin: the arc's middle (the configurator shifts it the same way)
 const sag=Rout*(1-Math.cos(half));bench.position.z=dir>0?Rc-sag*.5:-Rc+sag*.5;
 return solids}
