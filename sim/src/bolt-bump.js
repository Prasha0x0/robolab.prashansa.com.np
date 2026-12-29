// ===== Bolt bump: a modular rubber speed bump with bolt fixings (V15.10.18) =====
// From the stand-alone "2. Bolt Bump" configurator: a rubber base plate with a lip, a rounded body (end and side
// roundness) made of an end cap, centre modules (alternating high-visibility bands and body pieces, with seam gaps)
// and an end cap; studded / diamond / ribbed / plain textures, bolts with washers on the bands and ends, iron nails
// along the sides and reflective tape across the end caps. Its length runs across the road and its width along it.
// Settings are the configurator's (Objects tab → Track obstacles), in cm as there; the View section (ground,
// shadows, wireframe, orbit, labels) is not part of the track object. Defaults on the track: 100 cm long (most of
// the road) and 3 cm high (the configurator's 7 cm stops the default rover).
import * as THREE from 'three';

const U=.01;   // 1 cm in metres
export const BOLT_PRESETS={yb:{n:'Yellow / Black (standard)',body:'#16171a',band:'#f2b705',tapeCol:'#f2b705'},rw:{n:'Red / White',body:'#eceff2',band:'#c9262c',tapeCol:'#c9262c'},
 wb:{n:'White / Black',body:'#16171a',band:'#e9ecef',tapeCol:'#e9ecef'},ab:{n:'All Black',body:'#16171a',band:'#1d1e21',tapeCol:'#f2b705'}};
export const BOLT_TEX={studs:'Studs',diamond:'Diamond',ribs:'Ribs',speckle:'Plain'};
export const BOLT_DEFAULTS={L:100,W:23,H:3,baseOn:true,lip:7.5,lipT:.8,endP:4.2,sideP:2.6,mods:3,bandW:11,gap:.25,studSize:1,smooth:false,bandTex:'studs',bodyTex:'diamond',
 bolts:true,boltR:.75,boltCols:1,boltRows:2,endBolts:true,nails:true,tape:true,preset:'yb',body:'#16171a',band:'#f2b705',baseCol:'#101010',bolt:'#c8cdd3',tapeCol:'#f2b705',bandRough:.3,rubRough:.88,bump:6};
const RANGES=[['L',20,110],['W',10,60],['H',1.5,8],['lip',0,12],['lipT',.3,2.5],['endP',2,10],['sideP',1.5,8],['mods',1,9,1],['bandW',4,25],['gap',0,1],['studSize',.5,2.5],['bump',0,10,1],
 ['boltR',.3,1.3],['boltCols',1,6,1],['boltRows',1,4,1],['bandRough',.05,.9],['rubRough',.3,1]];
