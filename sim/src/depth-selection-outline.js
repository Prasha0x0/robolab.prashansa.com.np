import * as T from 'three';
import {boundaryPaths} from './depth-boundaries.js';
import {perimeterParam,completeOutline,closureReport} from './camera-edge-closure.js';
import {objectSilhouette} from './depth-object-silhouette.js';

// Clip BEFORE perspective division. Keep the visible portion of a selected
// border even when an endpoint crosses the eye or leaves the camera frame.
const planes=[p=>p.w+p.x,p=>p.w-p.x,p=>p.w+p.y,p=>p.w-p.y,p=>p.w+p.z,p=>p.w-p.z];
const uv=p=>[(p.x/p.w+1)/2,(1-p.y/p.w)/2];
function clipOutlineData(a,b){
 let lo=0,hi=1;
 for(const plane of planes){const fa=plane(a),fb=plane(b);if(fa<0&&fb<0)return null;if(fa<0)lo=Math.max(lo,fa/(fa-fb));else if(fb<0)hi=Math.min(hi,fa/(fa-fb));if(lo>hi)return null;}
 const p=a.clone().lerp(b,lo),q=a.clone().lerp(b,hi);if(p.w<=0||q.w<=0)return null;
 const x=uv(p),y=uv(q);return x.every(Number.isFinite)&&y.every(Number.isFinite)&&Math.hypot(x[0]-y[0],x[1]-y[1])>1e-10?{uv:[...x,...y],za:p.w,zb:q.w,lo,hi}:null;
}
export function clipOutlineSegment(a,b){return clipOutlineData(a,b)?.uv||null;}
export function projectLocalBoundary(boundary,matrix,camera,details=null,part=null){
 const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(matrix),out=[],a=new T.Vector4(),b=new T.Vector4();
 for(const points of localPaths(boundary))for(let i=1;i<points.length;i++){const pa=points[i-1],pb=points[i];a.set(...pa,1).applyMatrix4(vp);b.set(...pb,1).applyMatrix4(vp);const data=clipOutlineData(a,b);if(data){out.push(data.uv);if(details)details.push({...data,part,a:pa.map((v,k)=>v+(pb[k]-v)*data.lo),b:pa.map((v,k)=>v+(pb[k]-v)*data.hi)});}}
 return out;
}

