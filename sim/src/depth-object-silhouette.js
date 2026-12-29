import * as T from 'three';
import {boundarySegments,boundaryPaths} from './depth-boundaries.js';
import {insidePolygon} from './depth-core.js';
import {captureSkin} from './skin-snapshot.js';
import {rdpClosedIndices,refitCorners,cleanPolygon,smoothArcs} from './outline-adjust.js';

// Outline of a selected model that follows the model's own surface.
// The old Object / Part outline was the rectangle around the projected bounding box, so it floated in space. Here the
// triangles of the selected meshes are projected through the camera, rasterised into a low-resolution coverage mask,
// optionally trimmed where another object is in front, and the mask's contour is traced and simplified.

// Mask resolution: 576 (was 288). A thin, long part such as a fence rail is only a few mask pixels wide, so at 288 the traced outline sat up to a whole
// mask pixel (~4 camera pixels) away from the metal on each side. The occlusion blocks grow with it so the number of rays stays about the same.
const MAX_EDGE=576,BLOCK=16,MAX_RAYS=40000;
// objectSilhouette rasterises a close-up window around the object at this many mask pixels along the longer side (the full frame at 576 left a thin rail only a few pixels wide)
const HI_EDGE=3200,HI_BUDGET=3.2e6;   // pixels: the longer side of the window, and a cap on width x height so a frame-filling object stays affordable
const cache=new Map();

function simplifyOpen(points,tol){
 if(points.length<3)return points.slice();
 const keep=new Uint8Array(points.length);keep[0]=keep[points.length-1]=1;const stack=[[0,points.length-1]];
 while(stack.length){const[s,e]=stack.pop(),a=points[s],b=points[e],dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy;let max=-1,index=-1;
  for(let i=s+1;i<e;i++){const p=points[i],t=l2?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l2)):0,d=Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t);if(d>max){max=d;index=i}}
  if(max>tol&&index>0){keep[index]=1;stack.push([s,index],[index,e])}}
 return points.filter((_,i)=>keep[i]);
}
// Closed loop: split at the point farthest from the start so both halves are well conditioned.
export function simplifyClosed(points,tol){
 const pts=points.slice();if(pts.length>1&&pts[0][0]===pts.at(-1)[0]&&pts[0][1]===pts.at(-1)[1])pts.pop();
 if(pts.length<4)return pts;
 let far=0,best=-1;for(let i=1;i<pts.length;i++){const d=Math.hypot(pts[i][0]-pts[0][0],pts[i][1]-pts[0][1]);if(d>best){best=d;far=i}}
 const a=simplifyOpen(pts.slice(0,far+1),tol),b=simplifyOpen([...pts.slice(far),pts[0]],tol);
 return[...a.slice(0,-1),...b.slice(0,-1)];
}
// The traced path is a pixel staircase whose corners sit up to ~1 px off the true edge. A short moving average turns the staircase
// back into the straight or curved edge it came from (sharp corners are rounded by about one mask pixel).
export function smoothClosed(points,radius=2){
 const pts=points.slice();if(pts.length>1&&pts[0][0]===pts.at(-1)[0]&&pts[0][1]===pts.at(-1)[1])pts.pop();
 const n=pts.length;if(n<radius*2+3)return pts;
 return pts.map((_,i)=>{let x=0,y=0;for(let k=-radius;k<=radius;k++){const q=pts[(i+k+n)%n];x+=q[0];y+=q[1]}const c=radius*2+1;return[x/c,y/c]});
}
// Repeated or nearly repeated vertices make polygon triangulation fail downstream.
export function dedupe(points,eps=1e-7){const out=[];for(const p of points)if(!out.length||Math.hypot(p[0]-out.at(-1)[0],p[1]-out.at(-1)[1])>eps)out.push(p);while(out.length>1&&Math.hypot(out[0][0]-out.at(-1)[0],out[0][1]-out.at(-1)[1])<=eps)out.pop();return out}
export function loopArea(points){let s=0;for(let i=0,j=points.length-1;i<points.length;j=i++)s+=(points[j][0]+points[i][0])*(points[j][1]-points[i][1]);return Math.abs(s)/2}

