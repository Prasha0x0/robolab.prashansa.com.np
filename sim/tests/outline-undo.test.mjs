import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createShapeEditor,rectangleAnchors} from '../src/depth-shape-editor.js';
// V15.10.22: an outline stays editable after Enter, and Ctrl+Z also undoes a new outline, Clear and Esc
const ed=()=>createShapeEditor({onMeasure:()=>{}});
const key=(e,k,ctrl=false)=>e.key({key:k,ctrlKey:ctrl,metaKey:false,preventDefault(){}});
test('a new outline is one undoable step: Ctrl+Z brings back the one before',()=>{const e=ed();e.load(rectangleAnchors(.1,.1,.3,.3),true,{rectangle:true});e.load(rectangleAnchors(.5,.5,.9,.9),true);
 assert.equal(e.anchors()[0].p[0],.5);assert.ok(key(e,'z',true));assert.equal(e.anchors()[0].p[0],.1,'previous outline back')});
test('Enter measures and the outline stays editable afterwards; Ctrl+Z still works after Enter',()=>{let n=0;const e=createShapeEditor({onMeasure:()=>n++});e.touches({clientX:0,clientY:0},{left:0,top:0,width:640,height:480});e.load(rectangleAnchors(.1,.1,.4,.4),true);
 assert.ok(key(e,'Enter'));assert.equal(n,1);assert.equal(e.count(),4,'points kept after measuring');assert.ok(e.toggleSmooth());assert.ok(key(e,'z',true),'edit after Enter can be undone');assert.ok(key(e,'Enter'));assert.equal(n,2,'measures again')});
test('Clear and Esc can be undone',()=>{const e=ed();e.load(rectangleAnchors(.1,.1,.4,.4),true);e.clear();assert.equal(e.count(),0);assert.ok(key(e,'z',true));assert.equal(e.count(),4);
 assert.ok(key(e,'Escape'));assert.equal(e.count(),0);assert.ok(key(e,'z',true));assert.equal(e.count(),4)});
test('a finished Rectangle or Polygon becomes an editable outline in the depth tool',()=>{const t=readFileSync(new URL('../src/depth-tool.js',import.meta.url),'utf8');
 assert.match(t,/legacyEdit=\(\)=>\['rectangle','polygon'\]\.includes\(\$\('depthMode'\)\.value\)&&shapes\.visible\(\)/);
 assert.match(t,/shapes\.load\(rectangleAnchors\(/,'a drawn rectangle is loaded as an editable outline');assert.match(t,/shapes\.load\(list,true\);shapes\.measure\(\)/,'a finished polygon too');
 assert.match(t,/\$\('depthShapeClear'\)\.onclick=\(\)=>\{shapes\.clear\(\);/,'Clear can be undone')});
