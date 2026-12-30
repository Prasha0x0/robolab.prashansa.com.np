import * as THREE from 'three';
import {makeHuman} from './human.js';
import {addCaster} from './caster-model.js';
import {startIndoorRoom} from './main.js';

export function apartmentLayout({scene,wall,grp,part,obstacles,random,cx,fixed:FIXED0}) {
// floor + grid
const dark=true;
const floor=new THREE.Mesh(new THREE.PlaneGeometry(10,8),new THREE.MeshStandardMaterial({map:(()=>{const c=document.createElement('canvas');c.width=c.height=512;const x=c.getContext('2d');for(let i=0;i<16;i++){x.fillStyle='hsl(30,'+(35+random()*10)+'%,'+((dark?28:58)+random()*8)+'%)';x.fillRect(0,i*32,512,31);for(let j=0;j<3;j++){x.fillStyle='#0003';x.fillRect(random()*512,i*32,2,31)}}const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(5,4);return t})()}));
floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;scene.add(floor);
const grid=new THREE.GridHelper(10,10,0x888888,0x888888);grid.scale.z=0.8;grid.position.y=0.005;
grid.material.opacity=0.35;grid.material.transparent=true;scene.add(grid);
wall(10.2,0.2,0,-4.1);wall(6.4,0.2,-1.9,4.1);wall(2.4,0.2,3.9,4.1);wall(0.2,8,-5.1,0);wall(0.2,8,5.1,0);
wall(0.2,3.5,1,-2.25);wall(0.2,3.5,1,2.25); // doorway at z -0.5..0.5
function chair(x,z,r,c){const g=grp(x,z,r);g.userData.label='chair';part(g,.42,.05,.42,0,.45,0,c);part(g,.42,.42,.04,0,.7,-.19,c);[[-.18,-.18],[.18,-.18],[-.18,.18],[.18,.18]].forEach(p=>part(g,.04,.45,.04,p[0],.22,p[1],0x3a2a1c))}
function officeChair(x,z,r){const g=grp(x,z,r);g.userData.label='office chair';part(g,.55,.04,0,0,.07,0,0x222222,.27);part(g,.06,.4,0,0,.28,0,0x888888,.06);part(g,.5,.08,.5,0,.5,0,0x2d3748);part(g,.46,.5,.07,0,.8,-.24,0x2d3748);part(g,.05,.04,.3,.27,.62,0,0x222222);part(g,.05,.04,.3,-.27,.62,0,0x222222);for(const x of[-.27,.27])part(g,.05,.16,.04,x,.56,0,0x222222);part(g,.05,.16,.045,0,.56,-.215,0x222222)}
const tb=grp(-3,-2);part(tb,1.6,.05,.9,0,.75,0,0x8d6e4b);[[-.72,-.38],[.72,-.38],[-.72,.38],[.72,.38]].forEach(p=>part(tb,.07,.73,.07,p[0],.37,p[1],0x6e5238));part(tb,.12,.25,0,0,.9,0,0x3b8ea5,.08);
chair(-3.4,-1.3,Math.PI,0xb5651d);chair(-2.6,-1.3,Math.PI,0xb5651d);chair(-3.4,-2.7,0,0xb5651d);chair(-2.6,-2.7,0,0xb5651d);      // table
const rug=new THREE.Mesh(new THREE.PlaneGeometry(3,2),new THREE.MeshStandardMaterial({color:0x9b4d5a}));rug.rotation.x=-Math.PI/2;rug.position.set(-3.5,0.012,2.0);rug.receiveShadow=true;scene.add(rug);
const sf=grp(-3.5,2.8);part(sf,2,.3,.9,0,.25,0,0x3d5a8c);part(sf,.9,.14,.7,-.45,.47,-.08,0x4a6fa5);part(sf,.9,.14,.7,.45,.47,-.08,0x4a6fa5);part(sf,2,.55,.2,0,.7,.35,0x3d5a8c);part(sf,.18,.5,.9,-.95,.5,0,0x34507c);part(sf,.18,.5,.9,.95,.5,0,0x34507c);part(sf,.4,.35,.12,-.6,.75,.2,0xe9c46a);part(sf,.4,.35,.12,.6,.75,.2,0xe76f51);
const ct=grp(-3.5,1.5);part(ct,1,.04,.5,0,.42,0,0xdcc7a1);[[-.45,-.2],[.45,-.2],[-.45,.2],[.45,.2]].forEach(p=>part(ct,.05,.4,.05,p[0],.2,p[1],0x333333));part(ct,.3,.04,.22,.1,.46,0,0xc0392b);    // sofa
const sh=grp(3.5,-3.6);part(sh,.05,1.8,.4,-.98,.9,0,0x6b4f3a);part(sh,.05,1.8,.4,.98,.9,0,0x6b4f3a);part(sh,2,1.8,.03,0,.9,-.19,0x5a4130);[.02,.45,.9,1.35,1.78].forEach(y=>part(sh,1.92,.04,.4,0,y,0,0x6b4f3a));
[.47,.92,1.37].forEach(y=>{let x=-.88;while(x<.85){const w=.04+random()*.05,h=.2+random()*.12;part(sh,w,h,.22,x+w/2,y+h/2+.02,0,random()*0xffffff);x+=w+.01}});    // shelf
const cb=grp(3.7,2);part(cb,1,1,1,0,.5,0,0xc9a26b);part(cb,1.02,.01,.18,0,1.0,0,0xe9d8b4);         // box obstacle
const bn=grp(-1.2,-3.0);part(bn,.38,.62,0,0,.31,0,0x5b6670,.26);part(bn,.4,.05,0,0,.64,0,0x2b8a3e,.2);part(bn,.1,.04,.04,0,.69,0,0x1d1d1d);
const b2=grp(-0.5,-3.5);part(b2,.26,.4,0,0,.2,0,0x2b6cb0,.18);part(b2,.28,.04,0,0,.42,0,0x1e4e8c,.14);
const pl=grp(-4.5,-3.5);part(pl,.4,.4,0,0,.2,0,0xb5523b,.28);part(pl,.34,.03,0,0,.41,0,0x3b2a1e,.17);for(let i=0;i<16;i++){const a=i/16*Math.PI*2,m=part(pl,.012,.6,0,Math.cos(a)*.1,.7,Math.sin(a)*.1,i%2?0x2e8b57:0x3aa76d,.06);m.rotation.z=-Math.cos(a)*.55;m.rotation.x=Math.sin(a)*.55}
const tv=grp(-4.75,0);part(tv,.45,.5,1.6,0,.25,0,0x3a2f2a);part(tv,.05,.65,1.1,.1,.85,0,0x111111);
const dk=grp(4.4,3.1);part(dk,.8,.04,1.6,0,.74,0,0xd8c3a5);[[-.35,-.7],[.35,-.7],[-.35,.7],[.35,.7]].forEach(p=>part(dk,.05,.72,.05,p[0],.36,p[1],0x444444));part(dk,.04,.35,.55,.2,.94,0,0x111111);part(dk,.15,.03,.15,.2,.78,0,0x222222);
officeChair(3.6,3.1,Math.PI/2);   // plant/bin
const cr=grp(4.2,0.9);part(cr,.6,.6,.6,0,.3,0,0xa0763f);part(cr,.62,.04,.62,0,.3,0,0x6e4e24);part(cr,.4,.35,.4,0,.78,0,0x7d5ba6);
const rr=(a,b)=>a+random()*(b-a);
let tileBase=null;function tileTex(w,d){if(!tileBase)tileBase=cx(256,256,(x,s)=>{x.fillStyle='#4b5563';x.fillRect(0,0,s,s);for(let i=0;i<4;i++)for(let j=0;j<4;j++){x.fillStyle='hsl(215,12%,'+(60+rr(-5,5))+'%)';x.fillRect(i*64+2,j*64+2,60,60)}});const t=tileBase.clone();t.needsUpdate=true;t.repeat.set(w/2.4,d/2.4);return t}
function fl(w,d,x,z,c){const m=new THREE.Mesh(new THREE.PlaneGeometry(w,d),new THREE.MeshStandardMaterial({color:0xffffff,map:tileTex(w,d),roughness:.4}));m.rotation.x=-Math.PI/2;m.position.set(x,0.004,z);m.receiveShadow=true;scene.add(m)}
// corridor wing: S-shaped, 1.4 m wide, 3 turns, chicane, charging dock
wall(0.2,3.3,1.3,5.65);wall(0.2,4.8,2.7,6.4);wall(6.2,0.2,-1.7,7.3);wall(6.0,0.2,-0.3,8.7);wall(0.2,4.5,-4.7,9.55);wall(0.2,1.6,-3.3,9.5);wall(7.3,0.2,0.35,10.3);wall(8.8,0.2,-0.4,11.8);wall(0.2,1.5,4.0,11.05);
wall(0.2,0.5,-1.5,10.65);wall(0.2,0.5,0.2,11.35);wall(0.2,0.5,1.9,10.65);
const cf=0x8b95a1;fl(1.4,4.8,2,6.4,cf);fl(7.4,1.4,-1,8,cf);fl(1.4,3.2,-4,10.1,cf);fl(7.7,1.4,0,11,cf);fl(1.2,1.0,2,4,cf);
fl(0.9,0.9,3.3,11,0x2ecc71);const dc=grp(3.83,11);part(dc,.14,.55,.5,0,.28,0,0x2f9e44);part(dc,.04,.08,.3,-.09,.35,0,0xffd43b);
// moving objects
const SK=0xe0ac69,PANT=0x2d3a4f,SHIRT=0xe67e22;
const ell=(g,r,sx,sy,sz,x,y,z,c)=>{const m=part(g,r*2,0,0,x,y,z,c,'s');m.scale.set(sx,sy,sz);return m};
const P=grp(-1.5,-2.4),HP=makeHuman({shirt:0xd97706,pants:0x2d3a4f,hair:0x2b1d14});P.add(HP.g);HP.meshes.forEach(m=>obstacles.push(m));
const cart=grp(2.85,-2.9);part(cart,.6,.1,.42,0,.18,0,0x3d4a5c);[[-.22,-.17],[.22,-.17],[-.22,.17],[.22,.17]].forEach(p=>{const caster=addCaster(cart,{x:p[0],z:p[1],radius:0.07,width:0.06,mountTop:0.15,rubber:new THREE.MeshStandardMaterial({color:0x171b20,roughness:.9}),metal:new THREE.MeshStandardMaterial({color:0x8e9aa3,metalness:.65,roughness:.35})});caster.traverse(o=>{if(o.isMesh)obstacles.push(o)})});part(cart,.04,.04,.4,-.28,.76,0,0x999999);part(cart,.4,.3,.3,0,.38,0,0xc9a26b);part(cart,.04,.5,.04,-.28,.5,0,0x999999);
const door=grp(1.15,0);const dm=part(door,.04,2.3,1,0,1.15,0,0x6fb3d2);dm.material.transparent=true;dm.material.opacity=.55;door.userData.o=0;
[P,cart].forEach(g=>g.traverse(m=>{m.userData.dyn=true}));
function tick(s,dt,robot,human){
 const c=(s*.5)%12.2;cart.position.z=c<6.1?-2.9+c:3.2-(c-6.1);
 const dd=Math.min(Math.hypot(robot.position.x-1,robot.position.z),human?Math.hypot(human.x-1,human.z):99);door.userData.o+=((dd<2.4?1:0)-door.userData.o)*.05;door.position.z=door.userData.o*1.05;
}
const cbx=grp(-1,7.6);part(cbx,.35,.35,.35,0,.18,0,0xc9a26b);const sb=grp(1.6,5.2);part(sb,.3,.45,0,0,.22,0,0x5b6670,.2);     // crate

// path
const O=[[-3.2,0.7],[-1.5,0.1],[0.2,0],[1,0],[1.7,0.5],[2,1.3],[2,2.6],[2,4],[2,5.5],[2,6.9],[1.8,7.7],[1.2,8.1],[0.2,8.1],[-1.5,8.1],[-3,8],[-3.8,8.7],[-4,9.5],[-3.95,10.4],[-3.5,11],[-2.5,11.05],[-1.5,11.25],[-0.65,11],[0.2,10.65],[1.05,11],[1.9,11.25],[2.7,11.05],[3.3,10.8]];
const pts=O.concat([[3.45,11.05],[3.3,11.35]],O.slice(1,-1).reverse()).map(p=>new THREE.Vector3(p[0],0.03,p[1]));
// ================= extra realism: textures, decor, detailed people, robot =================
const dg=(x,z,r=0)=>{const g=grp(x,z,r);FIXED0.push(g);return g};
const zWood=cx(512,512,(x,s)=>{x.fillStyle='#bbb';x.fillRect(0,0,s,s);for(let i=0;i<120;i++){x.strokeStyle='hsl(0,0%,'+rr(55,88)+'%)';x.lineWidth=rr(.6,3);x.beginPath();const y=rr(0,s);x.moveTo(0,y);x.bezierCurveTo(s*.3,y+rr(-9,9),s*.7,y+rr(-9,9),s,y+rr(-6,6));x.stroke()}});
const zWeave=cx(128,128,(x,s)=>{x.fillStyle='#ccc';x.fillRect(0,0,s,s);x.strokeStyle='#888';for(let i=0;i<s;i+=3){x.beginPath();x.moveTo(i,0);x.lineTo(i,s);x.stroke();x.beginPath();x.moveTo(0,i);x.lineTo(s,i);x.stroke()}},[2,2]);
const zPlaster=cx(256,256,(x,s)=>{x.fillStyle='#999';x.fillRect(0,0,s,s);for(let i=0;i<7000;i++){const v=rr(110,190)|0;x.fillStyle='rgb('+v+','+v+','+v+')';x.fillRect(rr(0,s),rr(0,s),2,2)}},[4,4]);
const zPlank=cx(1024,1024,(x,s)=>{const n=14,h=s/n;for(let r=0;r<n;r++){let px=-rr(0,300);while(px<s){const w=rr(380,640);x.fillStyle='hsl('+rr(24,32)+','+rr(34,46)+'%,'+rr(27,36)+'%)';x.fillRect(px,r*h,w,h);for(let g=0;g<14;g++){x.strokeStyle='rgba(0,0,0,'+rr(.03,.12)+')';x.lineWidth=rr(.5,1.6);x.beginPath();const y=r*h+rr(2,h-2);x.moveTo(px,y);x.bezierCurveTo(px+w*.3,y+rr(-3,3),px+w*.6,y+rr(-3,3),px+w,y+rr(-2,2));x.stroke()}x.fillStyle='rgba(0,0,0,.45)';x.fillRect(px,r*h,1.5,h);px+=w}x.fillStyle='rgba(0,0,0,.4)';x.fillRect(0,r*h,s,1.5)}},[5,4]);
floor.material.map=zPlank;floor.material.roughness=.5;floor.material.needsUpdate=true;
rug.material.color.setHex(0xffffff);rug.material.roughness=.95;rug.material.map=cx(256,256,(x,s)=>{x.fillStyle='#8f3d4c';x.fillRect(0,0,s,s);x.strokeStyle='#e9d8b4';x.lineWidth=6;x.strokeRect(10,10,s-20,s-20);x.lineWidth=2;x.strokeRect(22,22,s-44,s-44);for(let i=0;i<5;i++)for(let j=0;j<3;j++){x.fillStyle=(i+j)%2?'#d9b26f':'#2f4b6e';x.beginPath();x.moveTo(40+i*35,60+j*55);x.lineTo(58+i*35,80+j*55);x.lineTo(40+i*35,100+j*55);x.lineTo(22+i*35,80+j*55);x.fill()}});rug.material.needsUpdate=true;
const skip=new Set();P.traverse(o=>skip.add(o));const hs={};
obstacles.forEach(m=>{const mt=m.material;if(!mt||!mt.isMeshStandardMaterial||skip.has(m))return;mt.color.getHSL(hs);
 if(mt.color.getHex()==0x6fb3d2){mt.roughness=.05;mt.envMapIntensity=.8}
 else if(mt.transparent&&mt.opacity<.5){mt.roughness=.9;mt.envMapIntensity=.08}
 else if(hs.s>.2&&hs.h>.04&&hs.h<.13){mt.roughness=.42;mt.envMapIntensity=.2}
 else if(hs.s<.2&&hs.l>.25&&hs.l<.9&&(hs.h>.5||hs.s<.03)){mt.metalness=.65;mt.roughness=.32;mt.envMapIntensity=.5}
 else{mt.roughness=.9;mt.envMapIntensity=.1}mt.needsUpdate=true});
P.traverse(o=>{if(o.isMesh)o.material.roughness=.6});
scene.traverse(o=>{if(o.isMesh&&o.material&&o.material.isMeshStandardMaterial&&o.material.envMapIntensity===1)o.material.envMapIntensity=.12});
const decorStart=scene.children.length;
// door frame at the doorway
const zd=dg(1,0);part(zd,.26,2.2,.08,0,1.1,.54,0xf4f4f4);part(zd,.26,2.2,.08,0,1.1,-.54,0xf4f4f4);part(zd,.26,.1,1.16,0,2.15,0,0xf4f4f4);
const CURT=[];   // curtain panels [mesh, tie-back], opened / closed by curtains.js
function curt(g,s,col){const W=.55,H=1.95,N=44;
 const mk=xc=>{const geo=new THREE.PlaneGeometry(W,H,N,1),p=geo.attributes.position;for(let i=0;i<p.count;i++){let x=p.getX(i);const y=p.getY(i),f=1-.5*Math.exp(-Math.pow((y+H/2-.95)/.2,2));x*=f;p.setX(i,x);p.setZ(i,Math.sin(x/W*Math.PI*2*5)*(.035+.02*(1-(y+H/2)/H)))}
  geo.rotateY(Math.PI/2);geo.computeVertexNormals();const m=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:col,roughness:.95,side:THREE.DoubleSide}));m.material.envMapIntensity=.08;m.position.set(s*.1,1.3,xc);m.castShadow=true;g.add(m);return[m,part(g,.1,.05,.1,s*.1,1.275,xc,0xc9a227)]};
 CURT.push(mk(-.78),mk(.78));const sg=new THREE.PlaneGeometry(1.2,1.9);sg.rotateY(Math.PI/2);const sh=new THREE.Mesh(sg,new THREE.MeshStandardMaterial({color:0xffffff,transparent:true,opacity:.2,side:THREE.DoubleSide,roughness:1,depthWrite:false}));sh.position.set(s*.04,1.4,0);g.add(sh);
 const r=part(g,.03,1.9,0,s*.12,2.3,0,0x333333,.015);r.rotation.x=Math.PI/2;[-.95,.95].forEach(z=>part(g,.07,0,0,s*.12,2.3,z,0x222222,'s'))}
