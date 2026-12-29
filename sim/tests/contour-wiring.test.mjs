import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CONTOUR_KINDS} from '../src/shape-ops.js';

const tool=readFileSync(new URL('../src/depth-tool.js',import.meta.url),'utf8');
const css=readFileSync(new URL('../src/style.css',import.meta.url),'utf8');

test('the panel has a button for every contour shape and every operation',()=>{
 for(const kind of CONTOUR_KINDS)assert.ok(tool.includes(`data-contour="${kind}"`),'button for '+kind);
 for(const id of['depthContourDraw','depthContourAdd','depthContourCut','depthContourKeep','depthContourDrop','depthContourHint'])assert.ok(tool.includes(`id="${id}"`),id);
 assert.equal([...tool.matchAll(/data-contour="(\w+)"/g)].length,CONTOUR_KINDS.length,'no stray shape buttons');
 for(const id of['depthContourAdd','depthContourCut','depthContourKeep','depthContourDraw','depthFillLabel'])assert.ok(css.includes('#'+id)||css.includes('.depth-contours'),'styled: '+id);
});

test('operations go through the editor as ONE undoable edit and only re-measure an outline that was already measured',()=>{
 assert.match(tool,/shapes\.replace\(res\.anchors,\{rectangle:res\.kind==='rectangle'\}\);resetContour\(\)/);
 assert.match(tool,/if\(wasMeasured\)shapes\.measure\(\)/);
 assert.match(tool,/combineOutlines\(base,contour\.anchors\(\),op,\{imageSize:size\}\)/);
 assert.match(tool,/applyContour\('add'\).*applyContour\('cut'\).*applyContour\('intersect'\)/s,'Add / Cut / Keep overlap are wired');
 assert.match(tool,/if\(!base\.length\)\{\s*if\(op!=='add'\)/,'cut and keep-overlap explain themselves when there is no outline yet');
});

test('a press belongs to the contour only if it touches it; the contour is routed before the outline tools; layers are tracked',()=>{
 assert.match(tool,/!\(contourArmed\|\|contour\.touches\(e,r\)\)/);
 const route=tool.indexOf('if(routeContour(type,e,r))return;'),shapeBlock=tool.indexOf("if(isShapeMode()){if(type==='click')"),partBlock=tool.indexOf('if(isPartMode()){');
 assert.ok(route>0&&route<shapeBlock&&route<partBlock,'contour routing runs before both outline tools');
 assert.match(tool,/if\(type==='pointerdown'\)layer='outline'/,'a press that is not on the contour makes the outline the active layer');
 assert.match(tool,/shapeDrag=editorOn\(\)&&\(shapes\.dragging\(\)\|\|contour\.dragging\(\)\)/,'a drag that started on the contour keeps its viewport');
});

test('the keyboard and the Undo / Delete buttons act on the layer that was touched last',()=>{
 assert.match(tool,/editorOn\(\)&&contour\.visible\(\)&&layer==='contour'&&e\.key!=='Enter'&&contour\.key\(e\)/,'Delete, Ctrl+Z and Esc go to the contour; Enter still measures the outline');
 assert.match(tool,/\$\('depthShapeDelete'\)\.onclick=\(\)=>\{\(layer==='contour'&&contour\.visible\(\)\?contour:shapes\)\.removeSelected\(\)/);
 assert.match(tool,/\$\('depthShapeUndo'\)\.onclick=\(\)=>\{\(layer==='contour'&&contour\.visible\(\)\?contour:shapes\)\.undo\(\)/);
});

test('contours are cleared when the context they belong to changes',()=>{
 for(const where of["$('depthMode').onchange=()=>{releasePoint();token++;measuring=false;drag=null;points=[];shapes.reset();resetContour();lastPick=null;","$('depthObjectScope').onchange=()=>{shapes.reset();resetContour();lastPick=null;","$('depthShapeClear').onclick=()=>{shapes.clear();resetContour();lastPick=null;","resetContour();lastPick=null;syncFreeUi();"])assert.ok(tool.includes(where),where.slice(0,60));
 assert.match(tool,/resetContour\(\);lastPick=\{p,r,matrix:cam\.matrixWorld\.elements\.slice\(\)\};shapes\.setImageSize/,'a new pick replaces the contour and remembers the view it was made in');
});

test('results and warnings stay visible in the Contours box (the re-measure overwrites the status line)',()=>{
 assert.match(tool,/contourNote=''/);assert.match(tool,/contourNote\?contourNote\+\(has\?'\\n'\+usage:''\):has\?usage:'Pick a shape/,'the last result comes before the how-to text, also while the contour is still on screen');assert.match(tool,/const say=text=>\{contourNote=text;\$\('depthResult'\)\.textContent=text;syncContourUi\(\)\}/);
 assert.match(css,/\.depth-contours small\{display:block;white-space:pre-line/);
});

test('Complete part is the default; the choice is remembered; switching re-traces only if the view has not moved',()=>{
 assert.match(tool,/<option value="complete">Complete part/);assert.match(tool,/<option value="visible">Visible only/);
 assert.match(tool,/localStorage\.getItem\('robolab\.depth\.partFill'\)==='visible'\?'visible':'complete'/);
 assert.match(tool,/complete:\$\('depthPartFill'\)\.value==='complete'/);
 assert.match(tool,/lastPick\.matrix\.every\(\(v,i\)=>Math\.abs\(v-now\[i\]\)<1e-6\)/);
 assert.match(tool,/\$\('depthShapeTools'\)\.before\(\$\('depthScopeLabel'\),\$\('depthFillLabel'\)\)/,'the selector is moved out of the collapsed section');
 assert.match(tool,/\$\('depthFillLabel'\)\.hidden=!isPartMode\(\)/,'only shown for precise Object / Part');
});

test('the contour layer uses its own colours and exposes read-only state for automation',()=>{
 assert.match(tool,/contour\.setPalette\(\{line:'#ffb347'/);
 assert.match(tool,/contours:\(\)=>\(\{visible:contour\.visible\(\),armed:contourArmed,layer,state:contour\.state\(\),anchors:contour\.anchors\(\)\}\)/);
 assert.match(tool,/if\(editorOn\(\)\)\{syncEditor\(\);if\(!editorStale\)shapes\.draw\(ctx,r,xy\);contour\.draw\(ctx,r,xy\)\}/,'the contour is drawn on top of the outline');
});
