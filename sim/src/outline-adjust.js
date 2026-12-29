// Turns a traced pixel contour into a clean outline with as few points as possible.
// Everything here is plain 2-D geometry on arrays of [x, y] (pixels unless a function says otherwise), with no WebGL
// or three.js dependency, so it can be unit-tested in Node.
//
//   rdpClosedIndices   corner-preserving Douglas-Peucker on a closed loop (returns which points to keep)
//   refitCorners       re-fits every straight edge to the raw pixel path and intersects neighbours: sub-pixel corners
//   cleanPolygon       drops duplicate / collinear points
//   snapAxes           makes almost-horizontal and almost-vertical edges exactly horizontal / vertical
//   fitRectangle       detects (rotated) rectangles and replaces them with four exact corners
//   autoAdjust         the three steps above in the right order
//
// "Auto adjust" is deliberately conservative: it only changes a point when the change is smaller than a pixel or two,
// so a perspective trapezoid stays a trapezoid and only a real rectangle becomes a rectangle.

const D2R=Math.PI/180;
const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]];
const cross=(a,b)=>a[0]*b[1]-a[1]*b[0];

export function polygonAreaSigned(p){let s=0;for(let i=0,j=p.length-1;i<p.length;j=i++)s+=(p[j][0]+p[i][0])*(p[j][1]-p[i][1]);return s/2}
export const polygonArea=p=>Math.abs(polygonAreaSigned(p));

function distToSegment(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],l2=dx*dx+dy*dy,t=l2?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l2)):0;
 return Math.hypot(p[0]-a[0]-dx*t,p[1]-a[1]-dy*t);
}
function distToLine(p,a,b){
 const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy);
 return l<1e-12?dist(p,a):Math.abs((p[0]-a[0])*dy-(p[1]-a[1])*dx)/l;
}

// ---- simplification ----
function rdpRange(points,s,e,tol,keep){
 const stack=[[s,e]];
 while(stack.length){
  const[a,b]=stack.pop();let max=-1,index=-1;
  for(let i=a+1;i<b;i++){const d=distToSegment(points[i],points[a],points[b%points.length]);if(d>max){max=d;index=i}}
  if(max>tol&&index>0){keep[index]=1;stack.push([a,index],[index,b])}
 }
}
// Closed Douglas-Peucker. Returns the sorted indices of the points to keep. The loop is split at the point farthest from
// point 0 so both halves are well conditioned.
export function rdpClosedIndices(points,tol){
 const n=points.length;if(n<4)return points.map((_,i)=>i);
 let far=0,best=-1;for(let i=1;i<n;i++){const d=dist(points[i],points[0]);if(d>best){best=d;far=i}}
 const keep=new Uint8Array(n);keep[0]=1;keep[far]=1;
 rdpRange(points,0,far,tol,keep);rdpRange(points,far,n,tol,keep);
 const out=[];for(let i=0;i<n;i++)if(keep[i])out.push(i);return out;
}