// ---- rasterisation ----
function meshPositions(mesh){
 // Skinned models must use their posed vertices; the geometry itself holds the rest pose, which is somewhere else.
 let geometry=mesh.geometry;
 if(mesh.userData?.bakeSkin)geometry=mesh.userData.bakeSkin();                       // depth snapshot copy
 else if(mesh.isSkinnedMesh&&mesh.skeleton?.bones){mesh.skeleton.update();geometry=captureSkin(mesh).bake()}   // live scene mesh
 return{position:geometry.attributes.position,index:geometry.index};
}
const poseKey=mesh=>{const b=mesh.skeleton?.boneMatrices;if(!b)return'';let sum=0;for(let i=0;i<b.length;i++)sum+=b[i]*(1+(i%7));return sum.toFixed(6)};
export function clipNear(poly){
 // near plane in clip space: z + w > 0 (and w > tiny)
 const out=[],plane=p=>p[2]+p[3],n=poly.length;
 for(let i=0;i<n;i++){const a=poly[i],b=poly[(i+1)%n],fa=plane(a),fb=plane(b);
  if(fa>=0)out.push(a);
  if((fa<0)!==(fb<0)){const t=fa/(fa-fb);out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t,a[3]+(b[3]-a[3])*t])}}
 return out.filter(p=>p[3]>1e-9);
}
// win=[u0,v0,u1,v1]: only this part of the camera frame is rasterised (normalised image coordinates); the mask then spans the window, not the frame.
export function projectMask(meshes,camera,{maxEdge=MAX_EDGE,win=[0,0,1,1],limit=null}={}){
 const [u0,v0,u1,v1]=win,ww=u1-u0,wh=v1-v0,aspect=(camera.aspect||1)*ww/wh,w=aspect>=1?maxEdge:Math.max(8,Math.round(maxEdge*aspect)),h=aspect>=1?Math.max(8,Math.round(maxEdge/aspect)):maxEdge;
 const mask=new Uint8Array(w*h),depth=new Float32Array(w*h).fill(Infinity);
 // r37: distance limit. A pixel of the model is kept only while its surface is within `limit.max` (metres) of the camera, measured the way the
 // Depth panel measures it: 'z' = Z depth, 'range' = straight line from the camera centre. The cut therefore lands exactly where the real surface
 // crosses the limit, and the traced outline ends in the true cross-section of the model there (a round rail gets a round end, a post a square one).
 let reject=null;
 if(limit&&limit.max>0){
  const P=camera.projectionMatrix.elements,max=limit.max;
  if(limit.metric==='range'){const ww0=win[2]-win[0],wh0=win[3]-win[1];
   reject=(x,y,z)=>{if(z<=max)return false;const u=win[0]+(x+.5)/w*ww0,v=win[1]+(y+.5)/h*wh0,px=((u*2-1)+P[8])/P[0],py=((1-v*2)+P[9])/P[5];return z*Math.sqrt(1+px*px+py*py)>max}}
  else reject=(x,y,z)=>z>max;
 }
 const view=new T.Matrix4().copy(camera.matrixWorld).invert(),vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,view),m=new T.Matrix4(),e=new Float64Array(16);
 let triangles=0;
 for(const mesh of meshes){
  const {position,index}=meshPositions(mesh);if(!position)continue;
  m.multiplyMatrices(vp,mesh.matrixWorld);m.toArray(e);
  const n=position.count,clip=new Float64Array(n*4);
  for(let i=0;i<n;i++){const x=position.getX(i),y=position.getY(i),z=position.getZ(i);clip[i*4]=e[0]*x+e[4]*y+e[8]*z+e[12];clip[i*4+1]=e[1]*x+e[5]*y+e[9]*z+e[13];clip[i*4+2]=e[2]*x+e[6]*y+e[10]*z+e[14];clip[i*4+3]=e[3]*x+e[7]*y+e[11]*z+e[15]}
  const count=index?index.count:n,thinList=[],wideTris=[];
  // r39: allocation-free for the common case (every vertex in front of the camera). The old loop built five small arrays per triangle, which was most of the
  // cost on a big mesh. The result is identical: the same triangles are rejected and the same ones are filled.
  // r68: a thin triangle (narrower than 1.5 mask pixels on screen) is put aside and filled after the loop, once it is known whether it touches a wide
  // triangle of the same mesh (see the end of this loop). Wide triangles are filled at once, as before.
  for(let t=0;t+2<count;t+=3){
   const ia=index?index.getX(t):t,ib=index?index.getX(t+1):t+1,ic=index?index.getX(t+2):t+2,a=ia*4,b=ib*4,c=ic*4;
   const ax=clip[a],ay=clip[a+1],az=clip[a+2],aw=clip[a+3],bx=clip[b],by=clip[b+1],bz=clip[b+2],bw=clip[b+3],cx=clip[c],cy=clip[c+1],cz=clip[c+2],cw=clip[c+3];
   // cheap reject: every vertex outside the same side of the frustum
   if((ax>aw&&bx>bw&&cx>cw)||(ax<-aw&&bx<-bw&&cx<-cw)||(ay>aw&&by>bw&&cy>cw)||(ay<-aw&&by<-bw&&cy<-cw)||(az+aw<0&&aw<=0&&bz+bw<0&&bw<=0&&cz+cw<0&&cw<=0))continue;
   if(az+aw>=0&&aw>1e-9&&bz+bw>=0&&bw>1e-9&&cz+cw>=0&&cw>1e-9){
    triangles++;
    const sa=[((ax/aw+1)/2-u0)/ww*w,((1-ay/aw)/2-v0)/wh*h,1/aw],sb=[((bx/bw+1)/2-u0)/ww*w,((1-by/bw)/2-v0)/wh*h,1/bw],sc=[((cx/cw+1)/2-u0)/ww*w,((1-cy/cw)/2-v0)/wh*h,1/cw];
    if(sliver(sa,sb,sc)){thinList.push({s:[sa,sb,sc],v:[ia,ib,ic]});continue}
    wideTris.push(ia,ib,ic);fillTriangle(mask,depth,w,h,sa,sb,sc,reject);
    continue;
   }
   const poly=clipNear([[ax,ay,az,aw],[bx,by,bz,bw],[cx,cy,cz,cw]]);if(poly.length<3)continue;triangles++;   // a triangle crossing the near plane: clipped the long way
   const sp=poly.map(p=>[((p[0]/p[3]+1)/2-u0)/ww*w,((1-p[1]/p[3])/2-v0)/wh*h,1/p[3]]);
   if(sp.length===3&&sliver(sp[0],sp[1],sp[2])){thinList.push({s:sp,v:[ia,ib,ic]});continue}
   wideTris.push(ia,ib,ic);for(let k=1;k+1<sp.length;k++)fillTriangle(mask,depth,w,h,sp[0],sp[k],sp[k+1],reject);
  }
  // r68: a thin triangle marks its edge pixels only when it touches no wide triangle of the same mesh: the far slivers of a road line (they only touch each
  // other) stay one continuous shape, while the edge-on side of a box (it shares its edges with the box's wide faces) is filled exactly as before.
  // Edges are matched by vertex position, so split face vertices still match. Nothing of this runs for a mesh without thin triangles.
  if(thinList.length){
   const vkey=k=>position.getX(k).toFixed(5)+','+position.getY(k).toFixed(5)+','+position.getZ(k).toFixed(5),ekey=(p,q)=>p<q?p+'|'+q:q+'|'+p,wideEdges=new Set();
   for(let i=0;i+2<wideTris.length;i+=3){const ka=vkey(wideTris[i]),kb=vkey(wideTris[i+1]),kc=vkey(wideTris[i+2]);wideEdges.add(ekey(ka,kb));wideEdges.add(ekey(kb,kc));wideEdges.add(ekey(kc,ka))}
   for(const{s,v}of thinList){const ka=vkey(v[0]),kb=vkey(v[1]),kc=vkey(v[2]),lone=!wideEdges.has(ekey(ka,kb))&&!wideEdges.has(ekey(kb,kc))&&!wideEdges.has(ekey(kc,ka));
    fillTriangle(mask,depth,w,h,s[0],s[1],s[2],reject,lone)}
  }
 }
 return{w,h,mask,depth,triangles,win};
}
// narrower than 1.5 mask pixels: twice the area over the longest edge
const sliver=(a,b,c)=>{const den=Math.abs((b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1])),l=Math.max(Math.hypot(b[0]-a[0],b[1]-a[1]),Math.hypot(c[0]-b[0],c[1]-b[1]),Math.hypot(a[0]-c[0],a[1]-c[1]));return l>0&&den/l<1.5};
export function fillTriangle(mask,depth,w,h,a,b,c,reject=null,markEdges=false){
 const minX=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0]))),maxX=Math.min(w-1,Math.ceil(Math.max(a[0],b[0],c[0]))),minY=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1]))),maxY=Math.min(h-1,Math.ceil(Math.max(a[1],b[1],c[1])));
 if(minX>maxX||minY>maxY)return;
 const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);let hit=false;
 // Scanline fill: per row only the pixels between the triangle's two edges are visited (same pixel-centre rule as before). A long thin diagonal triangle
 // (a rail) used to cost its whole bounding box; now it costs only the pixels it covers, which is what makes the higher mask resolution affordable.
 if(Math.abs(den)>1e-12){
  const ax=a[0],ay=a[1],az=a[2],bx=b[0],by=b[1],bz=b[2],cx=c[0],cy=c[1],cz=c[2],d1=b[1]-c[1],d2=c[0]-b[0],d3=c[1]-a[1],d4=a[0]-c[0];
  for(let y=minY;y<=maxY;y++){
   const py=y+.5;let xl=Infinity,xr=-Infinity;
   // the three edges a-b, b-c, c-a, unrolled (no per-row arrays)
   if(ay!==by&&py>=(ay<by?ay:by)&&py<=(ay<by?by:ay)){const x=ax+(py-ay)/(by-ay)*(bx-ax);if(x<xl)xl=x;if(x>xr)xr=x}
   if(by!==cy&&py>=(by<cy?by:cy)&&py<=(by<cy?cy:by)){const x=bx+(py-by)/(cy-by)*(cx-bx);if(x<xl)xl=x;if(x>xr)xr=x}
   if(cy!==ay&&py>=(cy<ay?cy:ay)&&py<=(cy<ay?ay:cy)){const x=cx+(py-cy)/(ay-cy)*(ax-cx);if(x<xl)xl=x;if(x>xr)xr=x}
   if(xl>xr)continue;
   const x0=Math.max(minX,Math.ceil(xl-.5-1e-9)),x1=Math.min(maxX,Math.floor(xr-.5+1e-9));
   for(let x=x0;x<=x1;x++){
    const px=x+.5,l1=(d1*(px-cx)+d2*(py-cy))/den,l2=(d3*(px-cx)+d4*(py-cy))/den,l3=1-l1-l2;
    hit=true;const i=y*w+x,iw=l1*az+l2*bz+l3*cz,z=iw>0?1/iw:Infinity;if(reject&&reject(x,y,z))continue;mask[i]=1;if(z<depth[i])depth[i]=z;
   }
  }
 }
 // thin or tiny triangles can miss every pixel centre; keep them visible
 if(!hit&&maxX-minX<=2&&maxY-minY<=2){const x=Math.min(w-1,Math.max(0,Math.floor((a[0]+b[0]+c[0])/3))),y=Math.min(h-1,Math.max(0,Math.floor((a[1]+b[1]+c[1])/3))),i=y*w+x,iw=(a[2]+b[2]+c[2])/3;if(!(reject&&reject(x,y,iw>0?1/iw:Infinity))){mask[i]=1;if(iw>0&&1/iw<depth[i])depth[i]=1/iw}}
 // r68: a long sliver thinner than 1.5 mask pixels (a 2 cm road line seen along the ground from a few metres) can miss every pixel centre although it is
 // several pixels long, so the mask (and the outline traced from it) broke into pieces with holes. Such a sliver (one that covered no pixel centre and
 // touches no wide triangle of its mesh, see projectMask) also marks the pixels its edges pass through; the distance limit (reject) still applies.
 if(markEdges&&!hit&&sliver(a,b,c))for(const[p,q]of[[a,b],[b,c],[c,a]]){const steps=Math.ceil(Math.max(Math.abs(q[0]-p[0]),Math.abs(q[1]-p[1]))*2)+1;
  for(let k=0;k<=steps;k++){const t=k/steps,x=Math.floor(p[0]+(q[0]-p[0])*t),y=Math.floor(p[1]+(q[1]-p[1])*t);if(x<0||y<0||x>=w||y>=h)continue;const i=y*w+x,iw=p[2]+(q[2]-p[2])*t,z=iw>0?1/iw:Infinity;if(reject&&reject(x,y,z))continue;mask[i]=1;if(z<depth[i])depth[i]=z}}
}

