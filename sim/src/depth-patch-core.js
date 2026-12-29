import {depthStatistics,insidePolygon} from './depth-core.js';
import * as T from 'three';

export const PATCH_COUNT=256;
const clamp=n=>Math.max(0,Math.min(1,n));
const intersect=(a,b)=>{const r=[Math.max(a[0],b[0]),Math.max(a[1],b[1]),Math.min(a[2],b[2]),Math.min(a[3],b[3])];return r[2]>r[0]+1e-12&&r[3]>r[1]+1e-12?r:null};
const area=r=>(r[2]-r[0])*(r[3]-r[1]);

// Fixed source-pixel partition. Boundaries are half-open integer pixel ranges;
// every source pixel belongs to exactly one cell, with no crop or row offsets.
export function patchGrid(width,height){
 width=Math.round(width);height=Math.round(height);
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<16||height<16)throw Error('Camera image must be at least 16 × 16 pixels');
 const cells=[],rows=[];
 for(let row=0;row<16;row++){
  const ids=[];
  for(let col=0;col<16;col++){
   const id=row*16+col+1,x0=Math.floor(col*width/16),x1=Math.floor((col+1)*width/16),y0=Math.floor(row*height/16),y1=Math.floor((row+1)*height/16);
   cells.push({id,row:row+1,column:col+1,columns:16,bounds:[x0/width,y0/height,x1/width,y1/height],pixel_bounds:[x0,y0,x1,y1],width_px:x1-x0,height_px:y1-y0});ids.push(id);
  }
  rows.push({columns:16,ids});
 }
 return{count:256,width,height,rows,cells,key:'16x16',coordinate_system:'source image pixels; half-open [x0,y0,x1,y1)'};
}
export function patchAt(grid,u,v){
 if(!Number.isFinite(u)||!Number.isFinite(v)||u<0||u>1||v<0||v>1)return null;
 const x=Math.min(grid.width-1,Math.floor(u*grid.width)),y=Math.min(grid.height-1,Math.floor(v*grid.height));
 const col=Math.min(15,Math.floor(((x+1)*16-1)/grid.width)),row=Math.min(15,Math.floor(((y+1)*16-1)/grid.height));
 return grid.cells[row*16+col];
}
export function fitImageViewport(rect,width,height){
 if(!(rect.width>0&&rect.height>0&&width>0&&height>0))return null;
 const scale=Math.min(rect.width/width,rect.height/height),w=width*scale,h=height*scale,left=rect.left+(rect.width-w)/2,top=rect.top+(rect.height-h)/2;
 return{...rect,left,top,width:w,height:h,bottom:top+h,source_width:width,source_height:height};
}
export function parsePatchIds(text){
 if(!String(text).trim())return[];
 const ids=new Set();
 for(const term of String(text).trim().split(/[\s,;]+/)){
  const m=/^(\d+)(?:-(\d+))?$/.exec(term);if(!m)throw Error('Use patch IDs such as 1, 4, 20-40');
  const a=Number(m[1]),b=Number(m[2]||a);if(a<1||b>PATCH_COUNT||b<a)throw Error('Patch IDs must be 1–256, with ascending ranges');
  for(let id=a;id<=b;id++)ids.add(id);
 }
 return[...ids].sort((a,b)=>a-b);
}
export class PatchSelection{
 constructor(grid){this.grid=grid;this.items=new Map();this.version=0;}
 clear(){this.items.clear();this.version++;}
 setIds(ids){const next=new Map();for(const id of ids){if(!Number.isInteger(id)||id<1||id>PATCH_COUNT)throw Error('Unknown patch ID');next.set(id,{full:true,rects:[]})}this.items=next;this.version++;}
 toggle(id){if(this.items.has(id))this.items.delete(id);else this.items.set(id,{full:true,rects:[]});this.version++;}
 selectRectangle(bounds,operation='add'){
  const box=[clamp(Math.min(bounds[0],bounds[2])),clamp(Math.min(bounds[1],bounds[3])),clamp(Math.max(bounds[0],bounds[2])),clamp(Math.max(bounds[1],bounds[3]))];
  if(operation==='replace')this.items.clear();
  for(const cell of this.grid.cells){const clipped=intersect(cell.bounds,box);if(!clipped)continue;
   if(operation==='remove'){this.items.delete(cell.id);continue;}
   const old=this.items.get(cell.id);if(old?.full)continue;
   const rects=old?.rects||[];
   if(!rects.some(r=>r.every((v,i)=>Math.abs(v-clipped[i])<1e-12)))rects.push(clipped);
   this.items.set(cell.id,{full:area(clipped)>=area(cell.bounds)-1e-12,rects});
  }
  this.version++;
 }
 reflow(grid){
  if(this.grid.key===grid.key){this.grid=grid;return;}
  const regions=[];for(const [id,item]of this.items)regions.push(...(item.full?[this.grid.cells[id-1].bounds]:item.rects));
  this.grid=grid;this.items.clear();for(const region of regions)this.selectRectangle(region);this.version++;
 }
 snapshot(){return[...this.items].sort((a,b)=>a[0]-b[0]).map(([id,item])=>({id,full:item.full,rects:item.rects.map(r=>[...r])}));}
}
export function patchCalibration(input={}){
 const s={enabled:false,width_cm:54.4,height_cm:54.4,...input};
 if(typeof s.enabled!=='boolean'||![s.width_cm,s.height_cm].every(v=>Number.isFinite(v)&&v>0&&v<=1e7))throw Error('Reference plane width and height must be positive centimetre values');
 return s;
}
export function patchReference(cell,calibration){return calibration.enabled?{reference_width_cm:(cell.bounds[2]-cell.bounds[0])*calibration.width_cm,reference_height_cm:(cell.bounds[3]-cell.bounds[1])*calibration.height_cm}:{};}
// V15.10.22 r45: every patch has ONE fixed 9 x 9 lattice of dot places, spread over the whole patch (not over the part a
// shape covers). Any dot count takes its dots from this lattice in one fixed coarse-to-fine order: the centre, then the
// 3 x 3 grid, then the remaining places, each next one as far as possible from those already taken. So the dots of a
// smaller count are always among the dots of a larger count (raise the count and the old dots stay; lower it and some go),
// 1 dot is the patch centre and 9 dots are the 3 x 3 grid exactly as before, and two regions that share a patch use the
// same places, so one ray serves both (samplePatchBatch `rays`). Only places inside the selected part of the patch count.
export const PATCH_LATTICE=9;
export const LATTICE_ORDER=(()=>{const N=PATCH_LATTICE,c=(N-1)/2,order=[[c,c]],taken=new Set([c*N+c]);
 const spread=pool=>{while(pool.length){let best=0,score=-1,tie=Infinity;for(let i=0;i<pool.length;i++){const[x,y]=pool[i],d=Math.min(...order.map(([a,b])=>(a-x)**2+(b-y)**2)),t=(x-c)**2+(y-c)**2;if(d>score||d===score&&t<tie){best=i;score=d;tie=t}}const p=pool.splice(best,1)[0];order.push(p);taken.add(p[1]*N+p[0])}};
 const third=[1,4,7];spread(third.flatMap(y=>third.map(x=>[x,y])).filter(([x,y])=>!taken.has(y*N+x)));
 const rest=[];for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(!taken.has(y*N+x))rest.push([x,y]);spread(rest);
 return order.map(([x,y])=>({x,y,key:y*N+x}))})();
