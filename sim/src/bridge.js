// ===== Ramp / bridge: a track obstacle from the stand-alone "Ramp & Bridge Designs" configurator (V15.10.22) =====
// Five designs that fit a one-lane road (the configurator's zig-zag and spiral turn off the road, so they are left
// out): double ramp (up + down), arch bridge, stairs + incline, multi-level platform and wavy ramp. Finishes: wood
// (oak, honey, walnut, white, graphite), iron tread plate (steel, black, green, corten) or concrete (light, grey,
// dark, warm); edge trim colour; an optional fence (metal, iron, wood, rope, glass); hollow inside; gloss; planks.
// On the track it spans the road from fence to fence and lies on a straight. Its deck is sunk by its own thickness,
// so it starts flush with the road; the robot's tyres ride the deck surface (bridgeLocal), the same surface drawn.
import * as THREE from 'three';

const DB=0x3b3d42;
export const BRIDGE_FIN={
 oak:{c:'wood',n:'Wood · oak',stops:['#cfa770','#c29a62','#b58d57'],grain:'120,88,48',seam:'90,60,30',body:DB,fence:0xb58d57},
 honey:{c:'wood',n:'Wood · honey',stops:['#d18c40','#c67f36','#b97430'],grain:'112,64,22',seam:'80,42,12',body:DB,fence:0xb97430},
 walnut:{c:'wood',n:'Wood · walnut',stops:['#6b4a2c','#5c3d22','#4e331c'],grain:'28,17,8',seam:'15,8,3',body:DB,fence:0x4e331c},
 white:{c:'wood',n:'Wood · white paint',stops:['#f2f0ea','#e9e6df','#e0ddd5'],grain:'190,185,175',seam:'150,145,135',paint:1,body:DB,fence:0xe0ddd5},
 graphite:{c:'wood',n:'Wood · graphite',stops:['#4a4a4e','#3d3d41','#333336'],grain:'18,18,20',seam:'8,8,10',body:DB,fence:0x333336},
 steel:{c:'iron',n:'Iron · steel tread plate',base:'#8b9096',lug:'#c5cacf',edge:'#5a5e63',body:0x34373b,fence:0x1a1b1d},
 black:{c:'iron',n:'Iron · black',base:'#2a2c30',lug:'#55585e',edge:'#0f1012',body:0x1a1b1e,fence:0x0f1011},
 green:{c:'iron',n:'Iron · green',base:'#386647',lug:'#6a9a77',edge:'#1b3524',body:0x1f3a29,fence:0x1f3a29},
 corten:{c:'iron',n:'Iron · corten',base:'#8d4a28',lug:'#c9763f',edge:'#4a2812',body:0x4a2a16,fence:0x4a2a16},
 light:{c:'conc',n:'Concrete · light',base:'#c6c4be',body:0xa8a69f,fence:0x9a9da2},
 grey:{c:'conc',n:'Concrete · grey',base:'#a3a3a1',body:0x7e7e7c,fence:0x8a8d92},
 dark:{c:'conc',n:'Concrete · dark',base:'#6d6e71',body:0x4f5053,fence:0x55575b},
 warm:{c:'conc',n:'Concrete · warm',base:'#cabba1',body:0xa59780,fence:0x8a8d92}};
export const BRIDGE_TRIM={yellow:0xf2b705,orange:0xee7a1a,white:0xf2f2f0,red:0xc83030,blue:0x2467c9};
export const BRIDGE_DESIGNS={double:'Double ramp (up + down)',arch:'Arch bridge',stairs:'Stairs + incline',multi:'Multi-level platform',wavy:'Wavy ramp'};
export const BRIDGE_FENCES={metal:'Metal rails',iron:'Iron balusters',wood:'Wooden boards',rope:'Rope',glass:'Glass panels'};
const CATS={wood:{metal:.04,r0:.78,rk:.6,bump:.15,fm:.05,fr:.6},iron:{metal:.8,r0:.62,rk:.4,bump:.8,fm:.8,fr:.4},conc:{metal:0,r0:.97,rk:.25,bump:.4,fm:.1,fr:.8}};
// track-friendly defaults: 10 cm high, 8° ramps (the default rover climbs about 20° at most)
export const BRIDGE_DEFAULTS={design:'double',finish:'oak',trim:'yellow',h:.1,top:.6,upang:8,dnang:8,steps:4,humps:3,fence:false,ftype:'metal',fh:.15,hollow:false,wall:.05,varnish:40,planks:6};
const DECK=.04,TRIMW=.075,TRIMH=.03;