// ---- occlusion: drop pixels where another object is clearly in front ----
// r68: a thin object far away is narrower than a mask pixel, so the ray through a pixel's centre often passes beside it and lands on the ground just in
// front of it; one pixel spans many cm of depth there, so that ground counted as "clearly in front" and the pixel was dropped (holes). With `meshes`
// given, a pixel is occluded only when the same ray reaches a selected mesh and the other hit is nearer along that ray than the selected surface.
// (Skinned meshes keep the old test: the plain ray test would use their bind pose.)
export function removeOccluded(info,query,camera,selectedIds,{maxRays=MAX_RAYS,blockPx=BLOCK,finePx=3,meshes=null}={}){
 if(!query||typeof query.point!=='function')return{rays:0,removed:0};
 const {w,h,mask,depth}=info,[u0,v0,u1,v1]=info.win||[0,0,1,1],ids=new Set(selectedIds),own=meshes?.length&&!meshes.some(m=>m.isSkinnedMesh)?meshes:null,rc=own?new T.Raycaster():null,ndc=new T.Vector2();let rays=0,removed=0;
 // r39: a probe is remembered: neighbouring blocks share their corner pixels, so the same ray used to be cast up to four times (same answer each time)
 // The own-ray test (r68) only confirms a pixel the cheap depth test already marks as hidden, so a scene with nothing in front pays nothing for it.
 // Both depths are Z along the same ray, so comparing them is the same as comparing ranges.
 const memo=new Map(),probe=typeof query.occluder==='function'?(c,u,v)=>query.occluder(c,u,v):(c,u,v)=>query.point(c,u,v),inv=rc?camera.matrixWorld.clone().invert().elements:null;
 const test=(i,u,v,hit)=>{if(!hit||ids.has(hit.mesh_id))return false;
  const d=depth[i];if(!(Number.isFinite(d)&&hit.z_depth_m<d-Math.max(.008,d*.007)))return false;if(!rc)return true;
  rc.near=camera.near;rc.far=camera.far;rc.setFromCamera(ndc.set(u*2-1,1-v*2),camera);const mine=rc.intersectObjects(own,false)[0];if(!mine)return false;
  const p=mine.point,z=-(inv[2]*p.x+inv[6]*p.y+inv[10]*p.z+inv[14]);return hit.z_depth_m<z-Math.max(.008,z*.007)};
 const occluded=(x,y)=>{const i=y*w+x;if(!mask[i])return false;const known=memo.get(i);if(known!==undefined)return known;if(rays>=maxRays)return false;rays++;const u=u0+(x+.5)/w*(u1-u0),v=v0+(y+.5)/h*(v1-v0),r=test(i,u,v,probe(camera,u,v));memo.set(i,r);return r};
 const clear=(bx,by,x1,y1)=>{for(let y=by;y<y1;y++)for(let x=bx;x<x1;x++)if(mask[y*w+x]){mask[y*w+x]=0;removed++}};
 // A block whose probes all agree is kept or dropped whole. A block that straddles an occluder's edge is split in four and each quarter
 // is tested again, down to FINE pixels, where every pixel is tested: the cut follows the occluder's edge to the pixel and costs only
 // a few rays per edge pixel (a whole-block per-pixel test would cost hundreds).
 const FINE=finePx,block=(bx,by,x1,y1)=>{
  let any=false;for(let y=by;y<y1&&!any;y++)for(let x=bx;x<x1;x++)if(mask[y*w+x]){any=true;break}
  if(!any)return;
  if(x1-bx<=FINE&&y1-by<=FINE){for(let y=by;y<y1;y++)for(let x=bx;x<x1;x++)if(mask[y*w+x]&&occluded(x,y)){mask[y*w+x]=0;removed++}return}
  const probes=[[bx,by],[x1-1,by],[bx,y1-1],[x1-1,y1-1],[(bx+x1-1)>>1,(by+y1-1)>>1]].filter(([x,y])=>mask[y*w+x]);
  const states=probes.map(([x,y])=>occluded(x,y));
  if(probes.length&&states.every(Boolean)&&x1-bx<=blockPx){clear(bx,by,x1,y1);return}
  if(probes.length&&states.every(v=>!v)&&x1-bx<=blockPx)return;
  const mx=(bx+x1)>>1,my=(by+y1)>>1;
  if(mx>bx&&mx<x1){if(my>by&&my<y1){block(bx,by,mx,my);block(mx,by,x1,my);block(bx,my,mx,y1);block(mx,my,x1,y1)}else{block(bx,by,mx,y1);block(mx,by,x1,y1)}}
  else if(my>by&&my<y1){block(bx,by,x1,my);block(bx,my,x1,y1)}
 };
 for(let by=0;by<h;by+=blockPx)for(let bx=0;bx<w;bx+=blockPx)block(bx,by,Math.min(w,bx+blockPx),Math.min(h,by+blockPx));
 return{rays,removed};
}

