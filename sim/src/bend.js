// ===== Bend a track obstacle along a curved road (V15.10.22) =====
// Every track obstacle (roller bump, wave bump, bolt bump, rumble strip, ramp / bridge) is built straight, in the
// frame of the road at its middle: u along the road, v across it (to the right), y up. On a bend, bendObstacle()
// lays that straight build along the road: the point (u, v, y) goes v m right of the centre line, where that line is
// u m from the obstacle's middle (measured along that line), at the same height. The height map uses the same map,
// so what the tyres feel and what is drawn agree.
//  - Long parts (plates, mats, decks, fences) are cut into pieces at most 4 cm along and 6 cm across the road and
//    bent smoothly.
//  - Small parts (rollers, bolts, nails, posts) are moved whole, turned to lie along the bent obstacle's cross lines,
//    so a roller stays a straight cylinder. Long instanced parts (rumble ridges across the road) are bent.
//  - Each line along the obstacle (inner edge, centre, outer edge) keeps the obstacle's length (bendTable).
import * as THREE from 'three';
import {BufferGeometryUtils} from 'three/examples/jsm/utils/BufferGeometryUtils.js';

const SMALL=.06,WIDE=.3;   // a part at most this long along the road and this wide across it is moved whole (m)

// The road along an obstacle (sampled every centimetre) and the mapping between the obstacle's own (u, v) and the
// road's (s, v). The length along a line v m from the centre line (v > 0: right) is ds·(1 - v·κ), κ the curvature,
// so u = (s - sMid) - v·(θ(s) - θ(sMid)), θ the road's heading: every line along the obstacle, its inner edge, its
// centre and its outer edge, is exactly as long as the obstacle (the inner edge reaches further round a corner).
// pointAt(s) -> {x, z, tx, tz}. Returns {U(s, v), S(u, v), frame(s), span: [first s, last s] of the obstacle}.
export function bendTable(pointAt,sMid,half,vMax){const step=.01;let H=half+1,T=null;
 const build=()=>{const n=Math.ceil(2*H/step),x=new Float64Array(n+1),z=new Float64Array(n+1),tx=new Float64Array(n+1),tz=new Float64Array(n+1),th=new Float64Array(n+1);
  for(let i=0;i<=n;i++){const c=pointAt(sMid-H+2*H*i/n);x[i]=c.x;z[i]=c.z;tx[i]=c.tx;tz[i]=c.tz;const a=Math.atan2(c.tz,c.tx);
   th[i]=i?th[i-1]+Math.atan2(Math.sin(a-th[i-1]),Math.cos(a-th[i-1])):a}   // unwrapped heading
  const m=n/2,t0=th[Math.round(m)]+(th[Math.ceil(m)]-th[Math.floor(m)])*(m-Math.floor(m));return{n,x,z,tx,tz,th,t0}};
 const si=i=>sMid-H+2*H*i/T.n,Ui=(i,v)=>(si(i)-sMid)-v*(T.th[i]-T.t0);
 const S=(u,v)=>{const n=T.n;if(u<=Ui(0,v))return si(0)+(u-Ui(0,v));if(u>=Ui(n,v))return si(n)+(u-Ui(n,v));
  let lo=0,hi=n;while(hi-lo>1){const k=(lo+hi)>>1;if(Ui(k,v)<=u)lo=k;else hi=k}const a=Ui(lo,v),b=Ui(hi,v);return si(lo)+(si(hi)-si(lo))*(b>a?(u-a)/(b-a):0)};
 for(;;){T=build();const ok=[-vMax,vMax].every(v=>Ui(0,v)<-half-.6&&Ui(T.n,v)>half+.6);if(ok||H>half+8)break;H+=1}
 const frame=s=>{const f=Math.max(0,Math.min(T.n-1e-9,(s-sMid+H)/(2*H)*T.n)),i=Math.min(T.n-1,Math.floor(f)),a=f-i,
   tx0=T.tx[i]*(1-a)+T.tx[i+1]*a,tz0=T.tz[i]*(1-a)+T.tz[i+1]*a,l=Math.hypot(tx0,tz0)||1,tx=tx0/l,tz=tz0/l,
   e=Math.max(0,(sMid-H)-s)+Math.min(0,(sMid+H)-s);   // beyond the table: on along the end tangent (e = -(distance past the end))
  return{x:T.x[i]*(1-a)+T.x[i+1]*a-tx*e,z:T.z[i]*(1-a)+T.z[i+1]*a-tz*e,tx,tz,nx:-tz,nz:tx}};
 const U=(s,v)=>{const f=Math.max(0,Math.min(T.n-1e-9,(s-sMid+H)/(2*H)*T.n)),i=Math.min(T.n-1,Math.floor(f)),a=f-i;return(s-sMid)-v*(T.th[i]*(1-a)+T.th[i+1]*a-T.t0)};
 const ends=[-vMax,vMax].flatMap(v=>[S(-half,v),S(half,v)]);
 return{U,S,frame,span:[Math.min(...ends),Math.max(...ends)]}}