// r47: inside each patch the lattice places are taken in a fixed RANDOM order: a shuffle seeded by the patch number, so
// every patch has its own scattered pattern, but the same one every time. Raising the count keeps the earlier dots, and
// regions that share a patch still share its dots. Each dot carries its rank in the patch (`dot`, 0, 1, 2 …), which
// gives it a fixed colour on screen.
const PATCH_ORDERS=new Map();
export function patchOrder(id){let o=PATCH_ORDERS.get(id);if(o)return o;let a=(Math.imul(id|0,2654435761)^0x9e3779b9)|0;const rnd=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
 o=LATTICE_ORDER.map(p=>p).sort((p,q)=>p.key-q.key);for(let i=o.length-1;i>0;i--){const j=Math.floor(rnd()*(i+1));[o[i],o[j]]=[o[j],o[i]]}PATCH_ORDERS.set(id,o);return o}
// 'p50' -> 50 (a percentage mode), anything else -> 0
export const patchPercent=mode=>{const m=/^p(\d{1,3})$/.exec(String(mode));const n=m?Number(m[1]):0;return n>=1&&n<=100?n:0};
// r70: "Minimum dots per patch". The dots of a patch follow the count (or %) as before, so a patch the region covers only partly gets fewer;
// with a minimum M, such a patch is topped up to M dots on the region (never more than a full patch gets). The extra dots are the patch's remaining
// lattice places inside the region, then places from a fixed, evenly spread sequence (R2 points) inside the region's part of the patch, so a thin
// sliver still gets its M dots, in the same places every time.
const R2A=.7548776662466927,R2B=.5698402909980532,EXTRA_TRIES=6000;
export function* patchCandidates(cell,selection,layout='uniform',n=9,adaptive=false){
 const regions=selection.full?[cell.bounds]:selection.rects.map(r=>intersect(cell.bounds,r)).filter(Boolean);if(!regions.length)return;
 const [x0,y0,x1,y1]=cell.bounds,N=PATCH_LATTICE,inside=(u,v)=>regions.some(r=>u>=r[0]&&u<=r[2]&&v>=r[1]&&v<=r[3])&&(!selection.polygon||insidePolygon(u,v,selection.polygon));
 if(layout==='uniform'){for(const p of(n===25&&adaptive?adaptiveFirst(gridPlaces(25)):gridPlaces(n))){const u=x0+p.fx*(x1-x0),v=y0+p.fy*(y1-y0);if(inside(u,v))yield{u,v,lattice:null,grid:true,key:p.key,centrality:Math.hypot(p.fx-.5,p.fy-.5)}}}
 else for(const p of orderFor(cell.id,layout)){const u=x0+(p.x+.5)/N*(x1-x0),v=y0+(p.y+.5)/N*(y1-y0);if(inside(u,v))yield{u,v,lattice:[p.x,p.y],key:p.key,centrality:Math.abs(p.x-(N-1)/2)+Math.abs(p.y-(N-1)/2)}}
 const bx0=Math.min(...regions.map(r=>r[0])),by0=Math.min(...regions.map(r=>r[1])),bx1=Math.max(...regions.map(r=>r[2])),by1=Math.max(...regions.map(r=>r[3]));
 const s0=((cell.id*2654435761)>>>0)/4294967296,s1=((cell.id*40503+12345)>>>0)%65536/65536;
 for(let i=1;i<=EXTRA_TRIES;i++){const fu=(s0+i*R2A)%1,fv=(s1+i*R2B)%1,u=bx0+fu*(bx1-bx0),v=by0+fv*(by1-by0);if(inside(u,v))yield{u,v,lattice:null,key:'r'+u.toFixed(7)+','+v.toFixed(7),centrality:9}}
}
// dots a FULL patch gets (count mode), or each object in a full patch (% mode): the cap of the minimum
export const patchFullCount=mode=>{const pct=patchPercent(mode);return pct?Math.max(1,Math.ceil(pct/100*PATCH_LATTICE*PATCH_LATTICE)):Math.min(LATTICE_ORDER.length,mode==='adaptive'?25:Number(mode))};
export const patchMinimum=(mode,minDots)=>Math.max(0,Math.min(Math.round(Number(minDots)||0),patchFullCount(mode)));
// r72: dot LAYOUT. 'uniform' (the default): N dots form an even grid over the patch, the same in every patch: ceil(sqrt N) columns, rows to fit, each dot
// in the middle of its cell, a short last row centred (16 -> 4 x 4, 10 -> 4 + 4 + 2, 9 -> 3 x 3, 1 -> the centre). A patch the region covers only partly
// keeps the grid dots inside the region (so it gets fewer, evenly spread), topped up by the minimum. 'random': the patch's own fixed random order of its
// 9 x 9 places (r47), as before.
export const orderFor=(id,layout='uniform')=>layout==='random'?patchOrder(id):LATTICE_ORDER;
export function gridPlaces(n){n=Math.max(1,Math.round(n));const cols=Math.ceil(Math.sqrt(n)),rows=Math.ceil(n/cols),out=[];
 for(let r=0;r<rows;r++){const k=r<rows-1?cols:n-cols*(rows-1),off=(cols-k)/2;for(let c=0;c<k;c++)out.push({fx:(c+off+.5)/cols,fy:(r+.5)/rows,key:'g'+n+':'+(out.length),even:r%2===0&&c%2===0})}return out}
