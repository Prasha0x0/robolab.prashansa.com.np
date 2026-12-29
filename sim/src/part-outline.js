import * as T from 'three';
import {boundarySegments,boundaryPaths} from './depth-boundaries.js';
import {fillTriangle,clipNear} from './depth-object-silhouette.js';
import {rdpClosedIndices,refitCorners,cleanPolygon,autoAdjust,polygonToAnchors,polygonArea,roundness,smoothArcs,roundCutCorners} from './outline-adjust.js';
import {fitStroke,anchorsToPolygon} from './depth-shape-editor.js';

// Precise outline of ONE visible part.
//
// The old Object / Part tool outlined the whole mesh that was clicked. Scenes merge many boxes into one mesh (every post of a
// railing is one mesh, every yellow rail another), so one click selected all the posts, and the outline also covered whatever
// part of the post was hidden behind a rail. This module instead:
//
//   1. finds the connected piece of the mesh that was clicked (one post, one bump) by welding vertices by position,
//   2. rasterises only that piece through the camera at the camera image's own resolution,
//   3. keeps only the pixels the camera really sees: the depth of the piece must equal the nearest surface drawn by the
//      GPU depth/ID pass, and the ID there must be this mesh (so occluders and alpha cut-outs are removed exactly),
//   4. keeps the one visible piece under the click (4-connected),
//   5. traces its contour on the pixel lattice, simplifies it with a corner-preserving Douglas-Peucker, re-fits each straight
//      edge to the raw pixels (sub-pixel corners) and, for polygons, snaps near-horizontal / vertical edges and detects
//      rectangles (outline-adjust.js). Round shapes become a few smooth editable points instead.

const weldCache=new WeakMap();

// ---- connected pieces of a mesh ----
// Faces that share a vertex position belong to the same piece. A BoxGeometry has separate vertices for every side, so
// welding by position is what joins its six sides into one piece.
export function meshComponents(geometry,{maxVertices=600000}={}){
 const pos=geometry?.attributes?.position,index=geometry?.index;
 if(!pos)return{count:0,face:new Uint32Array(0),sizes:[],welded:false};
 const stamp=[pos.version??0,pos.count,index?index.count:-1,index?.version??0].join('|'),cached=weldCache.get(geometry);
 if(cached?.stamp===stamp)return cached.value;
 const triangles=Math.floor((index?index.count:pos.count)/3),face=new Uint32Array(triangles);let value;
 if(pos.count>maxVertices){value={count:1,face,sizes:[triangles],welded:false}}
 else{
  if(!geometry.boundingSphere)geometry.computeBoundingSphere();
  const step=Math.max(1e-9,(geometry.boundingSphere?.radius||1)*1e-5),parent=new Int32Array(pos.count),first=new Map();
  for(let i=0;i<pos.count;i++)parent[i]=i;
  const find=a=>{while(parent[a]!==a){parent[a]=parent[parent[a]];a=parent[a]}return a},union=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a};
  for(let i=0;i<pos.count;i++){
   const key=Math.round(pos.getX(i)/step)+','+Math.round(pos.getY(i)/step)+','+Math.round(pos.getZ(i)/step),j=first.get(key);
   if(j===undefined)first.set(key,i);else union(j,i);
  }
  for(let t=0;t<triangles;t++){const a=index?index.getX(t*3):t*3,b=index?index.getX(t*3+1):t*3+1,c=index?index.getX(t*3+2):t*3+2;union(a,b);union(b,c)}
  const label=new Map(),sizes=[];let count=0;
  for(let t=0;t<triangles;t++){const root=find(index?index.getX(t*3):t*3);let id=label.get(root);if(id===undefined){id=count++;label.set(root,id);sizes.push(0)}face[t]=id;sizes[id]++}
  value={count,face,sizes,welded:true};
 }
 weldCache.set(geometry,{stamp,value});return value;
}