// windows with curtains (glow = daylight)
function zWin(x,z,s){const g=dg(x,z);part(g,.08,.08,1.3,0,2.12,0,0xf2f2f2);part(g,.18,.06,1.4,s*.04,.9,0,0xf2f2f2);[-.62,.62].forEach(q=>part(g,.08,1.2,.08,0,1.5,q,0xf2f2f2));part(g,.05,1.2,.04,0,1.5,0,0xf2f2f2);part(g,.05,.04,1.2,0,1.5,0,0xf2f2f2);
 const gl=new THREE.Mesh(new THREE.PlaneGeometry(1.2,1.2),new THREE.MeshBasicMaterial({color:0x7e9fbd,transparent:true,opacity:.55,side:THREE.DoubleSide}));gl.rotation.y=Math.PI/2;gl.position.set(0,1.5,0);gl.userData.glass=true;g.add(gl);
 
 curt(g,s,0x5b7c8d)}
zWin(4.97,.6,-1);zWin(4.97,3.1,-1);zWin(-4.97,-2.4,1);zWin(-4.97,2.6,1);
// wall art
function zArt(x,w,h){const g=dg(x,-3.97);part(g,w+.08,h+.08,.04,0,1.5,0,0x2b2b2b);const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshStandardMaterial({roughness:.5,map:cx(256,256,(c,s)=>{const gr=c.createLinearGradient(0,0,s,s);gr.addColorStop(0,'hsl('+rr(0,360)+',55%,55%)');gr.addColorStop(1,'hsl('+rr(0,360)+',60%,35%)');c.fillStyle=gr;c.fillRect(0,0,s,s);for(let i=0;i<8;i++){c.fillStyle='hsla('+rr(0,360)+',70%,60%,.5)';c.beginPath();c.arc(rr(0,s),rr(0,s),rr(15,70),0,7);c.fill()}})}));m.position.set(0,1.5,.025);g.add(m)}
zArt(-3,.9,.6);zArt(-.8,.6,.8);zArt(1.8,.8,.55);
// TV screen
const zt=new THREE.Mesh(new THREE.PlaneGeometry(1.05,.58),new THREE.MeshBasicMaterial({color:0xb8b8b8,map:cx(256,128,(c,w,h)=>{const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#1e3a8a');g.addColorStop(1,'#0ea5e9');c.fillStyle=g;c.fillRect(0,0,w,h);c.fillStyle='#fff8';c.fillRect(20,20,90,10);c.fillRect(20,40,140,6)})}));zt.rotation.y=Math.PI/2;zt.position.set(-4.62,1.37,0);scene.add(zt);
// lamps
const zl=dg(-2.1,3.6);part(zl,.28,.03,0,0,.015,0,0x222222,.14);part(zl,.03,1.5,0,0,.78,0,0x888888,.015);const zls=part(zl,.3,.28,0,0,1.6,0,0xf5e6c8,.2);zls.material.emissive.setHex(0x3a3018);
const zll=new THREE.PointLight(0xffe2b0,.35,5,2);zll.position.set(-2.1,1.5,3.6);scene.add(zll);
// table setting + fruit bowl
const zs=dg(0,0);[[-3.4,-1.75],[-2.6,-1.75],[-3.4,-2.25],[-2.6,-2.25]].forEach(([x,z])=>{part(zs,.26,.015,0,x,.79,z,0xffffff,.13);part(zs,.07,.09,0,x+.15,.83,z,0x3b82f6,.05)});
part(zs,.3,.1,0,-3,.82,-2,0xe5e7eb,.1);[[0xdc2626,-.05,0],[0xfacc15,.05,.04],[0x65a30d,0,-.06]].forEach(([c,x,z])=>part(zs,.09,0,0,-3+x,.89,-2+z,c,'s'));
// desk setup + seated person
const zk=dg(0,0);part(zk,.34,.02,.22,4.35,.775,2.9,0x222222);part(zk,.01,.2,.3,4.19,.88,2.9,0x222222);part(zk,.14,.012,.4,4.2,.77,3.35,0x333333);part(zk,.07,.09,0,4.3,.82,3.7,0xdc2626,.05);
const zp=dg(3.55,3.1),HD=makeHuman({shirt:0x3b6ea5,pants:0x2d3a4f,hair:0x2b1d14,longSleeve:true});HD.sit(.54);zp.add(HD.g);HD.meshes.forEach(m=>obstacles.push(m));
// kitchen counter, sink, hob, wall cabinets
const zc=dg(0,0);part(zc,.66,.84,1.8,4.65,.42,-2,0xf1f1f1);part(zc,.72,.05,1.86,4.65,.865,-2,0x2b2f36);part(zc,.4,.02,.5,4.65,.895,-2.4,0x9aa3ad);part(zc,.03,.25,0,4.85,1.02,-2.4,0xc0c0c0,.015);part(zc,.15,.03,.03,4.78,1.14,-2.4,0xc0c0c0);
[[4.55,-1.5],[4.8,-1.5],[4.55,-1.2],[4.8,-1.2]].forEach(([x,z])=>part(zc,.2,.012,0,x,.895,z,0x1a1a1a,.1));[-1.6,-2,-2.4].forEach(z=>part(zc,.01,.7,.02,4.31,.42,z,0x999999));part(zc,.35,.7,1.8,4.82,1.75,-2,0xe5e7eb);
// Driven robot geometry is created by robot-model.js in calibrated SI units.


// ===== corridor upgrade: light panels, doors, art, sconces, runners, extinguisher, sign =====
[[2,5.5],[2,7.4],[-.5,8],[-3,8],[-4,9.6],[-4,11],[-1.5,11],[1.5,11]].forEach(([x,z])=>{const f=new THREE.Mesh(new THREE.BoxGeometry(.5,.04,.2),new THREE.MeshBasicMaterial({color:0xcfc8b4}));f.position.set(x,2.46,z);f.userData.fixture=true;scene.add(f)});
const rugMat=new THREE.MeshStandardMaterial({roughness:.95,map:cx(256,64,(c,w,h)=>{c.fillStyle='#7a2f3a';c.fillRect(0,0,w,h);c.fillStyle='#d9b26f';c.fillRect(0,6,w,4);c.fillRect(0,h-10,w,4);for(let i=0;i<8;i++){c.fillStyle='#2f4b6e';c.fillRect(14+i*30,22,18,20)}})});
[[4.6,.8,-1.2,8],[.8,3.4,2,5.7],[.8,2.4,-4,10.1]].forEach(([w,d,x,z])=>{const r=new THREE.Mesh(new THREE.PlaneGeometry(w,d),rugMat);r.rotation.x=-Math.PI/2;r.position.set(x,.014,z);r.receiveShadow=true;scene.add(r)});
function door2(x,z,ry){const g=dg(x,z,ry);part(g,.05,2.05,.9,0,1.025,0,0x8b5a2b);[.55,1.5].forEach(y=>part(g,.02,y==.55?.7:.6,.3,.03,y+.1,0,0x7a4d24));[-.2,.2].forEach(q=>part(g,.02,.7,.3,.03,.65,q,0x7a4d24));part(g,.12,.03,.03,.06,1.0,.35,0xc0c0c0);part(g,.02,.08,.12,.03,1.75,0,0xc9a227);part(g,.08,2.1,.06,0,1.05,.48,0xf4f4f4);part(g,.08,2.1,.06,0,1.05,-.48,0xf4f4f4);part(g,.08,.06,1,0,2.1,0,0xf4f4f4)}
[[1.4,5,0],[2.6,6.2,Math.PI],[-2.6,7.4,-Math.PI/2],[.2,7.4,-Math.PI/2],[-4.6,10,0],[-2.5,11.6,Math.PI/2]].forEach(a=>door2(...a));
function art2(x,y,z,ry,w,h){const g=dg(x,z,ry);part(g,.04,h+.08,w+.08,0,y,0,0x2b2b2b);const pg=new THREE.PlaneGeometry(w,h);pg.rotateY(Math.PI/2);const pm2=new THREE.Mesh(pg,new THREE.MeshStandardMaterial({roughness:.5,map:cx(256,256,(c,s)=>{const gr=c.createLinearGradient(0,0,s,s);gr.addColorStop(0,'hsl('+rr(0,360)+',55%,55%)');gr.addColorStop(1,'hsl('+rr(0,360)+',60%,35%)');c.fillStyle=gr;c.fillRect(0,0,s,s);for(let i=0;i<8;i++){c.fillStyle='hsla('+rr(0,360)+',70%,60%,.5)';c.beginPath();c.arc(rr(0,s),rr(0,s),rr(15,70),0,7);c.fill()}})}));pm2.position.set(.025,y,0);g.add(pm2)}
[[2.6,1.5,4.9,Math.PI,.5,.7],[1.4,1.5,6.5,0,.6,.45],[-1.2,1.5,7.4,-Math.PI/2,.7,.5],[-3.4,1.5,9.5,Math.PI,.5,.6],[.6,1.5,11.6,Math.PI/2,.8,.5],[2.8,1.5,11.6,Math.PI/2,.6,.5]].forEach(a=>art2(...a));
function sconce(x,z,ry){const g=dg(x,z,ry);part(g,.03,.16,.08,0,1.7,0,0x8b95a1);part(g,.08,.1,0,.06,1.75,0,0xf5e6c8,.05).material.emissive.setHex(0x3a3018)}
[[1.4,5.8,0],[2.6,7,Math.PI],[-1.8,7.4,-Math.PI/2],[-4.6,10.8,0],[0,11.6,Math.PI/2],[3,11.6,Math.PI/2]].forEach(a=>sconce(...a));
const fe=dg(1.4,6.9);part(fe,.03,.3,.1,0,1.1,0,0x555555);part(fe,.12,.4,0,.08,1.2,0,0xdc2626,.06);part(fe,.04,.08,0,.08,1.45,0,0x222222,.03);
const dsg=new THREE.PlaneGeometry(1.3,.3);dsg.rotateY(-Math.PI/2);const dsn=new THREE.Mesh(dsg,new THREE.MeshBasicMaterial({color:0xb8b8b8,map:cx(512,120,(c,w,h)=>{c.fillStyle='#14532d';c.fillRect(0,0,w,h);c.fillStyle='#fff';c.font='bold 54px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText('CHARGING DOCK',w/2,h/2)})}));dsn.position.set(3.92,1.9,11.05);scene.add(dsn);

HP.g.userData.label='person';HD.g.userData.label='seated person at desk';[[tb,'dining table'],[sf,'sofa'],[ct,'coffee table'],[sh,'bookshelf'],[cb,'cardboard box'],[bn,'dustbin'],[b2,'small bin'],[pl,'potted plant'],[tv,'TV unit'],[dk,'desk'],[cr,'wooden crate'],[cbx,'small box'],[sb,'bin'],[cart,'trolley'],[door,'sliding glass door'],[zl,'floor lamp'],[zd,'door frame']].forEach(([g,l])=>{g.userData.label=l});
const ENVNAME='apartment',ZONES=[['charging dock',[2.8,4.1,10.3,11.8]],['chicane',[-1.8,2.4,10.3,11.8]],['S-corridor',[-5,4.1,4.05,11.9]],['living room',[-5,1,-4,4.05]],['right room',[1,5,-4,4.05]]];
// Existing experiment files address scene children by index. Mount these
// details after the path editor and wall trim, in their original order.
const decor=scene.children.slice(decorStart);
scene.remove(...decor);
return {attachDecor:()=>scene.add(...decor),floor,grid,pts,P,cart,door,tick,CURT,ENVNAME,ZONES,humanSpawn:[-1.2,2.2],cameraZ:4,
 walkers:[{g:P,H:HP,name:'Walking person',a:[-1.5,-2.4],b:[-1.5,3.3],v:.6}],
 bulbs:[{name:'dining table',x:-3,z:-2,y:1.85},{name:'living room',x:-3,z:1.8},{name:'right room',x:3,z:0},{name:'kitchen',x:3.9,z:-2},{name:'floor lamp',x:-2.1,z:3.6,light:zll,shade:zls},
  {name:'corridor 1',x:2,z:6},{name:'corridor 2',x:-1,z:8},{name:'corridor 3',x:-4,z:10},{name:'corridor 4',x:0,z:11}],metadata:{name:'Apartment + S-corridor v1',size_m:'10x8 rooms + 1.4 m corridor, chicane, dock',dynamic:['person','trolley','automatic door'],coords:'x east, y north (gazebo-style), yaw 0 = +x'},HP,HD};
}
export const roomReady=startIndoorRoom(apartmentLayout);