// adaptive in the uniform layout: of the 5 x 5 grid, the even 3 x 3 sub-grid (every other row and column) comes first, so the 9 dots adaptive checks
// first are spread over the whole patch, not the top two rows
const adaptiveFirst=list=>[...list.filter(p=>p.even),...list.filter(p=>!p.even)];
export function patchPositions(cell,selection,mode,minDots=0,layout='uniform'){
 const own=patchPositionsBase(cell,selection,mode,layout),need=patchMinimum(mode,minDots);if(own.length>=need)return own;
 const used=new Set(own.map(p=>String(p.key))),out=own.slice();
 for(const p of patchCandidates(cell,selection,layout,patchFullCount(mode))){if(out.length>=need)break;if(used.has(String(p.key)))continue;used.add(String(p.key));out.push({...p,dot:out.length,priority:1,topped:true})}
 return out;
}
function patchPositionsBase(cell,selection,mode,layout='uniform'){
 if(layout==='uniform'){const out=[];for(const p of patchCandidates(cell,selection,'uniform',patchFullCount(mode),mode==='adaptive')){if(!p.grid){if(!out.length)out.push({...p,dot:0,priority:0});break}out.push({...p,dot:out.length,priority:out.length<9?0:1})}return out}   // the grid dots inside the region; at least one dot if the region is in the patch
 const regions=selection.full?[cell.bounds]:selection.rects.map(r=>intersect(cell.bounds,r)).filter(Boolean);if(!regions.length)return[];
 // r65: mode 'p<N>' keeps N % of the patch's places that lie inside the selected shape (rounded up, at least 1): the same density on a thin
 // line as on a whole patch. Places are still taken in the patch's fixed order, so a higher % keeps every dot of a lower one.
 const pct=patchPercent(mode),[x0,y0,x1,y1]=cell.bounds,N=PATCH_LATTICE,positions=[];
 const count=pct?Math.max(1,Math.ceil(pct/100*orderFor(cell.id,layout).filter(p=>{const u=x0+(p.x+.5)/N*(x1-x0),v=y0+(p.y+.5)/N*(y1-y0);return regions.some(r=>u>=r[0]&&u<=r[2]&&v>=r[1]&&v<=r[3])&&(!selection.polygon||insidePolygon(u,v,selection.polygon))}).length)):Math.min(LATTICE_ORDER.length,mode==='adaptive'?25:Number(mode));
 // r47: a patch's dots are the first `count` places of its random order; a patch the shape only partly covers keeps those of
 // them that lie inside the shape (so edges are no denser than the middle), and at least one dot if any place is inside.
 const order=orderFor(cell.id,layout);for(let i=0;i<order.length;i++){const p=order[i];if(pct?positions.length>=count:i>=count&&positions.length)break;
  const u=x0+(p.x+.5)/N*(x1-x0),v=y0+(p.y+.5)/N*(y1-y0);
  if(!regions.some(r=>u>=r[0]&&u<=r[2]&&v>=r[1]&&v<=r[3])||selection.polygon&&!insidePolygon(u,v,selection.polygon))continue;
  positions.push({u,v,lattice:[p.x,p.y],key:p.key,dot:positions.length,priority:positions.length<9?0:1,centrality:Math.abs(p.x-(N-1)/2)+Math.abs(p.y-(N-1)/2)});
 }
 return positions;
}
const defaultYield=()=>new Promise(resolve=>setTimeout(resolve,0));
// One query and camera must remain frozen for the entire batch, including
// yields. Values are actual triangle hits; patch-wide statistics are sampled
// estimates, never copied from neighbours or inferred from reference cm.
export async function samplePatchBatch(query,camera,grid,selections,{mode='9',targetMeshId=null,targetMeshIds=null,acceptHit=()=>true,simTime=0,calibration=patchCalibration(),cancelled=()=>false,onProgress=()=>{},budgetMs=2,yieldFrame=defaultYield,now=()=>performance.now(),probes=false,rays=null,minDots=0,layout='uniform'}={}){
 if(mode!=='adaptive'&&!patchPercent(mode)&&(!Number.isInteger(Number(mode))||Number(mode)<1||Number(mode)>64))throw Error('Unknown patch sample mode; use 1–64 samples, 1–100 % or adaptive');
 const started=now(),patches=[],samples=[],probeList=probes?[]:null;let attempted=0,reused=0,slice=started,queryMs=0;   // V15.10.22 r44: probeList only exists while "Show depth sample points" is on
 const check=()=>{if(cancelled())throw new DOMException('Patch selection changed','AbortError');};
 for(const selection of selections){
  check();const cell=grid.cells[selection.id-1];if(!cell)throw Error('Unknown patch ID');
  // r72: in the uniform layout a % works as an even grid of that % of 81 dots (each object gets about that share of its area), topped up by the minimum
  const pct=layout==='uniform'?0:patchPercent(mode);let positions=patchPositions(cell,selection,pct?'p100':mode,pct?0:minDots,layout);const hits=[],groups=new Map();let tries=0,excluded=0,missed=0;
  // r67: "Keep N % of dots" is per OBJECT per patch: every place of the patch inside the region is cast once (reused like any ray), the hits are grouped
  // by the object (mesh) they land on, and of each object's places the first N % in the patch's fixed order are kept (rounded up, at least 1).
  // The other rays only decide how many places each object has; they are not samples. A % above 0 never keeps a place of another object for this one.
  let keep=null,objectPlaces=null;
  if(pct){const cast=[];for(const position of positions){check();const rayKey=rays?cell.id+':'+position.key:null;let hit;if(rays&&rays.has(rayKey)){hit=rays.get(rayKey);reused++}else{const t=now();hit=query.point(camera,position.u,position.v);queryMs+=now()-t;attempted++;if(rays)rays.set(rayKey,hit)}cast.push(hit);
     if(now()-slice>=budgetMs){onProgress({completed:patches.length,total:selections.length,attempted});await yieldFrame();slice=now();check();}}
   const per=new Map();positions.forEach((position,i)=>{const hit=cast[i];if(!hit||targetMeshId&&hit.mesh_id!==targetMeshId||targetMeshIds&&!targetMeshIds.includes(hit.mesh_id)||!acceptHit(hit))return;if(!per.has(hit.mesh_id))per.set(hit.mesh_id,[]);per.get(hit.mesh_id).push(i)});
   keep=new Set();objectPlaces={};for(const[id,list]of per){objectPlaces[id]=list.length;list.slice(0,Math.max(1,Math.ceil(pct/100*list.length))).forEach(i=>keep.add(i))}
   // r70: an object with fewer kept dots than the minimum is topped up with the patch's extra places that land on it (cast as needed)
   const need=patchMinimum(mode,minDots),short=()=>[...per].filter(([id,list])=>list.filter(i=>keep.has(i)).length<need);
   if(need&&short().length){const seen=new Set(positions.map(p=>String(p.key)));let extra=0;
    for(const position of patchCandidates(cell,selection,layout,patchFullCount(mode))){if(seen.has(String(position.key)))continue;if(!short().length||++extra>Math.max(200,need*12))break;   // at most 200 (or 12 per wanted dot) extra rays, only while an object is still shortcheck();
     const rayKey=cell.id+':'+position.key;let hit;if(rays&&rays.has(rayKey)){hit=rays.get(rayKey);reused++}else{const t=now();hit=query.point(camera,position.u,position.v);queryMs+=now()-t;attempted++;if(rays)rays.set(rayKey,hit)}
     const i=positions.length;positions.push({...position,dot:i,topped:true});cast.push(hit);
     if(hit&&!(targetMeshId&&hit.mesh_id!==targetMeshId||targetMeshIds&&!targetMeshIds.includes(hit.mesh_id))&&acceptHit(hit)){if(!per.has(hit.mesh_id)){per.set(hit.mesh_id,[]);objectPlaces[hit.mesh_id]=0}const l=per.get(hit.mesh_id);l.push(i);if(l.filter(k=>keep.has(k)).length<need)keep.add(i)}}}
   rays??=new Map();positions.forEach((position,i)=>rays.set(cell.id+':'+position.key,cast[i]));   // the loop below reads them back (no second cast)
  }
  for(const [index,position] of positions.entries()){
   if(keep&&!keep.has(index)){const h=rays.get(cell.id+':'+position.key);if(!h)missed++;else if(!objectPlaces[h.mesh_id])excluded++;if(probeList)probeList.push([cell.id,position.u,position.v,!h?0:2]);continue}
   check();const rayKey=rays?cell.id+':'+position.key:null;let hit;if(rays&&rays.has(rayKey)){hit=rays.get(rayKey);if(!keep)reused++}else{const t=now();hit=query.point(camera,position.u,position.v);queryMs+=now()-t;attempted++;if(rays)rays.set(rayKey,hit)}tries++;
   const rejected=!!hit&&(targetMeshId&&hit.mesh_id!==targetMeshId||targetMeshIds&&!targetMeshIds.includes(hit.mesh_id)||!acceptHit(hit));if(probeList)probeList.push([cell.id,position.u,position.v,!hit?0:rejected?2:1]);
   if(!hit)missed++;else if(rejected)excluded++;else{hits.push(hit);let group=groups.get(hit.mesh_id);if(!group){group={mesh_id:hit.mesh_id,surface:hit.surface,samples:[]};groups.set(hit.mesh_id,group)}group.samples.push(hit);samples.push({patch_id:cell.id,dot:position.dot,...hit});}
   if(mode==='adaptive'&&tries===9&&groups.size===1&&hits.length===9){
    const depths=hits.map(h=>h.z_depth_m),low=Math.min(...depths),high=Math.max(...depths);
    if(high-low<=Math.max(.005,(high+low)*.005))break;
   }
   if(now()-slice>=budgetMs){onProgress({completed:patches.length,total:selections.length,attempted});await yieldFrame();slice=now();check();}
  }
  const surfaces=[...groups.values()].map(g=>({mesh_id:g.mesh_id,surface:g.surface,...depthStatistics(g.samples)}));
  const status=!tries?'no_samples':surfaces.length>1?'mixed':surfaces.length?'valid':targetMeshId||targetMeshIds?'no_target_samples':'no_hit';
  patches.push({patch_id:cell.id,row:cell.row,column:cell.column,bounds:cell.bounds,pixel_bounds:cell.pixel_bounds,selected_regions:selection.full?[cell.bounds]:selection.rects,attempted_samples:tries,valid_samples:hits.length,excluded_surface_samples:excluded,no_hit_samples:missed,sample_support:tries?hits.length/tries:0,status,surfaces,...(objectPlaces?{object_places:objectPlaces,keep_percent:pct}:{}),...(minDots?{minimum_dots:patchMinimum(mode,minDots)}:{}),range:surfaces.length===1?surfaces[0].range:null,z_depth:surfaces.length===1?surfaces[0].z_depth:null,...patchReference(cell,calibration)});
 }
 check();onProgress({completed:patches.length,total:selections.length,attempted});
 return{schema:'robolab-depth-patches-2',sim_time_s:simTime,viewport_px:[grid.width,grid.height],grid_count:PATCH_COUNT,grid_rows:grid.rows.map(r=>r.columns),selected_patch_ids:selections.map(s=>s.id),sample_mode:mode,method:'Frozen visible-triangle samples; per-mesh sampled statistics',coordinate_image:'Undistorted camera render before RGB lens distortion, blur and camera-freeze effects',target_mesh_id:targetMeshId,target_mesh_ids:targetMeshIds,source_image_px:[grid.width,grid.height],calibration,attempted_samples:attempted,reused_samples:reused,sample_lattice:PATCH_LATTICE+' x '+PATCH_LATTICE+' fixed places per patch',dot_layout:layout,valid_samples:samples.length,query_ms:queryMs,elapsed_ms:now()-started,statistics_are_estimates:true,patches,samples,...(probeList?{probes:probeList}:{})};
}
const quote=value=>'"'+String(value??'').replaceAll('"','""')+'"';
export function patchCSV(batch){
 const header='batch_id,region_id,region_label,sim_time_s,sampled_at_iso,patch_id,row,column,status,mesh_id,surface,attempted_samples,valid_samples,patch_sample_support,surface_sample_support,range_median_m,z_median_m,range_min_sample_m,range_max_sample_m,z_min_sample_m,z_max_sample_m,reference_width_cm,reference_height_cm,statistics_are_estimates,x0_px,y0_px,x1_exclusive_px,y1_exclusive_px,source_width_px,source_height_px,source_frame_index';
 return[header,...(batch?.patches||[]).flatMap(p=>(p.surfaces.length?p.surfaces:[{}]).map(s=>[batch.id??'',p.region_id??batch.region_id??'',quote(p.region_label??batch.region_label),batch.sim_time_s,quote(batch.sampled_at_iso),p.patch_id,p.row,p.column,p.status,quote(s.mesh_id),quote(s.surface),p.attempted_samples,s.count??0,p.sample_support,p.attempted_samples?(s.count||0)/p.attempted_samples:0,s.range?.median_m??'',s.z_depth?.median_m??'',s.range?.min_m??'',s.range?.max_m??'',s.z_depth?.min_m??'',s.z_depth?.max_m??'',p.reference_width_cm??'',p.reference_height_cm??'',true,...(p.pixel_bounds||['','','','']),batch.viewport_px[0],batch.viewport_px[1],batch.source_frame_index??''].join(',')))].join('\n');
}
export function patchSamplesCSV(batch){return['batch_id,region_id,region_label,sim_time_s,patch_id,u,v,range_m,z_depth_m,mesh_id,surface,world_x_m,world_y_m,world_z_m,source_frame_index,source_width_px,source_height_px,image_x_continuous_px,image_y_continuous_px,dot',...(batch?.samples||[]).map(s=>[batch.id,s.region_id??batch.region_id??'',quote(s.region_label??batch.region_label),batch.sim_time_s,s.patch_id,s.u,s.v,s.range_m,s.z_depth_m,quote(s.mesh_id),quote(s.surface),...s.world_xyz_m,batch.source_frame_index??'',batch.viewport_px[0],batch.viewport_px[1],s.u*batch.viewport_px[0],s.v*batch.viewport_px[1],s.dot??''].join(','))].join('\n');}

