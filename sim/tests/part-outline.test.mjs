import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {BufferGeometryUtils} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {meshComponents,tracePartOutline,cpuNearest,gridFor,visibleMask,pieceAt,outerLoop,rasterizeFaces,openMask,closeMask} from '../src/part-outline.js';
import {objectSilhouette} from '../src/depth-object-silhouette.js';
import {DepthSnapshot} from '../src/depth-core.js';

const W=640,H=480;
const camera=(y=0)=>{const c=new T.PerspectiveCamera(50,W/H,.05,50);c.position.set(0,y,0);c.updateMatrixWorld(true);c.matrixWorldInverse.copy(c.matrixWorld).invert();return c};
const box=(w,h,d,x,y,z,rz=0)=>{const g=new T.BoxGeometry(w,h,d);g.rotateZ(rz);g.translate(x,y,z);return g};
const meshOf=(geometry,color=0x888888,side=T.FrontSide)=>{const m=new T.Mesh(geometry,new T.MeshBasicMaterial({color,side}));m.updateMatrixWorld(true);return m};
const sourceOf=m=>({id:m.uuid,position:m.geometry.attributes.position,index:m.geometry.index,matrixWorld:m.matrixWorld,side:m.material.side,geometry:m.geometry});
const project=(c,x,y,z)=>{const v=new T.Vector3(x,y,z).project(c);return[(v.x+1)/2*W,(1-v.y)/2*H]};
const bounds=poly=>{const xs=poly.map(p=>p[0]*W),ys=poly.map(p=>p[1]*H);return{x0:Math.min(...xs),x1:Math.max(...xs),y0:Math.min(...ys),y1:Math.max(...ys)}};

// A railing: four posts merged into ONE mesh (like the track's merged boxes), a yellow rail and a navy rail in front of them.
function railing({slant=0}={}){
 const posts=meshOf(BufferGeometryUtils.mergeBufferGeometries([-.9,-.3,.3,.9].map(x=>box(.1,1.2,.1,x,0,-2))),0x6b7280);
 const yellow=meshOf(box(3.4,.1,.06,0,.32,-1.9,slant),0xfacc15),navy=meshOf(box(3.4,.1,.06,0,-.25,-1.9),0x111827);
 return{posts,yellow,navy,all:[posts,yellow,navy]};
}
const run=(scene,target,click,c=camera(),extra={})=>{
 const sources=scene.all.map(sourceOf),src=sourceOf(target);
 const hitFace=(()=>{const s=new T.Scene();scene.all.forEach(m=>s.add(m));const q=new DepthSnapshot(s);try{return q.point(c,...click)}finally{q.dispose()}})();
 assert.equal(hitFace?.mesh_id,target.uuid,'the click lands on the intended mesh');
 return tracePartOutline({source:src,faceIndex:hitFace.face_index,camera:c,imageSize:[W,H],click,nearest:cpuNearest(sources,c,[W,H]),...extra});
};

test('welding by position joins the six sides of a box and keeps separate boxes separate',()=>{
 const one=meshComponents(new T.BoxGeometry(1,1,1));assert.equal(one.count,1);
 const four=meshComponents(BufferGeometryUtils.mergeBufferGeometries([0,2,4,6].map(x=>box(1,1,1,x,0,0))));assert.equal(four.count,4);
 assert.deepEqual(four.sizes,[12,12,12,12]);
 assert.equal(meshComponents(new T.SphereGeometry(1,16,12)).count,1,'a sphere is one piece even though its seam duplicates vertices');
});

test('clicking one post of a merged railing outlines only that post, only where it is visible',()=>{
 const scene=railing(),c=camera(),res=run(scene,scene.posts,[project(c,.3,.04,-2)[0]/W,project(c,.3,.04,-2)[1]/H]);
 assert.ok(res.ok,res.message);
 const b=bounds(res.polygon);
 // visible span: from the yellow rail's lower edge (y = .27 at z = -1.9) down to the navy rail's upper edge (y = -.20)
 const top=project(c,.3,.27,-1.9)[1],bottom=project(c,.3,-.20,-1.9)[1];
 assert.ok(Math.abs(b.y0-top)<=1.6,`top ${b.y0.toFixed(2)} should sit on the yellow rail's lower edge ${top.toFixed(2)}`);
 assert.ok(Math.abs(b.y1-bottom)<=1.6,`bottom ${b.y1.toFixed(2)} should sit on the navy rail's upper edge ${bottom.toFixed(2)}`);
 // width: only the clicked post, not its neighbours
 // the camera sees the post's front face (z = -1.95) and its near side face, whose back edge (z = -2.05) is the left-most corner
 const left=project(c,.25,0,-2.05)[0],right=project(c,.35,0,-1.95)[0];
 assert.ok(Math.abs(b.x0-left)<=1.6&&Math.abs(b.x1-right)<=1.6,`x span ${b.x0.toFixed(1)}–${b.x1.toFixed(1)} should be the one post ${left.toFixed(1)}–${right.toFixed(1)}`);
 assert.equal(res.kind,'rectangle','horizontal rails above and below leave an exact rectangle');
 assert.equal(res.points,4);
 assert.equal(res.component.pieces_in_mesh,4);
});