// ---- projection helpers ----
function viewData(source,camera){
 const view=new T.Matrix4().copy(camera.matrixWorld).invert(),mv=new T.Matrix4().multiplyMatrices(view,source.matrixWorld),e=mv.elements,p=camera.projectionMatrix.elements;
 const pos=source.position,n=pos.count,vx=new Float64Array(n*3),clip=new Float64Array(n*4);
 for(let i=0;i<n;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),X=e[0]*x+e[4]*y+e[8]*z+e[12],Y=e[1]*x+e[5]*y+e[9]*z+e[13],Z=e[2]*x+e[6]*y+e[10]*z+e[14];
  vx[i*3]=X;vx[i*3+1]=Y;vx[i*3+2]=Z;
  clip[i*4]=p[0]*X+p[4]*Y+p[8]*Z+p[12];clip[i*4+1]=p[1]*X+p[5]*Y+p[9]*Z+p[13];clip[i*4+2]=p[2]*X+p[6]*Y+p[10]*Z+p[14];clip[i*4+3]=p[3]*X+p[7]*Y+p[11]*Z+p[15];
 }
 return{vx,clip,flip:source.matrixWorld.determinant()<0};
}
const vertexIds=(index,t)=>index?[index.getX(t*3),index.getX(t*3+1),index.getX(t*3+2)]:[t*3,t*3+1,t*3+2];

// Size of the raster that covers `bounds` (normalised image rectangle) at the camera image's resolution.
export function gridFor(bounds,[W,H],maxEdge=1280,supersample=1){
 const pw=Math.max(1,(bounds[2]-bounds[0])*W),ph=Math.max(1,(bounds[3]-bounds[1])*H),scale=maxEdge>0?Math.min(Math.max(1,supersample),maxEdge/Math.max(pw,ph)):1;
 return{w:Math.max(1,Math.ceil(pw*scale)),h:Math.max(1,Math.ceil(ph*scale)),scale};
}

// Depth + coverage of the chosen faces. `include(t)` selects triangles. Honour the material side like the GPU does.
export function rasterizeFaces(source,camera,{w,h,bounds=[0,0,1,1]},{include=null}={}){
 const mask=new Uint8Array(w*h),depth=new Float32Array(w*h).fill(Infinity),{vx,clip,flip}=viewData(source,camera),index=source.index,side=source.side??T.DoubleSide;
 const triangles=Math.floor((index?index.count:source.position.count)/3),sx=w/(bounds[2]-bounds[0]),sy=h/(bounds[3]-bounds[1]);let drawn=0;
 for(let t=0;t<triangles;t++){
  if(include&&!include(t))continue;
  const[a,b,c]=vertexIds(index,t),ax=vx[a*3],ay=vx[a*3+1],az=vx[a*3+2],ux=vx[b*3]-ax,uy=vx[b*3+1]-ay,uz=vx[b*3+2]-az,wx=vx[c*3]-ax,wy=vx[c*3+1]-ay,wz=vx[c*3+2]-az;
  let front=((uy*wz-uz*wy)*ax+(uz*wx-ux*wz)*ay+(ux*wy-uy*wx)*az)<0;if(flip)front=!front;
  if(side===T.FrontSide&&!front||side===T.BackSide&&front)continue;
  const v=[a,b,c].map(k=>[clip[k*4],clip[k*4+1],clip[k*4+2],clip[k*4+3]]);
  if(v.every(p=>p[0]>p[3])||v.every(p=>p[0]<-p[3])||v.every(p=>p[1]>p[3])||v.every(p=>p[1]<-p[3])||v.every(p=>p[2]+p[3]<0&&p[3]<=0))continue;
  const poly=v.every(p=>p[2]+p[3]>=0&&p[3]>1e-9)?v:clipNear(v);if(poly.length<3)continue;drawn++;
  const s=poly.map(p=>[((p[0]/p[3]+1)/2-bounds[0])*sx,((1-p[1]/p[3])/2-bounds[1])*sy,1/p[3]]);
  for(let k=1;k+1<s.length;k++)fillTriangle(mask,depth,w,h,s[0],s[k],s[k+1]);
 }
 return{mask,depth,triangles:drawn};
}

