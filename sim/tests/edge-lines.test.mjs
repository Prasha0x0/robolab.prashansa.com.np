import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// r63: the white edge lines of the standard road are their own meshes (one per side, the whole track), so a depth Object / Part click selects a whole line.
const src=readFileSync(new URL('../src/track.js',import.meta.url),'utf8');
test('the white edge lines sit exactly on the painted lines of the road texture',()=>{
 assert.match(src,/x\.fillStyle='#e5e7eb';x\.fillRect\(6,0,5,s\);x\.fillRect\(s-11,0,5,s\)/,'the painted lines: pixels 6-11 and 245-250 of 256');
 assert.match(src,/const EDGE_U=\[\[6\/256,11\/256\],\[245\/256,250\/256\]\];/);
 assert.match(src,/const me=new THREE\.Mesh\(g,MT\.asphalt\);/,'same material, so the track looks the same');
 assert.match(src,/me\.name=me\.userData\.label=k\?'white edge line \(right\)':'white edge line \(left\)'/);
});
test('built once per side over every plain road piece, only for the standard road, and never a physics obstacle',()=>{
 assert.match(src,/ribbon\(s,a,roadMat\(\),\{lift:\.001,label:'track'\}\);segs\.push\(\[s,a\]\)/);
 assert.match(src,/segs\.push\(\[s,TR\.L\]\);if\(roadMat\(\)===MT\.asphalt\)edgeLines\(segs\)\}/);
 const body=src.slice(src.indexOf('function edgeLines('),src.indexOf('function solid('));
 assert.ok(body.length>200);assert.ok(!/obstacles\.push|TOBS\.push|BLK\.push/.test(body),'not in the collision lists');assert.match(body,/lift=\.003/);
});
test('r64: the edge lines leave out the speed bumps (the bumps cover the road there; a line over them poked through in slivers)',()=>{
 assert.match(src,/bumps=TR\.feats\.filter\(f=>f\.type==='bumps'\)\.map\(f=>\[f\.s0,f\.s0\+flen\(f\)\]\);/);
 // the same cut, run on numbers: a road piece 0..10 with bumps 2..3 and 9..12
 const cut=(segs,bumps)=>segs.flatMap(([a,b])=>{let parts=[[a,b]];for(const[c,d]of bumps)parts=parts.flatMap(([x,y])=>d<=x||c>=y?[[x,y]]:[...(c>x?[[x,c]]:[]),...(d<y?[[d,y]]:[])]);return parts});
 assert.ok(src.includes("segs=segs.flatMap(([a,b])=>{let parts=[[a,b]];for(const[c,d]of bumps)parts=parts.flatMap(([x,y])=>d<=x||c>=y?[[x,y]]:[...(c>x?[[x,c]]:[]),...(d<y?[[d,y]]:[])]);return parts});"));
 assert.deepEqual(cut([[0,10]],[[2,3],[9,12]]),[[0,2],[3,9]]);assert.deepEqual(cut([[0,1],[5,6]],[[2,3]]),[[0,1],[5,6]]);
});
