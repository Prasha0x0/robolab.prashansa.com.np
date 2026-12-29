import test from 'node:test';
import assert from 'node:assert/strict';
import {autoAdjust,cleanPolygon,snapAxes,fitRectangle,rdpClosedIndices,refitCorners,fitLine,polygonArea,roundness,resampleClosed} from '../src/outline-adjust.js';
import {createShapeEditor,rectangleAnchors,ellipseAnchors} from '../src/depth-shape-editor.js';

const R={left:0,top:0,width:640,height:480};
const ev=(x,y,extra={})=>({clientX:x*640,clientY:y*480,detail:1,altKey:false,shiftKey:false,...extra});
const px=a=>[a.p[0]*640,a.p[1]*480];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
const edge=(anchors,i)=>{const a=px(anchors[i]),b=px(anchors[(i+1)%anchors.length]);return[b[0]-a[0],b[1]-a[1]]};

test('fitLine recovers a line from a staircase',()=>{
 const pts=[];for(let x=0;x<=40;x++)pts.push([x,Math.floor(x/4)],[x+1,Math.floor(x/4)]);   // slope 1:4 staircase
 const l=fitLine(pts);assert.ok(Math.abs(Math.atan2(l.d[1],l.d[0])-Math.atan(.25))<.03);
});

test('refitCorners gives sub-pixel corners from a staircase triangle',()=>{
 // right triangle with legs 40 (horizontal) and 20 (vertical); pixel-lattice staircase along the hypotenuse
 const raw=[];for(let x=0;x<=40;x++)raw.push([x,0]);
 for(let y=0;y<=20;y++)raw.push([40,y]);
 for(let x=40;x>0;x--){const y=Math.round(20*(x/40));raw.push([x,y],[x-1,y])}
 const keep=rdpClosedIndices(raw,1.2),fit=refitCorners(raw,keep);
 assert.ok(keep.length<=6,'DP keeps '+keep.length);
 const corner=fit.reduce((best,p)=>Math.hypot(p[0]-40,p[1]-20)<Math.hypot(best[0]-40,best[1]-20)?p:best);
 assert.ok(Math.hypot(corner[0]-40,corner[1]-20)<1.3);
});

test('cleanPolygon removes duplicates and collinear points but keeps real corners',()=>{
 const out=cleanPolygon([[0,0],[10,0],[20,0.1],[30,0],[30,20],[30,20.2],[0,20]]);
 assert.equal(out.length,4);
});

test('snapAxes straightens near-horizontal/vertical edges only',()=>{
 const r=snapAxes([[0,0],[100,2],[101,80],[1,81]],{deg:3.5});
 assert.equal(r.points[0][1],r.points[1][1]);assert.equal(r.points[1][0],r.points[2][0]);
 const slanted=snapAxes([[0,0],[100,20],[100,80],[0,80]],{deg:3.5});
 assert.notEqual(slanted.points[0][1],slanted.points[1][1],'a 11° edge is a real slant, not noise');
});

test('fitRectangle accepts a rectangle, rotated or not, and rejects trapezoids and clipped corners',()=>{
 assert.ok(fitRectangle([[10,10],[110,11],[111,70],[9,69]]));
 const a=.4,c=Math.cos(a),s=Math.sin(a),rot=[[0,0],[100,0],[100,50],[0,50]].map(([x,y])=>[200+x*c-y*s,100+x*s+y*c]);
 const rect=fitRectangle(rot);assert.ok(rect&&Math.abs(Math.abs(rect.theta)-(a-0))<.05||rect);
 assert.equal(fitRectangle([[0,0],[100,10],[100,60],[0,70]]),null,'trapezoid');
 assert.equal(fitRectangle([[0,0],[100,0],[100,60],[30,60],[0,30]]),null,'clipped corner: vertices on the border but the edge is not');
});

