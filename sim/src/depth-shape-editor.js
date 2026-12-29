// Freehand and Bezier outline tools for the depth region selection.
// Everything the depth pipeline consumes is a closed polygon of normalised [u,v] points, so these tools only have to
// produce one: the outline is edited as Bezier anchors (corner or smooth, with handles) and flattened on demand.

import {autoAdjust,polygonToAnchors} from './outline-adjust.js';

export const KAPPA=0.5522847498;           // circle-to-cubic constant used by the ellipse preset
export const MAX_POLYGON_POINTS=360;      // keeps sampling, triangulation and exports fast
const clamp01=v=>Math.min(1,Math.max(0,v));
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
const copyAnchor=a=>({p:[...a.p],i:a.i?[...a.i]:null,o:a.o?[...a.o]:null,smooth:!!a.smooth});

// ---------- Bezier flattening ----------
function flatness(p0,c1,c2,p1){
 const dx=p1[0]-p0[0],dy=p1[1]-p0[1],len=Math.hypot(dx,dy);
 if(len<1e-9)return Math.max(dist(p0,c1),dist(p0,c2));
 return Math.max(Math.abs((c1[0]-p0[0])*dy-(c1[1]-p0[1])*dx),Math.abs((c2[0]-p0[0])*dy-(c2[1]-p0[1])*dx))/len;
}
export function flattenCubic(p0,c1,c2,p1,tolerance=.0012,out=[],depth=0){
 if(depth>=12||flatness(p0,c1,c2,p1)<=tolerance){out.push(p1);return out}
 const a=lerp(p0,c1,.5),b=lerp(c1,c2,.5),c=lerp(c2,p1,.5),d=lerp(a,b,.5),e=lerp(b,c,.5),m=lerp(d,e,.5);
 flattenCubic(p0,a,d,m,tolerance,out,depth+1);flattenCubic(m,e,c,p1,tolerance,out,depth+1);return out;
}
export function segmentControls(a,b){return[a.o||a.p,b.i||b.p]}
// Flatten anchors ({p,i,o}) to a polygon. Straight segments stay straight, curved ones are subdivided adaptively.
export function anchorsToPolygon(anchors,{closed=true,tolerance=.0012}={}){
 if(!anchors.length)return[];const out=[[...anchors[0].p]],n=anchors.length,last=closed?n:n-1;
 for(let k=0;k<last;k++){const a=anchors[k],b=anchors[(k+1)%n];if(!a.o&&!b.i){out.push([...b.p]);continue}const[c1,c2]=segmentControls(a,b);flattenCubic(a.p,c1,c2,b.p,tolerance,out)}
 if(closed&&out.length>1&&dist(out[0],out[out.length-1])<1e-9)out.pop();
 return out.map(p=>[clamp01(p[0]),clamp01(p[1])]);
}
// Split the segment after anchor k at t (de Casteljau). The outline keeps exactly the same shape.
export function splitSegment(anchors,k,t=.5,closed=true){
 const n=anchors.length,a=anchors[k],b=anchors[(k+1)%n],[c1,c2]=segmentControls(a,b);
 const curved=!!(a.o||b.i),ab=lerp(a.p,c1,t),bc=lerp(c1,c2,t),cd=lerp(c2,b.p,t),abc=lerp(ab,bc,t),bcd=lerp(bc,cd,t),mid=lerp(abc,bcd,t);
 const made={p:mid,i:curved?abc:null,o:curved?bcd:null,smooth:curved};
 if(curved){a.o=ab;b.i=cd}
 const at=k+1;anchors.splice(at,0,made);return at;
}
export function segmentDistance(p,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy,t=l2?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l2)):0;return{d:Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t),t}}

