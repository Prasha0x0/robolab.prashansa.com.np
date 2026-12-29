import {boundaryPaths} from './depth-boundaries.js';
import {closureIntervals,closureSegments,drawnRanges,joinOutline,perimeterPoint,closureReport} from './camera-edge-closure.js';

// A ray whose first hit is a triangle of the SELECTED surface itself sees the
// selected surface. Meshes are tessellated, so such a hit can sit slightly in
// front of the interpolated border; only a clear fold-over (more than this share
// of the depth) may hide a border point. Other meshes keep the strict test.
export const SELECTED_SURFACE_GAP=0.01;
// All rays use the SAME frozen query as the RGB-linked patch batch. Visibility
// never reads the current display camera after asynchronous work has started.
export async function visibleSelectionOutline(query,camera,region,outline,{width=640,height=480,stepPx=4,maxSamples=512,budgetMs=3,cache=new Map(),yieldWork=()=>new Promise(r=>setTimeout(r,0)),cancelled=()=>false}={}){
 const segments=outline._depth_segments||[];if(!region?.follow||!segments.length)return outline;
 const total=segments.reduce((n,s)=>n+Math.hypot((s.uv[2]-s.uv[0])*width,(s.uv[3]-s.uv[1])*height),0),spacing=Math.max(stepPx,total/maxSamples),lines=[],parts=new Map(),faces=new Map();let checked=0,hidden=0,since=performance.now();
 // r37: the visible pieces below already include the cut-end cap made at this limit; projectSelectionOutline must not add it a second time
 const limitKey=outline.outline_limit?outline.outline_limit.max_m+':'+(outline.outline_limit.metric==='range_m'?'range':'z'):null;
 for(const part of region.surface_parts||[]){parts.set(part.mesh_id,{...part,boundary:[],limit_cut:limitKey});if(part.face_ids?.length)faces.set(part.mesh_id,new Set(part.face_ids));}
 const at=(s,t)=>[s.uv[0]+(s.uv[2]-s.uv[0])*t,s.uv[1]+(s.uv[3]-s.uv[1])*t];
 const hitAt=(u,v)=>{const key=Math.round(u*1e8)+','+Math.round(v*1e8);let hit;if(cache.has(key))hit=cache.get(key);else{hit=query.point(camera,Math.max(0,Math.min(1,u)),Math.max(0,Math.min(1,v)));cache.set(key,hit);checked++;}return hit;};
 const visible=(s,t)=>{const [u,v]=at(s,t),hit=hitAt(u,v);if(!hit)return true;const expected=1/((1-t)/s.za+t/s.zb),gap=expected-hit.z_depth_m;if(gap<=Math.max(.0015,expected*.0003))return true;return !!faces.get(hit.mesh_id)?.has(hit.face_index)&&gap<=expected*SELECTED_SURFACE_GAP;};
 const local=(s,t)=>{const f=t*s.za/(s.zb*(1-t)+t*s.za);return s.a.map((v,i)=>v+(s.b[i]-v)*f);};
 const add=(s,a,b)=>{if(b-a<1e-10)return;lines.push(...at(s,a),...at(s,b));let part=parts.get(s.part.mesh_id);if(!part){part={...s.part,boundary:[],limit_cut:limitKey};parts.set(s.part.mesh_id,part);}part.boundary.push(...local(s,a),...local(s,b));};
 for(const s of segments){if(cancelled())throw new DOMException('Selection superseded','AbortError');const n=Math.max(1,Math.ceil(Math.hypot((s.uv[2]-s.uv[0])*width,(s.uv[3]-s.uv[1])*height)/spacing));let previous=visible(s,0),start=previous?0:null;
  for(let i=1;i<=n;i++){const t=i/n,state=visible(s,t);if(state!==previous){let lo=(i-1)/n,hi=t;for(let k=0;k<6;k++){const mid=(lo+hi)/2;if(visible(s,mid)===previous)lo=mid;else hi=mid;}const edge=(lo+hi)/2;if(previous){add(s,start,edge);start=null;}else start=edge;}if(!state)hidden++;previous=state;
   if(performance.now()-since>budgetMs){await yieldWork();since=performance.now();if(cancelled())throw new DOMException('Selection superseded','AbortError');}
  }if(previous)add(s,start,1);
 }
 const paths=boundaryPaths(lines),{snap_paths:_geometryClosed,camera_edge_closure:_geometryClosure,...base}=outline,result={...base,paths,segments:lines.length/4,status:!paths.length&&outline.paths.length?'occluded':hidden?'partially_occluded':outline.status,visibility:{method:'First visible triangle optical depth vs projected selected surface depth',checked_rays:checked,spacing_px:spacing,transition_refinement_steps:6}};
 Object.defineProperty(result,'visible_parts',{value:[...parts.values()]});
 // Camera-window closure for the VISIBLE selected surface. The original `paths`
 // above are left exactly as the visibility step produced them.
 const edge=outline._frame_edge;
 if(edge?.crossings?.length){
  const original=[];for(let i=0;i<lines.length;i+=4)original.push([lines[i],lines[i+1],lines[i+2],lines[i+3]]);
  const meshes=new Set(parts.keys()),selected=(u,v)=>{const px=Math.max(1e-6,Math.min(1-1e-6,u)),py=Math.max(1e-6,Math.min(1-1e-6,v)),hit=hitAt(px,py);return !!hit&&meshes.has(hit.mesh_id)&&(!faces.get(hit.mesh_id)||faces.get(hit.mesh_id).has(hit.face_index));};
  // Probe strictly inside the interval: its ends are contour crossings, where the object's own boundary makes the ray ambiguous.
  const runsOf=(a,b)=>{const horizontal=Math.floor((a+b)/2)%2===0,margin=Math.min((b-a)/2,1.5/(horizontal?width:height)),state=s=>{const[u,v]=perimeterPoint(Math.max(a+margin,Math.min(b-margin,s)));return selected(u,v);},n=Math.max(1,Math.min(maxSamples,Math.ceil((b-a)*(horizontal?width:height)/stepPx))),out=[];let prev=state(a),start=prev?a:null;
   for(let i=1;i<=n;i++){const t=a+(b-a)*i/n,cur=state(t);if(cur!==prev){let lo=a+(b-a)*(i-1)/n,hi=t;for(let k=0;k<6;k++){const mid=(lo+hi)/2;if(state(mid)===prev)lo=mid;else hi=mid;}const cut=(lo+hi)/2;if(prev){out.push([start,cut]);start=null;}else start=cut;}prev=cur;}
   if(prev)out.push([start,b]);return out;};
  const intervals=[];
  for(const {a,b} of closureIntervals({crossings:edge.crossings,groups:edge.groups,drawn:drawnRanges(original)})){if(cancelled())throw new DOMException('Selection superseded','AbortError');for(const [x,y] of runsOf(a,b))if(y-x>1e-9)intervals.push({a:x,b:y});}
  const closure=closureSegments(intervals);
  if(closure.length){result.snap_paths=joinOutline([...original.map(([a,b,c,d])=>({p:[a,b],q:[c,d],closure:false})),...closure.map(([a,b,c,d])=>({p:[a,b],q:[c,d],closure:true}))]);result.camera_edge_closure=closureReport(intervals,closure,{source:'Contour crossings of the camera-window edge; only stretches where the selected surface is the first visible surface',visibility:'First visible triangle at the window edge belongs to the selected mesh/faces'});}
 }
 return result;
}