// Normalised image rectangle (padded) that contains the chosen faces. [0,0,1,1] when any vertex is behind the camera.
export function facesBounds(source,camera,include,[W,H],padPx=3){
 const {clip}=viewData(source,camera),index=source.index,triangles=Math.floor((index?index.count:source.position.count)/3);
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity,any=false;
 for(let t=0;t<triangles;t++){
  if(include&&!include(t))continue;
  for(const k of vertexIds(index,t)){const w=clip[k*4+3];if(!(w>1e-6))return[0,0,1,1];const u=(clip[k*4]/w+1)/2,v=(1-clip[k*4+1]/w)/2;x0=Math.min(x0,u);y0=Math.min(y0,v);x1=Math.max(x1,u);y1=Math.max(y1,v);any=true}
 }
 if(!any)return null;
 const px=padPx/W,py=padPx/H;x0=Math.max(0,x0-px);y0=Math.max(0,y0-py);x1=Math.min(1,x1+px);y1=Math.min(1,y1+py);
 return x1-x0>=1/W&&y1-y0>=1/H?[x0,y0,x1,y1]:null;
}

// Reference "nearest surface" provider for Node tests: rasterises every mesh with a z-buffer. In the app the same shape
// comes from the GPU depth/ID pass (DepthBoundaryRenderer) so it costs almost nothing.
export function cpuNearest(sources,camera,imageSize,{maxEdge=1280}={}){
 return(bounds,edge=maxEdge,supersample=1)=>{
  const{w,h}=gridFor(bounds,imageSize,edge,supersample),z=new Float32Array(w*h).fill(NaN),owner=new Int32Array(w*h).fill(-1);
  sources.forEach((source,k)=>{const r=rasterizeFaces(source,camera,{w,h,bounds});for(let i=0;i<w*h;i++)if(r.mask[i]&&(!Number.isFinite(z[i])||r.depth[i]<z[i])){z[i]=r.depth[i];owner[i]=k}});
  return{width:w,height:h,z,meshAt:i=>owner[i]>=0?sources[owner[i]].id:null};
 };
}

// ---- visibility ----
export function visibleMask(own,near,{meshId=null,far=50}={}){
 const{mask,depth}=own,{z,meshAt}=near,out=new Uint8Array(mask.length),quant=far/65534;let hidden=0,visible=0;
 for(let i=0;i<mask.length;i++){
  if(!mask[i])continue;
  const g=z[i];
  if(!Number.isFinite(g)){hidden++;continue}
  const tol=1.5*quant+.0015+.001*depth[i];
  if(Math.abs(depth[i]-g)>tol||meshId!==null&&meshAt&&meshAt(i)!==meshId){hidden++;continue}
  out[i]=1;visible++;
 }
 return{mask:out,visible,hidden};
}

// The 4-connected piece of `mask` under (x, y); a click that lands a pixel or two off the mask snaps to the nearest pixel.
export function pieceAt(mask,w,h,x,y,{radius=3}={}){
 x=Math.max(0,Math.min(w-1,Math.floor(x)));y=Math.max(0,Math.min(h-1,Math.floor(y)));
 let sx=-1,sy=-1;
 if(mask[y*w+x]){sx=x;sy=y}
 else{let best=Infinity;for(let dy=-radius;dy<=radius;dy++)for(let dx=-radius;dx<=radius;dx++){const px=x+dx,py=y+dy;if(px<0||py<0||px>=w||py>=h||!mask[py*w+px])continue;const d=dx*dx+dy*dy;if(d<best){best=d;sx=px;sy=py}}}
 if(sx<0)return null;
 const out=new Uint8Array(w*h),queue=new Int32Array(w*h);let head=0,tail=0,count=0;
 queue[tail++]=sy*w+sx;out[sy*w+sx]=1;
 while(head<tail){
  const i=queue[head++],px=i%w,py=(i-px)/w;count++;
  if(px>0&&mask[i-1]&&!out[i-1]){out[i-1]=1;queue[tail++]=i-1}
  if(px<w-1&&mask[i+1]&&!out[i+1]){out[i+1]=1;queue[tail++]=i+1}
  if(py>0&&mask[i-w]&&!out[i-w]){out[i-w]=1;queue[tail++]=i-w}
  if(py<h-1&&mask[i+w]&&!out[i+w]){out[i+w]=1;queue[tail++]=i+w}
 }
 return{mask:out,count,seed:[sx,sy]};
}