export function boltSettings(saved,f={}){const s={...BOLT_DEFAULTS,...f,...(saved||{})};
 for(const[k,a,b,int]of RANGES){let v=+s[k];if(!Number.isFinite(v))v=BOLT_DEFAULTS[k];v=Math.min(b,Math.max(a,v));s[k]=int?Math.round(v):v}
 for(const k of['baseOn','smooth','bolts','endBolts','nails','tape'])s[k]=!!s[k];
 for(const k of['bandTex','bodyTex'])if(!BOLT_TEX[k==='bandTex'?s.bandTex:s.bodyTex])s[k]=BOLT_DEFAULTS[k];
 if(!(s.preset in BOLT_PRESETS)&&s.preset!=='custom')s.preset='yb';
 for(const k of['body','band','baseCol','bolt','tapeCol'])if(!/^#[0-9a-f]{6}$/i.test(s[k]))s[k]=BOLT_DEFAULTS[k];
 return s}
// a variation sets the body, band and tape colours (as the configurator's swatches do)
export function boltPreset(f,key){const p=BOLT_PRESETS[key];if(!p)return;f.preset=key;f.body=p.body;f.band=p.band;f.tapeCol=p.tapeCol}
export const boltLength=f=>(f.W+2*(f.baseOn?f.lip:0))*U;   // along the road (m)
export const boltTop=f=>((f.baseOn?f.lipT:0)+f.H)*U;

// the configurator's profile: x along the bump's length, z across it (cm); height above the base (m)
const prof=(t,p)=>Math.pow(Math.max(0,1-Math.pow(Math.abs(t),p)),1/Math.max(1.2,p*.55));
const hAt=(f,x,z)=>f.H*U*prof(2*x/f.L,f.endP)*prof(2*z/f.W,f.sideP);
// height (m above the floor) at u metres along the road from the bump's centre and v metres across it
export function boltLocal(f,u,v){const x=v/U,z=u/U,lp=f.baseOn?f.lip:0;if(Math.abs(x)>f.L/2+lp||Math.abs(z)>f.W/2+lp)return 0;
 const b=f.baseOn?f.lipT*U:0;return Math.abs(x)<=f.L/2&&Math.abs(z)<=f.W/2?b+hAt(f,x,z):b}

// ----- textures (shared) -----
const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
function speckle(g,S2,n,lo,hi,a){for(let i=0;i<n;i++){const v=lo+Math.random()*(hi-lo)|0;g.fillStyle='rgba('+v+','+v+','+v+','+a+')';g.fillRect(Math.random()*S2,Math.random()*S2,1+Math.random()*1.6,1+Math.random()*1.6)}}
const wrap=c=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t};
function patTex(kind){const N=256,b=cv(N,N),m=cv(N,N),gb=b.getContext('2d'),gm=m.getContext('2d');gb.fillStyle='#555';gb.fillRect(0,0,N,N);gm.fillStyle='#fff';gm.fillRect(0,0,N,N);
 if(kind==='studs'){for(let j=0;j<8;j++)for(let i=0;i<8;i++){const x=i*32+(j%2?16:0)+8,y=j*32+16,gr=gb.createRadialGradient(x,y,1,x,y,11);gr.addColorStop(0,'#fff');gr.addColorStop(.8,'#ddd');gr.addColorStop(1,'#555');
  gb.fillStyle=gr;gb.beginPath();gb.arc(x,y,11,0,7);gb.fill();gm.fillStyle='rgba(0,0,0,.16)';gm.beginPath();gm.arc(x,y,13,0,7);gm.fill();gm.fillStyle='rgba(255,255,255,.9)';gm.beginPath();gm.arc(x-1.5,y-1.5,8,0,7);gm.fill()}}
 else if(kind==='ribs'){for(let i=0;i<16;i++){gb.fillStyle='#f0f0f0';gb.fillRect(i*16+2,0,9,N);gm.fillStyle='rgba(0,0,0,.2)';gm.fillRect(i*16,0,2,N);gm.fillRect(i*16+11,0,2,N)}}
 else if(kind==='diamond'){for(let j=-1;j<9;j++)for(let i=-1;i<9;i++){const x=i*32+(j%2?16:0),y=j*32;gb.fillStyle='#eee';gb.beginPath();gb.moveTo(x,y-13);gb.lineTo(x+13,y);gb.lineTo(x,y+13);gb.lineTo(x-13,y);gb.closePath();gb.fill();
  gm.fillStyle='rgba(0,0,0,.2)';gm.beginPath();gm.moveTo(x,y-15);gm.lineTo(x+15,y);gm.lineTo(x,y+15);gm.lineTo(x-15,y);gm.closePath();gm.fill()}}
 speckle(gb,N,1800,60,255,.35);speckle(gm,N,1500,0,255,.12);const tm=wrap(m);tm.encoding=THREE.sRGBEncoding;return{bump:wrap(b),map:tm}}
let PT=null,RUB=null;
const pats=()=>PT||(PT=Object.fromEntries(Object.keys(BOLT_TEX).map(k=>[k,patTex(k)])));
const rubBase=()=>RUB||(RUB=(()=>{const c=cv(256,256),g=c.getContext('2d');g.fillStyle='#808080';g.fillRect(0,0,256,256);speckle(g,256,9000,70,190,1);const t=wrap(c);t.repeat.set(10,10);return t})());

// ----- the bump -----
function layoutOf(f){const M=f.mods,nb=Math.ceil(M/2),nbody=2+Math.floor(M/2),bw=Math.max(.5,Math.min(f.bandW,(f.L-nbody*3)/nb)),b=(f.L-nb*bw)/nbody,out=[];let x=-f.L/2;
 out.push([x,x+b,'body']);x+=b;for(let i=0;i<M;i++){const band=i%2===0,w=band?bw:b;out.push([x,x+w,band?'band':'body']);x+=w}out.push([x,x+b,'body']);return out}