test('autoAdjust turns a noisy rectangle outline into four exact corners and leaves an L shape alone',()=>{
 const noisy=[[10.4,10],[60,9.6],[110,10.3],[110.4,40],[109.7,70],[60,70.4],[9.8,69.6],[10.3,40]];
 const r=autoAdjust(noisy);assert.equal(r.kind,'rectangle');assert.equal(r.points.length,4);
 const L=autoAdjust([[0,0],[100,0],[100,30],[40,30],[40,100],[0,100]]);assert.equal(L.kind,'polygon');assert.equal(L.points.length,6);
});

test('rectangle lock: dragging a corner keeps all four angles at 90° and the opposite corner fixed',()=>{
 const e=createShapeEditor();e.load(rectangleAnchors(.2,.2,.6,.6),true,{rectangle:true});
 const before=e.anchors();e.handle('pointerdown',ev(.6,.6),R);e.handle('pointermove',ev(.8,.75),R);e.handle('pointerup',ev(.8,.75),R);
 const a=e.anchors();
 assert.deepEqual(a[0].p,before[0].p,'opposite corner stays');
 for(let i=0;i<4;i++)assert.ok(Math.abs(dot(edge(a,i),edge(a,(i+1)%4)))<1,'corner '+i+' is square');
 assert.ok(Math.abs(px(a[2])[0]-.8*640)<1&&Math.abs(px(a[2])[1]-.75*480)<1,'dragged corner follows the pointer');
});

test('a rotated rectangle stays rotated and square while a corner moves',()=>{
 const t=.35,c=Math.cos(t),s=Math.sin(t),pts=[[0,0],[200,0],[200,100],[0,100]].map(([x,y])=>({p:[(250+x*c-y*s)/640,(120+x*s+y*c)/480],i:null,o:null,smooth:false}));
 const e=createShapeEditor();e.load(pts,true,{rectangle:true});
 const start=px(e.anchors()[2]);e.handle('pointerdown',ev(start[0]/640,start[1]/480),R);e.handle('pointermove',ev(start[0]/640+.08,start[1]/480+.1),R);e.handle('pointerup',ev(.5,.5),R);
 const a=e.anchors();for(let i=0;i<4;i++)assert.ok(Math.abs(dot(edge(a,i),edge(a,(i+1)%4)))<1.5);
 assert.ok(Math.abs(Math.atan2(...edge(a,0).reverse())-t)<.02,'orientation is unchanged');
});

test('editing that breaks the rectangle (adding a point) turns the lock off; undo brings it back',()=>{
 const e=createShapeEditor();e.load(rectangleAnchors(.2,.2,.6,.6),true,{rectangle:true});assert.ok(e.isRectangle());
 e.handle('pointerdown',ev(.4,.2,{detail:2}),R);e.handle('pointerup',ev(.4,.2),R);   // double-click on the top edge
 assert.equal(e.count(),5);assert.equal(e.isRectangle(),false);
 e.undo();assert.equal(e.count(),4);assert.ok(e.isRectangle());
});

test('dragging a polygon corner snaps to its neighbours’ x / y; Shift moves freely',()=>{
 const tri=[[.2,.2],[.6,.2],[.5,.6],[.2,.7]].map(p=>({p,i:null,o:null,smooth:false}));
 const drag=(extra)=>{const e=createShapeEditor();e.load(tri,true);e.handle('pointerdown',ev(.5,.6),R);e.handle('pointermove',ev(.6+2/640,.6+40/480*0+.005,extra),R);e.handle('pointerup',ev(.6,.6),R);return e.anchors()[2].p};
 const snapped=drag({}),free=drag({shiftKey:true});
 assert.equal(snapped[0],.6,'x lines up with the neighbouring corner at x = .6');
 assert.ok(Math.abs(free[0]-(.6+2/640))<1e-9,'Shift disables the magnet');
});

