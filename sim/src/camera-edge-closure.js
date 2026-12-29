// Camera-window edge closure (display geometry only).
//
// When a selected object leaves the camera image, its contour is cut by the
// image rectangle. The part that is still visible is bounded by the contour AND
// by the window edge, so the temporary outline must run along that edge between
// the points where the contour crosses it.
//
// Nothing here changes an original contour. The original projected boundary
// stays in `paths`; the closure is returned separately (flagged as synthetic)
// and is only merged into the separate `snap_paths` used for drawing.
//
// Space: normalized undistorted camera UV, u right, v down, image = [0,1]².
// The window perimeter is parametrised by s in [0,4]:
//   top    (v=0) s 0..1, u = s            right (u=1) s 1..2, v = s-1
//   bottom (v=1) s 2..3, u = 3-s          left  (u=0) s 3..4, v = 4-s
// Corners sit at integer s, so every interval between breakpoints lies on
// exactly one window edge.

export const EDGE_TOL=1e-6;
const clamp01=x=>Math.max(0,Math.min(1,x));

export function perimeterParam(u,v,tol=EDGE_TOL){
 if(!Number.isFinite(u)||!Number.isFinite(v))return null;
 const inU=u>=-tol&&u<=1+tol,inV=v>=-tol&&v<=1+tol;
 if(Math.abs(v)<=tol&&inU)return clamp01(u);
 if(Math.abs(u-1)<=tol&&inV)return 1+clamp01(v);
 if(Math.abs(v-1)<=tol&&inU)return 2+(1-clamp01(u));
 if(Math.abs(u)<=tol&&inV)return 3+(1-clamp01(v));
 return null;
}
export function perimeterPoint(s){
 s=((s%4)+4)%4;const e=Math.floor(s),f=s-e;
 return e===0?[f,0]:e===1?[1,f]:e===2?[1-f,1]:[0,1-f];
}
// Inward direction of the window edge that contains perimeter parameter s.
const inward=s=>{const e=Math.floor(((s%4)+4)%4);return e===0?[0,1]:e===1?[-1,0]:e===2?[0,-1]:[1,0];};

// Even-odd inside test inside ONE selected part (outer loops and holes); the
// parts are then OR-ed, so two overlapping selected meshes never cancel.
export function insideCoverage(groups,x,y){
 for(const polygons of groups){
  let odd=false;
  for(const poly of polygons)for(let i=0,j=poly.length-1;i<poly.length;j=i++){
   const a=poly[j],b=poly[i];
   if((a[1]>y)!==(b[1]>y)&&x<a[0]+(y-a[1])*(b[0]-a[0])/(b[1]-a[1]))odd=!odd;
  }
  if(odd)return true;
 }
 return false;
}

// Which stretches of the window perimeter belong to the selected surface?
//  crossings : perimeter parameters where a closed contour meets the window
//  groups    : clipped coverage polygons, grouped by selected part
//  drawn     : [s0,s1] stretches of the window edge already traced by a real
//              contour piece (never stroked twice)
// Returns [{a,b}] with 0 <= a < b <= 4; every interval lies on one window edge.
// Without a single contour crossing there is nothing to complete, so a surface
// that merely surrounds the whole view yields no frame-sized rectangle.
export function closureIntervals({crossings=[],groups=[],drawn=[],probe=1e-5}={}){
 if(!crossings.length||!groups.length)return[];
 const marks=[0,1,2,3,4,...crossings,...drawn.flat()].filter(Number.isFinite).map(s=>Math.max(0,Math.min(4,s))).sort((x,y)=>x-y);
 const cuts=[];for(const s of marks)if(!cuts.length||s-cuts.at(-1)>1e-9)cuts.push(s);
 const out=[];
 for(let i=1;i<cuts.length;i++){
  const a=cuts[i-1],b=cuts[i];if(b-a<1e-9)continue;
  const mid=(a+b)/2;if(drawn.some(([x,y])=>mid>=Math.min(x,y)&&mid<=Math.max(x,y)))continue;
  // Probe slightly inside the window so the test never sits on the clipped
  // polygon's own (degenerate) frame-edge bridges.
  const p=perimeterPoint(mid),n=inward(mid);
  if(insideCoverage(groups,p[0]+n[0]*probe,p[1]+n[1]*probe))out.push({a,b});
 }
 return out;
}
export const closureSegments=intervals=>intervals.map(({a,b})=>[...perimeterPoint(a),...perimeterPoint(b)]);