// ---- contour ----
// path: closed boundary in normalised mask coordinates. Returns the cleaned loop (normalised) or null.
function fitLoop(path,w,h,refArea=0){
 try{const fine=Math.max(w,h)>900,pix=path.slice(0,-1).map(p=>[p[0]*w,p[1]*h]),raw=fine?smoothClosed(pix,3):pix;if(raw.length<8)return null;   // fine mask: a short moving average turns the pixel staircase into the true edge before the line fit
  
  const tol=fine?Math.max(.6,.0002*Math.max(w,h)):Math.max(1,.002*Math.max(w,h)),keep=rdpClosedIndices(raw,tol);   // ~1 mask pixel: a pixel staircase becomes one straight lineif(keep.length<3)return null;
  let poly=refitCorners(raw,keep,{maxShift:Math.max(1.5,2*tol),minAngleDeg:10});
  poly=cleanPolygon(poly,{minEdge:Math.max(.8,.6*tol),collinearTol:Math.max(.4,.7*tol),collinearDeg:4});if(poly.length<3)return null;
  poly=smoothArcs(poly,{maxEdge:(fine?.03:.026)*Math.max(w,h),passes:fine?3:2,minTurnDeg:fine?8:14});
  // line fitting and corner cutting shave a fraction of a pixel off the shape; grow it back so the outline keeps the traced area (centred on the edge)
  if(refArea>0&&!fine){const n=poly.length;let A=0,Pm=0;for(let i=0;i<n;i++){const a=poly[i],b=poly[(i+1)%n];A+=a[0]*b[1]-b[0]*a[1];Pm+=Math.hypot(b[0]-a[0],b[1]-a[1])}
   const sign=A>=0?1:-1,d=Math.max(-1,Math.min(1,(refArea*w*h-Math.abs(A)/2)/(Pm||1)));
   if(Math.abs(d)>.02)poly=poly.map((q,i)=>{const a=poly[(i+n-1)%n],c=poly[(i+1)%n];let e1x=q[0]-a[0],e1y=q[1]-a[1],e2x=c[0]-q[0],e2y=c[1]-q[1];const l1=Math.hypot(e1x,e1y)||1,l2=Math.hypot(e2x,e2y)||1;
    // outward normals of the two edges (for a loop with signed area sign) averaged; the miter is capped so sharp corners do not spike
    const n1=[e1y/l1*sign,-e1x/l1*sign],n2=[e2y/l2*sign,-e2x/l2*sign];let mx=n1[0]+n2[0],my=n1[1]+n2[1];const ml=Math.hypot(mx,my);if(ml<1e-6)return q;mx/=ml;my/=ml;const k=Math.min(2,1/Math.max(.5,mx*n1[0]+my*n1[1]));return[q[0]+mx*d*k,q[1]+my*d*k]})}
  return poly.map(p=>[p[0]/w,p[1]/h]);
 }catch{return null}
}