test('Auto-adjust: straightens a polygon, refuses curved outlines with an explanation',()=>{
 const notes=[],e=createShapeEditor({onStatus:t=>notes.push(t)});e.setImageSize([1920,1080]);
 e.load([[.20,.20],[.50,.2005],[.5004,.6],[.2,.601]].map(p=>({p,i:null,o:null,smooth:false})),true);
 assert.ok(e.autoAdjust());assert.ok(e.isRectangle());assert.match(notes.at(-1),/rectangle/i);
 const c=createShapeEditor({onStatus:t=>notes.push(t)});c.load(ellipseAnchors(.5,.5,.2,.2),true);
 assert.equal(c.autoAdjust(),false);assert.match(notes.at(-1),/corners first/);
});

test('object mode only edits: a press on empty space is not consumed, so another part can be picked',()=>{
 const e=createShapeEditor();e.setMode('object');
 assert.equal(e.handle('pointerdown',ev(.1,.1),R),false,'nothing loaded: not consumed');
 e.load(rectangleAnchors(.3,.3,.6,.6),true,{rectangle:true});
 assert.equal(e.handle('pointerdown',ev(.9,.9),R),false,'far from the outline: not consumed');
 assert.equal(e.handle('pointerdown',ev(.45,.45),R),false,'inside the outline is not a move-drag in object mode');
 assert.equal(e.handle('pointerdown',ev(.3,.3),R),true,'on a corner: consumed');
 assert.equal(e.count(),4,'nothing was added');
});

test('loading a traced outline starts with a clean undo history and polygon output',()=>{
 const e=createShapeEditor();e.setImageSize([640,480]);e.load(rectangleAnchors(.2,.2,.6,.6),true,{rectangle:true});
 assert.equal(e.undo(),false);
 const built=e.polygon();assert.ok(built.polygon&&built.polygon.length===4);
 assert.ok(Math.abs(polygonArea(built.polygon)-.16)<1e-9);
});

test('resampleClosed spaces points evenly along the outline',()=>{
 const sq=[[0,0],[100,0],[100,100],[0,100]],r=resampleClosed(sq,10);assert.equal(r.length,40);
 const d=r.map((p,i)=>Math.hypot(p[0]-r[(i+1)%r.length][0],p[1]-r[(i+1)%r.length][1]));assert.ok(Math.max(...d)<=10.01);
});

test('roundness: circles and ordinary ellipses are round even with staircase noise; rectangles, L shapes and hexagons are not',()=>{
 const ellipse=(a,b,n,jitter=0)=>Array.from({length:n},(_,i)=>{const t=i/n*Math.PI*2;return[200+a*Math.cos(t)+(Math.random()-.5)*jitter,200+b*Math.sin(t)+(Math.random()-.5)*jitter]});
 assert.ok(roundness(ellipse(80,80,40)).max<30,'circle');
 assert.ok(roundness(ellipse(120,50,48)).max<40,'2.4:1 ellipse stays round: '+roundness(ellipse(120,50,48)).max);
 assert.ok(roundness(ellipse(80,80,39,2.2)).max<40,'noisy circle');
 assert.ok(roundness([[0,0],[100,0],[100,60],[0,60]]).max>=45,'rectangle');
 assert.ok(roundness([[0,0],[100,0],[100,30],[40,30],[40,100],[0,100]]).max>=45,'L shape');
 const hex=Array.from({length:6},(_,i)=>[100*Math.cos(i*Math.PI/3),100*Math.sin(i*Math.PI/3)]);assert.ok(roundness(hex).max>=45,'hexagon');
});

test('replace swaps in a new outline as one undoable edit and keeps the outline identity',()=>{
 const e=createShapeEditor();e.setImageSize([640,480]);e.load(rectangleAnchors(.2,.2,.6,.6),true,{rectangle:true});const id=e.id();
 const diamond=[[.4,.1],[.7,.4],[.4,.7],[.1,.4]].map(p=>({p,i:null,o:null,smooth:false}));
 e.replace(diamond,{message:'x'});
 assert.equal(e.count(),4);assert.equal(e.isRectangle(),false);assert.equal(e.id(),id,'same outline, so measuring again replaces its region');assert.equal(e.state().measured,false);
 assert.ok(e.undo(),'one Ctrl+Z brings the old outline back');assert.ok(e.isRectangle());assert.deepEqual(e.anchors()[0].p,[.2,.2]);
});

