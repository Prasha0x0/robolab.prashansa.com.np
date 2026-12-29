import {outerLoop,closeMask,loopToOutline} from './part-outline.js';
import {anchorsToPolygon,rectangleAnchors,ellipseAnchors} from './depth-shape-editor.js';
import {polygonArea,polygonToAnchors} from './outline-adjust.js';

// Contours: a second, free shape that is added to the outline, cut out of it, or intersected with it.
//
//   add        outline = outline + contour          (fills a gap, grows the outline)
//   cut        outline = outline - contour          (notches or trims the outline)
//   intersect  outline = outline x contour          (keeps only the overlap)
//
// Both shapes are rasterised at the camera image's own resolution (capped at maxEdge), combined as masks, the largest connected piece
// is kept, and its boundary goes through the same pipeline that traces a part (loopToOutline): line-fitted sub-pixel corners, axis
// snapping, exact rectangles, or a few smooth points for round results. A raster is used instead of polygon clipping because clipping
// is fragile when edges touch or coincide, which happens all the time when a contour is dragged against an outline edge.
//
// An outline cannot have holes or several pieces. If a cut would leave a hole it is filled, if it would split the outline the largest
// piece is kept; both are reported in `warnings` so the person is told.

export const CONTOUR_KINDS=Object.freeze(['diamond','rectangle','ellipse','triangle','hexagon']);

// Even-odd scanline fill of a polygon given in image pixels, sampled at pixel centres of a raster whose top-left is (x0, y0) and which
// has `scale` raster pixels per image pixel.
export function rasterizePolygon(poly,{x0,y0,w,h,scale}){
 const mask=new Uint8Array(w*h),n=poly.length,xs=[];
 for(let y=0;y<h;y++){
  const yy=y0+(y+.5)/scale;xs.length=0;
  for(let i=0,j=n-1;i<n;j=i++){
   const a=poly[j],b=poly[i];
   if((a[1]<=yy&&b[1]>yy)||(b[1]<=yy&&a[1]>yy))xs.push(a[0]+(yy-a[1])/(b[1]-a[1])*(b[0]-a[0]));
  }
  xs.sort((p,q)=>p-q);
  for(let k=0;k+1<xs.length;k+=2){
   const from=Math.max(0,Math.ceil((xs[k]-x0)*scale-.5)),to=Math.min(w,Math.ceil((xs[k+1]-x0)*scale-.5));
   for(let x=from;x<to;x++)mask[y*w+x]=1;
  }
 }
 return mask;
}

function components(mask,w,h){
 const label=new Int32Array(w*h).fill(-1),sizes=[],queue=new Int32Array(w*h);
 for(let s=0;s<mask.length;s++){
  if(!mask[s]||label[s]>=0)continue;
  const id=sizes.length;let head=0,tail=0,count=0;queue[tail++]=s;label[s]=id;
  while(head<tail){
   const i=queue[head++],x=i%w;count++;
   if(x>0&&mask[i-1]&&label[i-1]<0){label[i-1]=id;queue[tail++]=i-1}
   if(x<w-1&&mask[i+1]&&label[i+1]<0){label[i+1]=id;queue[tail++]=i+1}
   if(i>=w&&mask[i-w]&&label[i-w]<0){label[i-w]=id;queue[tail++]=i-w}
   if(i<w*h-w&&mask[i+w]&&label[i+w]<0){label[i+w]=id;queue[tail++]=i+w}
  }
  sizes.push(count);
 }
 return{label,sizes};
}

// Background pixels that cannot reach the border are holes. Returns the mask with holes filled and how many pixels that was.
function fillHoles(mask,w,h){
 const outside=new Uint8Array(w*h),queue=new Int32Array(w*h);let head=0,tail=0;
 const push=i=>{if(!mask[i]&&!outside[i]){outside[i]=1;queue[tail++]=i}};
 for(let x=0;x<w;x++){push(x);push((h-1)*w+x)}for(let y=0;y<h;y++){push(y*w);push(y*w+w-1)}
 while(head<tail){const i=queue[head++],x=i%w;if(x>0)push(i-1);if(x<w-1)push(i+1);if(i>=w)push(i-w);if(i<w*h-w)push(i+w)}
 const out=new Uint8Array(mask),filled=[];let holePx=0;
 for(let i=0;i<out.length;i++)if(!out[i]&&!outside[i]){out[i]=1;holePx++}
 return{mask:out,holePx};
}

const count=m=>{let c=0;for(const v of m)c+=v;return c};