// checked settings (saved values outside the ranges fall back to the defaults or are clamped)
export function bridgeSettings(saved,f={}){const s={...BRIDGE_DEFAULTS,...f,...(saved||{})};
 if(!BRIDGE_DESIGNS[s.design])s.design='double';if(!BRIDGE_FIN[s.finish])s.finish='oak';if(!(s.trim in BRIDGE_TRIM))s.trim='yellow';if(!BRIDGE_FENCES[s.ftype])s.ftype='metal';
 s.fence=!!s.fence;s.hollow=!!s.hollow;
 for(const[k,a,b,int]of[['h',.05,.5,0],['top',.4,6,0],['upang',3,30,1],['dnang',3,30,1],['steps',2,10,1],['humps',2,6,1],['fh',.08,.6,0],['wall',.02,.2,0],['varnish',0,100,1],['planks',3,12,1]]){
  let v=Number(s[k]);if(!Number.isFinite(v))v=BRIDGE_DEFAULTS[k];v=Math.max(a,Math.min(b,v));s[k]=int?Math.round(v):v}
 return s}

// the deck's profile along the road (configurator units: metres, x from the start, y the deck top)
function profile(f){const key=[f.design,f.h,f.top,f.upang,f.dnang,f.steps,f.humps].join('|');if(f._bp&&f._bp.key===key)return f._bp;
 const h=f.h,T=f.top,ua=f.upang*Math.PI/180,da=f.dnang*Math.PI/180,tan=Math.tan;let pts,st=null;
 if(f.design==='multi'){const dh=h/3,r=dh/tan(ua),r2=h/tan(da),P=T/3;let x=0;pts=[[0,0],[x+=r,dh],[x+=P,dh],[x+=r,2*dh],[x+=P,2*dh],[x+=r,h],[x+=P,h],[x+=r2,0]]}
 else if(f.design==='arch'){const N=48;pts=[];for(let i=0;i<=N;i++){const u=i/N;pts.push([T*u,h*Math.sin(Math.PI*u)])}}
 else if(f.design==='stairs'){const ds=.24,run=f.steps*ds,xR=T/2+h/tan(da);st={ds,xL:-T/2-run,hs:h/(f.steps+1),xR,T};pts=[[st.xL,0],[-T/2,h],[T/2,h],[xR,0]]}
 else if(f.design==='wavy'){const N=Math.max(8,Math.round(T/.03));pts=[];for(let i=0;i<=N;i++){const s=Math.sin(Math.PI*f.humps*i/N);pts.push([T*i/N,i%N===0?0:.004+(h-.004)*s*s])}}
 else{pts=[[-T/2-h/tan(ua),0],[-T/2,h],[T/2,h],[T/2+h/tan(da),0]]}
 const x0=pts[0][0],x1=pts[pts.length-1][0];return f._bp={key,pts,st,x0,x1,c:(x0+x1)/2,L:x1-x0}}
export const bridgeLength=f=>profile(bridgeSettings(null,f)).L;
// deck height (m) at u m along the road from the bridge's centre and v m across it
export function bridgeLocal(f,u,v){if(Math.abs(v)>(f.wid||1.1)/2)return 0;const P=profile(f),x=u+P.c;if(x<=P.x0||x>=P.x1)return 0;
 if(P.st){const s=P.st;if(x<-s.T/2)return(Math.min(f.steps-1,Math.floor((x-s.xL)/s.ds))+1)*s.hs;if(x<=s.T/2)return f.h;return f.h*(s.xR-x)/(s.xR-s.T/2)}
 const p=P.pts;for(let i=0;i<p.length-1;i++)if(x<=p[i+1][0]){const a=p[i],b=p[i+1];return b[0]===a[0]?Math.max(a[1],b[1]):a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0])}return 0}
// the part of the bridge at u (for the zone name): up, top, down or stairs
export function bridgePart(f,u){const P=profile(f),x=u+P.c;if(P.st&&x<-P.st.T/2)return'stairs';const e=.01,d=bridgeLocal(f,u+e,0)-bridgeLocal(f,u-e,0);return d>.0004?'up':d<-.0004?'down':'top'}