// ---- sub-pixel corners ----
// Total-least-squares line through points: {c: centroid, d: unit direction}. null for fewer than 2 distinct points.
export function fitLine(points){
 const n=points.length;if(n<2)return null;
 let cx=0,cy=0;for(const p of points){cx+=p[0];cy+=p[1]}cx/=n;cy/=n;
 let sxx=0,sxy=0,syy=0;for(const p of points){const x=p[0]-cx,y=p[1]-cy;sxx+=x*x;sxy+=x*y;syy+=y*y}
 if(sxx+syy<1e-12)return null;
 const theta=.5*Math.atan2(2*sxy,sxx-syy);return{c:[cx,cy],d:[Math.cos(theta),Math.sin(theta)]};
}
function intersect(l1,l2){
 const den=cross(l1.d,l2.d);if(Math.abs(den)<1e-9)return null;
 const t=cross(sub(l2.c,l1.c),l2.d)/den;return[l1.c[0]+l1.d[0]*t,l1.c[1]+l1.d[1]*t];
}
// A pixel mask's contour is a staircase whose corners sit up to a pixel off the true edge. The staircase corners lie
// symmetrically on both sides of the true line, so a least-squares line through the raw path between two kept vertices
// recovers it; neighbouring lines meet at the true corner. Falls back to the original vertex when the lines are nearly
// parallel or the fitted corner moves more than `maxShift` pixels.
export function refitCorners(raw,keep,{maxShift=2,minAngleDeg=10,trim=1}={}){
 const m=keep.length;if(m<3)return keep.map(i=>[...raw[i]]);
 const n=raw.length,lines=[];
 for(let k=0;k<m;k++){
  const s=keep[k],e=keep[(k+1)%m],pts=[];
  for(let i=(s+1)%n,guard=0;i!==e&&guard<=n;i=(i+1)%n,guard++)pts.push(raw[i]);
  const inner=pts.length>2*trim+1?pts.slice(trim,pts.length-trim):pts;
  const a=raw[s],b=raw[e],chord=dist(a,b);
  let line=inner.length>=3?fitLine([a,...inner,b]):null;
  if(!line){const d=chord>1e-9?[(b[0]-a[0])/chord,(b[1]-a[1])/chord]:[1,0];line={c:[(a[0]+b[0])/2,(a[1]+b[1])/2],d}}
  lines.push(line);
 }
 return keep.map((vi,k)=>{
  const prev=lines[(k+m-1)%m],next=lines[k],v=raw[vi],ang=Math.abs(Math.asin(Math.min(1,Math.abs(cross(prev.d,next.d)))))/D2R;
  if(ang<minAngleDeg)return[...v];
  const x=intersect(prev,next);return x&&dist(x,v)<=maxShift?x:[...v];
 });
}

// ---- clean-up ----
function turnDeg(a,b,c){
 const v1=sub(b,a),v2=sub(c,b),l1=Math.hypot(...v1),l2=Math.hypot(...v2);if(l1<1e-9||l2<1e-9)return 0;
 return Math.acos(Math.max(-1,Math.min(1,(v1[0]*v2[0]+v1[1]*v2[1])/(l1*l2))))/D2R;
}
// Remove points closer than `minEdge` to the previous one and points that lie on the straight line between their
// neighbours (within `collinearTol` pixels and `collinearDeg` degrees of turn).
export function cleanPolygon(points,{minEdge=1.2,collinearTol=.6,collinearDeg=6}={}){
 let pts=points.map(p=>[...p]);
 const dedupe=()=>{
  const out=[];for(const p of pts)if(!out.length||dist(p,out[out.length-1])>=minEdge)out.push(p);
  while(out.length>3&&dist(out[0],out[out.length-1])<minEdge)out.pop();
  pts=out;
 };
 dedupe();
 // Repeatedly remove the vertex that is flattest (closest to the line between its neighbours) while it is flat enough.
 while(pts.length>3){
  let worst=-1,worstDev=Infinity;
  for(let i=0;i<pts.length;i++){
   const a=pts[(i+pts.length-1)%pts.length],b=pts[i],c=pts[(i+1)%pts.length],d=distToLine(b,a,c);
   if(d<=collinearTol&&turnDeg(a,b,c)<=collinearDeg&&d<worstDev){worstDev=d;worst=i}
  }
  if(worst<0)break;
  pts.splice(worst,1);
 }
 return pts;
}

// ---- axis snapping ----
// Edges within `deg` degrees of horizontal / vertical become exactly horizontal / vertical. Long edges decide first and
// a point that an earlier edge already fixed in x (or y) is not moved in that axis again.
export function snapAxes(points,{deg=3.5}={}){
 const n=points.length,pts=points.map(p=>[...p]);if(n<3)return{points:pts,snapped:0};
 const fixX=new Uint8Array(n),fixY=new Uint8Array(n),order=[];
 for(let i=0;i<n;i++)order.push(i);
 order.sort((a,b)=>dist(pts[b],pts[(b+1)%n])-dist(pts[a],pts[(a+1)%n]));
 let snapped=0;
 for(const i of order){
  const j=(i+1)%n,a=pts[i],b=pts[j],dx=b[0]-a[0],dy=b[1]-a[1];if(Math.hypot(dx,dy)<2)continue;
  const angle=Math.abs(Math.atan2(dy,dx))/D2R;           // 0..180
  if(angle<deg||angle>180-deg){                           // horizontal: equalise y
   if(!fixY[i]&&!fixY[j]){const y=(a[1]+b[1])/2;a[1]=b[1]=y;fixY[i]=fixY[j]=1;snapped++}
   else if(fixY[i]&&!fixY[j]){b[1]=a[1];fixY[j]=1;snapped++}
   else if(!fixY[i]&&fixY[j]){a[1]=b[1];fixY[i]=1;snapped++}
  }else if(Math.abs(angle-90)<deg){                       // vertical: equalise x
   if(!fixX[i]&&!fixX[j]){const x=(a[0]+b[0])/2;a[0]=b[0]=x;fixX[i]=fixX[j]=1;snapped++}
   else if(fixX[i]&&!fixX[j]){b[0]=a[0];fixX[j]=1;snapped++}
   else if(!fixX[i]&&fixX[j]){a[0]=b[0];fixX[i]=1;snapped++}
  }
 }
 return{points:pts,snapped};
}