// Morphological opening (erode then dilate with a (2r+1) square): removes slivers narrower than 2r+1 pixels and leaves wider areas
// untouched. Pixels outside the raster count as set while eroding so a part that touches the edge of the crop is not eaten.
export function openMask(mask,w,h,r=1){
 const pass=(src,keep)=>{ // separable min (keep=1) or max (keep=0) filter
  const tmp=new Uint8Array(w*h),out=new Uint8Array(w*h),edge=keep?1:0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=keep?1:0;for(let k=-r;k<=r;k++){const xx=x+k,b=xx<0||xx>=w?edge:src[y*w+xx];if(keep){if(!b){v=0;break}}else if(b){v=1;break}}tmp[y*w+x]=v}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=keep?1:0;for(let k=-r;k<=r;k++){const yy=y+k,b=yy<0||yy>=h?edge:tmp[yy*w+x];if(keep){if(!b){v=0;break}}else if(b){v=1;break}}out[y*w+x]=v}
  return out;
 };
 return pass(pass(mask,1),0);
}

// Morphological closing (dilate then erode): fills hairline cracks and 1-2 px notches, e.g. along the seam between two faces of the
// same part where a pixel or two can fail the depth comparison.
export function closeMask(mask,w,h,r=1){
 const pass=(src,keep)=>{
  const tmp=new Uint8Array(w*h),out=new Uint8Array(w*h),edge=keep?1:0;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=keep?1:0;for(let k=-r;k<=r;k++){const xx=x+k,b=xx<0||xx>=w?edge:src[y*w+xx];if(keep){if(!b){v=0;break}}else if(b){v=1;break}}tmp[y*w+x]=v}
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){let v=keep?1:0;for(let k=-r;k<=r;k++){const yy=y+k,b=yy<0||yy>=h?edge:tmp[yy*w+x];if(keep){if(!b){v=0;break}}else if(b){v=1;break}}out[y*w+x]=v}
  return out;
 };
 return pass(pass(mask,0),1);
}

// Outer boundary of a mask as a closed loop of lattice corners (pixel units). The largest loop wins.
export function outerLoop(mask,w,h){
 const ids=new Uint32Array(w*h);for(let i=0;i<ids.length;i++)ids[i]=mask[i]?1:0;
 const segments=boundarySegments(ids,w,h,[0,0,w,h]).get(1);if(!segments)return null;
 let best=null,bestArea=0;
 for(const path of boundaryPaths(segments)){
  if(path.length<4||Math.hypot(path[0][0]-path.at(-1)[0],path[0][1]-path.at(-1)[1])>1e-9)continue;
  const loop=path.slice(0,-1),area=polygonArea(loop);if(area>bestArea){best=loop;bestArea=area}
 }
 return best;
}

export const POLYGON_MAX_POINTS=40;       // a straight-edged outline is coarsened until it has at most this many corners
export const ROUND_MAX_TURN_DEG=40,ROUND_MIN_POINTS=9;   // smooth everywhere
export const MOSTLY_SMOOTH_MIN_POINTS=28,MOSTLY_SMOOTH_MEAN_DEG=12,MOSTLY_SMOOTH_SHARP_SHARE=.12;   // smooth with a few corners (e.g. two circles joined)   // no corner sharper than this + enough points = a smooth round shape