// ---------- freehand ----------
export function simplifyRDP(points,tolerance){
 if(points.length<3)return points.map(p=>[...p]);
 const keep=new Uint8Array(points.length);keep[0]=keep[points.length-1]=1;const stack=[[0,points.length-1]];
 while(stack.length){const[s,e]=stack.pop();let max=-1,index=-1;for(let i=s+1;i<e;i++){const d=segmentDistance(points[i],points[s],points[e]).d;if(d>max){max=d;index=i}}if(max>tolerance&&index>0){keep[index]=1;stack.push([s,index],[index,e])}}
 return points.filter((p,i)=>keep[i]).map(p=>[...p]);
}
// Give anchor k automatic smooth handles (Catmull-Rom). Sharp turns stay corners.
export function autoHandles(anchors,k,closed=true,{cornerDeg=62,tension=1/6}={}){
 const n=anchors.length,a=anchors[k],prev=anchors[closed?(k+n-1)%n:Math.max(0,k-1)],next=anchors[closed?(k+1)%n:Math.min(n-1,k+1)];
 if(!closed&&(k===0||k===n-1)||n<3){a.i=a.o=null;a.smooth=false;return}
 const v1=[a.p[0]-prev.p[0],a.p[1]-prev.p[1]],v2=[next.p[0]-a.p[0],next.p[1]-a.p[1]],l1=Math.hypot(...v1),l2=Math.hypot(...v2);
 if(l1<1e-9||l2<1e-9){a.i=a.o=null;a.smooth=false;return}
 const turn=Math.acos(Math.max(-1,Math.min(1,(v1[0]*v2[0]+v1[1]*v2[1])/(l1*l2))))*180/Math.PI;
 if(turn>cornerDeg){a.i=a.o=null;a.smooth=false;return}
 const dir=[next.p[0]-prev.p[0],next.p[1]-prev.p[1]],dl=Math.hypot(...dir)||1,u=[dir[0]/dl,dir[1]/dl];
 // handle length follows each neighbour's distance so tight bends do not overshoot
 a.o=[a.p[0]+u[0]*l2*tension*2,a.p[1]+u[1]*l2*tension*2];a.i=[a.p[0]-u[0]*l1*tension*2,a.p[1]-u[1]*l1*tension*2];a.smooth=true;
}
export function fitStroke(stroke,{tolerance=.006,smooth=true}={}){
 let pts=stroke.map(p=>[...p]);while(pts.length>3&&dist(pts[0],pts[pts.length-1])<tolerance*4)pts.pop();   // a loop that nearly meets itself
 pts=simplifyRDP(pts,tolerance);while(pts.length>48){tolerance*=1.4;pts=simplifyRDP(pts,tolerance)}
 const anchors=pts.map(p=>({p:[clamp01(p[0]),clamp01(p[1])],i:null,o:null,smooth:false}));
 if(smooth)anchors.forEach((_,k)=>autoHandles(anchors,k,true));
 return anchors;
}