// ---- rectangles ----
// Rectangle (axis-aligned, or rotated) that the polygon already is, within `tolPx`. null when the polygon is not one.
// Candidate orientations: the axes and the directions of the longest edges.
export function fitRectangle(points,{tolPx=1.4,minFill=.93}={}){
 const n=points.length;if(n<4)return null;
 const area=polygonArea(points);if(area<1)return null;
 const edges=points.map((p,i)=>({i,len:dist(p,points[(i+1)%n]),a:Math.atan2(points[(i+1)%n][1]-p[1],points[(i+1)%n][0]-p[0])})).sort((a,b)=>b.len-a.len);
 const wrap=a=>{let t=a%(Math.PI/2);if(t>Math.PI/4)t-=Math.PI/2;if(t<-Math.PI/4)t+=Math.PI/2;return t};
 const candidates=[0,...edges.slice(0,2).map(e=>wrap(e.a))];
 let best=null;
 for(const theta of candidates){
  const c=Math.cos(theta),s=Math.sin(theta),rot=points.map(p=>[p[0]*c+p[1]*s,-p[0]*s+p[1]*c]);
  let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const p of rot){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1])}
  const rw=x1-x0,rh=y1-y0;if(rw<2||rh<2)continue;
  if(area/(rw*rh)<minFill)continue;
  const tol=Math.max(tolPx,.008*Math.hypot(rw,rh));let dev=0;const cornerGap=[Infinity,Infinity,Infinity,Infinity],CORN=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]];
  // every point ALONG every edge must lie on the rectangle's border (checking vertices alone would accept a clipped corner)
  const onBorder=q=>Math.min(Math.abs(q[0]-x0),Math.abs(q[0]-x1),Math.abs(q[1]-y0),Math.abs(q[1]-y1));
  for(let i=0;i<rot.length&&dev<=tol;i++){
   const a=rot[i],b=rot[(i+1)%rot.length],steps=Math.max(1,Math.min(96,Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/2)));
   for(let k=0;k<=steps;k++){const t=k/steps,q=[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];dev=Math.max(dev,onBorder(q));for(let j=0;j<4;j++)cornerGap[j]=Math.min(cornerGap[j],Math.hypot(q[0]-CORN[j][0],q[1]-CORN[j][1]))}
  }
  if(dev>tol)continue;
  // the outline must actually reach each corner: a long thin rail with round ends fills the box (so it passes the border test) but its corners are cut off
  if(Math.max(...cornerGap)>Math.max(tolPx,.15*Math.min(rw,rh)))continue;
  const back=q=>[q[0]*c-q[1]*s,q[0]*s+q[1]*c],corners=[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(back);
  const score=dev+(theta===0?-.4:0);               // prefer axis-aligned when it fits about as well
  if(!best||score<best.score)best={score,corners,theta,width:rw,height:rh,deviation:dev};
 }
 return best;
}

