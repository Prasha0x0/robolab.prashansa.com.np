// ===== Rumble strip: continuous raised ridges across the road on a rubber plate (V15.10.18) =====
// From the stand-alone "4. Rumble strip" configurator: an 8 mm rounded base plate and N ridges across the road
// (flat, round or trapezoid profile, ridge width as a share of the pitch, an arch/crown that lowers the ridge ends),
// edge lines (one or two; ticks, solid or reflective hazard stripes; along the sides, the ends or both), the wave
// bump's four surface textures and iron nails on the ridge tops plus rivets round the plate. The tyres ride over
// every ridge (vibration); the ToF sensors see the plate and the ridges. Settings: Objects tab → Track obstacles.
import * as THREE from 'three';
import {surfMats,stripeTex,nailMat,nailGeo,roundRect,WAVE_LOOKS,WAVE_TEX,WAVE_NAILS} from './wave-bump.js';

export const RUMBLE_PROFILES={flat:'Flat',round:'Round',trap:'Trapezoid'};
export const RUMBLE_DEFAULTS={look:'yellow',double:true,lineStyle:'ticks',linePos:'sides',profile:'flat',texture:'asphalt',len:1.5,wid:.9,h:.03,n:10,ridge:62,crown:70,
 nails:true,nailMat:'iron',nailsPer:3,nailSize:.008};
const M=.08,BASE=.008;
export function rumbleSettings(saved,f={}){const s={...RUMBLE_DEFAULTS,...f,...(saved||{})};
 if(!(s.look in WAVE_LOOKS))s.look=RUMBLE_DEFAULTS.look;if(!WAVE_TEX[s.texture])s.texture='asphalt';if(!WAVE_NAILS[s.nailMat])s.nailMat='iron';if(!RUMBLE_PROFILES[s.profile])s.profile='flat';
 if(!['ticks','solid','hazard'].includes(s.lineStyle))s.lineStyle='ticks';if(!['sides','ends','both'].includes(s.linePos))s.linePos='sides';
 for(const[k,a,b,int]of[['len',.5,4,0],['wid',.4,1.1,0],['h',.015,.06,0],['n',6,40,1],['ridge',40,90,0],['crown',0,100,0],['nailsPer',1,5,1],['nailSize',.004,.014,0]]){
  let v=+s[k];if(!Number.isFinite(v))v=RUMBLE_DEFAULTS[k];v=Math.min(b,Math.max(a,v));s[k]=int?Math.round(v):v}
 for(const k of['double','nails'])s[k]=!!s[k];return s}
const dims=f=>{const Lr=f.len-2*M,Wr=f.wid-2*M,hR=Math.max(.004,f.h-BASE),p=Lr/f.n;return{Lr,Wr,hR,p,w:p*f.ridge/100}};
// ridge cross-section: height share (0..1) at t (0..1 across the ridge)
const shape=(prof,t)=>prof==='round'?.5+.5*Math.sqrt(Math.max(0,1-(2*t-1)**2)):prof==='trap'?Math.min(1,t/.18,(1-t)/.18):(t<.05||t>.95?.9+2*Math.min(t,1-t):1);
// height (m above the floor) at u along the road from the strip's centre and v across it
export function rumbleLocal(f,u,v){if(Math.abs(u)>f.len/2||Math.abs(v)>f.wid/2)return 0;const{Lr,Wr,hR,p,w}=dims(f);
 if(Math.abs(u)>=Lr/2||Math.abs(v)>=Wr/2)return BASE;const i=Math.floor((u+Lr/2)/p),xc=-Lr/2+p*(i+.5),t=(u-xc)/w+.5;if(t<0||t>1)return BASE;
 const tz=2*v/Wr,hf=1-f.crown/100*.7*tz*tz;return BASE+hR*hf*shape(f.profile,t)}

const RINGS={flat:[[0,0],[1,0],[1,.9],[.95,1],[.05,1],[0,.9]],round:(()=>{const r=[[0,0],[1,0]];for(let i=0;i<=10;i++){const a=Math.PI*i/10;r.push([.5+.5*Math.cos(a),.5+.5*Math.sin(a)])}return r})(),
 trap:[[0,0],[1,0],[.82,1],[.18,1]]};
function ridgeGeo(ring,w,hR,Wr,crown,Mz,smooth){const n=ring.length,pos=[],uv=[],ix=[];
 for(let k=0;k<=Mz;k++){const z=-Wr/2+Wr*k/Mz,t=2*z/Wr,hf=1-crown*.7*t*t;for(let j=0;j<n;j++){const x=(ring[j][0]-.5)*w;pos.push(x,ring[j][1]*hR*hf,z);uv.push(x+w/2,z)}}
 for(let k=0;k<Mz;k++)for(let j=0;j<n;j++){const a=k*n+j,b=k*n+(j+1)%n,c=a+n,d=b+n;ix.push(a,b,c,b,d,c)}
 for(let j=1;j<n-1;j++){ix.push(0,j+1,j);ix.push(Mz*n,Mz*n+j,Mz*n+j+1)}
 let g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);
 if(!smooth)g=g.toNonIndexed();g.computeVertexNormals();return g}