function field(f,x0,x1,y0,dy,walls,uvs){const nx=Math.max(4,Math.ceil((x1-x0)*2.5)),nz=40,P=[],UV=[],I=[];
 for(let i=0;i<=nx;i++){const x=x0+(x1-x0)*i/nx;for(let j=0;j<=nz;j++){const z=-f.W/2+f.W*j/nz;P.push(x*U,y0+hAt(f,x,z)+dy,z*U);UV.push(x/uvs,z/uvs)}}
 for(let i=0;i<nx;i++)for(let j=0;j<nz;j++){const a=i*(nz+1)+j,b=a+1,c=a+nz+1,d=c+1;I.push(a,b,c,b,d,c)}
 if(walls)for(const x of[x0,x1])for(let j=0;j<nz;j++){const z=[-f.W/2+f.W*j/nz,-f.W/2+f.W*(j+1)/nz],h=z.map(v=>hAt(f,x,v)),k=P.length/3;
  for(let q=0;q<2;q++)P.push(x*U,y0,z[q]*U,x*U,y0+h[q],z[q]*U);UV.push(x/uvs,z[0]/uvs,x/uvs,z[0]/uvs,x/uvs,z[1]/uvs,x/uvs,z[1]/uvs);I.push(k,k+1,k+2,k+2,k+1,k+3)}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(UV,2));g.setIndex(I);g.computeVertexNormals();return g}
function rrect(w,h,r){const s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
 s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s}