// Evenly spaced points along a closed polygon.
export function resampleClosed(points,spacing){
 const n=points.length;if(n<2||!(spacing>0))return points.map(p=>[...p]);
 const lens=[];let total=0;for(let i=0;i<n;i++){const l=dist(points[i],points[(i+1)%n]);lens.push(l);total+=l}
 const count=Math.max(8,Math.round(total/spacing)),step=total/count,out=[];let seg=0,acc=0;
 for(let k=0;k<count;k++){
  const target=k*step;
  while(seg<n-1&&acc+lens[seg]<target){acc+=lens[seg];seg++}
  const a=points[seg],b=points[(seg+1)%n],t=lens[seg]>1e-12?(target-acc)/lens[seg]:0;out.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
 }
 return out;
}
// How curved is a closed polygon? Resamples the outline evenly and measures the turning of two-step chords, so pixel
// staircase noise averages out while a genuine corner stays sharp. A circle turns ~2x(360/N) degrees at every sample; a window
// frame turns 60-90 degrees at a few samples. Used to choose between a smooth curve and a straight-edged polygon.
export function roundness(points,{spacing=null}={}){
 if(points.length<3)return{max:180,mean:180,sharp:points.length};
 let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;for(const p of points){minX=Math.min(minX,p[0]);minY=Math.min(minY,p[1]);maxX=Math.max(maxX,p[0]);maxY=Math.max(maxY,p[1])}
 const diag=Math.hypot(maxX-minX,maxY-minY),r=resampleClosed(points,spacing??Math.max(3,Math.min(8,diag/64))),n=r.length;
 let max=0,sum=0,sharp=0;
 for(let i=0;i<n;i++){
  const a=r[(i+n-2)%n],b=r[i],c=r[(i+2)%n],t=turnDeg(a,b,c);max=Math.max(max,t);sum+=t;if(t>=45)sharp++;
 }
 return{max,mean:sum/n,sharp,samples:n};
}

// Full pass. `points` are pixel coordinates of a closed loop.
export function autoAdjust(points,{tolPx=1.4,axisDeg=3.5,minEdge=1.2,collinearTol=.6}={}){
 const clean={minEdge,collinearTol};
 let pts=cleanPolygon(points,clean),before=pts.length;
 const snap=snapAxes(pts,{deg:axisDeg});pts=cleanPolygon(snap.points,clean);
 const rect=fitRectangle(pts,{tolPx});
 if(rect)return{points:rect.corners,kind:'rectangle',rotation_deg:rect.theta/D2R,stats:{input:points.length,cleaned:before,snapped_edges:snap.snapped,rectangle_deviation_px:rect.deviation}};
 return{points:pts,kind:'polygon',stats:{input:points.length,cleaned:before,snapped_edges:snap.snapped}};
}

// Corner-only anchors for the shape editor (normalised by the image size).
export function polygonToAnchors(points,w=1,h=1){return points.map(p=>({p:[p[0]/w,p[1]/h],i:null,o:null,smooth:false}))}

// ---- rounded parts ----
// A traced outline is straight edges joined by corners, but a rail end, a pipe or a rounded corner is an ARC: many short edges that each turn
// only a little. Left as a polygon those facets show as a ragged dashed line. `smoothArcs` finds those vertices (short edges on both sides and a
// gentle turn) and rounds only them (corner cutting), so straight edges stay exactly straight and real corners stay sharp.
export function smoothArcs(points,{maxEdge=14,minTurnDeg=14,maxTurnDeg=75,passes=2}={}){
 let pts=points.map(p=>[...p]);if(pts.length<5)return pts;
 const turnAt=(a,b,c)=>{const ux=b[0]-a[0],uy=b[1]-a[1],vx=c[0]-b[0],vy=c[1]-b[1],l=Math.hypot(ux,uy)*Math.hypot(vx,vy);if(!l)return 0;return Math.acos(Math.max(-1,Math.min(1,(ux*vx+uy*vy)/l)))*180/Math.PI};
 const flagsOf=P=>{const n=P.length,f=P.map((_,i)=>{const a=P[(i+n-1)%n],b=P[i],c=P[(i+1)%n];if(dist(a,b)>maxEdge||dist(b,c)>maxEdge)return false;const t=turnAt(a,b,c);return t>=minTurnDeg&&t<=maxTurnDeg});
  // an isolated bend between two long edges is a corner, not an arc: require a neighbour that is also a gentle bend
  return f.map((x,i)=>x&&(f[(i+1)%n]||f[(i+n-1)%n]))};
 for(let pass=0;pass<passes;pass++){
  const flag=flagsOf(pts);if(!flag.some(Boolean))break;
  const n=pts.length,out=[];
  for(let i=0;i<n;i++){
   if(!flag[i]){out.push(pts[i]);continue}
   const a=pts[(i+n-1)%n],b=pts[i],c=pts[(i+1)%n];
   out.push([b[0]+(a[0]-b[0])*.25,b[1]+(a[1]-b[1])*.25],[b[0]+(c[0]-b[0])*.25,b[1]+(c[1]-b[1])*.25]);
  }
  pts=out;
 }
 return pts;
}