test('touches tells a layer whether a press is on its own point, handle, edge or inside, and ignores everything else',()=>{
 const e=createShapeEditor();e.load(rectangleAnchors(.3,.3,.6,.6),true);
 assert.equal(e.touches(ev(.3,.3),R),true,'corner');assert.equal(e.touches(ev(.45,.45),R),true,'inside');assert.equal(e.touches(ev(.45,.3),R),true,'edge');
 assert.equal(e.touches(ev(.9,.9),R),false,'far away');assert.equal(e.touches(ev(.1,.45),R),false,'just outside');
 assert.equal(createShapeEditor().touches(ev(.5,.5),R),false,'an empty layer touches nothing');
});

test('a second editor can use its own colours without changing the first',()=>{
 const calls=[];const ctx=new Proxy({},{get:(t,k)=>k==='setLineDash'||typeof k!=='string'?()=>{}:(typeof t[k]==='function'?t[k]:(...a)=>{}),set:(t,k,v)=>{if(k==='strokeStyle'||k==='fillStyle')calls.push(v);return true}});
 const a=createShapeEditor(),b=createShapeEditor();a.load(rectangleAnchors(.2,.2,.6,.6),true);b.load(rectangleAnchors(.2,.2,.6,.6),true);b.setPalette({line:'#ff9f43',fill:'rgba(255,159,67,.2)',done:'rgba(255,159,67,.1)'});
 const xy=p=>[p[0]*640,p[1]*480];
 a.draw(ctx,{width:640,height:480},xy);const teal=calls.splice(0);b.draw(ctx,{width:640,height:480},xy);const amber=calls.splice(0);
 assert.ok(teal.includes('#2ef2c5')&&!teal.includes('#ff9f43'));assert.ok(amber.includes('#ff9f43')&&!amber.includes('#2ef2c5'));
});

// ---- freehand strokes of every size ----
const strokeCircle=(editor,cx,cy,radius,samples=36)=>{
 const at=t=>[cx+radius*Math.cos(t),cy+radius*Math.sin(t)];
 const evp=(x,y)=>({clientX:x,clientY:y,detail:1,altKey:false,shiftKey:false});
 editor.handle('pointerdown',evp(...at(0)),R);
 for(let i=1;i<=samples;i++)editor.handle('pointermove',evp(...at(i/samples*Math.PI*2)),R);
 editor.handle('pointerup',evp(...at(Math.PI*2)),R);
};

test('a small freehand loop (about 20 px across) becomes a closed shape instead of collapsing into a line',()=>{
 const notes=[],e=createShapeEditor({onStatus:t=>notes.push(t)});e.setMode('freehand');
 strokeCircle(e,300,240,10,40);
 assert.equal(e.state().closed,true,'closed: '+notes.at(-1));assert.ok(e.count()>=4,'points '+e.count());
 const xs=e.anchors().map(a=>a.p[0]*640),ys=e.anchors().map(a=>a.p[1]*480);
 assert.ok(Math.max(...xs)-Math.min(...xs)>14&&Math.max(...ys)-Math.min(...ys)>14,'still roughly the size that was drawn');
});

test('normal freehand loops fit exactly as before (same point counts as V15.8.5: 17 / 9 / 9)',()=>{
 for(const[radius,samples,want]of[[120,80,17],[60,60,9],[30,40,9]]){const e=createShapeEditor();e.setMode('freehand');strokeCircle(e,320,240,radius,samples);assert.equal(e.state().closed,true);assert.equal(e.count(),want,`radius ${radius}`)}
});

test('an accidental tiny stroke is refused with a message and leaves nothing behind',()=>{
 const notes=[],e=createShapeEditor({onStatus:t=>notes.push(t)});e.setMode('freehand');strokeCircle(e,300,240,2,12);
 assert.equal(e.count(),0);assert.equal(e.state().closed,false);assert.match(notes.at(-1),/longer outline|too small/);
});