export function maskLoops({w,h,mask},{tolerancePx=Math.max(w,h)>900?.35:.45,minAreaPx=3}={}){
 const ids=new Uint32Array(w*h);for(let i=0;i<ids.length;i++)ids[i]=mask[i]?1:0;
 const segments=boundarySegments(ids,w,h,[0,0,1,1]).get(1);if(!segments)return[];
 const closed=boundaryPaths(segments).filter(p=>p.length>3&&Math.hypot(p[0][0]-p.at(-1)[0],p[0][1]-p.at(-1)[1])<1e-9);
 const tol=tolerancePx/Math.max(w,h),loops=[];
 for(const path of closed){let points=dedupe(simplifyClosed(smoothClosed(path,Math.max(w,h)>900?1:2),tol));if(points.length<3)continue;let area=loopArea(points);if(area*w*h<minAreaPx)continue;
  // Straight edges re-fitted to the traced pixels (exactly straight, sub-pixel corners) and rounded parts rounded: the same clean outline the
  // precise-part tool draws. Falls back to the plain simplified loop if the fit collapses or drifts from the traced area.
  const fit=fitLoop(path,w,h,area);if(fit){const a2=loopArea(fit);if(a2>0&&Math.abs(a2-area)<=.12*area){points=fit;area=a2}}
  loops.push({points,area})}
 loops.sort((a,b)=>b.area-a.area);
 for(const loop of loops){const test=loop.points[0],probe=[(test[0]+loop.points[1][0])/2,(test[1]+loop.points[1][1])/2];loop.hole=loops.some(o=>o!==loop&&o.area>loop.area&&insidePolygon(probe[0],probe[1],o.points))}
 return loops;
}