// frame {x, z, tx, tz}: centre and road direction; parent: the track group; solid(mesh): for the ToF sensors.
// Every bump has its own materials (its colours); they are disposed with the track's ownMaterial rule.
export function buildBoltBump(f,{frame:c,parent,solid}){const grp=new THREE.Group(),P=pats(),sm=f.smooth,ks=t=>f.bump*(t==='speckle'?.2:.55);
 grp.position.set(c.x,0,c.z);grp.rotation.y=-Math.atan2(c.tz,c.tx)+Math.PI/2;   // the bump's width (z) along the road, its length (x) across
 const M={body:new THREE.MeshPhysicalMaterial({side:THREE.DoubleSide,color:f.body,roughness:f.rubRough,clearcoat:sm?.5:0,clearcoatRoughness:.2,map:sm?null:P[f.bodyTex].map,bumpMap:sm?null:P[f.bodyTex].bump,bumpScale:ks(f.bodyTex)}),
  band:new THREE.MeshPhysicalMaterial({side:THREE.DoubleSide,clearcoat:.75,clearcoatRoughness:.12,color:f.band,roughness:f.bandRough,map:sm?null:P[f.bandTex].map,bumpMap:sm?null:P[f.bandTex].bump,bumpScale:ks(f.bandTex)}),
  base:new THREE.MeshStandardMaterial({color:f.baseCol,roughness:f.rubRough,bumpMap:sm?null:rubBase(),bumpScale:f.bump*.13}),bolt:new THREE.MeshStandardMaterial({color:f.bolt,metalness:.95,roughness:.3}),
  dark:new THREE.MeshStandardMaterial({color:0x08090a,roughness:.7}),
  tape:new THREE.MeshStandardMaterial({color:f.tapeCol,emissive:new THREE.Color(f.tapeCol).multiplyScalar(.12),roughness:.25,metalness:.1,side:THREE.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})};
 const lay=layoutOf(f),b0=f.baseOn?f.lipT:0,y0=b0*U,lp=f.baseOn?f.lip:0,solids=[];
 const add=(geo,m,isSolid=true)=>{const o=new THREE.Mesh(geo,m);o.castShadow=o.receiveShadow=true;grp.add(o);if(isSolid)solids.push(o);return o};
 if(f.baseOn){const mg=lp*U,g=new THREE.ExtrudeGeometry(rrect(f.L*U+2*mg,f.W*U+2*mg,Math.min(f.W*U/2+mg*.9,.03+mg*.5)),{depth:f.lipT*U,bevelEnabled:false});g.rotateX(-Math.PI/2);add(g,M.base)}
 lay.forEach(([a,b,type],i)=>{const x0=i>0?a+f.gap/2:a,x1=i<lay.length-1?b-f.gap/2:b;add(field(f,x0,x1,y0,0,true,type==='band'?7*f.studSize:7),type==='band'?M.band:M.body)});
 if(f.tape){const sp=lay.length===1?[[lay[0][0],lay[0][1],.2],[lay[0][0],lay[0][1],.8]]:[[lay[0][0],lay[0][1],.5],[lay[lay.length-1][0],lay[lay.length-1][1],.5]];
  sp.forEach(([a,b,fr])=>{const cc=a+(b-a)*fr,w=Math.min(1.1,(b-a)*.2);add(field(f,cc-w,cc+w,y0,.0008,false,7),M.tape,false)})}
 // fixings, laid flat on the curved top
 const dm=new THREE.Object3D(),UP=new THREE.Vector3(0,1,0),nn=new THREE.Vector3(),e=.05;
 const place=(x,z,off)=>{const y=y0+hAt(f,x,z);nn.set(-(hAt(f,x+e,z)-hAt(f,x-e,z))/(2*e*U),1,-(hAt(f,x,z+e)-hAt(f,x,z-e))/(2*e*U)).normalize();
  dm.position.set(x*U,y,z*U).addScaledVector(nn,off);dm.quaternion.setFromUnitVectors(UP,nn);dm.updateMatrix();return dm.matrix.clone()};
 const inst=(geo,m,mats)=>{if(!mats.length)return;const im=new THREE.InstancedMesh(geo,m,mats.length);mats.forEach((q,i)=>im.setMatrixAt(i,q));im.castShadow=false;im.receiveShadow=true;im.frustumCulled=false;grp.add(im)};
 const bp=[];if(f.bolts){const m=f.W*.25;
  lay.filter(p=>p[2]==='band').forEach(([a,b])=>{for(let r=0;r<f.boltRows;r++){const z=f.boltRows===1?0:(-1+2*r/(f.boltRows-1))*(f.W/2-m);
   for(let cc=0;cc<f.boltCols;cc++)bp.push([f.boltCols===1?(a+b)/2:a+(b-a)*(.2+.6*cc/(f.boltCols-1)),z])}});
  if(f.endBolts)[lay[0],lay[lay.length-1]].forEach(p=>[-1,1].forEach(s=>bp.push([(p[0]+p[1])/2,s*(f.W/2-m)])))}
 const bpp=bp.filter(([x,z])=>hAt(f,x,z)>.012*f.H/7),R=f.boltR*U;
 inst(new THREE.CylinderGeometry(R,R,R*.65,6),M.bolt,bpp.map(([x,z])=>place(x,z,R*.53)));inst(new THREE.CylinderGeometry(R*1.5,R*1.5,R*.2,24),M.bolt,bpp.map(([x,z])=>place(x,z,R*.1)));
 inst(new THREE.CylinderGeometry(R*2,R*2,R*.1,24),M.dark,bpp.map(([x,z])=>place(x,z,R*.03)));inst(new THREE.CylinderGeometry(R*.4,R*.4,R*.1,10),M.dark,bpp.map(([x,z])=>place(x,z,R*.88)));
 if(f.nails){const nl=[];lay.forEach(([a,b])=>{const x0=a+1.2,x1=b-1.2;if(x1<=x0)return;const n=Math.max(1,Math.floor((x1-x0)/2));
  for(let k=0;k<=n;k++){const x=x0+(x1-x0)*k/n;[-1,1].forEach(s=>{const z=s*f.W*.42;if(hAt(f,x,z)>.008*f.H/7)nl.push(place(x,z,.0006))})}});
  inst(new THREE.CylinderGeometry(.0034,.0034,.0012,12),M.bolt,nl)}
 grp.traverse(o=>{if(o.isMesh){o.userData.label='bolt bump';o.userData.visualAsset=true;o.userData.ownMaterial=true}});
 parent.add(grp);solids.forEach(solid)}