// ---------- presets ----------
export function rectangleAnchors(x0,y0,x1,y1){return[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(p=>({p,i:null,o:null,smooth:false}))}
export function ellipseAnchors(cx,cy,rx,ry){
 const k=KAPPA;return[
  {p:[cx,cy-ry],i:[cx-rx*k,cy-ry],o:[cx+rx*k,cy-ry],smooth:true},{p:[cx+rx,cy],i:[cx+rx,cy-ry*k],o:[cx+rx,cy+ry*k],smooth:true},
  {p:[cx,cy+ry],i:[cx+rx*k,cy+ry],o:[cx-rx*k,cy+ry],smooth:true},{p:[cx-rx,cy],i:[cx-rx,cy+ry*k],o:[cx-rx,cy-ry*k],smooth:true}];
}

// ---------- validation ----------
export function polygonArea(poly){let s=0;for(let i=0,j=poly.length-1;i<poly.length;j=i++)s+=(poly[j][0]+poly[i][0])*(poly[j][1]-poly[i][1]);return Math.abs(s)/2}
function orient(a,b,c){return(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])}
function crosses(a,b,c,d){const o1=orient(a,b,c),o2=orient(a,b,d),o3=orient(c,d,a),o4=orient(c,d,b);return o1*o2<-1e-14&&o3*o4<-1e-14}
export function isSimplePolygon(poly){
 const n=poly.length;if(n<3)return false;
 for(let i=0;i<n;i++){const a=poly[i],b=poly[(i+1)%n];for(let j=i+2;j<n;j++){if(i===0&&j===n-1)continue;if(crosses(a,b,poly[j],poly[(j+1)%n]))return false}}
 return true;
}
// Final polygon for the depth pipeline: flattened, de-duplicated, capped in size, validated.
export function buildRegionPolygon(anchors,{closed=true,viewW=1,viewH=1,minAreaPx=16}={}){
 if(anchors.length<3)return{error:'Add at least three points to outline an area.'};
 let tol=.0012,poly=anchorsToPolygon(anchors,{closed,tolerance:tol});
 poly=poly.filter((p,i)=>!i||dist(p,poly[i-1])>1e-6);
 while(poly.length>MAX_POLYGON_POINTS&&tol<.02){tol*=1.5;poly=anchorsToPolygon(anchors,{closed,tolerance:tol}).filter((p,i,a)=>!i||dist(p,a[i-1])>1e-6)}
 if(poly.length<3)return{error:'The outline collapsed to a line. Spread the points out.'};
 if(!isSimplePolygon(poly))return{error:'The outline crosses itself. Drag a point so the edges no longer cross.'};
 if(polygonArea(poly)*viewW*viewH<minAreaPx)return{error:'The outline is too small to measure. Make it larger.'};
 return{polygon:poly};
}