test('the old whole-mesh silhouette overshoots; the new outline is a fraction of its height',()=>{
 const scene=railing(),c=camera(),click=[project(c,.3,.04,-2)[0]/W,project(c,.3,.04,-2)[1]/H],res=run(scene,scene.posts,click);
 const legacy=objectSilhouette([scene.posts],c).loops.filter(l=>!l.hole);
 const legacyTall=Math.max(...legacy.flatMap(l=>l.points.map(p=>p[1])))-Math.min(...legacy.flatMap(l=>l.points.map(p=>p[1])));
 const tall=bounds(res.polygon).y1/H-bounds(res.polygon).y0/H;
 assert.ok(legacy.length>=4,'legacy path outlines every post');
 assert.ok(tall<legacyTall*.7,`new height ${tall.toFixed(3)} vs legacy ${legacyTall.toFixed(3)}`);
});

test('a slanted rail gives a straight-edged quadrilateral, not a forced rectangle',()=>{
 const scene=railing({slant:.2}),c=camera(),click=[project(c,.3,.0,-2)[0]/W,project(c,.3,.0,-2)[1]/H],res=run(scene,scene.posts,click);
 assert.ok(res.ok,res.message);assert.equal(res.kind,'polygon');assert.ok(res.points<=5,'a few straight edges, got '+res.points);
 const top=res.polygon.filter(p=>p[1]*H<200).map(p=>p[1]*H);
 assert.ok(Math.max(...top)-Math.min(...top)>4,'the slanted top edge is preserved ('+(Math.max(...top)-Math.min(...top)).toFixed(1)+' px of rise)');
 const xs=res.polygon.map(p=>p[0]*W);assert.ok(Math.max(...xs)-Math.min(...xs)<35,'still only the clicked post');
});

test('the same piece is found by clicking above or below a rail (separate visible pieces stay separate)',()=>{
 const scene=railing(),c=camera(),upper=run(scene,scene.posts,[project(c,.3,.1,-2)[0]/W,project(c,.3,.1,-2)[1]/H]),lower=run(scene,scene.posts,[project(c,.3,-.45,-2)[0]/W,project(c,.3,-.45,-2)[1]/H]);
 assert.ok(upper.ok&&lower.ok);
 const a=bounds(upper.polygon),b=bounds(lower.polygon);
 assert.ok(a.y1<=b.y0+1,'the piece above the navy rail does not touch the piece below it');
 assert.ok(bounds(lower.polygon).y0>=project(c,.3,-.2,-1.9)[1]-1.6,'the lower piece starts below the navy rail');
});

test('a sphere becomes a few smooth editable points that hug the true silhouette',()=>{
 const ball=meshOf(new T.SphereGeometry(.5,48,32).translate(0,0,-3)),c=camera(),res=run({all:[ball]},ball,[.5,.5]);
 assert.ok(res.ok,res.message);assert.equal(res.kind,'curve');
 assert.ok(res.points>=6&&res.points<=48,'anchors '+res.points);
 const b=bounds(res.polygon),ratio=res.area_px/((b.x1-b.x0)*(b.y1-b.y0));
 assert.ok(Math.abs(ratio-Math.PI/4)<.03,'area ratio '+ratio.toFixed(3));
 const r=Math.asin(.5/3)*0+Math.hypot(...[project(c,.5,0,-3)[0]-project(c,0,0,-3)[0],0]);   // pinhole radius of the sphere centre-line
 assert.ok(Math.abs((b.x1-b.x0)/2-r)<=r*.04+1,'half width '+((b.x1-b.x0)/2).toFixed(1)+' vs '+r.toFixed(1));
});