// cut every triangle whose edge spans more than `max` metres along the road or `maxV` across it (on a bend a line
// across the obstacle is curved too); all attributes are interpolated
function subdivide(geo,uOf,max,vOf,maxV){const g=geo.index?geo.toNonIndexed():geo,names=Object.keys(g.attributes),A=names.map(k=>g.attributes[k]),pos=g.attributes.position;
 const out=names.map(()=>[]),groups=g.groups.length?g.groups:[{start:0,count:pos.count,materialIndex:0}],ng=[];let tri=0;
 const vert=i=>A.map(a=>{const r=[];for(let c=0;c<a.itemSize;c++)r.push(a.array[i*a.itemSize+c]);return r});
 const mid=(p,q)=>p.map((at,j)=>at.map((x,c)=>(x+q[j][c])/2));
 const uOfV=v=>uOf(v[0][0],v[0][2]),vOfV=v=>vOf(v[0][0],v[0][2]);
 for(const gr of groups){const start=tri;
  for(let t=gr.start;t<gr.start+gr.count;t+=3){const stack=[[vert(t),vert(t+1),vert(t+2)]];
   while(stack.length){const T=stack.pop(),u=T.map(uOfV),w=T.map(vOfV),ed=(i,j)=>Math.max(Math.abs(u[i]-u[j])/max,Math.abs(w[i]-w[j])/maxV),e=[ed(0,1),ed(1,2),ed(2,0)],m=Math.max(...e);
    if(m<=1||stack.length>4000){T.forEach(v=>v.forEach((at,j)=>out[j].push(...at)));tri++;continue}
    const k=e.indexOf(m),a=T[k],b=T[(k+1)%3],c=T[(k+2)%3],d=mid(a,b);stack.push([a,d,c],[d,b,c])}}
  ng.push({start:start*3,count:(tri-start)*3,materialIndex:gr.materialIndex})}
 const res=new THREE.BufferGeometry();names.forEach((k,j)=>res.setAttribute(k,new THREE.Float32BufferAttribute(out[j],A[j].itemSize,A[j].normalized)));
 if(geo.groups.length)ng.forEach(gr=>res.addGroup(gr.start,gr.count,gr.materialIndex));return res}