// ----- textures (canvases), cached per finish and plank count -----
const cvs=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function woodCanvas(f,rows){const W=1024,H=256,c=cvs(W,H),g=c.getContext('2d'),rh=H/rows;
 for(let r=0;r<rows;r++){const y0=r*rh,seam=(.25+Math.random()*.5)*W;
  [[0,seam],[seam,W]].forEach(([a,b])=>{const k=(Math.random()-.5)*.12,gr=g.createLinearGradient(0,y0,0,y0+rh);gr.addColorStop(0,f.stops[0]);gr.addColorStop(.5,f.stops[1]);gr.addColorStop(1,f.stops[2]);
   g.fillStyle=gr;g.fillRect(a,y0,b-a,rh);g.fillStyle=k>0?`rgba(255,255,255,${k})`:`rgba(0,0,0,${-k})`;g.fillRect(a,y0,b-a,rh);
   for(let i=0;i<Math.max(4,rh/6|0);i++){g.strokeStyle=`rgba(${f.grain},${.04+Math.random()*(f.paint?.03:.15)})`;g.lineWidth=.5+Math.random()*1.4;g.beginPath();let y=y0+Math.random()*rh;g.moveTo(a,y);
    for(let x=a;x<=b;x+=30){y+=(Math.random()-.5)*2.2;g.lineTo(x,Math.min(y0+rh,Math.max(y0,y)))}g.stroke()}});
  g.strokeStyle=`rgba(${f.seam},0.55)`;g.lineWidth=2;g.beginPath();g.moveTo(seam,y0);g.lineTo(seam,y0+rh);g.stroke();g.lineWidth=2.5;g.beginPath();g.moveTo(0,y0);g.lineTo(W,y0);g.stroke()}
 return c}
function ironCanvas(f,rows){const W=1024,H=256,c=cvs(W,H),g=c.getContext('2d'),s=22;g.fillStyle=f.base;g.fillRect(0,0,W,H);
 for(let j=0,y=s/2;y<H+s;j++,y+=s)for(let i=0,x=(j%2?s/2:0);x<W+s;i++,x+=s){g.save();g.translate(x,y);g.rotate(((i+j)%2?1:-1)*Math.PI/4);
  g.fillStyle=f.lug;g.globalAlpha=.8;g.beginPath();g.ellipse(0,0,8,2.6,0,0,7);g.fill();g.strokeStyle=f.edge;g.globalAlpha=.5;g.lineWidth=1;g.stroke();g.restore()}
 g.globalAlpha=1;g.strokeStyle=f.edge;g.lineWidth=3;const n=Math.max(1,Math.round(rows/3));for(let r=0;r<=n;r++){g.beginPath();g.moveTo(0,r*H/n);g.lineTo(W,r*H/n);g.stroke()}
 g.beginPath();g.moveTo(0,0);g.lineTo(0,H);g.stroke();return c}
function concCanvas(f,rows){const W=1024,H=256,c=cvs(W,H),g=c.getContext('2d');g.fillStyle=f.base;g.fillRect(0,0,W,H);
 for(let i=0;i<120;i++){const x=Math.random()*W,y=Math.random()*H,r=20+Math.random()*60,v=Math.random()>.5?255:0,gr=g.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,`rgba(${v},${v},${v},.07)`);gr.addColorStop(1,`rgba(${v},${v},${v},0)`);g.fillStyle=gr;g.fillRect(x-r,y-r,2*r,2*r)}
 for(let i=0;i<5000;i++){const v=60+Math.random()*150|0;g.fillStyle=`rgba(${v},${v},${v},.14)`;g.fillRect(Math.random()*W,Math.random()*H,1+Math.random()*2,1+Math.random()*2)}
 g.strokeStyle='rgba(0,0,0,.4)';g.lineWidth=3;const n=Math.max(1,Math.round(rows/3));for(let r=0;r<=n;r++){g.beginPath();g.moveTo(0,r*H/n);g.lineTo(W,r*H/n);g.stroke()}
 g.beginPath();g.moveTo(0,0);g.lineTo(0,H);g.stroke();return c}
const TEX=new Map();
function deckTex(fin,rows){const k=fin+'|'+rows;if(TEX.has(k))return TEX.get(k);const F=BRIDGE_FIN[fin],c=F.c==='wood'?woodCanvas(F,rows):F.c==='iron'?ironCanvas(F,rows):concCanvas(F,rows);
 const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;t.encoding=THREE.sRGBEncoding;TEX.set(k,t);return t}

