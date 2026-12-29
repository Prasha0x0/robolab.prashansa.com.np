import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// V15.10.22: the depth tool's free camera (ported from the V15.9 free-cam build) is wired through every render loop
const src=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');

test('both render loops pass the depth tool free camera to renderDisplayFrame',()=>{
 for(const file of ['main.js','track.js']){const t=src(file),calls=t.split('renderDisplayFrame({').length-1,cams=t.split('viewCamera:VIS.depthViewCamera?.()||null').length-1;assert.ok(calls>0);assert.equal(cams,calls,file)}
 assert.match(src('visual-studio.js'),/depthViewCamera:\(\)=>depth\.viewCamera\?\.\(\)\|\|null/);
});
test('the bot view is drawn from the free camera when given, else the robot camera',()=>{
 const t=src('render-frame.js');assert.match(t,/viewCamera=null/);assert.match(t,/const eye=viewCamera\|\|robotCamera/);assert.match(t,/renderer\.render\(scene,eye\)/);
});
test('recorded images keep the robot camera; live measuring and drawing use the view camera',()=>{
 const ui=src('depth-patch-ui.js');assert.match(ui,/viewCamera=\(\)=>camera/);
 assert.equal(ui.split('cameraForViewport(camera,').length-1,1,'only the image capture path uses the robot camera');
 assert.equal(ui.split('cameraForViewport(viewCamera(),').length-1,7);   // 7: projectedPolygon (re-seat the editable outline on the surface as it is now)
});
test('the free camera is the view only while the depth tool is open with Free cam on, and is released on close',()=>{
 const t=src('depth-tool.js');
 assert.match(t,/viewCamera:\(\)=>enabled&&free\.on\?freeCamera:null/);
 assert.match(t,/function setEnabled\(on\)\{[^}]*if\(!on&&free\.on\)\{free\.on=false/);
 assert.equal(t.split('cameraForViewport(camera,').length-1,0,'every selection and measurement goes through viewCam()');
 assert.match(t,/'keydown','keyup','wheel','contextmenu'/,'key releases, wheel and right-click reach the free camera');
});
test('the depth view zoom enlarges the image inside a fixed window, and the renderer clips to that window',()=>{
 const t=src('depth-tool.js');
 assert.match(t,/id="depthZoomOut"/);assert.match(t,/id="depthZoomLevel"/);assert.match(t,/id="depthZoomIn"/);assert.match(t,/id="depthZoomFit"/);
 assert.match(t,/value=zoomedViewport\(fitImageViewport\(value,\.\.\.imageSize\(\)\)\)/,'the depth viewport is the zoomed image');
 assert.match(t,/const viewport=e=>\{const r=cameraViewport\(\),c=r\?\.clip\|\|r;/,'clicks are tested against the window, not the larger image');
 assert.match(src('render-frame.js'),/const c=main\.clip\|\|main;renderer\.setScissor\(c\.left,height-c\.bottom,c\.width,c\.height\)/);
});