// Closed pixel-lattice loop -> clean, editable outline. Used for traced parts AND for the result of contour operations, so both go through
// the same tested pipeline: tolerance that grows with the shape, line-fitted sub-pixel corners, spur removal, then either a
// straight-edged polygon (axis snapping, exact rectangles) or, when no corner is sharp, a few smooth Bezier points.
// `toImage` maps a lattice point to image pixels, `scale` is lattice pixels per image pixel.
// precision: 1 = the original tolerances; below 1 = tighter (every tolerance, in image pixels, is multiplied by it) so the outline hugs the surface
export function loopToOutline(raw,{toImage,scale=1,W,H,tolPx=1.2,precision=1}){
 let loX0=Infinity,loY0=Infinity,loX1=-Infinity,loY1=-Infinity;for(const q of raw){loX0=Math.min(loX0,q[0]);loY0=Math.min(loY0,q[1]);loX1=Math.max(loX1,q[0]);loY1=Math.max(loY1,q[1])}
 const diagImg=Math.hypot(loX1-loX0,loY1-loY0)/Math.max(scale,1e-6),tolImg=Math.min(5,Math.max(tolPx,.0035*diagImg*precision));   // tolerance grows with the part, stays well under a screen pixel
 const simplify=tol=>{const keep=rdpClosedIndices(raw,Math.max(.5,tol*Math.max(.5,scale))),refit=refitCorners(raw,keep,{maxShift:Math.max(2,1.6*tol)});return refit.map(toImage)};
 const clean=(pts,tol)=>cleanPolygon(pts,{minEdge:Math.max(1.2,.004*diagImg),collinearTol:Math.max(.6*precision,.5*tol)});
 let tol=tolImg,fine=simplify(tol),poly=clean(fine,tol),tries=0;
 const shape=roundness(poly),smooth=poly.length>=ROUND_MIN_POINTS&&shape.max<ROUND_MAX_TURN_DEG,
  mostlySmooth=poly.length>=MOSTLY_SMOOTH_MIN_POINTS&&shape.mean<MOSTLY_SMOOTH_MEAN_DEG&&shape.sharp/Math.max(1,shape.samples)<MOSTLY_SMOOTH_SHARP_SHARE;
 let anchors,kind,stats;
 if(smooth||mostlySmooth){
  anchors=fitStroke(poly.map(p=>[p[0]/W,p[1]/H]),{tolerance:Math.max(.0016*precision,1.5*precision/Math.max(W,H)),smooth:true});kind='curve';stats={input:raw.length,simplified:poly.length};
 }else{
  while(poly.length>POLYGON_MAX_POINTS&&tries++<6){tol*=1.5;poly=clean(simplify(tol),tol)}
  const adjusted=autoAdjust(poly,{tolPx:Math.max(1.4*precision,1.4*precision/Math.max(scale,.35)),minEdge:Math.max(1.2*precision,.004*diagImg*precision),collinearTol:Math.max(.6*precision,.5*tol)});
  if(adjusted.points.length<3)return{ok:false,reason:'degenerate',message:'The outline collapsed. Try a larger shape.'};
  // rounded parts (a rail end, a pipe): round the gently bending runs, leave straight edges and real corners alone
  const finalPts=adjusted.kind==='rectangle'?adjusted.points:smoothArcs(adjusted.points,{maxEdge:.03*Math.max(W,H)*Math.max(.35,precision)});
  anchors=polygonToAnchors(finalPts.map(p=>[Math.max(0,Math.min(W,p[0])),Math.max(0,Math.min(H,p[1]))]),W,H);kind=adjusted.kind;stats={...adjusted.stats,tolerance_px:+tol.toFixed(2)};
 }
 return{ok:true,anchors,kind,stats,fine};
}

// Is this part's surface round (a rail, pipe or post cap) rather than flat-faced (a board, plank or box)? A round part shows many different surface
// directions to the camera (a 16-sided rail shows about eight); a box shows at most three. Counts the distinct directions of the camera-facing triangles.
export function hasRoundSurface(source,camera,include=null,{minDirections=5,sepDeg=12,maxTriangles=30000}={}){
 const index=source.index,pos=source.position,triangles=Math.floor((index?index.count:pos.count)/3);if(!triangles)return false;
 const m=source.matrixWorld.elements,eye=camera.matrixWorld.elements,ex=eye[12],ey=eye[13],ez=eye[14],cosSep=Math.cos(sepDeg*Math.PI/180),dirs=[],step=Math.max(1,Math.floor(triangles/maxTriangles));
 const world=k=>{const x=pos.getX(k),y=pos.getY(k),z=pos.getZ(k);return[m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]]};
 const flip=source.matrixWorld.determinant()<0;
 for(let t=0;t<triangles;t+=step){
  if(include&&!include(t))continue;
  const[ia,ib,ic]=vertexIds(index,t),A=world(ia),B=world(ib),C=world(ic),ux=B[0]-A[0],uy=B[1]-A[1],uz=B[2]-A[2],vx=C[0]-A[0],vy=C[1]-A[1],vz=C[2]-A[2];
  let nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;const l=Math.hypot(nx,ny,nz);if(l<1e-14)continue;nx/=l;ny/=l;nz/=l;if(flip){nx=-nx;ny=-ny;nz=-nz}
  const cx=(A[0]+B[0]+C[0])/3,cy=(A[1]+B[1]+C[1])/3,cz=(A[2]+B[2]+C[2])/3;if(nx*(ex-cx)+ny*(ey-cy)+nz*(ez-cz)<=0)continue;   // faces away from the camera
  if(!dirs.some(d=>d[0]*nx+d[1]*ny+d[2]*nz>cosSep)){dirs.push([nx,ny,nz]);if(dirs.length>=minDirections)return true}
 }
 return false;
}