// base / shape: anchor lists (normalised image coordinates, closed). op: 'add' | 'cut' | 'intersect'.
export function combineOutlines(base,shape,op,{imageSize,maxEdge=1400,minHolePx=6}={}){
 const[W,H]=imageSize;
 if(!['add','cut','intersect'].includes(op))return{ok:false,reason:'bad_op',message:'Unknown contour operation.'};
 if(!base||base.length<3)return{ok:false,reason:'no_outline',message:'There is no outline yet. Click a part (or draw a shape) first.'};
 if(!shape||shape.length<3)return{ok:false,reason:'no_contour',message:'There is no contour yet. Pick a shape first.'};
 const toPx=anchors=>anchorsToPolygon(anchors,{closed:true,tolerance:.0006}).map(p=>[p[0]*W,p[1]*H]),A=toPx(base),B=toPx(shape);
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const p of[...A,...B]){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1])}
 const ix0=Math.max(0,Math.floor(x0)-2),iy0=Math.max(0,Math.floor(y0)-2),ix1=Math.min(W,Math.ceil(x1)+2),iy1=Math.min(H,Math.ceil(y1)+2),bw=ix1-ix0,bh=iy1-iy0;
 if(bw<2||bh<2)return{ok:false,reason:'outside_image',message:'The shapes are outside the camera image.'};
 const scale=Math.min(1,maxEdge/Math.max(bw,bh)),w=Math.max(1,Math.ceil(bw*scale)),h=Math.max(1,Math.ceil(bh*scale)),grid={x0:ix0,y0:iy0,w,h,scale};
 const mA=rasterizePolygon(A,grid),mB=rasterizePolygon(B,grid),out=new Uint8Array(w*h);
 for(let i=0;i<out.length;i++)out[i]=op==='add'?(mA[i]|mB[i]):op==='cut'?(mA[i]&!mB[i]?1:0):(mA[i]&mB[i]);
 const px2=1/(scale*scale),areaBefore=count(mA)*px2;
 let same=true;for(let i=0;i<out.length;i++)if(out[i]!==mA[i]){same=false;break}
 if(same)return{ok:true,op,unchanged:true,anchors:base,kind:null,warnings:[],message:op==='add'?'The contour is already inside the outline, so nothing was added.':op==='cut'?'The contour does not touch the outline, so nothing was cut.':'The contour covers the whole outline, so nothing changed.',before_area_px:areaBefore,area_px:areaBefore};
 if(count(out)*px2<12)return{ok:false,reason:'empty',message:op==='intersect'?'The contour and the outline do not overlap.':'Nothing would be left of the outline.'};
 // tidy: close hairline seams where shapes touch. (No opening here, unlike tracing a part from the camera: the shapes are exact geometry,
 // and an opening would shave the tips off sharp corners such as a diamond's.)
 const work=Math.min(w,h)>=28?closeMask(out,w,h,1):out;
 const{label,sizes}=components(work,w,h);
 if(!sizes.length)return{ok:false,reason:'empty',message:'Nothing would be left of the outline.'};
 let best=0;sizes.forEach((s,i)=>{if(s>sizes[best])best=i});
 const warnings=[],real=sizes.filter(s=>s*px2>=8).length;
 if(real>1)warnings.push(`This split the outline into ${real} pieces. Only the largest was kept; to keep another piece, click it on its own.`);
 let piece=new Uint8Array(w*h);for(let i=0;i<piece.length;i++)piece[i]=label[i]===best?1:0;
 const holes=fillHoles(piece,w,h);
 if(holes.holePx*px2>=minHolePx){
  piece=holes.mask;
  let identical=true;for(let i=0;i<piece.length;i++)if(piece[i]!==mA[i]){identical=false;break}
  // the only effect would be a hole: leave the outline exactly as it was instead of re-fitting it for nothing
  if(identical)return{ok:true,op,unchanged:true,final:true,anchors:base,kind:null,warnings:[],message:'The contour is entirely inside the outline, so cutting it would only leave a hole, and an outline cannot have holes. Nothing changed. Drag the contour onto an edge to notch the outline instead.',before_area_px:areaBefore,area_px:areaBefore};
  warnings.push('The contour would leave a hole. An outline cannot have holes, so the hole was filled. Drag the contour to an edge to notch the outline instead.');
 }
 const raw=outerLoop(piece,w,h);
 if(!raw)return{ok:false,reason:'no_contour',message:'Could not trace the new outline.'};
 const built=loopToOutline(raw,{toImage:p=>[ix0+p[0]/scale,iy0+p[1]/scale],scale,W,H});
 if(!built.ok)return built;
 const polygon=anchorsToPolygon(built.anchors,{closed:true,tolerance:.0008});
 return{ok:true,op,unchanged:false,kind:built.kind,anchors:built.anchors,polygon,points:built.anchors.length,warnings,pieces:real,before_area_px:areaBefore,area_px:polygonArea(polygon.map(p=>[p[0]*W,p[1]*H])),stats:built.stats};
}

// Ready-made contour shapes, as anchors in normalised image coordinates. `cx, cy` is the centre and `rx, ry` the half size, in image pixels.
export function contourPreset(kind,{cx,cy,rx,ry},[W,H]){
 const n=(x,y)=>[x/W,y/H],corners=pts=>polygonToAnchors(pts,W,H);
 if(kind==='diamond')return corners([[cx,cy-ry],[cx+rx,cy],[cx,cy+ry],[cx-rx,cy]]);
 if(kind==='rectangle')return rectangleAnchors((cx-rx)/W,(cy-ry)/H,(cx+rx)/W,(cy+ry)/H);
 if(kind==='ellipse')return ellipseAnchors(cx/W,cy/H,rx/W,ry/H);
 if(kind==='triangle')return corners([[cx,cy-ry],[cx+rx,cy+ry],[cx-rx,cy+ry]]);
 if(kind==='hexagon')return corners(Array.from({length:6},(_,i)=>{const a=-Math.PI/2+i*Math.PI/3;return[cx+rx*Math.cos(a),cy+ry*Math.sin(a)]}));
 throw Error('Unknown contour shape: '+kind);
}

// Where a new contour goes and how big: centred on the outline, about a third of its size, never tiny.
export function defaultContourFrame(base,[W,H]){
 const pts=base&&base.length?anchorsToPolygon(base,{closed:true,tolerance:.002}).map(p=>[p[0]*W,p[1]*H]):[[W*.5,H*.5]];
 let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const p of pts){x0=Math.min(x0,p[0]);y0=Math.min(y0,p[1]);x1=Math.max(x1,p[0]);y1=Math.max(y1,p[1])}
 const bw=Math.max(1,x1-x0),bh=Math.max(1,y1-y0),size=Math.max(Math.min(W,H)*.05,Math.min(Math.max(bw,bh)*.45,Math.min(W,H)*.3));
 return{cx:(x0+x1)/2,cy:(y0+y1)/2,rx:size/2,ry:size/2};
}