// ---- rounded corners where a round part runs behind something ----
// A rail or pipe that disappears behind a post is outlined "visible only": its two straight silhouette edges end in a straight cut along the post
// edge. That cut makes two sharp corners, which look like hooks on a surface that is really round. `roundCutCorners` replaces the corner at both
// ends of every cut edge (`isCut(a,b)` says which edges are cuts) with a circular arc, so the end follows the round surface like the rest of the
// part. The arc starts at most half way along each neighbouring edge (`ratio`), so a cut as wide as the rail becomes a half-round end, and edges
// that are not cuts, and every other corner, are left exactly as they were.
export function roundCutCorners(points,isCut,{ratio=.5,minTurnDeg=30,maxTurnDeg=150,stepDeg=15}={}){
 const n=points.length;if(n<3||typeof isCut!=='function')return points.map(p=>[...p]);
 const cutAfter=points.map((p,i)=>!!isCut(p,points[(i+1)%n])),flag=points.map((_,i)=>cutAfter[i]||cutAfter[(i+n-1)%n]);
 if(!flag.some(Boolean))return points.map(p=>[...p]);
 const out=[];
 for(let i=0;i<n;i++){
  const b=points[i];if(!flag[i]){out.push([...b]);continue}
  const a=points[(i+n-1)%n],c=points[(i+1)%n],la=dist(a,b),lc=dist(b,c);if(la<1e-9||lc<1e-9){out.push([...b]);continue}
  const ua=[(a[0]-b[0])/la,(a[1]-b[1])/la],uc=[(c[0]-b[0])/lc,(c[1]-b[1])/lc],cosT=Math.max(-1,Math.min(1,ua[0]*uc[0]+ua[1]*uc[1])),inner=Math.acos(cosT),turn=180-inner/D2R;   // inner = angle between the two edges at the corner
  if(turn<minTurnDeg||turn>maxTurnDeg||inner<1e-3){out.push([...b]);continue}
  // tangent length: the same on both sides, limited by the shorter edge (a shared cut edge is split evenly between its two ends)
  const d=Math.min(la,lc)*ratio,r=d*Math.tan(inner/2),bis=[ua[0]+uc[0],ua[1]+uc[1]],bl=Math.hypot(bis[0],bis[1]);if(bl<1e-9){out.push([...b]);continue}
  const mid=[bis[0]/bl,bis[1]/bl],cd=d/Math.cos(inner/2),centre=[b[0]+mid[0]*cd,b[1]+mid[1]*cd],p0=[b[0]+ua[0]*d,b[1]+ua[1]*d],p1=[b[0]+uc[0]*d,b[1]+uc[1]*d];
  const a0=Math.atan2(p0[1]-centre[1],p0[0]-centre[0]);let sweep=Math.atan2(p1[1]-centre[1],p1[0]-centre[0])-a0;while(sweep>Math.PI)sweep-=2*Math.PI;while(sweep<-Math.PI)sweep+=2*Math.PI;
  const steps=Math.max(3,Math.ceil(Math.abs(sweep)/(stepDeg*D2R)));
  for(let k=0;k<=steps;k++){const t=a0+sweep*k/steps;out.push([centre[0]+r*Math.cos(t),centre[1]+r*Math.sin(t)])}
 }
 // a shared cut edge is split exactly in half, so its two arcs meet in one point: keep it once
 const clean=[];for(const p of out)if(!clean.length||dist(p,clean.at(-1))>1e-6)clean.push(p);
 while(clean.length>1&&dist(clean[0],clean.at(-1))<=1e-6)clean.pop();
 return clean;
}