// Edges of an outline that are not the part's own silhouette but a cut made by something in front of it: just outside the edge the part
// continues (its pixels are there but hidden), just inside it is visible. `to` maps image pixels to the raster lattice.
export function cutEdgeTest({own,visible,keep,w,h,to,reach=2.2,minShare=.6}){
 const at=(m,x,y)=>{const ix=Math.floor(x),iy=Math.floor(y);return ix>=0&&iy>=0&&ix<w&&iy<h&&m[iy*w+ix]===1};
 return(a,b)=>{
  const A=to(a),B=to(b),dx=B[0]-A[0],dy=B[1]-A[1],len=Math.hypot(dx,dy);if(len<3)return false;
  const nx=-dy/len,ny=dx/len;let sideA=0,sideB=0,total=0;
  for(const t of[.2,.35,.5,.65,.8]){
   const x=A[0]+dx*t,y=A[1]+dy*t;total++;
   const p=[x+nx*reach,y+ny*reach],q=[x-nx*reach,y-ny*reach];
   if(at(keep,q[0],q[1])&&at(own,p[0],p[1])&&!at(visible,p[0],p[1]))sideA++;
   if(at(keep,p[0],p[1])&&at(own,q[0],q[1])&&!at(visible,q[0],q[1]))sideB++;
  }
  return Math.max(sideA,sideB)/total>=minShare;
 };
}

