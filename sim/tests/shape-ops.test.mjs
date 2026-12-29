import test from 'node:test';
import assert from 'node:assert/strict';
import {combineOutlines,rasterizePolygon,contourPreset,defaultContourFrame,CONTOUR_KINDS} from '../src/shape-ops.js';
import {rectangleAnchors,ellipseAnchors,anchorsToPolygon} from '../src/depth-shape-editor.js';
import {polygonArea,polygonToAnchors} from '../src/outline-adjust.js';

const W=1920,H=1080,SIZE=[W,H];
const px=anchors=>anchorsToPolygon(anchors,{closed:true,tolerance:.0005}).map(p=>[p[0]*W,p[1]*H]);
const rect=(x0,y0,x1,y1)=>rectangleAnchors(x0/W,y0/H,x1/W,y1/H);
const poly=pts=>polygonToAnchors(pts,W,H);
const diamond=(cx,cy,r)=>poly([[cx,cy-r],[cx+r,cy],[cx,cy+r],[cx-r,cy]]);
const areaOf=res=>polygonArea(px(res.anchors));
const bbox=pts=>({x0:Math.min(...pts.map(p=>p[0])),y0:Math.min(...pts.map(p=>p[1])),x1:Math.max(...pts.map(p=>p[0])),y1:Math.max(...pts.map(p=>p[1]))});
// exact reference: Sutherland-Hodgman clipping of a polygon by a CONVEX clip polygon
function clipConvex(subject,clip){
 const inside=(p,a,b)=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>=0;
 const inter=(p,q,a,b)=>{const dx=q[0]-p[0],dy=q[1]-p[1],ex=b[0]-a[0],ey=b[1]-a[1],t=((a[0]-p[0])*ey-(a[1]-p[1])*ex)/(dx*ey-dy*ex);return[p[0]+t*dx,p[1]+t*dy]};
 const orient=clip.reduce((s,p,i)=>s+(clip[(i+1)%clip.length][0]-p[0])*(clip[(i+1)%clip.length][1]+p[1]),0)>0?clip.slice().reverse():clip;
 let out=subject;
 for(let i=0;i<orient.length&&out.length;i++){const a=orient[i],b=orient[(i+1)%orient.length],input=out;out=[];
  for(let j=0;j<input.length;j++){const p=input[j],q=input[(j+1)%input.length],pi=inside(p,a,b),qi=inside(q,a,b);
   if(pi&&qi)out.push(q);else if(pi&&!qi)out.push(inter(p,q,a,b));else if(!pi&&qi){out.push(inter(p,q,a,b));out.push(q)}}}
 return out;
}
const near=(a,b,rel,msg)=>assert.ok(Math.abs(a-b)<=b*rel+1,`${msg}: ${a.toFixed(1)} vs exact ${b.toFixed(1)}`);

test('add: a diamond joined to a rectangle has exactly the area of the union and keeps the diamond tips',()=>{
 const base=rect(100,100,300,200),shape=diamond(300,150,60),A=px(base),B=px(shape);
 const inter=polygonArea(clipConvex(A,B)),exact=polygonArea(A)+polygonArea(B)-inter;
 const res=combineOutlines(base,shape,'add',{imageSize:SIZE});
 assert.ok(res.ok&&!res.unchanged,res.message);near(areaOf(res),exact,.007,'union area');
 const b=bbox(px(res.anchors));
 assert.ok(Math.abs(b.x1-360)<=1.5&&Math.abs(b.y0-90)<=1.5&&Math.abs(b.y1-210)<=1.5&&Math.abs(b.x0-100)<=1.5,JSON.stringify(b));
 assert.equal(res.kind,'polygon');assert.deepEqual(res.warnings,[]);assert.ok(res.area_px>res.before_area_px);
});

test('cut: a diamond bitten out of a corner leaves exactly the difference',()=>{
 const base=rect(100,100,300,200),shape=diamond(300,100,50),A=px(base),B=px(shape);
 const exact=polygonArea(A)-polygonArea(clipConvex(A,B)),res=combineOutlines(base,shape,'cut',{imageSize:SIZE});
 assert.ok(res.ok,res.message);near(areaOf(res),exact,.007,'difference area');assert.ok(res.area_px<res.before_area_px);
 // the notch is a diagonal edge: no vertex of the result lies inside the diamond
 const inDiamond=p=>Math.abs(p[0]-300)+Math.abs(p[1]-100)<50-1.5;
 assert.ok(px(res.anchors).every(p=>!inDiamond(p)),'nothing of the outline survives inside the cut');
});