// Stretches of the window edge that a real contour piece already follows.
export function drawnRanges(segments,tol=EDGE_TOL){
 const out=[];
 for(const [u0,v0,u1,v1] of segments){
  const a=perimeterParam(u0,v0,tol),b=perimeterParam(u1,v1,tol);if(a===null||b===null)continue;
  const sameEdge=(Math.abs(u0-u1)<=tol&&(Math.abs(u0)<=tol||Math.abs(u0-1)<=tol))||(Math.abs(v0-v1)<=tol&&(Math.abs(v0)<=tol||Math.abs(v0-1)<=tol));
  if(sameEdge&&Math.abs(a-b)>1e-9)out.push([Math.min(a,b),Math.max(a,b)]);
 }
 return out;
}

// Join real contour pieces and closure pieces into correctly ordered paths.
// Paths start at open ends first (so an open contour is never split mid-way),
// then loops are walked. Closure vertices carry a third element (1) so the
// renderer can keep their stroke inside the window; they are never part of the
// original geometry.
// segments: [{p:[u,v],q:[u,v],closure:boolean}]
export function joinOutline(segments){
 const key=p=>Math.round(p[0]*1e9)+','+Math.round(p[1]*1e9),nodes=new Map(),edges=[];
 for(const s of segments){
  const a=key(s.p),b=key(s.q);if(a===b)continue;
  const e={a,b,pa:s.p,pb:s.q,closure:!!s.closure,used:false};edges.push(e);
  for(const k of [a,b]){if(!nodes.has(k))nodes.set(k,[]);nodes.get(k).push(e);}
 }
 const paths=[],mark=(p,closure)=>closure?[p[0],p[1],1]:[p[0],p[1]];
 const walk=(first,start)=>{
  const path=[];let edge=first,node=start,style=null;
  while(edge&&!edge.used){
   edge.used=true;const forward=edge.a===node,from=forward?edge.pa:edge.pb,to=forward?edge.pb:edge.pa;
   // A change between real contour and closure keeps both vertices: the real
   // crossing point, then the same point moved inside the window for stroking.
   if(!path.length||style!==edge.closure)path.push(mark(from,edge.closure));
   path.push(mark(to,edge.closure));style=edge.closure;
   node=forward?edge.b:edge.a;edge=nodes.get(node).find(e=>!e.used);
  }
  if(path.length>1)paths.push(path);
 };
 for(const [k,list] of nodes)if(list.length===1)for(const e of list)if(!e.used)walk(e,k);
 for(const [k,list] of nodes)if(list.length!==2)for(const e of list)if(!e.used)walk(e,k);
 for(const e of edges)if(!e.used)walk(e,e.a);
 return paths;
}

// One call for the geometry-only case (no visibility step in between).
export function completeOutline({paths=[],segments=[],crossings=[],groups=[]}){
 const drawn=drawnRanges(segments),intervals=closureIntervals({crossings,groups,drawn}),closure=closureSegments(intervals);
 return{intervals,closure,snapPaths:closure.length?joinOutline([...segments.map(([a,b,c,d])=>({p:[a,b],q:[c,d],closure:false})),...closure.map(([a,b,c,d])=>({p:[a,b],q:[c,d],closure:true}))]):paths};
}

// Plain, serialisable description stored beside (never inside) the original paths.
export function closureReport(intervals,segments,extra={}){
 const names=['top','right','bottom','left'];
 return{schema:'robolab-camera-edge-closure-1',synthetic:true,
  note:'Temporary display segments along the camera-window edge. Not object geometry; never used for depth, pose or labels.',
  space:'normalized undistorted camera UV',segments,
  edges:[...new Set(intervals.map(({a,b})=>names[Math.floor((a+b)/2)]))],...extra};
}