// Outer boundaries plus holes of the selected meshes as seen from `camera`.
// The object's box in the camera image (normalised), padded; null when it cannot be bounded cheaply (skinned model, or a corner behind the camera).
function windowFor(meshes,camera){
 const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,new T.Matrix4().copy(camera.matrixWorld).invert()),m=new T.Matrix4(),v=new T.Vector4();let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
 for(const mesh of meshes){
  if(mesh.isSkinnedMesh||mesh.userData?.bakeSkin||!mesh.geometry)return null;
  if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();const b=mesh.geometry.boundingBox;if(!b)return null;m.multiplyMatrices(vp,mesh.matrixWorld);
  for(const x of[b.min.x,b.max.x])for(const y of[b.min.y,b.max.y])for(const z of[b.min.z,b.max.z]){v.set(x,y,z,1).applyMatrix4(m);if(!(v.w>1e-3)||v.z+v.w<0)return null;const u=(v.x/v.w+1)/2,t=(1-v.y/v.w)/2;x0=Math.min(x0,u);x1=Math.max(x1,u);y0=Math.min(y0,t);y1=Math.max(y1,t)}
 }
 if(!(x1>x0&&y1>y0)||![x0,y0,x1,y1].every(Number.isFinite))return null;
 const pad=.02+Math.max(x1-x0,y1-y0)*.03;x0=Math.max(0,x0-pad);y0=Math.max(0,y0-pad);x1=Math.min(1,x1+pad);y1=Math.min(1,y1+pad);
 if(x1-x0<.01||y1-y0<.01)return null;return[x0,y0,x1,y1];
}
// r38: speed. Tracing the whole outline at up to 3200 px costs ~100-300 ms, and the live view / live measurement asked for it again and again
// (the measurement made a new frozen scene every time, so even a parked robot recomputed it 5 times a second: ~5 fps).
// 1) The cache key no longer holds the frozen scene's serial number but a fingerprint of everything in it, so an unchanged scene is a cache hit.
// 2) Live drawing and live measuring (wrapped in interactiveSilhouette) use a lighter trace while the camera or the model is moving,
//    and the full-detail trace once it has been still for a moment. Recorded images, snaps and exports always get the full-detail trace.
// r39 (frame rate while driving and recording): the cost of a trace is dominated by the occlusion probes (up to 40000 ray casts for a frame-filling model),
// and both the live view and every recorded image paid it in full, again and again, while the robot was moving.
// - FAST_EDGE 1100 -> 640 and at most LIGHT_RAYS probes for the live view while things move.
// - The live view reuses its last light trace for a short time (LIGHT_REUSE_MS, longer when the trace was slow, at most 1/8 of the time spent tracing).
// - A recorded image gets its own tier while the camera or the model is moving (recordingSilhouette): REC_EDGE px, at most REC_RAYS probes. It is never stale:
//   every image gets its own trace and the numbers match that image. A parked robot still gets the full-detail trace, and so do snaps and exports.
const FAST_EDGE=960,SETTLE_MS=300,LIGHT_REUSE_MS=110,LIGHT_RAYS=2500,REC_EDGE=960,REC_RAYS=2500,LIVE_EDGE=1600,LIVE_RAYS=9000,GPU_EDGE=2400,FRAME_BUDGET_MS=14,OCC_REUSE_MS=160,BUDGET_WINDOW_MS=50;
let budgetStart=-Infinity,budgetSpent=0;const lastByRegion=new Map(),moveState=new Map();   // moveState: when each REGION last changed (one shared value made every region look "moving" whenever two were drawn in the same frame)
let interactiveDepth=0,recordingDepth=0,lastLight=new Map(),lightCost=0;
export function interactiveSilhouette(fn){interactiveDepth++;try{return fn()}finally{interactiveDepth--}}
export function recordingSilhouette(fn){recordingDepth++;try{return fn()}finally{recordingDepth--}}
const clock=()=>typeof performance!=='undefined'?performance.now():Date.now();
function sceneSignature(query){
 const list=query?.meshes;if(!Array.isArray(list))return query?'scene':'none';
 let a=list.length,b=0;
 for(const m of list){const e=m.matrixWorld.elements;for(let i=0;i<16;i++)a+=e[i]*(1+i*.37);const pose=m.userData?.skinPose;if(pose)for(let i=0;i<pose.length;i+=5)b+=pose[i]*(1+i%11);b+=m.userData?.original?.geometry?.attributes?.position?.version??0;}
 return a.toFixed(7)+':'+b.toFixed(7);
}
// Live drawing passes the real scene, which cannot be asked "what is in front of this pixel?". The UI registers a LAZY source for the duration of one draw:
// signature() is a cheap fingerprint of the whole scene (so the cache notices a moving occluder) and get() builds a frozen snapshot, only when a trace is really needed.
let occluderSource=null;
export function setOutlineOccluder(source){occluderSource=source||null}
// Exact visibility from the GPU id mask (what the camera actually draws, instanced and batched models included).
// idMask: {width,height,bounds,ids,parts,transparent?}. A pixel of the model's silhouette is dropped when the id drawn there belongs to some other opaque part.
export function applyIdMask(info,idMask,targetPartIds,ignoreIds=idMask.transparent){
 const {w,h,mask}=info,[u0,v0,u1,v1]=info.win||[0,0,1,1],bu=idMask.bounds||[0,0,1,1],{width:mw,height:mh,ids}=idMask,su=bu[2]-bu[0],sv=bu[3]-bu[1];let removed=0;
 if(!(su>0&&sv>0))return 0;
 for(let y=0;y<h;y++){const gy=Math.floor((v0+(y+.5)/h*(v1-v0)-bu[1])/sv*mh);if(gy<0||gy>=mh)continue;
  for(let x=0;x<w;x++){const i=y*w+x;if(!mask[i])continue;const gx=Math.floor((u0+(x+.5)/w*(u1-u0)-bu[0])/su*mw);if(gx<0||gx>=mw)continue;
   const id=ids[gy*mw+gx];if(id!==0&&!targetPartIds.has(id)&&!(ignoreIds&&ignoreIds.has(id))){mask[i]=0;removed++}}}
 return removed;
}
export function liveSceneSignature(scene){
 let a=0,n=0,b=0;
 scene.traverse(o=>{if(!o.isMesh||o.visible===false)return;n++;const e=o.matrixWorld.elements;for(let i=0;i<16;i++)a+=e[i]*(1+i*.37);b+=o.geometry?.attributes?.position?.version??0;
  if(o.isSkinnedMesh&&o.skeleton)for(const bone of o.skeleton.bones){const k=bone.matrixWorld.elements;b+=k[12]*3.1+k[13]*5.3+k[14]*7.7+k[0]+k[5]+k[10]}});
 return n+':'+a.toFixed(6)+':'+b.toFixed(6);
}
export function objectSilhouette(meshes,camera,{query=null,ids=[],maxEdge=0,limit=null}={}){
 if(!meshes.length)return{loops:[],triangles:0};
 const move=[...camera.matrixWorld.elements,...camera.projectionMatrix.elements,...meshes.flatMap(m=>[m.userData?.original?.uuid||m.uuid,...m.matrixWorld.elements,m.geometry?.uuid,m.geometry?.attributes?.position?.version??0,m.isSkinnedMesh?(m.skeleton?.update?.(),poseKey(m)):''])].join('|'),
  base=move+'|'+(query?sceneSignature(query):occluderSource?'live':'none')+'|'+(limit?.max>0?limit.max+':'+limit.metric:'nolimit');
 const now=clock(),regionKey=ids.join(',')||meshes.map(m=>m.userData?.original?.uuid||m.uuid).join(','),ms=moveState.get(regionKey)||{key:'',at:-Infinity};if(move!==ms.key){ms.key=move;ms.at=now;moveState.set(regionKey,ms);if(moveState.size>32)moveState.delete(moveState.keys().next().value)}
 // light only for live use, only while things still change, and never when the caller fixed the resolution
 const moving=!maxEdge&&now-ms.at<SETTLE_MS,light=moving&&interactiveDepth>0,rec=moving&&!light&&recordingDepth>0,key=base+(light?'|fast':rec?'|rec':'|full')+(maxEdge?'|e'+maxEdge:'');
 const liveSig=!query&&occluderSource?occluderSource.signature():null;
 // live drawing: when only OTHER objects moved (the occluder fingerprint differs), a trace younger than OCC_REUSE_MS still stands, so a driving robot does not re-trace every region every frame
 const hitCache=cache.get(key);if(hitCache&&(liveSig===null||hitCache.occSig===liveSig||now-hitCache.occAt<OCC_REUSE_MS))return hitCache;
 // Live drawing / measuring: never spend more than FRAME_BUDGET_MS of tracing per BUDGET_WINDOW_MS; regions over budget keep their last outline one more frame.
 const region=regionKey;
 if(interactiveDepth>0&&!maxEdge){if(now-budgetStart>BUDGET_WINDOW_MS){budgetStart=now;budgetSpent=0}const stale=lastByRegion.get(region);if(budgetSpent>=FRAME_BUDGET_MS&&stale)return stale}
 if(light){const full=cache.get(base+'|full');if(full)return full;
  // same models, lens, limit and occluders as the last light trace, only the pose differs a little: reuse it for a moment instead of tracing every frame
  const lightKey=[...camera.projectionMatrix.elements,camera.aspect,limit?.max>0?limit.max+':'+limit.metric:'',query||occluderSource?'occ':'free',ids.join(','),meshes.map(m=>m.uuid).join(',')].join('|');
  const prev=lastLight.get(lightKey);if(prev&&now-prev.t<Math.min(600,Math.max(LIGHT_REUSE_MS,lightCost*8)))return prev.r;
  var lightKeyUsed=lightKey}
 if(!query&&occluderSource)query=occluderSource.get();
 const win=windowFor(meshes,camera)||[0,0,1,1];let edge=maxEdge||(light?FAST_EDGE:rec?REC_EDGE:interactiveDepth>0?LIVE_EDGE:HI_EDGE);
 if(!maxEdge){const asp=(camera.aspect||1)*(win[2]-win[0])/(win[3]-win[1]),px=edge*edge/Math.max(asp,1/asp);if(px>HI_BUDGET)edge=Math.floor(edge*Math.sqrt(HI_BUDGET/px))}
 const info=projectMask(meshes,camera,{maxEdge:edge,win,limit});
 const idSet=new Set(ids.length?ids:meshes.map(m=>m.userData?.original?.uuid||m.uuid));
 let gpuMask=null;if(!light&&occluderSource?.gpu){try{gpuMask=occluderSource.gpu(camera,win,Math.min(edge,GPU_EDGE))}catch{gpuMask=null}}
 const occlusion=gpuMask?{rays:0,removed:applyIdMask(info,gpuMask,new Set([...gpuMask.parts].filter(([,p])=>idSet.has(p.mesh_id)).map(([id])=>id))),gpu:true}:query?removeOccluded(info,query,camera,ids,{...(light?{maxRays:LIGHT_RAYS,blockPx:32,finePx:6}:rec?{maxRays:REC_RAYS}:interactiveDepth>0&&!maxEdge?{maxRays:LIVE_RAYS}:{}),meshes}):{rays:0,removed:0};
 const [u0,v0,u1,v1]=win,fit=(u1-u0)*(v1-v0),loops=maskLoops(info).map(l=>win[0]===0&&win[1]===0&&u1===1&&v1===1?l:{...l,points:l.points.map(([x,y])=>[u0+x*(u1-u0),v0+y*(v1-v0)]),area:l.area*fit}),result={loops,triangles:info.triangles,mask_px:[info.w,info.h],window:win,occlusion};
 if(liveSig!==null){result.occSig=liveSig;result.occAt=clock()}
 cache.set(key,result);if(cache.size>12)cache.delete(cache.keys().next().value);
 if(interactiveDepth>0&&!maxEdge){budgetSpent+=clock()-now;lastByRegion.set(region,result);if(lastByRegion.size>16)lastByRegion.delete(lastByRegion.keys().next().value)}
 if(light){lightCost=clock()-now;lastLight.set(lightKeyUsed,{t:clock(),r:result});if(lastLight.size>16)lastLight.delete(lastLight.keys().next().value)}
 return result;
}