// Several separate outlines (an object whose silhouette has disconnected parts): union of the touched patches.
export function regionPatchSelectionsMulti(grid,polygons,ids=null){
 const list=(polygons||[]).filter(p=>p?.length>2);if(list.length<2)return list.length?regionPatchSelections(grid,list[0],ids):[];
 const merged=new Map();for(const polygon of list)for(const s of regionPatchSelections(grid,polygon,ids)){const old=merged.get(s.id);if(!old)merged.set(s.id,s);else{old.rects.push(...s.rects);old.polygon=null}}
 return[...merged.values()];
}
// Robust fallback: a patch is used when the polygon passes through it (vertex inside, or any of 7 x 7 sample points inside).
function polygonCellSelections(grid,polygon,ids=null){
 const out=[];
 for(const cell of grid.cells){
  if(ids&&!ids.has(cell.id))continue;const[x0,y0,x1,y1]=cell.bounds;let hit=polygon.some(p=>p[0]>=x0&&p[0]<=x1&&p[1]>=y0&&p[1]<=y1);
  for(let i=0;i<7&&!hit;i++)for(let j=0;j<7&&!hit;j++)hit=insidePolygon(x0+(x1-x0)*(i+.5)/7,y0+(y1-y0)*(j+.5)/7,polygon);
  if(hit)out.push({id:cell.id,full:false,rects:[[x0,y0,x1,y1]],polygon});
 }
 return out;
}
export function regionPatchSelections(grid,polygon,ids=null){
 if(!Array.isArray(polygon)||polygon.length<3)return[];
 const poly=polygon.map(p=>new T.Vector2(...p)),triangles=T.ShapeUtils.triangulateShape(poly,[]),out=[];
 if(!triangles.length)return polygonCellSelections(grid,polygon,ids);   // the triangulator rejects duplicate / self-touching points
 const clip=(points,axis,limit,greater)=>{const result=[];for(let i=0;i<points.length;i++){const a=points[i],b=points[(i+1)%points.length],da=(a[axis]-limit)*(greater?1:-1),db=(b[axis]-limit)*(greater?1:-1);if(da>=-1e-12)result.push(a);if((da<0)!==(db<0)){const t=da/(da-db);result.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t])}}return result;};
 for(const cell of grid.cells){
  if(ids&&!ids.has(cell.id))continue;const pieces=[];
  for(const tri of triangles){let p=tri.map(i=>polygon[i]);for(const[axis,limit,greater]of [[0,cell.bounds[0],true],[0,cell.bounds[2],false],[1,cell.bounds[1],true],[1,cell.bounds[3],false]])p=clip(p,axis,limit,greater);
   const signed=p.reduce((n,a,i)=>{const b=p[(i+1)%p.length];return n+a[0]*b[1]-b[0]*a[1]},0);if(p.length>2&&Math.abs(signed)>1e-12)pieces.push(p);
  }
  if(pieces.length){const pts=pieces.flat(),rect=[Math.min(...pts.map(p=>p[0])),Math.min(...pts.map(p=>p[1])),Math.max(...pts.map(p=>p[0])),Math.max(...pts.map(p=>p[1]))];out.push({id:cell.id,full:false,rects:[rect],polygon});}
 }
 return out;
}