test('intersect: keeps exactly the overlap',()=>{
 const base=rect(100,100,300,200),shape=diamond(280,150,70),exact=polygonArea(clipConvex(px(base),px(shape)));
 const res=combineOutlines(base,shape,'intersect',{imageSize:SIZE});assert.ok(res.ok,res.message);near(areaOf(res),exact,.007,'overlap area');
});

test('two rectangles that exactly share an edge join into one exact rectangle (coincident edges are the classic clipping failure)',()=>{
 const res=combineOutlines(rect(100,100,300,200),rect(300,100,420,200),'add',{imageSize:SIZE});
 assert.ok(res.ok,res.message);assert.equal(res.kind,'rectangle');assert.equal(res.points,4);
 const b=bbox(px(res.anchors));for(const[got,want]of[[b.x0,100],[b.y0,100],[b.x1,420],[b.y1,200]])assert.ok(Math.abs(got-want)<=.8,`${got} vs ${want}`);
});

test('a rectangle cut from the corner of a rectangle gives an exact L shape',()=>{
 const res=combineOutlines(rect(100,100,400,300),rect(300,200,500,400),'cut',{imageSize:SIZE});
 assert.ok(res.ok&&res.points===6,'L shape has 6 corners, got '+res.points);near(areaOf(res),300*200-100*100,.004,'L area');
});

test('no-ops are reported and leave the outline untouched',()=>{
 const base=rect(100,100,300,200);
 const inside=combineOutlines(base,diamond(200,150,30),'add',{imageSize:SIZE});assert.ok(inside.ok&&inside.unchanged);assert.equal(inside.anchors,base);assert.match(inside.message,/already inside/);
 const away=combineOutlines(base,diamond(800,600,40),'cut',{imageSize:SIZE});assert.ok(away.ok&&away.unchanged);assert.match(away.message,/does not touch/);
 const covers=combineOutlines(base,rect(0,0,600,400),'intersect',{imageSize:SIZE});assert.ok(covers.ok&&covers.unchanged);
});

test('refusals have clear messages',()=>{
 const base=rect(100,100,300,200);
 assert.match(combineOutlines(base,diamond(900,700,40),'intersect',{imageSize:SIZE}).message,/do not overlap/);
 assert.match(combineOutlines(base,rect(50,50,400,300),'cut',{imageSize:SIZE}).message,/Nothing would be left/);
 assert.match(combineOutlines([],diamond(1,1,1),'add',{imageSize:SIZE}).message,/no outline yet/);
 assert.match(combineOutlines(base,[],'add',{imageSize:SIZE}).message,/no contour yet/);
 assert.equal(combineOutlines(base,base,'merge',{imageSize:SIZE}).ok,false);
});

test('a cut fully inside would only leave a hole: the outline is left exactly as it was and the person is told why',()=>{
 const base=rect(100,100,500,400),res=combineOutlines(base,diamond(300,250,60),'cut',{imageSize:SIZE});
 assert.ok(res.ok&&res.unchanged&&res.final,res.message);assert.equal(res.anchors,base,'not even re-fitted');assert.match(res.message,/only leave a hole/);assert.match(res.message,/Nothing changed/);
});

test('when a cut leaves a hole AND changes the outline elsewhere, the hole is filled and a warning is returned',()=>{
 // a C-shaped contour: it notches the left edge and encloses a pocket of the outline that it also cuts away from the rest
 const base=rect(100,100,500,400),c=poly([[60,150],[300,150],[300,350],[60,350],[60,320],[270,320],[270,180],[60,180]]);   // ring open to the left edge
 const res=combineOutlines(base,c,'cut',{imageSize:SIZE});
 assert.ok(res.ok,res.message);assert.ok(!res.unchanged);assert.ok(res.area_px<res.before_area_px);
 assert.ok(res.warnings.some(w=>/hole|pieces/.test(w)),'the outline cannot keep an island or a hole: '+JSON.stringify(res.warnings));
});

test('a cut that splits the outline keeps the larger piece and says so',()=>{
 const res=combineOutlines(rect(100,100,500,300),rect(150,60,200,340),'cut',{imageSize:SIZE});   // bar near the left end: 50 px | rest
 assert.ok(res.ok,res.message);assert.ok(res.warnings.some(w=>/split the outline into 2 pieces/.test(w)),JSON.stringify(res.warnings));
 const b=bbox(px(res.anchors));assert.ok(b.x0>=199&&b.x1<=501,'the larger, right-hand piece was kept');near(areaOf(res),300*200,.006,'kept area');
});