test('back faces of a single-sided plane are not outlined (as the GPU would not draw them)',()=>{
 const plane=meshOf(new T.PlaneGeometry(2,2).translate(0,0,-3),0xffffff,T.FrontSide);plane.rotation.y=Math.PI;plane.position.z=-6;plane.updateMatrixWorld(true);
 const c=camera(),r=tracePartOutline({source:sourceOf(plane),faceIndex:0,camera:c,imageSize:[W,H],click:[.5,.5],nearest:cpuNearest([sourceOf(plane)],c,[W,H])});
 assert.equal(r.ok,false);assert.ok(['no_triangles','not_visible'].includes(r.reason),r.reason);
});

test('a part that is completely hidden is refused with a clear message',()=>{
 const wall=meshOf(box(6,4,.1,0,0,-1.5),0xff0000),hidden=meshOf(box(.4,.4,.4,0,0,-3),0x00ff00),c=camera(),s=[sourceOf(wall),sourceOf(hidden)];
 const r=tracePartOutline({source:sourceOf(hidden),faceIndex:0,camera:c,imageSize:[W,H],click:[.5,.5],nearest:cpuNearest(s,c,[W,H])});
 assert.equal(r.ok,false);assert.equal(r.reason,'not_visible');assert.match(r.message,/visible/);
});

test('clicking a pixel or two off the edge still selects the part',()=>{
 const scene=railing(),c=camera(),y=project(c,.3,.04,-2)[1],edge=project(c,.35,0,-1.95)[0];
 // the click sits 2 px inside the right edge: the hit test reaches the post and the piece is found
 const res=run(scene,scene.posts,[(edge-2)/W,y/H]);
 assert.ok(res.ok,res.message);assert.equal(res.points,4);
});

test('visibleMask removes pixels where a nearer surface or a different mesh is drawn',()=>{
 const own={mask:Uint8Array.from([1,1,1,1]),depth:Float32Array.from([2,2,2,2])},near={z:Float32Array.from([2,1.5,2.0005,NaN]),meshAt:i=>i===2?'other':'me'};
 const v=visibleMask(own,near,{meshId:'me'});assert.deepEqual([...v.mask],[1,0,0,0]);assert.equal(v.hidden,3);
});

test('pieceAt keeps only the 4-connected piece under the click',()=>{
 const w=8,h=3,mask=new Uint8Array(w*h);for(const x of[0,1,2,5,6])mask[1*w+x]=1;
 const p=pieceAt(mask,w,h,1,1);assert.equal(p.count,3);assert.equal(pieceAt(mask,w,h,6,1).count,2);assert.equal(pieceAt(mask,w,h,4,1,{radius:0}),null);
 assert.equal(pieceAt(mask,w,h,3,1,{radius:2}).count,3,'snaps to the nearest pixel within the radius');
});

test('outerLoop returns the lattice contour of a filled square',()=>{
 const w=6,h=6,mask=new Uint8Array(w*h);for(let y=1;y<5;y++)for(let x=1;x<5;x++)mask[y*w+x]=1;
 const loop=outerLoop(mask,w,h);const xs=loop.map(p=>p[0]),ys=loop.map(p=>p[1]);
 assert.deepEqual([Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)],[1,5,1,5]);
});

test('gridFor keeps the camera image resolution and caps very large crops',()=>{
 assert.deepEqual(gridFor([.25,.25,.5,.75],[640,480],1280),{w:160,h:240,scale:1});
 const g=gridFor([0,0,1,1],[3840,2160],1280);assert.equal(g.w,1280);assert.ok(g.scale<1);
});

test('rasterizeFaces honours the material side and mirrored transforms',()=>{
 const c=camera(),plane=meshOf(new T.PlaneGeometry(2,2).translate(0,0,-3),0xffffff,T.FrontSide),grid={w:64,h:48};
 assert.ok(rasterizeFaces(sourceOf(plane),c,grid).triangles>0);
 const mirrored=meshOf(new T.PlaneGeometry(2,2).translate(0,0,-3),0xffffff,T.FrontSide);mirrored.scale.x=-1;mirrored.updateMatrixWorld(true);
 assert.ok(rasterizeFaces(sourceOf(mirrored),c,grid).triangles>0,'a mirrored plane still faces the camera');
});

test('openMask removes slivers narrower than the window but keeps wide areas and exact rectangle corners',()=>{
 const w=40,h=30,m=new Uint8Array(w*h);for(let y=5;y<25;y++)for(let x=5;x<30;x++)m[y*w+x]=1;   // 25 x 20 block
 for(let y=25;y<30;y++)m[y*w+12]=1;                                                             // 1-px wide spike hanging below it
 const o=openMask(m,w,h,1);
 assert.equal(o[27*w+12],0,'sliver is gone');assert.equal(o[10*w+10],1);
 for(const[x,y]of[[5,5],[29,5],[5,24],[29,24]])assert.equal(o[y*w+x],1,'rectangle corner kept at '+x+','+y);
 let count=0;for(const v of o)count+=v;assert.equal(count,25*20,'the block is unchanged');
 const touching=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<10;x++)touching[y*w+x]=1;
 let c2=0;for(const v of openMask(touching,w,h,1))c2+=v;assert.equal(c2,10*h,'a part touching the crop edge is not eaten');
});