// bend everything built under `root` (straight, in the road frame c = {x, z, tx, tz} at its middle) along the road;
// table: bendTable() of the obstacle. Instanced meshes get, per instance,
// userData.bendPre[j]: the matrix to put before an instance's own matrix when it is set again (turning rollers).
export function bendObstacle(root,{c,table:R}){
 const uOf=(x,z)=>(x-c.x)*c.tx+(z-c.z)*c.tz,vOf=(x,z)=>-(x-c.x)*c.tz+(z-c.z)*c.tx;
 const map=(u,v)=>{const F=R.frame(R.S(u,v));return[F.x+F.nx*v,F.z+F.nz*v]};
 // the directions the obstacle's own u and v axes take at (u, v) (not unit, not square on a bend)
 const jac=(u,v)=>{const h=.005,a=map(u+h,v),b=map(u-h,v),e=map(u,v+h),f=map(u,v-h);return[(a[0]-b[0])/(2*h),(a[1]-b[1])/(2*h),(e[0]-f[0])/(2*h),(e[1]-f[1])/(2*h)]};
 const P=new THREE.Vector3(),N=new THREE.Vector3(),C=new THREE.Vector3(),M=new THREE.Matrix4(),B=new THREE.Matrix4();
 // the rigid move of a small part centred at p: its centre onto the bent obstacle, turned about y so that its
 // across-the-road axis follows the obstacle's v there (a roller lies along the line its ends sit on)
 const rigid=(p,out)=>{const u=uOf(p.x,p.z),v=vOf(p.x,p.z),q=map(u,v),J=jac(u,v),l=Math.hypot(J[2],J[3])||1,nx=J[2]/l,nz=J[3]/l,tx=nz,tz=-nx;
  const cs=c.tx*tx+c.tz*tz,sn=c.tx*tz-c.tz*tx;   // the turn from c's tangent to the new one (in x-z)
  out.set(cs,0,-sn,0, 0,1,0,0, sn,0,cs,0, 0,0,0,1);   // y rotation that takes (c.tx, c.tz) to (tx, tz)
  const rx=cs*p.x-sn*p.z,rz=sn*p.x+cs*p.z;out.setPosition(q[0]-rx,0,q[1]-rz);return out};
 // a geometry (in the track's frame) bent point by point; normals by the inverse transpose of the map's Jacobian
 const warp=(w,isMesh)=>{if(isMesh)w=subdivide(w,uOf,.04,vOf,.06);const p=w.attributes.position,nm=w.attributes.normal;
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),u=uOf(x,z),v=vOf(x,z),q=map(u,v);p.setXYZ(i,q[0],p.getY(i),q[1]);
   if(nm){N.fromBufferAttribute(nm,i);const a=N.x*c.tx+N.z*c.tz,b=-N.x*c.tz+N.z*c.tx,[ux,uz,vx,vz]=jac(u,v),det=ux*vz-uz*vx||1;
    // J = [[ux vx],[uz vz]] maps (du, dv) to (dx, dz); J^-T (a, b)
    const nx=(vz*a-uz*b)/det,nz=(-vx*a+ux*b)/det;N.set(nx,N.y,nz).normalize();nm.setXYZ(i,N.x,N.y,N.z)}}
  p.needsUpdate=true;if(nm)nm.needsUpdate=true;w.computeBoundingBox();w.computeBoundingSphere();return w};
 const extent=bb=>{const k=[[bb.min.x,bb.min.z],[bb.max.x,bb.min.z],[bb.min.x,bb.max.z],[bb.max.x,bb.max.z]],us=k.map(([x,z])=>uOf(x,z)),vs=k.map(([x,z])=>vOf(x,z));
  return[Math.max(...us)-Math.min(...us),Math.max(...vs)-Math.min(...vs)]};
 const small=bb=>{const[eu,ev]=extent(bb);return eu<=SMALL&&ev<=WIDE};
 root.updateMatrixWorld(true);const items=[];root.traverse(o=>{if(o.isMesh||o.isLine||o.isPoints||o.isSprite)items.push(o)});
 const out=new THREE.Group();
 for(const o of items){M.copy(o.matrixWorld);
  if(o.isInstancedMesh){const g=o.geometry;if(!g.boundingBox)g.computeBoundingBox();g.boundingBox.getCenter(C);const I0=new THREE.Matrix4();
   if(o.count)o.getMatrixAt(0,I0);
   if(o.count&&!small(g.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(M,I0)))){
    // long parts (rumble ridges across the road): every instance baked into one geometry and bent with the mat
    const parts=[];for(let j=0;j<o.count;j++){const I=new THREE.Matrix4();o.getMatrixAt(j,I);const q=(g.index?g.toNonIndexed():g.clone());q.applyMatrix4(new THREE.Matrix4().multiplyMatrices(M,I));parts.push(q)}
    const merged=BufferGeometryUtils.mergeBufferGeometries(parts);parts.forEach(q=>q.dispose());o.geometry=warp(merged,true);
    o.count=1;o.setMatrixAt(0,new THREE.Matrix4());o.instanceMatrix.needsUpdate=true;o.matrixAutoUpdate=false;o.matrix.identity()}
   else{const pre=[];
    for(let j=0;j<o.count;j++){const I=new THREE.Matrix4();o.getMatrixAt(j,I);const W=new THREE.Matrix4().multiplyMatrices(M,I);P.copy(C).applyMatrix4(W);rigid(P,B);
     pre.push(new THREE.Matrix4().multiplyMatrices(B,M));o.setMatrixAt(j,new THREE.Matrix4().multiplyMatrices(B,W))}
    o.instanceMatrix.needsUpdate=true;o.userData.bendPre=pre;o.matrixAutoUpdate=false;o.matrix.identity()}}
  else if(o.isSprite){P.setFromMatrixPosition(M);rigid(P,B);o.matrixAutoUpdate=false;o.matrix.multiplyMatrices(B,M)}
  else{const g=o.geometry;if(!g.boundingBox)g.computeBoundingBox();const bb=g.boundingBox.clone().applyMatrix4(M);
   if(small(bb)){bb.getCenter(P);rigid(P,B);o.matrixAutoUpdate=false;o.matrix.multiplyMatrices(B,M)}
   else{const w=g.clone();w.applyMatrix4(M);o.geometry=warp(w,o.isMesh);o.matrixAutoUpdate=false;o.matrix.identity()}}
  out.add(o)}   // (moves o out of its group; its matrix is now in the track's frame)
 out.updateMatrixWorld(true);return out}