// the bridge on the track: frame {x, z, tx, tz} (its centre and the road direction); parent: the track group;
// solid(mesh): register for the ToF sensors (the deck, body and fence; the tyres use bridgeLocal)
// A tube along `curve` closed by a half-sphere at each end. The caps are built from the tube's own end rings (same vertices, same positions), so the result
// is one closed surface: no gap or overlap ring where the cap meets the tube. (A separate sphere never lines up with a 16-sided ring, and that seam showed up as an
// extra outline line across the rail end.) Normals point outward; capRings = latitude steps per cap.
export function cappedTubeGeometry(curve,tubular,radius,radial,capRings=8){
 const tube=new THREE.TubeGeometry(curve,tubular,radius,radial,false),pos=Array.from(tube.attributes.position.array),nor=Array.from(tube.attributes.normal.array),uv=Array.from(tube.attributes.uv.array),idx=Array.from(tube.index.array),ring=radial+1;
 const addCap=atEnd=>{
  const first=atEnd?tubular*ring:0,ctr=curve.getPointAt(atEnd?1:0),dir=curve.getTangentAt(atEnd?1:0).normalize().multiplyScalar(atEnd?1:-1);
  let prev=Array.from({length:ring},(_,j)=>first+j);
  const dirs=prev.map(i=>new THREE.Vector3(pos[i*3]-ctr.x,pos[i*3+1]-ctr.y,pos[i*3+2]-ctr.z).divideScalar(radius));
  const push=(p,n,u)=>{pos.push(p.x,p.y,p.z);nor.push(n.x,n.y,n.z);uv.push(u[0],u[1]);return pos.length/3-1};
  for(let k=1;k<=capRings;k++){
   const phi=k/capRings*Math.PI/2,c=Math.cos(phi),sn=Math.sin(phi);
   const apex=k===capRings;let cur;
   if(apex){const n=dir.clone(),p=ctr.clone().addScaledVector(dir,radius);cur=[push(p,n,[.5,1])]}
   else cur=dirs.map((d,j)=>{const n=d.clone().multiplyScalar(c).addScaledVector(dir,sn),p=ctr.clone().addScaledVector(n,radius);return push(p,n,[j/radial,1-k/capRings])});
   for(let j=1;j<ring;j++){
    const a=prev[j-1],d=prev[j],b=apex?cur[0]:cur[j-1],cc=apex?cur[0]:cur[j];
    if(atEnd){idx.push(a,b,d);if(!apex)idx.push(b,cc,d)}else{idx.push(a,d,b);if(!apex)idx.push(b,d,cc)}
   }
   prev=cur;
  }
 };
 addCap(true);addCap(false);
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);
 tube.dispose();return g;
}