test('a thin sliver of the post visible through a gap is not part of the outline',()=>{
 // post 0.1 wide; two rails 1 cm apart leave a ~2 px wide gap that shows a sliver of the post
 const posts=meshOf(box(.1,1.2,.1,.3,0,-2),0x6b7280),railA=meshOf(box(3.4,.1,.06,0,.32,-1.9),0xfacc15),railB=meshOf(box(3.4,.1,.06,0,.12,-1.9),0x111827),railC=meshOf(box(3.4,.06,.06,0,-.01,-1.9),0x111827);
 const scene={all:[posts,railA,railB,railC]},c=camera(),click=[project(c,.3,.5,-2)[0]/W,project(c,.3,.5,-2)[1]/H],res=run(scene,posts,click);
 assert.ok(res.ok,res.message);
 const b=bounds(res.polygon);assert.ok(b.y1<project(c,.3,.27,-1.9)[1]+60,'outline stays in the upper visible piece');
});

test('closeMask fills hairline cracks (a failed seam pixel) but keeps real gaps wider than the window',()=>{
 const w=30,h=20,m=new Uint8Array(w*h);for(let y=3;y<17;y++)for(let x=3;x<27;x++)m[y*w+x]=1;
 for(let y=6;y<14;y++)m[y*w+14]=0;                       // 1-px crack inside, open at neither end
 for(let y=3;y<9;y++)m[y*w+20]=0;                        // 1-px crack open to the top edge
 for(let y=3;y<17;y++){m[y*w+7]=0;m[y*w+8]=0;m[y*w+9]=0} // 3-px wide gap: a real gap
 const c=closeMask(m,w,h,1);
 assert.equal(c[10*w+14],1,'inner crack filled');assert.equal(c[5*w+20],1,'crack open to the edge filled');
 assert.equal(c[10*w+8],0,'a 3 px gap stays');assert.equal(c[2*w+10],0,'nothing grows outside the part');
});

test('complete mode outlines the whole post (an exact rectangle) even where rails hide it; visible mode still stops at the rails',()=>{
 const scene=railing(),c=camera(),click=[project(c,.3,.04,-2)[0]/W,project(c,.3,.04,-2)[1]/H];
 const visible=run(scene,scene.posts,click),complete=run(scene,scene.posts,click,c,{complete:true});
 assert.ok(visible.ok&&complete.ok,visible.message||complete.message);
 assert.equal(visible.complete,false);assert.equal(complete.complete,true);
 // analytic silhouette of the post: x from its back-left edge to its front-right edge, y from the front top to the front bottom
 const left=project(c,.25,0,-2.05)[0],right=project(c,.35,0,-1.95)[0],top=project(c,.3,.6,-1.95)[1],bottom=project(c,.3,-.6,-1.95)[1],b=bounds(complete.polygon);
 for(const[got,want,name]of[[b.x0,left,'left'],[b.x1,right,'right'],[b.y0,top,'top'],[b.y1,bottom,'bottom']])assert.ok(Math.abs(got-want)<=1.7,`${name}: ${got.toFixed(2)} vs ${want.toFixed(2)}`);
 assert.equal(complete.kind,'rectangle');assert.equal(complete.points,4);
 // it covers the part the rails hide, so it is much taller than the visible piece, and it is still only ONE post
 assert.ok(bounds(visible.polygon).y1-bounds(visible.polygon).y0<(b.y1-b.y0)*.6);
 assert.ok(b.x1-b.x0<40,'still only the clicked post, not its neighbours');
 assert.ok(complete.area_px>visible.area_px*1.5);
 assert.ok(complete.hidden_share>0.1&&complete.hidden_share<0.3,'the hidden share is still reported so the person can see how much was filled in');
});

test('complete mode on a part nothing hides equals visible mode',()=>{
 const ball=meshOf(new T.SphereGeometry(.5,48,32).translate(0,0,-3)),a=run({all:[ball]},ball,[.5,.5]),b=run({all:[ball]},ball,[.5,.5],camera(),{complete:true});
 assert.ok(Math.abs(a.area_px-b.area_px)/a.area_px<.005);assert.equal(a.kind,b.kind);
});