// ---------- interactive editor ----------
const HIT_PX=10,CLOSE_PX=12,SEGMENT_PX=7,STROKE_STEP_PX=2.5,CLICK_PX=4,MAX_HISTORY=40,SNAP_PX=5;
export function createShapeEditor({onMeasure,onStatus=()=>{},redraw=()=>{},tolerance=.0012}={}){
 let mode='curve',anchors=[],closed=false,sel=-1,drag=null,stroke=null,hover=null,view={width:1,height:1},measured=false,history=[],rectLock=false,guides=[],imageSize=null,serial=0,tag=null,pal={line:'#2ef2c5',soft:'#2ef2c577',mid:'#2ef2c588',fill:'rgba(46,242,197,.16)',done:'rgba(46,242,197,.10)',handle:'#ffc465'};
 const snapshot=()=>({anchors:anchors.map(copyAnchor),closed,sel,rectLock,tag});
 const remember=()=>{history.push(snapshot());if(history.length>MAX_HISTORY)history.shift()};
 const restore=s=>{anchors=s.anchors.map(copyAnchor);closed=s.closed;rectLock=!!s.rectLock;tag=s.tag??null;sel=Math.min(s.sel,anchors.length-1);measured=false};
 const norm=(e,r)=>[clamp01((e.clientX-r.left)/r.width),clamp01((e.clientY-r.top)/r.height)];
 const px=(a,b)=>Math.hypot((a[0]-b[0])*view.width,(a[1]-b[1])*view.height);
 const say=t=>onStatus(t);
 function hit(p){
  // handles of the selected anchor first (they sit on top), then anchors, last-drawn first
  if(sel>=0&&anchors[sel]){const a=anchors[sel];if(a.o&&px(p,a.o)<=HIT_PX)return{type:'o',index:sel};if(a.i&&px(p,a.i)<=HIT_PX)return{type:'i',index:sel}}
  for(let k=anchors.length-1;k>=0;k--)if(px(p,anchors[k].p)<=HIT_PX)return{type:'anchor',index:k};
  return null;
 }
 function segmentHit(p){
  const n=anchors.length;if(!n)return null;const last=closed?n:n-1,W=view.width,H=view.height,P=[p[0]*W,p[1]*H];let best=null;
  for(let k=0;k<last;k++){
   const a=anchors[k],b=anchors[(k+1)%n],poly=!a.o&&!b.i?[a.p,b.p]:flattenCubic(a.p,...segmentControls(a,b),b.p,.002,[[...a.p]]),pp=poly.map(q=>[q[0]*W,q[1]*H]);
   for(let i=0;i<pp.length-1;i++){const s=segmentDistance(P,pp[i],pp[i+1]);if(s.d<=SEGMENT_PX&&(!best||s.d<best.d))best={d:s.d,k,t:(i+s.t)/(pp.length-1)}}
  }
  return best;
 }
 function inside(p){const poly=anchorsToPolygon(anchors,{closed:true,tolerance:.003});let c=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++)if((poly[i][1]>p[1])!==(poly[j][1]>p[1])&&p[0]<(poly[j][0]-poly[i][0])*(p[1]-poly[i][1])/(poly[j][1]-poly[i][1])+poly[i][0])c=!c;return c}
 function setSmooth(k,on){
  const a=anchors[k];if(!a)return;
  if(!on){a.i=a.o=null;a.smooth=false;return}
  if(anchors.length<3){return}autoHandles(anchors,k,closed,{cornerDeg:181});
  if(!a.o){const prev=anchors[(k+anchors.length-1)%anchors.length],next=anchors[(k+1)%anchors.length],t=[next.p[0]-prev.p[0],next.p[1]-prev.p[1]],l=Math.hypot(...t)||1;a.o=[a.p[0]+t[0]/l*.04,a.p[1]+t[1]/l*.04];a.i=[a.p[0]-t[0]/l*.04,a.p[1]-t[1]/l*.04];a.smooth=true}
 }
 function moveAnchor(a,p){const dx=p[0]-a.p[0],dy=p[1]-a.p[1];a.p=[p[0],p[1]];if(a.i)a.i=[a.i[0]+dx,a.i[1]+dy];if(a.o)a.o=[a.o[0]+dx,a.o[1]+dy]}
 function moveHandle(a,which,p,alt){
  a[which]=[p[0],p[1]];const other=which==='o'?'i':'o';
  if(a.smooth&&!alt)a[other]=[2*a.p[0]-p[0],2*a.p[1]-p[1]];else if(alt)a.smooth=false;
 }
 // A rectangle keeps its right angles while one corner is dragged: the opposite corner stays put and the two neighbours slide
 // along the rectangle's own axes (so rotated rectangles stay rotated). Works in pixel space so the angles are real angles.
 function dragRectCorner(k,p){
  const W=view.width||1,H=view.height||1,P=anchors.map(a=>[a.p[0]*W,a.p[1]*H]),o=P[(k+2)%4],unit=v=>{const l=Math.hypot(v[0],v[1])||1;return[v[0]/l,v[1]/l]};
  const d1=unit([P[(k+1)%4][0]-P[k][0],P[(k+1)%4][1]-P[k][1]]),d2=unit([P[(k+3)%4][0]-P[k][0],P[(k+3)%4][1]-P[k][1]]);
  const r=[p[0]*W-o[0],p[1]*H-o[1]],a=r[0]*d1[0]+r[1]*d1[1],b=r[0]*d2[0]+r[1]*d2[1];
  const at=(u,v)=>[clamp01((o[0]+u[0])/W),clamp01((o[1]+u[1])/H)],set=(i,q)=>{anchors[i].p=q;anchors[i].i=anchors[i].o=null};
  set(k,at([a*d1[0]+b*d2[0],a*d1[1]+b*d2[1]],0));set((k+1)%4,at([b*d2[0],b*d2[1]],0));set((k+3)%4,at([a*d1[0],a*d1[1]],0));
 }
 // Magnetic alignment: a dragged corner snaps to the x / y of its two neighbours within SNAP_PX. Hold Shift to move freely.
 function magnet(index,p,free){
  guides=[];if(free||anchors.length<3)return p;
  const W=view.width||1,H=view.height||1,out=[p[0],p[1]],n=anchors.length;
  for(const j of[(index+n-1)%n,(index+1)%n]){
   const q=anchors[j].p;
   if(Math.abs(p[0]-q[0])*W<=SNAP_PX){out[0]=q[0];guides.push({a:q,b:out})}
   if(Math.abs(p[1]-q[1])*H<=SNAP_PX){out[1]=q[1];guides.push({a:q,b:out})}
  }
  return out;
 }

 function translateAll(dx,dy){
  const xs=anchors.map(a=>a.p[0]),ys=anchors.map(a=>a.p[1]);dx=Math.max(-Math.min(...xs),Math.min(1-Math.max(...xs),dx));dy=Math.max(-Math.min(...ys),Math.min(1-Math.max(...ys),dy));
  for(const a of anchors){a.p=[a.p[0]+dx,a.p[1]+dy];if(a.i)a.i=[a.i[0]+dx,a.i[1]+dy];if(a.o)a.o=[a.o[0]+dx,a.o[1]+dy]}
 }
 function reset(){serial++;tag=null;anchors=[];closed=false;sel=-1;drag=null;stroke=null;hover=null;measured=false;history=[];rectLock=false;guides=[]}
 // starting over keeps the undo history, so a stray click outside a finished shape can be undone
 function fresh(){remember();const keep=history;reset();history=keep}
 function startNew(p){fresh();anchors.push({p:[...p],i:null,o:null,smooth:false});sel=0;drag={type:'new',index:0,start:p,moved:false}}

 function down(e,r){
  view=r;const p=norm(e,r);hover=p;
  const h=hit(p);
  if(h){
   if(!closed&&h.type==='anchor'&&h.index===0&&anchors.length>=3&&mode==='curve'){remember();closed=true;sel=0;measured=false;say('Shape closed. Drag points or handles to refine, then Measure.');return}
   remember();sel=h.index;drag={type:h.type,index:h.index,start:p,moved:false};return;
  }
  if(closed){
   const s=segmentHit(p);
   if(s&&e.detail>=2){remember();rectLock=false;sel=splitSegment(anchors,s.k,s.t,true);measured=false;return}
   if(inside(p)){remember();drag={type:'move',last:p,moved:false};return}
   if(mode==='freehand'){fresh();stroke=[p];return}
   startNew(p);return;
  }
  if(mode==='freehand'){fresh();stroke=[p];return}
  if(anchors.length&&mode==='curve'){const s=segmentHit(p);if(s&&e.detail>=2){remember();sel=splitSegment(anchors,s.k,s.t,false);return}}
  remember();anchors.push({p:[...p],i:null,o:null,smooth:false});sel=anchors.length-1;drag={type:'new',index:sel,start:p,moved:false};measured=false;
 }
 function move(e,r){
  view=r;const p=norm(e,r);hover=p;
  if(stroke){const last=stroke[stroke.length-1];if(px(p,last)>=STROKE_STEP_PX)stroke.push(p);return}
  if(!drag)return;
  const a=anchors[drag.index];
  if(drag.type==='move'){translateAll(p[0]-drag.last[0],p[1]-drag.last[1]);drag.last=p;drag.moved=true;measured=false;return}
  if(!drag.moved&&px(p,drag.start||p)<CLICK_PX&&drag.type!=='move')return;
  drag.moved=true;measured=false;
  if(drag.type==='anchor'){if(rectLock&&anchors.length===4)dragRectCorner(drag.index,p);else moveAnchor(a,magnet(drag.index,p,e.shiftKey))}
  else if(drag.type==='o'||drag.type==='i'){rectLock=false;moveHandle(a,drag.type,p,e.altKey)}
  else if(drag.type==='new'){a.o=[...p];a.i=[2*a.p[0]-p[0],2*a.p[1]-p[1]];a.smooth=true;a.i=[clamp01(a.i[0]),clamp01(a.i[1])]}
 }
 function up(e,r){
  view=r||view;
  if(stroke){
   const s=stroke;stroke=null;let length=0;for(let i=1;i<s.length;i++)length+=px(s[i],s[i-1]);
   if(s.length<4||length<24){say('Draw a longer outline: hold the mouse button and drag around the area.');return}
   // The tolerance scales with the stroke: a fixed ~6 px would collapse any loop smaller than ~12 px into a straight line
  let x0=1,y0=1,x1=0,y1=0;for(const q of s){x0=Math.min(x0,q[0]);y0=Math.min(y0,q[1]);x1=Math.max(x1,q[0]);y1=Math.max(y1,q[1])}
  const size=Math.hypot((x1-x0)*view.width,(y1-y0)*view.height),base=Math.max(.004,6/Math.max(view.width,view.height)),fitted=fitStroke(s,{tolerance:Math.max(.0012,Math.min(base,.045*size/Math.max(view.width,view.height)))});   // never coarser than before; finer for small strokes
  if(fitted.length<3){anchors=[];closed=false;say('That shape is too small to outline. Zoom in (Ctrl+wheel) or draw a bigger one.');return}
  anchors=fitted;closed=true;sel=0;measured=false;
   say(`Outline fitted with ${anchors.length} editable points. Drag a point or handle to refine, then Measure.`);return;
  }
  guides=[];
  if(drag){const wasNew=drag.type==='new'&&!drag.moved;if(wasNew){const a=anchors[drag.index];a.i=a.o=null;a.smooth=false}drag=null;if(anchors.length&&!closed)say(anchors.length+' point'+(anchors.length>1?'s':'')+'. Click the first point or press Enter to close; click-drag to make a curve.')}
 }
 function dbl(e,r){
  view=r;const p=norm(e,r),h=hit(p);
  if(h&&h.type==='anchor'){remember();rectLock=false;const a=anchors[h.index];setSmooth(h.index,!a.smooth);sel=h.index;measured=false;return true}
  if(!closed&&anchors.length>=3){remember();closed=true;sel=anchors.length-1;say('Shape closed. Press Measure.');return true}
  return false;
 }
 function removeSelected(){
  if(sel<0||!anchors[sel])return false;
  if(anchors.length<=3&&closed){say('A closed outline needs at least three points.');return false}
  remember();rectLock=false;anchors.splice(sel,1);sel=Math.min(sel,anchors.length-1);measured=false;if(!anchors.length)closed=false;return true;
 }
 // Object / part mode: the outline came from a click, so the editor only edits it. A press on a point, handle or (double-click)
 // edge edits; a press anywhere else is NOT consumed, which lets the caller pick another part.
 function downEdit(e,r){
  view=r;const p=norm(e,r);hover=p;
  if(!anchors.length)return false;
  const h=hit(p);
  if(h){remember();sel=h.index;drag={type:h.type,index:h.index,start:p,moved:false};return true}
  if(closed&&e.detail>=2){const s=segmentHit(p);if(s){remember();rectLock=false;sel=splitSegment(anchors,s.k,s.t,true);measured=false;return true}}
  return false;
 }
 // Straighten what is almost straight. Only straight-edged outlines are touched; round points are left alone.
 function adjust(){
  if(anchors.length<3){say('Nothing to adjust yet.');return false}
  if(anchors.some(a=>a.o||a.i)){say('Auto-adjust straightens polygon outlines. Double-click the round points to make them corners first.');return false}
  const IW=imageSize?.[0]||view.width||1,IH=imageSize?.[1]||view.height||1,result=autoAdjust(anchors.map(a=>[a.p[0]*IW,a.p[1]*IH]));
  if(result.points.length<3){say('Auto-adjust would collapse the outline, so it was left as it is.');return false}
  remember();anchors=polygonToAnchors(result.points,IW,IH);closed=true;rectLock=result.kind==='rectangle';sel=0;measured=false;
  say(result.kind==='rectangle'?'Made an exact rectangle. Drag a corner and it stays a rectangle.':`Straightened to ${anchors.length} points.`);return true;
 }

 function measure(){
  if(anchors.length<3){say('Add at least three points to outline an area.');return false}
  const built=buildRegionPolygon(anchors,{closed:true,viewW:view.width,viewH:view.height});
  if(built.error){say(built.error);return false}
  closed=true;measured=true;say(`Measuring a ${anchors.length}-point outline (${built.polygon.length} edges).`);onMeasure(built.polygon);return true;
 }
 function key(e){
  if(e.key==='Enter'&&anchors.length){measure();return true}
  if((e.key==='Delete'||e.key==='Backspace')&&sel>=0){return removeSelected()}
  if(e.key==='Escape'&&(anchors.length||stroke)){if(anchors.length)fresh();else reset();say('Outline cleared. Ctrl+Z brings it back.');return true}
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){return undo()}
  return false;
 }
 function undo(){const s=history.pop();if(!s)return false;restore(s);drag=null;stroke=null;say('Undid the last edit.');return true}
 function preset(kind,r){
  view=r||view;remember();measured=false;drag=null;stroke=null;
  anchors=kind==='ellipse'?ellipseAnchors(.5,.5,.28,.26):rectangleAnchors(.22,.24,.78,.76);closed=true;sel=0;rectLock=kind!=='ellipse';
  say((kind==='ellipse'?'Ellipse':'Rectangle')+' placed. Drag any point to reshape it, double-click a point to switch corner/smooth, double-click an edge to add a point.');
 }
 function draw(ctx,r,xy){
  view=r;
  if(stroke&&stroke.length){ctx.beginPath();stroke.forEach((p,i)=>i?ctx.lineTo(...xy(p)):ctx.moveTo(...xy(p)));ctx.strokeStyle=pal.line;ctx.lineWidth=2.5;ctx.lineJoin='round';ctx.stroke();ctx.beginPath();ctx.moveTo(...xy(stroke[stroke.length-1]));ctx.lineTo(...xy(stroke[0]));ctx.strokeStyle=pal.soft;ctx.lineWidth=1.5;ctx.setLineDash([4,5]);ctx.stroke();ctx.setLineDash([]);return}
  if(!anchors.length)return;
  const path=anchorsToPolygon(anchors,{closed,tolerance:.0008});
  ctx.beginPath();path.forEach((p,i)=>i?ctx.lineTo(...xy(p)):ctx.moveTo(...xy(p)));if(closed)ctx.closePath();
  if(closed){ctx.fillStyle=measured?pal.done:pal.fill;ctx.fill()}
  ctx.strokeStyle=pal.line;ctx.lineWidth=2.2;ctx.setLineDash(measured?[]:[7,5]);ctx.lineJoin='round';ctx.stroke();ctx.setLineDash([]);
  // rubber-band preview of the next segment while placing points
  if(!closed&&hover&&!drag&&mode==='curve'&&anchors.length){const a=anchors[anchors.length-1];ctx.beginPath();ctx.moveTo(...xy(a.p));if(a.o){const c=xy(a.o),h=xy(hover);ctx.quadraticCurveTo(c[0],c[1],h[0],h[1])}else ctx.lineTo(...xy(hover));ctx.strokeStyle=pal.mid;ctx.lineWidth=1.5;ctx.setLineDash([3,5]);ctx.stroke();ctx.setLineDash([]);
   if(anchors.length>=3&&px(hover,anchors[0].p)<=CLOSE_PX){const c=xy(anchors[0].p);ctx.beginPath();ctx.arc(c[0],c[1],10,0,Math.PI*2);ctx.strokeStyle=pal.handle;ctx.lineWidth=2;ctx.stroke()}}
  // handles of the selected anchor, then all anchors on top
  const s=anchors[sel];
  if(s){for(const w of['i','o'])if(s[w]){const a=xy(s.p),h=xy(s[w]);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...h);ctx.strokeStyle='#ffffffaa';ctx.lineWidth=1.2;ctx.stroke();ctx.beginPath();ctx.arc(h[0],h[1],4.5,0,Math.PI*2);ctx.fillStyle=pal.handle;ctx.fill();ctx.strokeStyle='#111';ctx.lineWidth=1;ctx.stroke()}}
  for(const g of guides){const a=xy(g.a),b=xy(g.b);ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);ctx.strokeStyle=pal.handle;ctx.lineWidth=1;ctx.setLineDash([3,3]);ctx.stroke();ctx.setLineDash([])}
  anchors.forEach((a,k)=>{const c=xy(a.p),on=k===sel;ctx.beginPath();if(a.smooth)ctx.arc(c[0],c[1],on?6.5:5,0,Math.PI*2);else ctx.rect(c[0]-(on?6:4.5),c[1]-(on?6:4.5),on?12:9,on?12:9);ctx.fillStyle=on?'#ffffff':pal.line;ctx.fill();ctx.strokeStyle='#06231d';ctx.lineWidth=1.5;ctx.stroke()});
 }
 return{
  setMode:m=>{if(m!==mode){mode=m;stroke=null;drag=null}},
  handle(type,e,r){
   if(type==='pointerdown'){const consumed=mode==='object'?downEdit(e,r):(down(e,r),true);redraw();return consumed}
   if(type==='pointermove'){move(e,r);redraw();return !!(drag||stroke)}
   if(type==='pointerup'){const was=!!(drag||stroke);up(e,r);redraw();return was}
   if(type==='dblclick'){const done=dbl(e,r);redraw();return done}
   return false;
  },
  key:e=>{const done=key(e);if(done)redraw();return done},
  draw,measure,reset:()=>{reset();redraw()},undo:()=>{const ok=undo();redraw();return ok},preset:(k,r)=>{preset(k,r);redraw()},
  toggleSmooth:()=>{if(sel<0)return false;remember();rectLock=false;setSmooth(sel,!anchors[sel].smooth);measured=false;redraw();return true},
  removeSelected:()=>{const ok=removeSelected();redraw();return ok},
  visible:()=>anchors.length>0||!!stroke,hasShape:()=>anchors.length>=3,dragging:()=>!!(drag||stroke),
  count:()=>anchors.length,isClosed:()=>closed,selected:()=>sel,anchors:()=>anchors.map(copyAnchor),state:()=>({mode,closed,measured,sel,count:anchors.length,rectangle:rectLock&&anchors.length===4}),
  // V15.10.22: a new outline (a part click, a rectangle, a polygon) is one undoable step: Ctrl+Z brings back the outline
  // that was there before (the undo history is kept, not cleared)
  load:(list,isClosed=true,opts={})=>{if(anchors.length)remember();serial++;anchors=list.map(copyAnchor);closed=isClosed;sel=0;measured=false;rectLock=!!opts.rectangle;tag=opts.tag??null;guides=[];drag=null;stroke=null;redraw()},
  // Clear that Ctrl+Z can undo (the Clear button)
  clear:()=>{if(anchors.length)fresh();else reset();redraw()},
  autoAdjust:()=>{const ok=adjust();redraw();return ok},id:()=>serial,
  // V15.10.22: the key of the saved region this outline belongs to (kept by undo), so Enter updates that region
  tag:()=>tag,setTag:k=>{tag=k??null},
  // Swap in a new outline as ONE undoable edit (contour operations). Keeps the identity, so measuring again replaces the same region.
  replace:(list,opts={})=>{remember();anchors=list.map(copyAnchor);closed=true;sel=0;rectLock=!!opts.rectangle;measured=false;guides=[];drag=null;stroke=null;redraw();if(opts.message)say(opts.message)},
  // Would a press here grab this shape (a point, a handle, an edge or its inside)? Lets a second layer decide whether an event is its own.
  touches:(e,r)=>{view=r;const p=norm(e,r);return !!hit(p)||(closed&&anchors.length>=3&&(inside(p)||!!segmentHit(p)))},
  setPalette:next=>{pal={...pal,...next};redraw()},edgeAt:(e,r)=>{view=r;return closed&&anchors.length>=3&&!!segmentHit(norm(e,r))},setImageSize:size=>{imageSize=size&&size[0]>0&&size[1]>0?[size[0],size[1]]:null},isRectangle:()=>rectLock&&anchors.length===4,polygon:()=>anchors.length>=3?buildRegionPolygon(anchors,{closed:true,viewW:imageSize?.[0]||view.width,viewH:imageSize?.[1]||view.height}):null
 };
}