export function buildBridge(f,{frame,parent,solid,block}){const F=BRIDGE_FIN[f.finish],C=CATS[F.c],own=[],v=f.varnish/100;
 const tex=deckTex(f.finish,f.planks);
 const deckMat=new THREE.MeshStandardMaterial({map:tex,bumpMap:tex,bumpScale:C.bump,metalness:C.metal,roughness:C.r0-C.rk*v,envMapIntensity:.25+.9*v});
 const trimMat=new THREE.MeshStandardMaterial({color:BRIDGE_TRIM[f.trim],roughness:.42,metalness:.05});
 const skirtMat=new THREE.MeshStandardMaterial({color:F.body,roughness:F.c==='conc'?.95:.7,metalness:C.metal*.7});
 const plateMat=new THREE.MeshStandardMaterial({color:0x8d9096,roughness:.4,metalness:.6});
 const fSteel=new THREE.MeshStandardMaterial({color:0xb4b9bf,metalness:.85,roughness:.35}),fIron=new THREE.MeshStandardMaterial({color:0x1d1e21,metalness:.7,roughness:.5});
 const fWood=new THREE.MeshStandardMaterial({color:0xb27a3d,roughness:.75}),fRope=new THREE.MeshStandardMaterial({color:0xbc9d66,roughness:.95});
 const glassMat=new THREE.MeshStandardMaterial({color:0xcfe8f5,roughness:.08,transparent:true,opacity:.25,side:THREE.DoubleSide,depthWrite:false});
 own.push(deckMat,trimMat,skirtMat,plateMat,fSteel,fIron,fWood,fRope,glassMat);
 const grp=new THREE.Group();grp.position.set(frame.x,0,frame.z);grp.rotation.y=-Math.atan2(frame.tz,frame.tx);   // local x along the road
 const struct=new THREE.Group();grp.add(struct);
 const P=profile(f),h=f.h,T=f.top,W=f.wid||1.1,fh=f.fh,bw=W,wt=Math.min(f.wall,bw/2-.02),hollow=f.hollow,fenceOn=f.fence,ftype=f.ftype;
 const V=(x,y,z=0)=>new THREE.Vector3(x,y,z),pts=P.pts.map(([x,y])=>V(x,y));
 const solids=[],blockers=[],add=(geo,mat,par,x,y,z,sol=true)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.castShadow=m.receiveShadow=true;par.add(m);if(sol)solids.push(m);return m};
 // ---- fences (metal / iron / wood / rope / glass) along the deck edges ----
 const zs=W/2-TRIMW/2,yb=DECK+TRIMH-.005;
 const sideBase=(Q,s)=>Q.map((p,i)=>{const a=Q[Math.max(0,i-1)],b=Q[Math.min(Q.length-1,i+1)],th=Math.atan2(-(b.z-a.z),b.x-a.x);return V(p.x+s*zs*Math.sin(th),p.y+yb,p.z+s*zs*Math.cos(th))});
 // V15.10.22 r40: the posts are sunk into the deck instead of standing on top of the trim. They used to rest 2.5 cm above the deck, and at the foot of a ramp
 // (where the trim has no height yet) the end posts hovered in the air. Their tops stay where they were; the base now ends 1.5 cm above the underside of the deck plate
 // (inside the deck, and below the road at the ramp feet), which also covers the slanted corner of a post on a steep ramp.
 const SINK=yb-.015;
 const post=(p,hh,w,m,round)=>add(round?new THREE.CylinderGeometry(w/2,w/2,hh+SINK,32):new THREE.BoxGeometry(w,hh+SINK,w),m,struct,p.x,p.y-SINK+(hh+SINK)/2,p.z);
 const posts=(B,forced,sp)=>{const idx=[];B.forEach((_,i)=>{if(i===0||i===B.length-1||forced(i))idx.push(i)});const out=[];
  for(let q=0;q<idx.length-1;q++){const i0=idx[q],i1=idx[q+1],cum=[0];let len=0;for(let i=i0;i<i1;i++){len+=B[i].distanceTo(B[i+1]);cum.push(len)}
   const n=Math.max(1,Math.ceil(len/sp));for(let k=0;k<n;k++){const t=len*k/n;let j=0;while(j<cum.length-2&&cum[j+1]<t)j++;out.push(B[i0+j].clone().lerp(B[i0+j+1],(t-cum[j])/((cum[j+1]-cum[j])||1)))}}
  out.push(B[B.length-1].clone());return out};
 const tube=(pp,y,rad,mat)=>{const q=pp.map(p=>V(p.x,p.y+y,p.z));if(q.length<2)return;const cu=q.length>2?new THREE.CatmullRomCurve3(q,false,'centripetal'):new THREE.LineCurve3(q[0],q[1]);
  // Round rails: 16 sides (was a 6-sided tube with open ends, whose cut-off tip looked like a pointed hexagon) and a half-sphere cap on both ends.
  // One watertight rail: the tube with a half-sphere grown from each end ring (see cappedTubeGeometry). Picking the rail outlines the whole rail with round ends,
  // and there is no seam inside it for an attached outline to snap to.
  add(cappedTubeGeometry(cu,Math.max(8,Math.round(cu.getLength()/.04)),rad,16),mat,struct,0,0,0)};
 const quad=(a,b,y0,y1,t,mat)=>{const dx=b.x-a.x,dz=b.z-a.z,Lh=Math.hypot(dx,dz),sh=new THREE.Shape();sh.moveTo(0,a.y+y0);sh.lineTo(Lh,b.y+y0);sh.lineTo(Lh,b.y+y1);sh.lineTo(0,a.y+y1);sh.closePath();
  const gm=new THREE.ExtrudeGeometry(sh,{depth:t,bevelEnabled:false});gm.translate(0,0,-t/2);const m=add(gm,mat,struct,a.x,0,a.z);m.rotation.y=Math.atan2(-dz,dx);return m};
 // Collision wall: the rails are only a few millimetres thick, so the robot's "is something in the way" rays slipped between them and the robot drove straight
 // through the fence. Every fence run therefore also gets an invisible, zero-thickness wall (post to post, deck to fence top). It is never drawn, never seen
 // by the cameras, depth tool or ToF sensors; only the robot's blocking check tests it (the track passes `block` to collect it).
 const fenceWall=pp=>{if(!block||pp.length<2)return;const pos=[],idx=[],top=fh*1.1;
  for(let i=0;i<pp.length;i++){pos.push(pp[i].x,pp[i].y,pp[i].z,pp[i].x,pp[i].y+top,pp[i].z)}
  for(let i=0;i<pp.length-1;i++){const a=i*2,b=a+1,c=a+2,d=a+3;idx.push(a,c,b,b,c,d)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setIndex(idx);
  const m=new THREE.Mesh(g,new THREE.MeshBasicMaterial({side:THREE.DoubleSide}));m.visible=false;m.castShadow=m.receiveShadow=false;
  m.userData={label:'bridge fence',collider:true,noDepth:true,noContact:true,editorAuxiliary:true,ownMaterial:true};struct.add(m);blockers.push(m)};
 const fenceRun=(B,forced)=>{const sp=Math.min(.9,Math.max(.2,fh*2.5)),pp=posts(B,forced,sp),r=Math.min(.02,Math.max(.004,fh*.03));fenceWall(pp);
  if(ftype==='metal'||ftype==='iron'){const m=ftype==='metal'?fSteel:fIron,pw=Math.min(.05,Math.max(.014,fh*.1));pp.forEach(p=>post(p,fh,pw,m,false));
   if(ftype==='metal')[.9,.55,.2].forEach(k=>tube(pp,fh*k,r,m));
   else{tube(pp,fh*.95,r*1.3,m);tube(pp,fh*.1,r,m);const bs=Math.max(.03,fh*.3),bh=fh*.85;
    for(let q=0;q<pp.length-1;q++){const a=pp[q],b=pp[q+1],n=Math.max(1,Math.round(a.distanceTo(b)/bs));for(let k=1;k<n;k++){const p=a.clone().lerp(b,k/n);add(new THREE.CylinderGeometry(r*.55,r*.55,bh,16),m,struct,p.x,p.y+fh*.08+bh/2,p.z)}}
    pp.forEach(p=>add(new THREE.SphereGeometry(pw*.8,32,20),m,struct,p.x,p.y+fh+pw*.4,p.z))}}
  else if(ftype==='wood'){const pw=Math.min(.07,Math.max(.022,fh*.17)),bt=Math.max(.008,pw*.4);pp.forEach(p=>post(p,fh*1.12,pw,fWood,false));
   for(let q=0;q<pp.length-1;q++)[[.66,.86],[.38,.58],[.1,.3]].forEach(([u,w])=>quad(pp[q],pp[q+1],fh*u,fh*w,bt,fWood))}
  else if(ftype==='rope'){const pw=Math.min(.05,Math.max(.018,fh*.13)),rr=Math.max(.003,r*.8);
   pp.forEach(p=>{post(p,fh*1.05,pw,fWood,true);add(new THREE.SphereGeometry(pw*.55,24,16),fWood,struct,p.x,p.y+fh*1.05,p.z)});
   for(let q=0;q<pp.length-1;q++)[.86,.5].forEach(hf=>{const A=V(pp[q].x,pp[q].y+fh*hf,pp[q].z),B2=V(pp[q+1].x,pp[q+1].y+fh*hf,pp[q+1].z),M=A.clone().lerp(B2,.5);
    M.y-=2*Math.min(fh*.25,A.distanceTo(B2)*.12);add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(A,M,B2),16,rr,12,false),fRope,struct,0,0,0);
    [A,B2].forEach(k=>add(new THREE.SphereGeometry(rr*1.8,16,10),fRope,struct,k.x,k.y,k.z))})}
  else{const pw=Math.min(.04,Math.max(.012,fh*.07));pp.forEach(p=>post(p,fh,pw,fSteel,false));tube(pp,fh,r*1.4,fSteel);tube(pp,fh*.07,r,fSteel);
   for(let q=0;q<pp.length-1;q++)quad(pp[q],pp[q+1],fh*.12,fh*.94,.008,glassMat).castShadow=false}};
 const orient=(p0,p1)=>{const dx=p1.x-p0.x,dy=p1.y-p0.y,dz=p1.z-p0.z,hl=Math.hypot(dx,dz),g=new THREE.Group();g.position.set((p0.x+p1.x)/2,(p0.y+p1.y)/2+DECK/2,(p0.z+p1.z)/2);
  g.rotation.order='YZX';g.rotation.y=Math.atan2(-dz,dx);g.rotation.z=Math.atan2(dy,hl);struct.add(g);return{g,len:Math.hypot(hl,dy)}};
 // V15.10.22: the deck, its side trims and the painted cross strips are each one continuous plate along the profile
 // (band): the slope changes meet at shared edges, so a side is a clean straight-edged wall. (They were one tilted box
 // per slope section, and the box ends overlapped or left notches where the slope changed: a stepped edge.)
 // band(Q, y0, y1, z0, z1): a prism along the polyline Q (struct frame, x along the road), from Q.y + y0 to Q.y + y1
 // and from z0 to z1 across (y1 may be a function of the point: a varying height); top uv: along / 2.4 m and across
 // 0-1, like the old slabs.
 const band=(Q,y0,y1,z0,z1)=>{const top=typeof y1==='function'?y1:()=>y1,pos=[],uv=[],cum=[0];for(let i=1;i<Q.length;i++)cum.push(cum[i-1]+Q[i].distanceTo(Q[i-1]));
  const quad=(A,B,C,D,ua,ub,uc,ud)=>{pos.push(...A,...B,...C,...A,...C,...D);uv.push(...ua,...ub,...uc,...ua,...uc,...ud)};
  for(let i=0;i<Q.length-1;i++){const a=Q[i],b=Q[i+1],ua=cum[i]/2.4,ub=cum[i+1]/2.4;
   const T=(p,z)=>[p.x,p.y+top(p),z],Bt=(p,z)=>[p.x,p.y+y0,z],vs=Math.max(.01,(top(a)-y0)/Math.max(.01,z1-z0));
   quad(T(a,z0),T(a,z1),T(b,z1),T(b,z0),[ua,0],[ua,1],[ub,1],[ub,0]);                // top (faces up)
   quad(Bt(a,z0),Bt(b,z0),Bt(b,z1),Bt(a,z1),[ua,0],[ub,0],[ub,1],[ua,1]);            // bottom
   quad(Bt(a,z1),Bt(b,z1),T(b,z1),T(a,z1),[ua,0],[ub,0],[ub,vs],[ua,vs]);            // side at z1 (faces +z; the texture
   quad(Bt(a,z0),T(a,z0),T(b,z0),Bt(b,z0),[ua,0],[ua,vs],[ub,vs],[ub,0])}            // at its own scale, not squeezed)
  const e0=Q[0],e1=Q[Q.length-1];
  const t0=e0.y+top(e0),t1=e1.y+top(e1);
  if(top(e0)>y0+1e-6)quad([e0.x,e0.y+y0,z0],[e0.x,e0.y+y0,z1],[e0.x,t0,z1],[e0.x,t0,z0],[0,0],[1,0],[1,1],[0,1]);   // start (faces -x)
  if(top(e1)>y0+1e-6)quad([e1.x,e1.y+y0,z0],[e1.x,t1,z0],[e1.x,t1,z1],[e1.x,e1.y+y0,z1],[0,0],[0,1],[1,1],[1,0]);   // end (faces +x)
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.computeVertexNormals();return g};
 // the part of the polyline Q between arc lengths a and b
 const sub=(Q,a,b)=>{const out=[],cum=[0];for(let i=1;i<Q.length;i++)cum.push(cum[i-1]+Q[i].distanceTo(Q[i-1]));const L=cum[cum.length-1];a=Math.max(0,a);b=Math.min(L,b);
  const at=t=>{let i=0;while(i<Q.length-2&&cum[i+1]<t)i++;return Q[i].clone().lerp(Q[i+1],(t-cum[i])/((cum[i+1]-cum[i])||1))};
  out.push(at(a));for(let i=1;i<Q.length-1;i++)if(cum[i]>a&&cum[i]<b)out.push(Q[i].clone());out.push(at(b));return{pts:out,L}};
 // deck ribbon: the deck plate with raised edge trims along the sides; the trims across the deck lie flush (painted) so
 // the tyres roll over them
 const ribbon=(Q,o)=>{const n=Q.length-1,cum=[0];for(let i=1;i<Q.length;i++)cum.push(cum[i-1]+Q[i].distanceTo(Q[i-1]));
  add(band(Q,0,DECK,-W/2,W/2),deckMat,struct,0,0,0);
  // (the trims sit on the deck: their sides and the deck's are one plane, so they must not overlap it, or they flicker;
  // at the foot of a ramp they start at nothing and rise to full height as the deck rises, so no block stands there)
  for(const sg of[-1,1])add(band(Q,DECK,p=>DECK+Math.min(TRIMH-.005,p.y),sg>0?W/2-TRIMW:-W/2,sg>0?W/2:-W/2+TRIMW),trimMat,struct,0,0,0);
  for(let i=0;i<=n;i++)if(o.cross||i===0||i===n){const c=Math.min(cum[n]-TRIMW/2,Math.max(TRIMW/2,cum[i]));add(band(sub(Q,c-TRIMW/2,c+TRIMW/2).pts,DECK,DECK+.003,-W/2+TRIMW,W/2-TRIMW),trimMat,struct,0,0,0,false)}
  if(hollow)for(let i=0;i<n;i++){const{g,len}=orient(Q[i],Q[i+1]),iw=W-2*wt;
   if(o.cross){const nb=Math.max(1,Math.round(len/.8));add(new THREE.BoxGeometry(len,.07,.08),skirtMat,g,0,-DECK/2-.035,0);
    for(let k=0;k<=nb;k++)add(new THREE.BoxGeometry(.06,.07,iw),skirtMat,g,-len/2+.03+(len-.06)*k/nb,-DECK/2-.035,0)}
   else if(i%o.rib===0)add(new THREE.BoxGeometry(.05,.06,iw),skirtMat,g,0,-DECK/2-.03,0)}
  if(fenceOn&&!o.nofence)[-1,1].forEach(s=>fenceRun(sideBase(Q,s),()=>o.cross))};
 // body under the deck (solid, or hollow: thin side walls with one opening per span)
 const wallShape=(poly,hole)=>{const sh=new THREE.Shape();poly.forEach(([x,y],i)=>i?sh.lineTo(x,y):sh.moveTo(x,y));sh.closePath();
  if(hole){const yAt=x=>{for(let i=0;i<pts.length-1;i++){const a=pts[i],b=pts[i+1];if(x>=a.x-1e-9&&x<=b.x+1e-9)return b.x===a.x?Math.max(a.y,b.y):a.y+(b.y-a.y)*(x-a.x)/(b.x-a.x)}return 0};
   const xa=pts[0].x,xb=pts[pts.length-1].x,y0=.012,fas=.045,runs=[];let cur=null;
   for(let x=xa;x<=xb+1e-9;x+=.01){const t=yAt(x)-fas;if(t-y0>=.05)(cur=cur||[]).push([x,t]);else if(cur){runs.push(cur);cur=null}}if(cur)runs.push(cur);
   runs.forEach(q=>{if(q.length<12)return;const hp=new THREE.Path();hp.moveTo(q[0][0],y0);hp.lineTo(q[q.length-1][0],y0);for(let i=q.length-1;i>=0;i--)hp.lineTo(q[i][0],q[i][1]);sh.holes.push(hp)})}
  return sh};
 const kk=s=>Math.max(1,Math.round(.3/s)),o={cross:false,rib:1};let plate=null;
 if(f.design==='double'||f.design==='multi'){o.cross=true;plate=f.design==='multi'?[(pts[5].x+pts[6].x)/2,h]:[(pts[1].x+pts[2].x)/2,h]}
 else if(f.design==='arch'||f.design==='wavy'){const step=(P.x1-P.x0)/(pts.length-1);o.rib=Math.max(1,Math.round(.4/step))}
 if(P.st){const s=P.st;
  // each step: a body block and a deck plate on top (one material per mesh: the app's scene tools expect that)
  const blk=(xa,len,top)=>{add(new THREE.BoxGeometry(len,top-.006,W),skirtMat,struct,xa+len/2,(top-.006)/2,0);
   const geo=new THREE.BoxGeometry(len,.006,W),uv=geo.attributes.uv;for(let k=0;k<uv.count;k++)uv.setX(k,uv.getX(k)*len/2.4);add(geo,deckMat,struct,xa+len/2,top-.003,0);
   for(const sg of[-1,1])add(new THREE.BoxGeometry(len,TRIMH,TRIMW),trimMat,struct,xa+len/2,top+TRIMH/2-.005,sg*(W/2-TRIMW/2))};
  for(let i=0;i<f.steps;i++)blk(s.xL+i*s.ds,s.ds,(i+1)*s.hs+DECK);blk(-T/2,T,h+DECK);
  const sh=new THREE.Shape();sh.moveTo(T/2,h);sh.lineTo(s.xR,0);sh.lineTo(T/2,0);sh.closePath();const bg=new THREE.ExtrudeGeometry(sh,{depth:bw,bevelEnabled:false});bg.translate(0,0,-bw/2);add(bg,skirtMat,struct,0,0,0);
  ribbon([pts[2],pts[3]],{cross:true,rib:1,nofence:true});
  if(fenceOn){const sp2=[];for(let i=0;i<f.steps;i++)sp2.push(V(s.xL+(i+.5)*s.ds,(i+1)*s.hs,0));sp2.push(V(-T/2+.02,h,0),V(T/2,h,0),V(s.xR,0,0));[-1,1].forEach(sg=>fenceRun(sideBase(sp2,sg),()=>true))}}
 else{const poly=pts.map(p=>[p.x,p.y]);
  if(hollow)for(const s of[-1,1]){const wg=new THREE.ExtrudeGeometry(wallShape(poly,true),{depth:wt,bevelEnabled:false});wg.translate(0,0,s>0?bw/2-wt:-bw/2);add(wg,skirtMat,struct,0,0,0)}
  else{const bg=new THREE.ExtrudeGeometry(wallShape(poly,false),{depth:bw,bevelEnabled:false});bg.translate(0,0,-bw/2);add(bg,skirtMat,struct,0,0,0)}
  ribbon(pts,o);
  if(plate&&!hollow)for(const s of[-1,1])add(new THREE.BoxGeometry(.11,.045,.012),plateMat,struct,plate[0],Math.max(.05,plate[1]-.07),s*(bw/2+.004))}
 // centred on the frame, and sunk by the deck's thickness so it starts flush with the road
 struct.position.set(-P.c,-DECK,0);
 grp.traverse(m=>{if(m.isMesh&&!m.userData.collider){m.userData.label='ramp bridge';m.userData.visualAsset=true;m.userData.ownMaterial=true;if(m.material===glassMat)m.castShadow=false}});
 parent.add(grp);solids.forEach(solid);if(block)blockers.forEach(block);return grp}