// frame {x, z, tx, tz}; local x along the road (the ridges run across it)
export function buildRumbleStrip(f,{frame:c,parent,solid}){const S=surfMats(f.texture),grp=new THREE.Group(),L=f.len,W=f.wid,{Lr,Wr,hR,p,w}=dims(f),own=[],crown=f.crown/100;
 grp.position.set(c.x,0,c.z);grp.rotation.y=-Math.atan2(c.tz,c.tx);
 const pg=new THREE.ExtrudeGeometry(roundRect(L,W,.03),{depth:BASE-.006,bevelEnabled:true,bevelThickness:.003,bevelSize:.003,bevelSegments:2,curveSegments:8});pg.rotateX(-Math.PI/2);pg.translate(0,.003,0);
 const plate=new THREE.Mesh(pg,S.plate);grp.add(plate);
 const im=new THREE.InstancedMesh(ridgeGeo(RINGS[f.profile],w,hR,Wr,crown,28,f.profile==='round'),S.ridge,f.n);im.frustumCulled=false;
 const mt=new THREE.Matrix4(),qF=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI),qI=new THREE.Quaternion(),one=new THREE.Vector3(1,1,1);
 for(let i=0;i<f.n;i++){mt.compose(new THREE.Vector3(-Lr/2+p*(i+.5),BASE,0),i%2?qF:qI,one);im.setMatrixAt(i,mt)}grp.add(im);
 const col=WAVE_LOOKS[f.look];
 if(col){const ws=.016,offs=f.double?[-.0165,.0165]:[0],hz=f.lineStyle==='hazard';
  const line=(len,x,z,rot)=>{const mat=new THREE.MeshStandardMaterial({map:stripeTex(f.lineStyle,col,len/.25),roughness:hz?.3:.55,metalness:hz?.25:0,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});own.push(mat);
   const g=new THREE.Group();g.position.set(x,BASE+.0016,z);g.rotation.y=rot;offs.forEach(o=>{const s=new THREE.Mesh(new THREE.BoxGeometry(len,.003,ws),mat);s.position.z=o;s.userData.noShadow=true;g.add(s)});grp.add(g)};
  const zc=Wr/2+M*.45,xc=Lr/2+M*.45;
  if(f.linePos!=='ends')for(const s of[-1,1])line(f.linePos==='both'?Lr:L-.05,0,s*zc,0);
  if(f.linePos!=='sides')for(const s of[-1,1])line(W-.05,s*xc,0,Math.PI/2)}
 if(f.nails){const r=f.nailSize/2,c2=crown*.7,items=[],zs=[];for(let k=0;k<f.nailsPer;k++)zs.push(f.nailsPer===1?0:Wr*(-.38+.76*k/(f.nailsPer-1)));
  for(let i=0;i<f.n;i++)zs.forEach(z=>{const t=2*z/Wr,hf=1-c2*t*t,tilt=Math.atan(hR*2*c2*t*2/Wr);items.push([-Lr/2+p*(i+.5),BASE+hR*hf*(f.profile==='flat'?1:f.profile==='trap'?1:1)-.0008,z,tilt,1])});
  const ez=W/2-.014,ex=L/2-.014;for(let x=-L/2+.05;x<=L/2-.04;x+=.22)for(const s of[-1,1])items.push([x,BASE,s*ez,0,.8]);
  for(let z=-W/2+.27;z<=W/2-.2;z+=.22)for(const s of[-1,1])items.push([s*ex,BASE,z,0,.8]);for(const a of[-1,1])for(const b of[-1,1])items.push([a*ex,BASE,b*ez,0,1.35]);
  const ni=new THREE.InstancedMesh(nailGeo(),nailMat(f.nailMat),items.length),q=new THREE.Quaternion(),eu=new THREE.Euler();ni.frustumCulled=false;ni.userData.noShadow=true;
  items.forEach((it,i)=>{eu.set(it[3],0,0);q.setFromEuler(eu);const sc=r*it[4];mt.compose(new THREE.Vector3(it[0],it[1],it[2]),q,new THREE.Vector3(sc,sc,sc));ni.setMatrixAt(i,mt)});grp.add(ni)}
 grp.traverse(o=>{if(o.isMesh){o.castShadow=!o.userData.noShadow;o.receiveShadow=true;o.userData.label='rumble strip';o.userData.visualAsset=true;if(own.includes(o.material))o.userData.ownMaterial=true}});
 parent.add(grp);[plate,im].forEach(solid)}