// Everything together. `source` = {id, position, index, matrixWorld, side, geometry}; `nearest(bounds, maxEdge)` returns
// {width, height, z, meshAt}. `click` is the clicked normalised image point. Returns {ok:false, reason, message} or the outline.
export function tracePartOutline({source,faceIndex=null,camera,imageSize,click,nearest,maxEdge=1280,tolPx=1.2,minArea=6,far=camera?.far??50,keepRaw=false,complete=false,supersample=1,precision=1}){
 const[W,H]=imageSize;
 const comps=meshComponents(source.geometry||{attributes:{position:source.position},index:source.index});
 const comp=faceIndex!==null&&faceIndex!==undefined&&faceIndex<comps.face.length?comps.face[faceIndex]:null,include=comp===null?null:t=>comps.face[t]===comp;
 const bounds=facesBounds(source,camera,include,imageSize);
 if(!bounds)return{ok:false,reason:'outside_view',message:'This part is outside the camera view.'};
 const near=nearest(bounds,maxEdge,supersample),w=near.width,h=near.height;
 const own=rasterizeFaces(source,camera,{w,h,bounds},{include});
 if(!own.triangles)return{ok:false,reason:'no_triangles',message:'No part of this mesh faces the camera.'};
 const vis=visibleMask(own,near,{meshId:source.id,far});
 const fx=(click[0]-bounds[0])/(bounds[2]-bounds[0])*w,fy=(click[1]-bounds[1])/(bounds[3]-bounds[1])*h,scale=w/Math.max(1,(bounds[2]-bounds[0])*W);
 // complete=false: only the pixels the camera sees. complete=true: the part's whole silhouette, including what other objects hide
 let piece=pieceAt(complete?own.mask:vis.mask,w,h,fx,fy,{radius:Math.max(3,Math.ceil(3*scale))});
 const diagnostics=(()=>{const d=[];let idMatch=0;for(let i=0;i<own.mask.length;i++)if(own.mask[i]&&Number.isFinite(near.z[i])&&(!near.meshAt||near.meshAt(i)===source.id)){idMatch++;if(d.length<4000||i%7===0)d.push(own.depth[i]-near.z[i])}d.sort((a,b)=>a-b);
  return{grid:[w,h],bounds,own_px:own.mask.reduce((a,b)=>a+b,0),visible_px:vis.visible,hidden_px:vis.hidden,click_px:[Math.round(fx),Math.round(fy)],id_match_px:idMatch,depth_error_m:d.length?{p10:+d[Math.floor(d.length*.1)].toFixed(4),median:+d[Math.floor(d.length/2)].toFixed(4),p90:+d[Math.floor(d.length*.9)].toFixed(4)}:null,near_plane:camera.near,far_plane:far}})();
 if(!piece)return{ok:false,reason:'not_visible',message:'The clicked point is not on a visible part of this mesh.',diagnostics};
 if(piece.count<minArea)return{ok:false,reason:'too_small',message:'The visible piece is too small to outline.'};
 // close hairline cracks, then drop slivers a couple of pixels wide (gaps between rails, anti-aliasing leftovers) - only for parts big enough to have real width
 {let x0=w,x1=0,y0=h,y1=0;for(let i=0;i<piece.mask.length;i++)if(piece.mask[i]){const px=i%w,py=(i-px)/w;if(px<x0)x0=px;if(px>x1)x1=px;if(py<y0)y0=py;if(py>y1)y1=py}
  if(Math.min(x1-x0,y1-y0)>=28){const smoothed=openMask(closeMask(piece.mask,w,h,1),w,h,1),again=pieceAt(smoothed,w,h,piece.seed[0],piece.seed[1],{radius:3});if(again&&again.count>=piece.count*.7)piece=again}}
 const raw=outerLoop(piece.mask,w,h);
 if(!raw)return{ok:false,reason:'no_contour',message:'Could not trace the part outline.'};
 // lattice -> image pixels -> normalised image coordinates, then the shared outline pipeline
 const toImage=p=>[(bounds[0]+p[0]/w*(bounds[2]-bounds[0]))*W,(bounds[1]+p[1]/h*(bounds[3]-bounds[1]))*H];
 const built=loopToOutline(raw,{toImage,scale,W,H,tolPx,precision});
 if(!built.ok)return{...built,diagnostics};
 let{anchors,kind,stats,fine}=built;
 // a round part (rail, pipe) that runs behind something: round the corners of the straight cut, so the end follows the surface instead of showing sharp hooks
 let roundedCuts=0;
 if(!complete&&kind!=='curve'&&hasRoundSurface(source,camera,include)){
  const sx=w/(bounds[2]-bounds[0])/W,sy=h/(bounds[3]-bounds[1])/H,to=p=>[(p[0]/W-bounds[0])*w/(bounds[2]-bounds[0]),(p[1]/H-bounds[1])*h/(bounds[3]-bounds[1])];
  const pts=anchors.map(a=>[a.p[0]*W,a.p[1]*H]),isCut=cutEdgeTest({own:own.mask,visible:vis.mask,keep:piece.mask,w,h,to,reach:Math.max(2.2,2*scale)});
  const rounded=roundCutCorners(pts,isCut,{ratio:.5});
  if(rounded.length!==pts.length||rounded.some((p,i)=>p[0]!==pts[i][0]||p[1]!==pts[i][1])){
   roundedCuts=rounded.length-pts.length;anchors=polygonToAnchors(rounded.map(p=>[Math.max(0,Math.min(W,p[0])),Math.max(0,Math.min(H,p[1]))]),W,H);kind='polygon';stats={...stats,rounded_cut_points:roundedCuts};
  }
 }
 const polygon=anchorsToPolygon(anchors,{closed:true,tolerance:.0008});
 return{ok:true,complete,kind,anchors,polygon,area_px:polygonArea(polygon.map(p=>[p[0]*W,p[1]*H])),bounds,grid:[w,h],component:{id:comp,faces:comp===null?null:comps.sizes[comp],mesh_faces:comps.face.length,pieces_in_mesh:comps.count},visible_px:vis.visible,hidden_px:vis.hidden,hidden_share:vis.visible+vis.hidden?vis.hidden/(vis.visible+vis.hidden):0,raw_points:raw.length,points:anchors.length,stats,...(keepRaw?{refit_image_px:fine,raw_lattice:raw}:{})};
}