test('round results become smooth curves and stay accurate',()=>{
 const A=ellipseAnchors(300/W,300/H,120/W,80/H),B=ellipseAnchors(400/W,320/H,100/W,100/H),res=combineOutlines(A,B,'add',{imageSize:SIZE});
 assert.ok(res.ok,res.message);assert.equal(res.kind,'curve');assert.ok(res.points>=6&&res.points<=48,'points '+res.points);
 // reference: very fine point-in-ellipse sampling
 let hit=0;const step=1;for(let y=180;y<440;y+=step)for(let x=150;x<520;x+=step){if(((x-300)/120)**2+((y-300)/80)**2<=1||((x-400)/100)**2+((y-320)/100)**2<=1)hit++}
 near(areaOf(res),hit*step*step,.02,'curve union area');
});

test('shapes partly outside the image are clipped to it',()=>{
 const res=combineOutlines(rect(100,100,400,300),diamond(0,200,150),'add',{imageSize:SIZE});
 assert.ok(res.ok,res.message);for(const p of res.polygon){assert.ok(p[0]>=-1e-6&&p[0]<=1+1e-6&&p[1]>=-1e-6&&p[1]<=1+1e-6)}
 assert.ok(bbox(px(res.anchors)).x0<=1,'reaches the image edge');
});

test('works at other image sizes and when the raster has to be reduced',()=>{
 const big=[7680,4320],mk=(x0,y0,x1,y1)=>rectangleAnchors(x0/big[0],y0/big[1],x1/big[0],y1/big[1]);
 const res=combineOutlines(mk(500,500,4500,3000),mk(4000,1000,6000,2500),'add',{imageSize:big});
 assert.ok(res.ok&&res.points===8,'union of two overlapping rectangles has 8 corners, got '+res.points);
 const b=bbox(anchorsToPolygon(res.anchors,{closed:true,tolerance:.0005}).map(p=>[p[0]*big[0],p[1]*big[1]]));
 assert.ok(Math.abs(b.x1-6000)<=6&&Math.abs(b.x0-500)<=6,'accurate to well under a thousandth of the image even when downscaled');
});

test('rasterizePolygon area matches the analytic area and is even-odd',()=>{
 const tri=[[10,10],[210,10],[10,110]],m=rasterizePolygon(tri,{x0:0,y0:0,w:220,h:120,scale:1});let c=0;for(const v of m)c+=v;near(c,10000,.01,'triangle');
 const star=[[0,0],[100,0],[100,100],[0,100],[25,25],[75,25],[75,75],[25,75]],s=rasterizePolygon(star,{x0:-5,y0:-5,w:110,h:110,scale:1});
 assert.equal(s[50*110+50],0,'the inner square is a hole under even-odd');
});

test('every contour preset is the right shape and size',()=>{
 const frame={cx:600,cy:400,rx:80,ry:50};
 const area=k=>polygonArea(px(contourPreset(k,frame,SIZE)));
 near(area('diamond'),2*80*50,.002,'diamond');near(area('rectangle'),4*80*50,.002,'rectangle');near(area('ellipse'),Math.PI*80*50,.01,'ellipse');
 near(area('triangle'),2*80*50,.002,'triangle');near(area('hexagon'),(3*Math.sqrt(3)/2)*80*50*(80/80),.02,'hexagon (circumscribed ellipse)');
 assert.deepEqual([...CONTOUR_KINDS],['diamond','rectangle','ellipse','triangle','hexagon']);assert.throws(()=>contourPreset('star',frame,SIZE),/Unknown contour/);
 assert.equal(contourPreset('diamond',frame,SIZE).length,4);assert.equal(contourPreset('hexagon',frame,SIZE).length,6);
 assert.ok(contourPreset('diamond',frame,SIZE).every(a=>!a.i&&!a.o),'polygon presets are corner points');
});

test('a new contour starts centred on the outline, a sensible size, and fully on screen',()=>{
 const f=defaultContourFrame(rect(800,300,1000,700),SIZE);
 assert.ok(Math.abs(f.cx-900)<1&&Math.abs(f.cy-500)<1);assert.ok(f.rx*2>=Math.min(W,H)*.05&&f.rx*2<=Math.min(W,H)*.3+1);
 const empty=defaultContourFrame([],SIZE);assert.ok(Math.abs(empty.cx-W/2)<1);
 const tiny=defaultContourFrame(rect(10,10,14,14),SIZE);assert.ok(tiny.rx*2>=Math.min(W,H)*.05-1,'never tiny');
});
