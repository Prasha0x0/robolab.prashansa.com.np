import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createShapeEditor,rectangleAnchors} from '../src/depth-shape-editor.js';
import {DepthRegions} from '../src/depth-regions.js';
// V15.10.22: choosing an older region in "Region to edit" loads its outline, and Enter updates that region
const key=(e,k,ctrl=false)=>e.key({key:k,ctrlKey:ctrl,metaKey:false,preventDefault(){}});
test('an outline keeps the key of its region, also through Ctrl+Z',()=>{const e=createShapeEditor({onMeasure:()=>{}});
 e.load(rectangleAnchors(.1,.1,.3,.3),true,{tag:'outline_6'});assert.equal(e.tag(),'outline_6');
 e.load(rectangleAnchors(.5,.5,.9,.9),true,{tag:'outline_10'});assert.equal(e.tag(),'outline_10');
 assert.ok(key(e,'z',true));assert.equal(e.tag(),'outline_6','undo brings back the outline with its own region key');
 e.reset();assert.equal(e.tag(),null,'a new drawing has no region yet')});
test('measuring under an old key replaces that region and keeps its number',()=>{const r=new DepthRegions();
 r.commit({selection_key:'outline_1',polygon:[[0,0],[1,0],[0,1]]});r.commit({selection_key:'outline_2',polygon:[[0,0],[1,0],[0,1]]});
 r.select(1);const n=r.commit({selection_key:'outline_1',polygon:[[0,0],[.5,0],[0,.5]]});
 assert.equal(n.region_id,1);assert.equal(r.items.length,2);assert.deepEqual(r.items[0].polygon[1],[.5,0])});
test('the depth tool loads the chosen region outline into the editor',()=>{const t=readFileSync(new URL('../src/depth-tool.js',import.meta.url),'utf8'),u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8');
 assert.match(t,/const key=shapes\.tag\(\)\|\|'outline_'\+shapes\.id\(\)/);assert.match(t,/onRegionSelected:r=>\{[^}]*editRegion\(r\)/);
 assert.match(t,/let anchors=o\.anchors,rect=o\.rectangle;/);assert.match(t,/shapes\.load\(anchors,true,\{rectangle:rect,tag:r\.selection_key\}\)/);   // a followed region is re-seated on the surface as it is now first
 assert.equal((u.match(/onRegionSelected\(regions\.active\)/g)||[]).length,2,'dropdown and region buttons both pass the region')});
test('None in Region to edit keeps every region and makes the next drawing a new one',()=>{const r=new DepthRegions();
 r.commit({selection_key:'outline_1',polygon:[[0,0],[1,0],[0,1]]});r.commit({selection_key:'outline_2',polygon:[[0,0],[1,0],[0,1]]});
 assert.equal(r.deselect(),null);assert.equal(r.active,null);assert.equal(r.items.length,2);
 const n=r.commit({selection_key:'outline_3',polygon:[[0,0],[1,0],[0,1]]},{replace:true});assert.equal(n.region_id,3,'replace mode with nothing chosen adds');assert.equal(r.items.length,3);
 const u=readFileSync(new URL('../src/depth-patch-ui.js',import.meta.url),'utf8'),t=readFileSync(new URL('../src/depth-tool.js',import.meta.url),'utf8');
 assert.match(u,/new Option\('None · draw a new region',''\)/);assert.match(u,/v===''\?regions\.deselect\(\)/);assert.match(t,/function editRegion\(r\)\{releasePanelFocus\(\);if\(!r\)\{[^}]*shapes\.reset\(\)/)});
test('a press on the picture and choosing a region take focus off the side panel, so Enter reaches the outline',()=>{const t=readFileSync(new URL('../src/depth-tool.js',import.meta.url),'utf8');
 assert.match(t,/function releasePanelFocus\(\)\{const f=document\.activeElement;if\(f&&f!==document\.body&&f\.closest\?\.\('\.depth-panel'\)\)f\.blur\(\)\}/);
 assert.match(t,/function editRegion\(r\)\{releasePanelFocus\(\);/);assert.match(t,/type==='pointerdown'&&e\.target===renderer\.domElement\)releasePanelFocus\(\)/)});