// Coverage is for depth sampling ONLY. Clipped frame edges are never stroked.
function clipPolygon(points){
 let out=points;
 for(const plane of planes){const input=out;out=[];for(let i=0;i<input.length;i++){const a=input[i],b=input[(i+1)%input.length],fa=plane(a),fb=plane(b);if(fa>=0)out.push(a);if((fa<0)!==(fb<0))out.push(a.clone().lerp(b,fa/(fa-fb)));}}
 return out.filter(p=>p.w>0).map(uv);
}
// Where a CLOSED contour meets the camera window: every end of a clipped chain
// that lands on the image perimeter (perimeter parameter, see camera-edge-closure).
// A chain ends where an edge is clipped or where the next edge is entirely
// outside; a loop that stays inside the frame has no ends at all. Ends made by
// the near/far planes or by occlusion are not on the perimeter and are ignored.
function loopCrossings(points){
 const n=points.length,data=points.map((a,i)=>clipOutlineData(a,points[(i+1)%n])),out=[];
 const joined=i=>{const a=data[i],b=data[(i+1)%n];return !!a&&!!b&&a.hi===1&&b.lo===0;};
 const add=(u,v)=>{const s=perimeterParam(u,v);if(s!==null)out.push(s);};
 data.forEach((d,i)=>{if(!d)return;if(!joined((i+n-1)%n))add(d.uv[0],d.uv[1]);if(!joined(i))add(d.uv[2],d.uv[3]);});
 return out;
}
const loopsCache=new WeakMap();
// Boundary segments are chained into paths by their end points. Two segments that meet were computed in different triangles, so their end points differ by
// float noise. Rounding each coordinate to 1e-5 split points that straddled a rounding step; the loop stayed open, the region then had no coverage polygon
// (no sample grid, no measurement) and its outline was drawn amber. End points are now matched by distance (within CHAIN_EPS, through a hash grid that also
// looks at the neighbouring cells), and a path whose two ends are nearly together is closed (see nearlyClosed).
const CHAIN_EPS=2e-5;
export function localPaths(boundary){
 let paths=loopsCache.get(boundary);if(paths)return paths;
 const nodes=[],grid=new Map(),cellKey=(x,y,z)=>x+','+y+','+z;
 const nodeFor=p=>{const cx=Math.floor(p[0]/CHAIN_EPS),cy=Math.floor(p[1]/CHAIN_EPS),cz=Math.floor(p[2]/CHAIN_EPS);
  for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){const list=grid.get(cellKey(cx+dx,cy+dy,cz+dz));if(list)for(const id of list){const q=nodes[id].point;if(Math.abs(q[0]-p[0])<=CHAIN_EPS&&Math.abs(q[1]-p[1])<=CHAIN_EPS&&Math.abs(q[2]-p[2])<=CHAIN_EPS)return id}}
  const id=nodes.length;nodes.push({point:p,edges:[]});const k=cellKey(cx,cy,cz);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(id);return id};
 const edges=[];
 for(let i=0;i+5<boundary.length;i+=6){const a=nodeFor(boundary.slice(i,i+3)),b=nodeFor(boundary.slice(i+3,i+6));if(a===b)continue;const e={a,b,used:false};edges.push(e);nodes[a].edges.push(e);nodes[b].edges.push(e);}
 paths=[];const walk=(first,start)=>{let edge=first,node=start;const points=[nodes[node].point];while(edge&&!edge.used){edge.used=true;node=edge.a===node?edge.b:edge.a;points.push(nodes[node].point);edge=nodes[node].edges.find(e=>!e.used);}paths.push(points);};
 for(let id=0;id<nodes.length;id++)if(nodes[id].edges.length!==2)for(const edge of nodes[id].edges)if(!edge.used)walk(edge,id);
 for(const edge of edges)if(!edge.used)walk(edge,edge.a);
 loopsCache.set(boundary,paths);return paths;
}
// A traced surface boundary can end a hair short of its own start (a clipped vertex that lands 0.1 mm away from its neighbour). Such a path is a closed
// loop for every purpose here, so it is closed instead of being thrown away. The gap must be tiny next to the size of the path.
export function nearlyClosed(path){
 if(!path||path.length<4)return null;if(path[0]===path.at(-1))return path;
 let lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const q of path)for(let k=0;k<3;k++){lo[k]=Math.min(lo[k],q[k]);hi[k]=Math.max(hi[k],q[k])}
 const size=Math.hypot(hi[0]-lo[0],hi[1]-lo[1],hi[2]-lo[2]),a=path[0],b=path.at(-1),gap=Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
 return gap<=Math.max(2e-4,.02*size)?[...path,path[0]]:null;
}
function resolvePart(source,part){
 const frozen=Array.isArray(source?.meshes),mesh=frozen?source.meshes.find(m=>m.userData.original?.uuid===part.mesh_id):source?.getObjectByProperty('uuid',part.mesh_id);
 if(!mesh)return null;const original=frozen?mesh.userData.original:mesh;
 if(part.geometry_id&&part.geometry_id!==(mesh.userData.geometryId||original.geometry?.uuid))return null;
 if(!frozen){let node=mesh,attached=false;while(node){if(!node.visible)return null;if(node===source)attached=true;node=node.parent;}if(!attached)return null;mesh.updateWorldMatrix(true,false);}
 if(part.skinned){const pose=frozen?mesh.userData.skinPose:(original.skeleton.update(),original.skeleton.boneMatrices);if(!pose||!part.skin_pose?.every((v,i)=>Math.abs(v-pose[i])<1e-6))return null;}
 return mesh;
}
const area=poly=>{let s=0;for(let i=0,j=poly.length-1;i<poly.length;j=i++)s+=(poly[j][0]+poly[i][0])*(poly[j][1]-poly[i][1]);return Math.abs(s)/2};
// V15.10.22 r31/r33: optional distance limit for the dashed surface outline. A selected surface (for example one
// long railing) can reach far down the room, and its far posts then show up as small dashed shapes. Parts of the
// outline further from the camera than the limit are cut off, exactly at the limit. The distance is the one the
// Depth panel shows: 'range' (straight line from the camera centre) or 'z' (Z depth). It applies to every region, to
// the live view, recorded outlines and snaps. Depth sampling coverage is unchanged. 0 or null = no limit.
let outlineMaxDepth=null,outlineMetric='z';
export function setOutlineMaxDepth(m,metric='z'){outlineMaxDepth=Number.isFinite(m)&&m>0?m:null;outlineMetric=metric==='range'?'range':'z';}
export const outlineMaxDepthM=()=>outlineMaxDepth;
export const outlineLimitMetric=()=>outlineMetric;
// Cut one projected segment at Z depth `max`. w (= Z depth) is linear in clip space, and the image point follows
// homogeneously, so the cut lands exactly where the 3D edge crosses the limit.
export function limitSegmentDepth(seg,za,zb,max){
 if(!max||za<=max&&zb<=max)return seg;if(za>max&&zb>max)return null;
 const t=(max-za)/(zb-za),w=za+(zb-za)*t,at=k=>(seg[k]*za*(1-t)+seg[k+2]*zb*t)/w,cut=[at(0),at(1)];
 return za<=max?[seg[0],seg[1],...cut]:[...cut,seg[2],seg[3]];
}
// The part [f0,f1] of a 3D edge (f = fraction along the edge; clip coordinates, Z depth and mesh-local points are all
// linear in f) that is within `max`. Z depth is linear in f; range |P(f)-camera| is convex in f, so either way the
// part within the limit is one interval (a quadratic for range).
export function withinInterval(za,zb,max,range=null){
 if(!range){if(za<=max&&zb<=max)return[0,1];if(za>max&&zb>max)return null;const t=(max-za)/(zb-za);return za<=max?[0,t]:[t,1];}
 const {A,B,C}=range,d=B.map((v,i)=>v-A[i]),e=A.map((v,i)=>v-C[i]),qa=d.reduce((n,v)=>n+v*v,0),qb=2*d.reduce((n,v,i)=>n+v*e[i],0),qc=e.reduce((n,v)=>n+v*v,0)-max*max;
 if(qa<1e-18)return qc<=0?[0,1]:null;const disc=qb*qb-4*qa*qc;if(disc<0)return null;const r=Math.sqrt(disc),lo=Math.max(0,(-qb-r)/(2*qa)),hi=Math.min(1,(-qb+r)/(2*qa));
 return hi-lo>1e-12?[lo,hi]:null;
}
// The same cut for a full segment record (image points, Z depths and mesh-local end points stay consistent,
// because the visibility check interpolates between them).
function limitDetail(d,max,matrix,cameraPosition){
 let range=null;if(outlineMetric==='range'){const w=p=>new T.Vector3(...p).applyMatrix4(matrix).toArray();range={A:w(d.a),B:w(d.b),C:cameraPosition.toArray()};}
 const f=withinInterval(d.za,d.zb,max,range);if(!f)return null;if(f[0]===0&&f[1]===1)return d;
 const at=t=>{const w=d.za+(d.zb-d.za)*t;return[(d.uv[0]*d.za*(1-t)+d.uv[2]*d.zb*t)/w,(d.uv[1]*d.za*(1-t)+d.uv[3]*d.zb*t)/w]},local=t=>d.a.map((v,i)=>v+(d.b[i]-v)*t),z=t=>d.za+(d.zb-d.za)*t;
 return{...d,uv:[...at(f[0]),...at(f[1])],za:z(f[0]),zb:z(f[1]),a:local(f[0]),b:local(f[1])};
}
// r37: the line where the selected surface meets the distance limit. Every triangle of the selected face set that has corners on both sides of
// the limit contributes one short segment (mesh-local coordinates, 6 numbers each). The crossing on an edge is exact: linear in Z depth for 'z',
// the root of a quadratic for 'range' (the limit is a sphere around the camera centre). Together the segments trace the model's cross-section
// at the limit, restricted to the part the user selected.
const faceCache=new Map();
function selectedFaces(mesh,part){
 const ids=part.face_ids;if(!ids?.length)return null;let sum=0;for(let i=0;i<ids.length;i++)sum=(sum+ids[i]*(1+i%13))%2147483647;
 const g=mesh.geometry,pos=g?.attributes?.position;if(!pos)return null;const ix=g.index,key=[part.mesh_id,g.uuid,pos.version,ids.length,sum].join('|'),hit=faceCache.get(key);if(hit)return hit;
 const unique=[...new Set(ids)],count=Math.floor((ix?ix.count:pos.count)/3),out=[];
 for(const f of unique){if(f<0||f>=count)continue;for(let k=0;k<3;k++){const j=ix?ix.getX(f*3+k):f*3+k;out.push(pos.getX(j),pos.getY(j),pos.getZ(j));}}
 const faces=Float64Array.from(out);faceCache.set(key,faces);if(faceCache.size>24)faceCache.delete(faceCache.keys().next().value);return faces;
}
export function limitCutBoundary(mesh,part,camera,max,metric='z'){
 if(!(max>0)||part.skinned||mesh.isSkinnedMesh||mesh.isInstancedMesh)return[];
 const faces=selectedFaces(mesh,part);if(!faces)return[];
 const m=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,mesh.matrixWorld).elements,range=metric==='range',out=[];
 const view=new Float64Array(9),value=new Float64Array(3);
 for(let t=0;t+8<faces.length;t+=9){
  let inside=0;
  for(let k=0;k<3;k++){const x=faces[t+k*3],y=faces[t+k*3+1],z=faces[t+k*3+2],vx=m[0]*x+m[4]*y+m[8]*z+m[12],vy=m[1]*x+m[5]*y+m[9]*z+m[13],vz=m[2]*x+m[6]*y+m[10]*z+m[14];view[k*3]=vx;view[k*3+1]=vy;view[k*3+2]=vz;value[k]=range?Math.hypot(vx,vy,vz):-vz;if(value[k]<=max)inside++;}
  if(inside===0||inside===3)continue;
  const points=[];
  for(let k=0;k<3;k++){const n=(k+1)%3,a=value[k]<=max,b=value[n]<=max;if(a===b)continue;
   // order the edge so that it runs from the inside end to the outside end
   const i0=a?k:n,i1=a?n:k;let f;
   if(!range){f=(max-value[i0])/(value[i1]-value[i0]);}
   else{const A=[view[i0*3],view[i0*3+1],view[i0*3+2]],D=[view[i1*3]-A[0],view[i1*3+1]-A[1],view[i1*3+2]-A[2]],qa=D[0]*D[0]+D[1]*D[1]+D[2]*D[2],qb=2*(A[0]*D[0]+A[1]*D[1]+A[2]*D[2]),qc=A[0]*A[0]+A[1]*A[1]+A[2]*A[2]-max*max;
    if(qa<1e-18)continue;const disc=Math.max(0,qb*qb-4*qa*qc);f=(-qb+Math.sqrt(disc))/(2*qa);}
   f=Math.max(0,Math.min(1,f));
   points.push([0,1,2].map(c=>faces[t+i0*3+c]+(faces[t+i1*3+c]-faces[t+i0*3+c])*f));}
  if(points.length===2)out.push(...points[0],...points[1]);
 }
 return out;
}
export function selectedSurfaceParts(region){return region?.surface_parts?.length?region.surface_parts:region?.local_boundary?.length?[{mesh_id:region.mesh_ids?.[0],boundary:region.local_boundary}]:[];}
export function projectSelectionOutline(source,camera,region){
 if(region?.kind==='object'){
  // Follow the model's own surface: project its triangles and trace the contour (see depth-object-silhouette.js).
  const meshes=[];for(const id of region.mesh_ids||[]){const mesh=resolvePart(source,{mesh_id:id});if(mesh)meshes.push(mesh)}
  let silhouette=null;try{silhouette=objectSilhouette(meshes,camera,{query:typeof source?.point==='function'?source:null,ids:region.mesh_ids||[],limit:outlineMaxDepth?{max:outlineMaxDepth,metric:outlineMetric}:null})}catch{silhouette=null}
  const outer=silhouette?.loops.filter(l=>!l.hole)||[];
  if(outer.length)region={...region,polygon:outer[0].points,silhouette};
  else if(silhouette&&silhouette.triangles>0&&silhouette.occlusion?.removed>0)region={...region,polygon:null,silhouette};   // every visible pixel of the model is hidden behind something else: outline nothing (never a box around what cannot be seen)
  else if(outlineMaxDepth&&silhouette)region={...region,polygon:null,silhouette};   // r37: nothing of the model is within the limit: no outline (a box around the whole model would ignore the limit)
  else{
  const points=[],p=new T.Vector3();let crossesNear=false;
  for(const id of region.mesh_ids||[]){const mesh=resolvePart(source,{mesh_id:id});if(!mesh)continue;if(!mesh.geometry.boundingBox)mesh.geometry.computeBoundingBox();const box=mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
   for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){p.set(x,y,z);if(-p.clone().applyMatrix4(camera.matrixWorldInverse).z<=camera.near){crossesNear=true;continue;}p.project(camera);points.push([(p.x+1)/2,(1-p.y)/2]);}
  }
  let polygon=null;if(points.length){let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const [u,v]of points){x0=Math.min(x0,u);y0=Math.min(y0,v);x1=Math.max(x1,u);y1=Math.max(y1,v);}if(crossesNear){x0=y0=0;x1=y1=1;}if(x1>x0&&y1>y0)polygon=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];}region={...region,polygon};
  }
 }
 const lines=[],coverage=[],parts=selectedSurfaceParts(region),depthSegments=[],crossings=[],groups=[];let found=0;
 if(region?.follow&&parts.length){
  for(const part of parts){const mesh=resolvePart(source,part);if(!mesh)continue;found++;const boundary=part.boundary||[],details=[],camPos=new T.Vector3().setFromMatrixPosition(camera.matrixWorld);projectLocalBoundary(boundary,mesh.matrixWorld,camera,details,part);
   for(const d of details){const kept=outlineMaxDepth?limitDetail(d,outlineMaxDepth,mesh.matrixWorld,camPos):d;if(!kept)continue;lines.push(kept.uv);depthSegments.push(kept);}
   // r37: where the limit cuts the surface, the cut is closed along the surface itself (where the model meets the limit distance), so a round rail ends in a round cap and a post in a square one
   if(outlineMaxDepth&&part.limit_cut!==outlineMaxDepth+':'+outlineMetric){const cap=limitCutBoundary(mesh,part,camera,outlineMaxDepth,outlineMetric);if(cap.length){const capDetails=[];projectLocalBoundary(cap,mesh.matrixWorld,camera,capDetails,part);for(const d of capDetails){lines.push(d.uv);depthSegments.push(d);}}}const vp=new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
   const group=[];
   for(const path of localPaths(boundary)){const loop=nearlyClosed(path);if(!loop)continue;const hv=loop.slice(0,-1).map(p=>new T.Vector4(...p,1).applyMatrix4(vp)),p=clipPolygon(hv);crossings.push(...loopCrossings(hv));if(p.length>2){coverage.push(p);group.push(p);}}
   if(group.length)groups.push(group);
  }
 }else if(region?.polygon?.length>2){
  const loops=region.silhouette?region.silhouette.loops:[{points:region.polygon,hole:false}];
  for(const loop of loops){const points=loop.points.map(p=>new T.Vector4(p[0]*2-1,1-p[1]*2,0,1));for(let i=0;i<points.length;i++){const s=clipOutlineSegment(points[i],points[(i+1)%points.length]);if(s)lines.push(s);}
   if(loop.hole)continue;const p=clipPolygon(points);crossings.push(...loopCrossings(points));if(p.length>2){coverage.push(p);groups.push([p]);}}
  found=1;
 }
 // r39: a followed surface whose boundary closes nowhere (rare) used to get NO coverage polygon: no sample grid, no measurement, an amber outline. Its drawn
 // outline is still known, so the box around it is used as the coverage; only hits on the selected faces are ever counted (followedRegionTest), so the
 // measurement stays on the selected surface.
 if(region?.follow&&found&&!coverage.length&&lines.length){let x0=1,y0=1,x1=0,y1=0;for(const uv of lines){for(let k=0;k<4;k+=2){x0=Math.min(x0,uv[k]);x1=Math.max(x1,uv[k]);y0=Math.min(y0,uv[k+1]);y1=Math.max(y1,uv[k+1])}}x0=Math.max(0,x0);y0=Math.max(0,y0);x1=Math.min(1,x1);y1=Math.min(1,y1);if(x1>x0&&y1>y0)coverage.push([[x0,y0],[x1,y0],[x1,y1],[x0,y1]])}
 const paths=boundaryPaths(lines.flat()),all=coverage.flat();let coveragePolygon=null;
 if(coverage.length===1)coveragePolygon=coverage[0];else if(region?.silhouette&&coverage.length){coveragePolygon=coverage.reduce((a,b)=>area(b)>area(a)?b:a)}else if(all.length){let x0=1,y0=1,x1=0,y1=0;for(const [u,v]of all){x0=Math.min(x0,u);y0=Math.min(y0,v);x1=Math.max(x1,u);y1=Math.max(y1,v);}coveragePolygon=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];}
 const result={schema:'robolab-selection-outline-1',source:region?.follow?'Selected surface boundary in mesh-local coordinates':region?.silhouette?'Selected model silhouette traced from its own triangles':'Selected image boundary',space:'normalized undistorted camera UV',paths,segments:lines.length,coverage_polygon:coveragePolygon,status:!region?'no_region':paths.length?'complete':coveragePolygon?'boundary_outside_view':found?'outside_view':'target_unavailable',precision:'Projected selected boundary; homogeneous near/far/frame clipping; no object-edge detection'};
 if(outlineMaxDepth&&region?.follow)result.outline_limit={max_m:outlineMaxDepth,metric:outlineMetric==='range'?'range_m':'z_depth_m'};
 Object.defineProperty(result,'_depth_segments',{value:depthSegments});
 if(region?.silhouette)Object.defineProperty(result,'_coverage_polygons',{value:coverage});
 // Camera-window closure: display geometry kept BESIDE the original `paths`.
 const closed=completeOutline({paths,segments:lines,crossings,groups});
 if(closed.closure.length){result.snap_paths=closed.snapPaths;result.camera_edge_closure=closureReport(closed.intervals,closed.closure,{source:'Contour crossings of the camera-window edge; intervals classified against the clipped selected surface'});}
 Object.defineProperty(result,'_frame_edge',{value:{crossings,groups,segments:lines}});
 return result;
}