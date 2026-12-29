import {createShapeEditor,rectangleAnchors,simplifyRDP} from './depth-shape-editor.js'
import {SampleDots} from './sample-dots.js';
import {TrailRun} from './trail-run.js';
import {dotImageRows} from './dot-export.js';
import {FreeCamera,sceneBounds,FREE_DEFAULTS} from './free-camera.js';
import {tracePartOutline} from './part-outline.js';
import {combineOutlines,contourPreset,defaultContourFrame} from './shape-ops.js';
import * as THREE from 'three';
import {initDepthPatches} from './depth-patch-ui.js';
import {fitImageViewport} from './depth-patch-core.js';
import {partIds} from './depth-region-core.js';
import {buildSurfacePatch,SurfaceSelection} from './surface-selection.js';
import {DepthSnapshot,LiveDepthQuery,cameraForViewport,depthCSV} from './depth-core.js';
import {DepthGuides,makeDepthAnchor} from './depth-guides.js';
import {DepthTargets,depthSettings,MAX_LIVE_TARGETS,sampleLiveDepth} from './depth-targets.js';
let active=null;
if(typeof window!=='undefined')for(const type of ['pointerdown','pointermove','pointerup','click','dblclick','keydown','keyup','wheel','contextmenu'])window.addEventListener(type,e=>active?.handle(type,e),{capture:true,passive:false});
const clamp=x=>Math.max(0,Math.min(1,x));

export function initDepthTool({scene,camera,renderer,ground=()=>0,exclude=[],clock=()=>0,onActivate=()=>{},isRecording=()=>false,cameraMode=()=>{},trail=null,imageSize=()=>{const value=document.getElementById('sRes')?.value||'640x480';return value.split('x').map(Number);}}){
 let settings;try{settings=depthSettings(JSON.parse(localStorage.getItem('robolab-depth-13')||'{}'))}catch{settings=depthSettings()}
 const targets=new DepthTargets(settings),button=document.createElement('button');button.id='bDepth';button.title='Measure depth on the robot camera';button.innerHTML='<i>⌖</i><b>Depth</b>';document.getElementById('bCam')?.after(button);
 const check=(id,text,yes=true)=>`<label class="depth-check"><input id="${id}" type="checkbox" ${yes?'checked':''}>${text}</label>`;
 const panel=document.createElement('section');panel.className='depth-panel';panel.setAttribute('aria-label','Camera surface depth');panel.hidden=true;
 panel.innerHTML=`<div class="depth-heading"><strong>Camera surface depth</strong><button id="depthClose" aria-label="Close depth measurement">×</button></div>
 <p>Choose the object or shape first. Patch filtering is optional; the 16 × 16 grid stays fixed to the camera image.</p>
  <div id="depthFreeBox" class="depth-free"><label class="depth-check"><input id="depthFreeOn" type="checkbox">Free camera · fly anywhere in the environment (F)</label><div id="depthFreeTools" hidden><p>W A S D move level and ride over ramps and bridges · Q / E down / up · R aerial view · O orbit 360° around the spot in the middle (A / D or right-drag circle, W / S or the wheel closer / further) · Shift fast · Alt slow · hold right mouse and drag to look · middle-drag slides · wheel moves forward / back · Ctrl+wheel zooms the picture. Outlines you make attach to the surfaces they cover, so they still follow when the robot drives there.</p><label>Flight speed · m/s<input id="depthFreeSpeed" type="range" min="0.3" max="14" step="0.1" value="${FREE_DEFAULTS.speed}"></label><label class="depth-check"><input id="depthFreeGround" type="checkbox" checked>Stay above the ground · W A S D move level and ride over ramps and bridges</label><div class="depth-shape-row"><button type="button" id="depthFreeOrbit" title="Circle 360° around the spot in the middle of the view (O)">🔄 Orbit</button><button type="button" id="depthFreeAerial" title="Rise above the track and look down at it (R)">🛩 Aerial view</button><button type="button" id="depthFreeRobot" title="Put the free camera exactly where the robot camera is">⌖ Robot view</button><button type="button" id="depthFreeTop" title="Rise and look straight down">▦ Top view</button><button type="button" id="depthFreeSave" title="Remember this viewpoint">＋ Save view</button></div><label>Saved viewpoints<select id="depthFreeViews"><option value="">None saved yet</option></select></label><small id="depthFreeStatus"></small></div></div>
 <div class="depth-shapes" role="group" aria-label="Depth selection tools"><button data-depth-mode="object">Object / Part</button><button data-depth-mode="rectangle" class="on">Rectangle</button><button data-depth-mode="polygon">Polygon</button><button data-depth-mode="freehand">Freehand</button><button data-depth-mode="curve">Curve</button><button data-depth-mode="point">Point</button></div><label>Selection tool<select id="depthMode"><option value="rectangle">Rectangle · draw the area to measure</option><option value="object">Object / Part · click the visible shape</option><option value="polygon">Polygon · click outline vertices</option><option value="freehand">Freehand · draw any outline with the mouse</option><option value="curve">Curve · click points, drag to bend (Bézier)</option><option value="point">Point · five live anchors</option></select></label><button id="depthFinishShape" disabled>Finish polygon</button>
 <div id="depthShapeTools" class="depth-shape-tools" hidden><p id="depthShapeHint">Curve: click to place corner points, click-drag to pull a smooth curve, click the first point to close.</p><div class="depth-shape-row"><button type="button" data-shape-preset="rectangle" title="Start from an editable rectangle">▭ Rectangle</button><button type="button" data-shape-preset="ellipse" title="Start from an editable ellipse">◯ Ellipse</button><button type="button" id="depthShapeSmooth" title="Switch the selected point between corner and smooth (or double-click it)">Corner ⇄ Smooth</button></div><div class="depth-shape-row"><button type="button" id="depthShapeAdjust" title="Straighten near-straight edges, remove needless points and turn a near-rectangle into an exact rectangle">✦ Auto-adjust</button></div><div class="depth-contours"><b>Contours</b><small>Place a shape on the picture, move or reshape it, then add it to the outline or cut it out.</small><div class="depth-shape-row"><button type="button" data-contour="diamond" title="Place a diamond contour">◇ Diamond</button><button type="button" data-contour="rectangle" title="Place a rectangle contour">▭ Rectangle</button><button type="button" data-contour="ellipse" title="Place an ellipse contour">◯ Ellipse</button></div><div class="depth-shape-row"><button type="button" data-contour="triangle" title="Place a triangle contour">△ Triangle</button><button type="button" data-contour="hexagon" title="Place a hexagon contour">⬡ Hexagon</button><button type="button" id="depthContourDraw" title="Draw your own contour freehand">✏ Draw</button></div><div class="depth-shape-row"><button type="button" id="depthContourAdd" title="Join the contour to the outline">＋ Add to outline</button><button type="button" id="depthContourCut" title="Cut the contour out of the outline">－ Cut from outline</button></div><div class="depth-shape-row"><button type="button" id="depthContourKeep" title="Keep only where the contour and the outline overlap">∩ Keep overlap</button><button type="button" id="depthContourDrop" title="Remove the contour without changing the outline">✕ Discard</button></div><small id="depthContourHint"></small></div><div class="depth-shape-row"><button type="button" id="depthShapeDelete" title="Delete the selected point (Delete key)">Delete point</button><button type="button" id="depthShapeUndo" title="Undo (Ctrl+Z)">↶ Undo</button><button type="button" id="depthShapeClear" title="Clear the outline (Esc)">Clear</button></div><p class="depth-shape-keys">Drag a point or its orange handle to reshape · double-click an edge to add a point · Alt-drag a handle to break its symmetry · Enter measures.</p></div>
 <div class="depth-common-metrics"><label>Measurement<select id="depthMetric"><option value="range_m">Distance from camera centre</option><option value="z_depth_m">Forward / Z depth</option></select></label>
 <label>Units<select id="depthUnits"><option value="cm">Centimetres</option><option value="m">Metres</option></select></label></div>
 <details class="depth-range-settings"><summary>Depth range settings</summary><label>Maximum depth distance · m<input id="depthRange" type="number" min="0.1" max="250" step="0.1" value="${settings.maxRange}"></label></details>
 <div class="depth-dots"><label><input id="depthDotsOn" type="checkbox"><b>Sample dots</b> · while ticked, click a surface to put a dot on it; click a dot to remove it</label><div class="depth-dots-row"><button type="button" id="depthDotsUndo" disabled>Remove last</button><button type="button" id="depthDotsClear" disabled>Clear all</button><button type="button" id="depthDotsExport" title="Clicked dots, trail dots and the trail path, with their place and depth">⬇ Export dots CSV</button><output id="depthDotsCount">0 dots</output></div><label><input id="depthDotDepths" type="checkbox" checked> Show each dot's depth (clicked dots and trail dots) · hover a dot for Range and Z</label></div>
 <div class="depth-dots depth-trail" id="depthTrailBox" hidden><b>Trail run</b> · dots fall by themselves under the two front wheels while you drive; then the bot can drive the same path again<div class="depth-dots-row"><label>A dot every <select id="depthTrailStep"><option value="0.05">5 cm</option><option value="0.1" selected>10 cm</option></select></label><label><input id="depthTrailShow" type="checkbox" checked> Show trail dots</label></div><div class="depth-dots-row"><label>Show only dots within <input id="depthTrailNear" type="number" min="0" max="2000" step="1" value="0" style="width:64px"> cm of the front wheels · 0 = the whole track</label><label style="display:block;margin-top:4px"><input id="depthTrailMeasure" type="checkbox" checked> Measure only the nearest <input id="depthTrailMeasureN" type="number" min="1" max="50" step="1" value="2" style="width:48px"> dots ahead · the others are kept and measured when the robot comes near</label><small class="mut" style="display:block;margin-top:4px">The robot camera sees the floor only from about 30 cm in front of the front wheels, so below about 35 cm the camera shows no trail dots.</small></div><div class="depth-dots-row"><button type="button" id="depthTrailRec">● Start trail run</button><button type="button" id="depthTrailPlay" disabled>▶ Replay trail</button><button type="button" id="depthTrailClear" disabled>Clear trail</button></div><output id="depthTrailInfo">No trail yet</output></div>
 <details class="depth-range-settings depth-imgfx"><summary>Camera image effects · blur &amp; noise</summary><label>Blur · <output id="depthImgBlurOut">0</output> px<input id="depthImgBlur" type="range" min="0" max="10" step="0.5" value="0"></label><label>Noise · <output id="depthImgNoiseOut">0</output> %<input id="depthImgNoise" type="range" min="0" max="100" step="1" value="0"></label><button type="button" id="depthImgReset">Reset (clean image)</button></details>
 <div id="depthPatchMount"></div><details id="depthLegacy"><summary>Saved anchors, curved surface & snapshot tools</summary><button id="depthFullImage">Select full image · all 256 patches</button><label id="depthScopeLabel">Object click<select id="depthObjectScope"><option value="precise">Precise visible part · editable outline (recommended)</option><option value="part">Whole clicked mesh · follows moving models</option><option value="object">Whole labelled object</option></select></label><label id="depthFillLabel">Outline covers<select id="depthPartFill"><option value="complete">Complete part · includes what other objects hide</option><option value="visible">Visible only · exact, notched where something hides it</option></select></label>
 <div class="depth-live-board"><div class="depth-live-heading"><strong>Live depths · <span id="depthLiveCount">0/5</span></strong>${check('depthLive','Live updates · up to 5 Hz')}</div><small id="depthLiveStatus">Choose a surface to begin.</small><table aria-label="Simultaneous live depths"><thead><tr><th>Target</th><th>Range</th><th>Z depth</th><th>State</th><th></th></tr></thead><tbody id="depthLiveRows"></tbody></table><p id="depthLiveHint">The first five saved targets are tracked automatically.</p><button id="depthExportLive">Export live history CSV</button></div>
 <output id="depthResult" aria-live="polite">Choose a point or draw a region.</output>
 <label>Saved target limit · 1–256<input id="depthTargetLimit" type="number" min="1" max="256" step="1" value="${settings.targetLimit}"></label>
 ${check('depthAutoKeep','Keep each new target')}${check('depthAutoLive','Track the first five new targets live')}
 <label>Saved target<select id="depthTargets"><option value="">No saved targets</option></select></label>
 <label>Target label<input id="depthTargetName" type="text" maxlength="80" placeholder="For example: table leg"></label>
 <div class="depth-actions"><button id="depthKeep">Save current target</button><button id="depthRemoveTarget">Remove target</button><button id="depthClearTargets">Clear saved targets</button><button id="depthExportTargets">Export all targets CSV</button></div>${check('depthTrackSelected','Track selected target live',false)}
 ${check('depthShowTargets','Show saved target markers')}${check('depthTargetLabels','Show full saved target depth labels',false)}
 <label>Region detail<select id="depthDetail"><option value="grid">Sampled grid · up to 48 × 48</option><option value="dense">Every display pixel · max 100,000</option></select></label>
 ${check('depthSurface','Keep the selected surface mesh; exclude background')}${check('depthPause','Pause robot while selecting')}${check('depthHover','Hover probe · the point follows your mouse until you click (Point mode)')}<button type="button" id="depthFollowAgain" hidden>↺ Move point again</button>${check('depthGuides','Show dashed rays, crosshairs & distance ticks')}${check('depthNormal','Show surface normal in Orbit')}${check('depthAttach','Attach region to the actual curved surface')}${check('depthHeatmap','Show region heatmap')}
 <div class="depth-legend"><span class="depth-range">● Distance ray</span><span class="depth-axis">● Forward Z</span><span class="depth-lateral">● Lateral offset</span></div>
 <div class="depth-actions"><button id="depthOrbit">Inspect rays in Orbit</button><button id="depthBot">Back to Bot Cam</button><button id="depthFinish">Finish polygon</button><button id="depthRefresh">Update depth</button><button id="depthClear">Clear selected view</button><button id="depthExport">Export depth CSV</button></div>
 <p class="depth-note">Up to five tracked anchors update together; selecting another target does not stop them. SNAP labels are saved measurements. Region statistics stay snapshots; Update depth remeasures the full region. Dashed 3D inspection follows the selected target. Live history retains the latest 1,000 updates (up to 5,000 rows); exports report dropped updates. Range is geometric camera distance, separate from ToF sensor limits.</p></details>`;document.body.append(panel);
 const workspace=document.createElement('section');workspace.className='depth-camera';workspace.setAttribute('aria-label','Live depth camera');workspace.hidden=true;workspace.innerHTML='<header><strong id="depthCamTitle">LIVE BOT CAMERA</strong><span id="depthCamHint">Click a surface or drag a region</span><div class="depth-zoom" role="group" aria-label="Camera zoom"><button type="button" id="depthZoomOut" title="Zoom out (−)">−</button><output id="depthZoomLevel" title="Wheel = zoom at the cursor · right or middle drag, or hold Space and drag = pan · 0 = fit">100%</output><button type="button" id="depthZoomIn" title="Zoom in (+)">+</button><button type="button" id="depthZoomFit" title="Fit the whole camera image (0)">Fit</button></div><button type="button" id="depthFreeToggle" class="depth-free-toggle" title="Fly a free camera anywhere in the environment (F)">🎥 Free cam</button></header><div id="depthViewport" class="depth-camera-view" role="img" aria-label="Depth camera feed"><div class="depth-img-noise" aria-hidden="true"></div></div>';document.body.append(workspace);
 const overlay=document.createElement('canvas');overlay.className='depth-overlay';overlay.hidden=true;overlay.setAttribute('role','img');overlay.setAttribute('aria-label','Depth guides and sampled surfaces');(document.getElementById('simScene')||document.body).append(overlay);const ctx=overlay.getContext('2d'),$=id=>panel.querySelector('#'+id),guides=new DepthGuides(scene),surface=new SurfaceSelection(scene),heat=document.createElement('canvas'),heatContext=heat.getContext('2d');
 let patches=null;
 let syncGridBox=()=>{},gridHit=()=>false,toggleGrid=()=>{};
 let hoverPos=null,hover=null,lastHover=-Infinity,hoverGap=.1,hoverRaf=0,hoverDirty=false,holdPoint=false;   // hover probe: live distance under the mouse (Point mode)
 let enabled=false,originalFar=camera.far,drag=null,points=[],selection=null,last=null,anchor=null,live=null,activeTarget=null,measuredCamera=null,liveCamera=null,measurementViewport=null,history=[],token=0,measuring=false,lastLive=-Infinity,lastDraw=-Infinity,lastKey='',heatReading=null,heatMetric=null;
 const format=n=>Number.isFinite(n)?$('depthUnits').value==='cm'?(n*100).toFixed(2)+' cm':n.toFixed(4)+' m':'—';
 const protect=e=>{e.preventDefault();e.stopImmediatePropagation()};
 const rectCache=new Map();let sourceFrame=0,shapeSerial=0;
 function createQuery(point=false){cameraMode(true);try{return point?new LiveDepthQuery(scene,{exclude,maxRange:settings.maxRange}):new DepthSnapshot(scene,{exclude,maxRange:settings.maxRange});}finally{cameraMode(false)}}
 function beginFrame(){sourceFrame++;rectCache.clear();cameraViewport()}
 // ---- zoom and pan of the camera window (display only: every selection stays in normalised image coordinates) ----
 const view={zoom:1,x:0,y:0,pan:null,space:false},ZOOM_MIN=1,ZOOM_MAX=16,clampNum=(v,a,b)=>Math.max(a,Math.min(b,v));
 function zoomedViewport(base){
  const w=base.width*view.zoom,h=base.height*view.zoom,mx=(w-base.width)/2,my=(h-base.height)/2;view.x=clampNum(view.x,-mx,mx);view.y=clampNum(view.y,-my,my);
  const left=base.left-mx+view.x,top=base.top-my+view.y;
  return{...base,left,top,width:w,height:h,bottom:top+h,zoom:view.zoom,clip:{left:base.left,top:base.top,width:base.width,height:base.height,right:base.left+base.width,bottom:base.top+base.height}};
 }
 function syncZoomUi(){const out=document.getElementById('depthZoomLevel');if(out)out.textContent=Math.round(view.zoom*100)+'%';workspace.classList.toggle('zoomed',view.zoom>1.001)}
 function setView(zoom,x,y){view.zoom=clampNum(zoom,ZOOM_MIN,ZOOM_MAX);view.x=x;view.y=y;rectCache.clear();syncZoomUi();draw()}
 function zoomAt(clientX,clientY,factor){
  const r=cameraViewport();if(!r)return;const next=clampNum(view.zoom*factor,ZOOM_MIN,ZOOM_MAX);if(Math.abs(next-view.zoom)<1e-9)return;
  const c=r.clip,u=(clientX-r.left)/r.width,v=(clientY-r.top)/r.height,w=c.width*next,h=c.height*next;   // keep the image point under the cursor fixed
  const left=clientX-u*w,top=clientY-v*h;setView(next,left-c.left+(w-c.width)/2,top-c.top+(h-c.height)/2);
 }
 const resetView=()=>{view.pan=null;if(view.zoom!==1||view.x||view.y)setView(1,0,0);else syncZoomUi()};
 function zoomEvent(type,e){
  const r=enabled?cameraViewport():null;
   if(enabled&&free.on&&freeEvent(type,e))return true;
  if(enabled&&!free.on&&type==='keydown'&&e.code==='KeyF'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!/INPUT|SELECT|TEXTAREA/.test(e.target?.tagName||'')&&!e.target?.closest?.('.depth-panel')){protect(e);setFree(true);return true}   // F: fly (V15.10.22)
  if(type==='keyup'){if(e.code==='Space')view.space=false;return false}
  if(type==='keydown'){
   if(!r||/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return false;
   if(e.code==='Space'){view.space=true;protect(e);return true}
   if(e.key==='0'||e.key==='Home'){protect(e);resetView();return true}
   if(e.key==='+'||e.key==='='||e.key==='-'||e.key==='_'){protect(e);const c=r.clip;zoomAt(c.left+c.width/2,c.top+c.height/2,e.key==='-'||e.key==='_'?1/1.25:1.25);return true}
   return false;
  }
  if(!r)return false;const c=r.clip,inside=e.clientX>=c.left&&e.clientX<=c.right&&e.clientY>=c.top&&e.clientY<=c.bottom;
  if(type==='wheel'){if(!inside||e.target.closest?.('.depth-panel'))return false;protect(e);zoomAt(e.clientX,e.clientY,Math.exp(-Math.sign(e.deltaY)*Math.min(1,Math.abs(e.deltaY)/100)*.2));return true}
  if(type==='contextmenu'){if(!inside)return false;e.preventDefault();return true}
  if(type==='pointerdown'){if(!inside||e.target.closest?.('.depth-panel,.depth-zoom,.depth-grid-toggle'))return false;if(e.button===1||e.button===2||e.button===0&&view.space){protect(e);view.pan={x:e.clientX,y:e.clientY,vx:view.x,vy:view.y};return true}return false}
  if(type==='pointermove'){if(!view.pan)return false;protect(e);view.x=view.pan.vx+e.clientX-view.pan.x;view.y=view.pan.vy+e.clientY-view.pan.y;rectCache.clear();draw();return true}
  if(type==='pointerup'){if(!view.pan)return false;protect(e);view.pan=null;return true}
  return false;
 }
 function rect(kind){if(rectCache.has(kind))return rectCache.get(kind);const el=kind==='depth'?workspace.querySelector('#depthViewport'):kind==='inset'?document.getElementById('camf'):renderer.domElement;if(!el)return null;const r=el.getBoundingClientRect();let value={kind,left:r.left,top:r.top,width:r.width,height:r.height,bottom:r.bottom};if(kind==='depth')value=zoomedViewport(fitImageViewport(value,...imageSize()));rectCache.set(kind,value);return value}
 function cameraViewport(){const bot=!!document.getElementById('bCam')?.classList.contains('on');const hidden=!enabled||!bot;if(workspace.hidden!==hidden){workspace.hidden=hidden;rectCache.clear()}return enabled&&bot?rect('depth'):null}
 const viewport=e=>{const r=cameraViewport(),c=r?.clip||r;return !r||e&&(e.clientX<c.left||e.clientX>c.left+c.width||e.clientY<c.top||e.clientY>c.top+c.height)?null:r};
 let pendingMeshHint=null;   // set by pickPart: the mesh that was clicked, used once by the next measurement
 const shapes=createShapeEditor({onStatus:text=>{const hint=document.getElementById('depthResult');if(hint)hint.textContent=text;patches?.error?.(text);syncShapeUi()},redraw:()=>draw(),onMeasure:polygon=>{const key=shapes.tag()||'outline_'+shapes.id();shapes.setTag(key);const fresh=pendingMeshHint!==null,hint=fresh?pendingMeshHint:outlines.get(key)?.mesh_hint||null;pendingMeshHint=null;outlines.set(key,{anchors:shapes.anchors(),rectangle:shapes.isRectangle(),mesh_hint:hint});selection={kind:'region',polygon,viewport:measurementViewport,selection_key:key,mesh_hint:hint,hint_fresh:fresh};measure()}});
 // V15.10.22: the editable outline of each saved region, by its selection key. Choosing a region in "Region to edit"
 // loads its outline again; Enter then updates that same region (the region list matches regions by this key).
 const outlines=new Map();
 function releasePanelFocus(){const f=document.activeElement;if(f&&f!==document.body&&f.closest?.('.depth-panel'))f.blur()}
 function editRegion(r){releasePanelFocus();if(!r){releasePoint();drag=null;points=[];resetContour();shapes.reset();selection=null;syncShapeUi();draw();$('depthResult').textContent='No region chosen for editing. Every saved region stays. Draw a new shape; it is added as a new region.';return}const o=outlines.get(r.selection_key);if(!o){$('depthResult').textContent=`Region #${r.region_id} has no drawn outline to edit (it came from a part or the full image). Click the part again or draw a new shape.`;return}
  releasePoint();drag=null;points=[];resetContour();if(!editorOn())shapes.setMode('object');shapes.setImageSize(imageSize());
  // The saved outline is in screen coordinates from the moment it was drawn. A region attached to a surface has moved on since, so rebuild the editable
  // outline from where that surface is NOW; otherwise the handles float in the air away from the object.
  let anchors=o.anchors,rect=o.rectangle;
  if(r.follow){
   const poly=patches?.projectedPolygon?.(r);
   if(poly){const pts=poly.map(p=>[p[0],p[1]]),f=pts[0],l=pts[pts.length-1];if(pts.length>3&&Math.abs(f[0]-l[0])<1e-9&&Math.abs(f[1]-l[1])<1e-9)pts.pop();const vp=measurementViewport,simple=simplifyRDP(pts,1.5/Math.max(vp?.width||896,vp?.height||896));if(simple.length>=3&&simple.length<=150){anchors=simple.map(p=>({p,i:null,o:null,smooth:false}));rect=false}}
   else{shapes.reset();syncShapeUi();draw();$('depthResult').textContent=`Region #${r.region_id} is not fully in the camera view right now. Move the bot or camera so its surface is visible, then choose it again to edit.`;return}
  }
  shapes.load(anchors,true,{rectangle:rect,tag:r.selection_key});syncShapeUi();draw();
  $('depthResult').textContent=`Editing region #${r.region_id}. Drag points, double-click an edge to add one, then press Enter to update #${r.region_id}. Ctrl+Z undoes.`}
 const isShapeMode=()=>{const m=$('depthMode').value;return m==='freehand'||m==='curve'};
 // ---- contours: a second, free shape that is added to the outline, cut out of it, or intersected with it ----
 const contour=createShapeEditor({onStatus:text=>{$('depthResult').textContent='Contour: '+text;syncContourUi()},redraw:()=>draw()});
 contour.setPalette({line:'#ffb347',soft:'#ffb34777',mid:'#ffb34788',fill:'rgba(255,179,71,.20)',done:'rgba(255,179,71,.14)',handle:'#7fe9ff'});
 let contourArmed=false,layer='outline',lastPick=null,contourNote='';   // contourNote: the last result, kept in the Contours box because the re-measure overwrites the status line   // layer: which of the two shapes the keyboard (Delete, Ctrl+Z, Esc) and the Undo / Delete buttons act on
 const CONTOUR_NAMES={diamond:'Diamond',rectangle:'Rectangle',ellipse:'Ellipse',triangle:'Triangle',hexagon:'Hexagon'};
 function resetContour(){contour.reset();contourArmed=false;layer='outline';contourNote=''}
 function syncContourUi(){
  if(!$('depthContourAdd'))return;
  const has=contour.hasShape();
  for(const id of['depthContourAdd','depthContourCut','depthContourKeep'])$(id).disabled=!has;
  $('depthContourDrop').disabled=!has&&!contourArmed;$('depthContourDraw').classList.toggle('on',contourArmed);
  const usage='Drag inside it to move it, drag a point to reshape it, double-click an edge to add a point. Then Add, Cut or Keep overlap.';
  // the last result (or warning) always comes first: it must not be hidden by the how-to text while the contour is still on screen
  $('depthContourHint').textContent=contourArmed?'Hold the mouse button and draw the contour around the area, then let go.':contourNote?contourNote+(has?'\n'+usage:''):has?usage:'Pick a shape (or Draw your own) to place a contour on the picture.';
 }
 function addContourShape(kind){
  const r=cameraViewport();if(!r?.width)return;
  measurementViewport=r;const size=imageSize(),frame=defaultContourFrame(shapes.hasShape()?shapes.anchors():[],size);
  contour.setImageSize(size);contour.setMode('curve');contourArmed=false;contourNote='';
  contour.load(contourPreset(kind,frame,size),true,{rectangle:kind==='rectangle'});layer='contour';syncContourUi();draw();
  $('depthResult').textContent=`${CONTOUR_NAMES[kind]} contour placed (amber). Move it and reshape it, then Add to outline, Cut from outline or Keep overlap.`;
 }
 function armContourDraw(){contourNote='';contour.reset();contour.setMode('freehand');contour.setImageSize(imageSize());contourArmed=true;layer='contour';syncContourUi();draw()}
 function applyContour(op){
  const say=text=>{contourNote=text;$('depthResult').textContent=text;syncContourUi()};
  if(!contour.hasShape()){say('Pick a contour shape first.');return}
  const size=imageSize(),base=shapes.hasShape()?shapes.anchors():[],wasMeasured=shapes.state().measured;
  shapes.setImageSize(size);
  if(!base.length){
   if(op!=='add'){say('There is no outline yet. Click a part (or draw a shape) first, then cut from it.');return}
   shapes.load(contour.anchors(),true,{rectangle:contour.isRectangle()});resetContour();syncShapeUi();say('The contour became the outline. Press Enter to measure it.');return;
  }
  const res=combineOutlines(base,contour.anchors(),op,{imageSize:size});
  if(!res.ok){say(res.message);return}
  if(res.unchanged){say(res.final?res.message:res.message+' Move the contour so it overlaps the edge, then try again.');return}
  const verb=op==='add'?'Added':op==='cut'?'Cut':'Kept the overlap of';
  shapes.replace(res.anchors,{rectangle:res.kind==='rectangle'});resetContour();syncShapeUi();
  say(`${verb} the contour: the outline now has ${res.points} points${res.kind==='rectangle'?' (an exact rectangle)':res.kind==='curve'?' (smooth curve)':''}, ${res.area_px>res.before_area_px?'+':''}${Math.round((res.area_px/res.before_area_px-1)*100)}% area. Ctrl+Z undoes it.${res.warnings.length?'\n'+res.warnings.join('\n'):''}`);
  if(wasMeasured)shapes.measure();draw();
 }
 // A press on the contour (a point, a handle, an edge, its inside) belongs to the contour; anywhere else it still reaches the outline.
 function routeContour(type,e,r){
  if(!isEditable()||(!contour.visible()&&!contourArmed))return false;
  if(type==='pointerdown'){
   if(e.button!==0||!(contourArmed||contour.touches(e,r)))return false;
   protect(e);measurementViewport=r;layer='contour';contour.setImageSize(imageSize());contour.handle('pointerdown',e,r);syncContourUi();draw();return true;
  }
  if(type==='pointermove'){if(!contour.dragging())return false;protect(e);contour.handle('pointermove',e,r);return true}
  if(type==='pointerup'){
   if(!contour.dragging())return false;
   protect(e);contour.handle('pointerup',e,r);if(contourArmed&&contour.hasShape()){contourArmed=false;contour.setMode('curve')}syncContourUi();draw();return true;
  }
  if(type==='dblclick'){if(!contour.touches(e,r))return false;protect(e);contour.handle('dblclick',e,r);draw();return true}
  if(type==='click')return contour.touches(e,r)&&(protect(e),true);
  return false;
 }
 // V15.10.22 r45: sample dots. Click a few spots; each dot has its own colour, stays attached to the surface it was put on, and (like an outline) is only drawn while it is in the depth range, in view and not hidden behind something.
 const dotPalette={n:0},dots=new SampleDots({palette:dotPalette});let dotPress=false,lastDots=-Infinity;
 const dotLimit=(range,z)=>patches?.inLimit?patches.inLimit(range,z):true;
 function syncDotsUi(){const n=dots.count();$('depthDotsCount').textContent=n+(n===1?' dot':' dots')+(n?' · '+dots.shown+' shown':'');$('depthDotsUndo').disabled=$('depthDotsClear').disabled=!n}
 // r61: the dots keep their FPS cost flat however long the trail gets. The scene query is reused for a second (it was rebuilt every 0.2 s), only the
 // trail dots near the wheels are looked at when "show only near" is on, and at most DOT_TESTS of them are ray-tested per refresh (new dots first).
 const DOT_TESTS=24;let dotQuery=null,dotQueryAt=-Infinity;
 const dotsQuery=()=>{const now=performance.now();if(!dotQuery||now-dotQueryAt>1000){dotQuery?.dispose();dotQuery=createQuery(true);dotQueryAt=now}return dotQuery};
 // the trail dots within N cm (floor distance) of the nearer front-wheel contact, or null when N is 0 (the whole track)
 function nearTrail(){const near=Math.max(0,Number($('depthTrailNear')?.value)||0)/100;if(!(near>0))return null;const wheels=trail.contacts(),keep=new Set(),lim=near+1e-9;
  for(const d of trailRun.dots.items){const w=trailRun.dots.worldOf(d);if(!w)continue;for(const c of wheels)if(Math.hypot(w[0]-c.x,w[2]-c.z)<=lim){keep.add(d.id);break}}return keep}
 // r62: "Measure only the nearest N dots ahead" (on, N = 2, by default): of the trail dots in front of the camera, only the N nearest are measured (ray-tested,
 // labelled with their depth, and their reading kept on the dot as `measured`). The others are kept and drawn as plain dots; each is measured once it
 // becomes one of the nearest N as the robot drives on. measuredIds is null when the option is off (every dot is measured, as before).
 let measuredIds=null;
 const measureCount=()=>$('depthTrailMeasure')?.checked?Math.max(1,Math.min(50,Math.round(Number($('depthTrailMeasureN')?.value)||2))):0;
 function nearestTrail(c,n,only){const ahead=trailRun.dots.project(c,{inLimit:dotLimit,only}).filter(p=>p.state==='visible'||p.state==='occluded').sort((a,b)=>a.range_m-b.range_m);return new Set(ahead.slice(0,n).map(p=>p.id))}
 function refreshDots(){try{dots.prune();trailRun.dots.prune();const withTrail=trail&&trailRun.dots.count()&&$('depthTrailShow').checked;if(!dots.count()&&!withTrail){measuredIds=null;syncDotsUi();return}const[W,H]=imageSize(),c=cameraForViewport(viewCam(),W,H),q=dotsQuery();if(dots.count())dots.refresh(c,q,{inLimit:dotLimit});
  if(withTrail){const n=measureCount(),near=nearTrail();
   if(n){measuredIds=nearestTrail(c,n,near);if(measuredIds.size){trailRun.dots.refresh(c,q,{inLimit:dotLimit,maxTests:n,only:measuredIds});const t=clock(),byId=new Map(trailRun.dots.items.map(d=>[d.id,d]));
     for(const p of trailRun.dots.project(c,{inLimit:dotLimit,only:measuredIds})){const d=byId.get(p.id);if(d)d.measured={range_m:p.range_m,z_m:p.z_m,t,state:p.state}}}}
   else{measuredIds=null;trailRun.dots.refresh(c,q,{inLimit:dotLimit,maxTests:DOT_TESTS,only:near})}}
  syncDotsUi()}catch(error){}}
 // r60: made_time_s is when each dot was placed, export_time_s when the file was made (range and depth are from the camera at export).
 // r59: the clicked dots, the trail dots and the trail's centre path as one CSV (Export dots CSV, and visual/depth-dots.csv in the dataset)
 const dotOwner=mesh=>{for(let o=mesh;o;o=o.parent)if(o.userData?.label)return String(o.userData.label);return mesh?.name||''};
 function dotsCSV(){const[W,H]=imageSize(),cam=cameraForViewport(viewCam(),W,H),q=v=>v==null||v===''?'':typeof v==='number'?(Number.isFinite(v)?String(+v.toFixed(6)):''):'"'+String(v).replaceAll('"','""')+'"',t=clock(),rows=['kind,id,side,order,colour,x_m,y_m,z_m,surface,state,range_m,z_depth_m,made_time_s,export_time_s,measured_range_m,measured_z_depth_m,measured_time_s,measured_state'],v=new THREE.Vector3();
  const add=(kind,list,extra)=>{const seen=new Map(list.project(cam,{inLimit:dotLimit}).map(p=>[p.id,p]));list.items.forEach((d,i)=>{const p=seen.get(d.id)||{};let w=['','',''];if(d.mesh){v.fromArray(d.local).applyMatrix4(d.mesh.matrixWorld);w=[v.x,v.y,v.z]}const e=extra(d,i);rows.push([kind,d.id,e.side,e.order,d.colour,...w,dotOwner(d.mesh),p.state||'hidden',p.range_m,p.z_m,d.made_s,t,d.measured?.range_m,d.measured?.z_m,d.measured?.t,d.measured?.state].map(q).join(','))})};
  add('clicked',dots,(d,i)=>({side:'',order:i+1}));add('trail',trailRun.dots,d=>({side:d.side||'',order:d.seq??''}));
  trailRun.path.forEach((p,i)=>rows.push(['trail_path','','',i+1,'',p.x,'',p.z,'','','','',p.t,t,'','','',''].map(q).join(',')));return rows.join('\n')+'\n'}
 const hasDots=()=>dots.count()>0||trailRun.dots.count()>0||trailRun.path.length>0;
 // V15.10.22 r47: where each dot is in every recorded image (depth/image-dots.csv in the dataset; the outline viewer's "dots" view draws it). The trail honours "show only near".
 const buildDotRows=(entry,cam)=>{if(!dots.count()&&!trailRun.dots.count())return[];return dotImageRows(entry,cam,[{kind:'sample',dots},{kind:'trail',dots:trailRun.dots,only:trail?nearTrail():null}],{inLimit:dotLimit})};
 let dotPointer=null;if(typeof window!=='undefined')window.addEventListener('pointermove',e=>{dotPointer=[e.clientX,e.clientY];if((dots.count()||trailRun.dots.count())&&enabled)draw()},{passive:true});
 function drawDots(ctx,r,cam){
  const painted=[],paint=(list,outer,inner,ring,keep=null,measured=null)=>{for(const d of list.project(cam,{inLimit:dotLimit,only:keep})){if(d.state!=='visible')continue;const x=r.left+d.u*r.width,y=r.top+d.v*r.height;painted.push([x,y,d,outer,!measured||measured.has(d.id)]);ctx.beginPath();ctx.arc(x,y,outer,0,Math.PI*2);ctx.fillStyle='rgba(2,10,14,.92)';ctx.fill();ctx.beginPath();ctx.arc(x,y,inner,0,Math.PI*2);ctx.fillStyle=d.colour;ctx.fill();ctx.lineWidth=ring;ctx.strokeStyle='#ffffff';ctx.stroke()}};
  if(dots.count())paint(dots,8.5,6.5,1.7);
  // r57: "Show only dots within N cm of the front wheels": a trail dot is drawn only while its floor distance to the nearer front-wheel contact is at most N cm
  // (0 = the whole track). The dots are all kept; the rest of the track shows as the robot comes near it.
  if(trail&&trailRun.dots.count()&&$('depthTrailShow').checked){paint(trailRun.dots,5.6,4.2,1.1,nearTrail(),measureCount()?measuredIds||new Set():null)}
  // r58: the depth of each visible clicked dot and trail dot (the panel's metric and units), and a box with Range and Z for the dot under the pointer
  if(painted.length){const z=$('depthMetric').value==='z_depth_m',val=d=>format(z?d.z_m:d.range_m);ctx.save();ctx.textBaseline='middle';
   if($('depthDotDepths')?.checked){ctx.font='10px system-ui';for(const[x,y,d,o,m]of painted){if(!m)continue;const t=val(d),w=ctx.measureText(t).width+5;ctx.fillStyle='rgba(2,14,20,.85)';ctx.fillRect(x+o+2,y-6,w,12);ctx.fillStyle='#ffffff';ctx.fillText(t,x+o+4.5,y)}}
   if(dotPointer){let best=null,bd=9;for(const p of painted){const dd=Math.hypot(p[0]-dotPointer[0],p[1]-dotPointer[1]);if(dd<bd){bd=dd;best=p}}
    if(best){const[x,y,d,,m]=best,lines=[m?'Range '+format(d.range_m)+' · Z '+format(d.z_m):'Not measured yet · measured when the robot comes near'],w=ctx.measureText(lines[0]).width+16;ctx.font='12px system-ui';const W2=ctx.measureText(lines[0]).width+16,bx=Math.min(x+12,r.left+r.width-W2-4),by=Math.max(r.top+4,y-30);ctx.fillStyle='rgba(5,24,32,.95)';ctx.fillRect(bx,by,W2,22);ctx.strokeStyle=d.colour;ctx.lineWidth=2;ctx.strokeRect(bx,by,W2,22);ctx.fillStyle='#e8fff7';ctx.fillText(lines[0],bx+8,by+11)}}
   ctx.restore()}
 }
 function dotInput(type,e){
  if(!$('depthDotsOn').checked)return false;
  if(type==='pointerup'||type==='click'||type==='dblclick'){if(!dotPress)return false;protect(e);if(type==='click')dotPress=false;return true}
  if(type!=='pointerdown'){return false}
  dotPress=false;if(e.button!==0||e.target!==renderer.domElement)return false;
  const r=viewport(e);if(!r)return false;
  protect(e);dotPress=true;
  const[W,H]=imageSize(),cam=cameraForViewport(viewCam(),W,H);
  const near=dots.project(cam,{inLimit:dotLimit}).filter(d=>d.state==='visible').map(d=>({d,px:Math.hypot(r.left+d.u*r.width-e.clientX,r.top+d.v*r.height-e.clientY)})).filter(x=>x.px<=11).sort((a,b)=>a.px-b.px)[0];
  if(near)dots.remove(near.d.id);
  else{let q;try{const p=point(e,r);q=createQuery(true);const hit=q.point(cam,p[0],p[1]);if(!hit)throw Error('No surface within '+settings.maxRange+' m at that spot');Object.assign(dots.add(hit,q.meshes.find(m=>m.uuid===hit.mesh_id),{made_s:clock()}),{placed_range_m:hit.range_m,placed_z_depth_m:hit.z_depth_m});$('depthResult').textContent='Sample dot '+dots.count()+' placed'}catch(error){$('depthResult').textContent=error.message}finally{q?.dispose()}}
  refreshDots();syncDotsUi();draw();return true;
 }
 // V15.10.22 r46: trail run. Recording drops a dot by itself under each front wheel every 5 or 10 cm of travel (left line and right line); the middle of the two wheels is the path.
 // Replay hands that path to the environment's route follower, which puts the bot at the start and drives it to the end without stopping. It runs every frame even when this panel is closed.
 const trailRun=new TrailRun({palette:dotPalette});let trailQuery=null,trailQueryAt=0,trailInfoAt=0,replaying=false,replayNote='',replayRec=false;
 const trailSurface=(x,z)=>{const now=performance.now();if(!trailQuery||now-trailQueryAt>500){trailQuery?.dispose();trailQuery=createQuery(true);trailQueryAt=now}return trailQuery.ray(new THREE.Vector3(x,trail.y()+.25,z),new THREE.Vector3(0,-1,0),.6)};
 function syncTrailUi(){
  if(!trail)return;const s=trailRun.summary(),rec=s.state==='recording';
  $('depthTrailRec').textContent=rec?'■ Stop trail run':'● Start trail run';$('depthTrailRec').disabled=replaying;
  $('depthTrailPlay').disabled=rec||s.state!=='ready'||replaying;$('depthTrailClear').disabled=rec||replaying||!s.dots;
  $('depthTrailInfo').textContent=rec?'Recording · '+s.dots+' dots · '+s.length_m.toFixed(1)+' m':replaying?replayNote+' · '+s.dots+' dots':s.state==='ready'?'Trail ready · '+s.dots+' dots · '+s.length_m.toFixed(1)+' m'+(replayNote?' · '+replayNote:''):s.note||'No trail yet';
 }
 function trailTick(){
  if(!trail)return;
  try{
   if(trailRun.state==='recording'){trailRun.tick(trail.contacts(),trailSurface,clock());if(trailRun.state!=='recording')syncTrailUi()}
   if(replaying){const pr=trail.progress();if(pr.done){replaying=false;replayNote='Replay finished'+(replayRec?' · recording is on: press Stop & export':'');replayRec=false;syncTrailUi()}else replayNote='Replaying '+Math.max(0,Math.min(99,Math.round(pr.t*100)))+'%'}
  }catch(error){trailRun.stop('Stopped: '+error.message);replaying=false;syncTrailUi()}
  const now=performance.now();if(now-trailInfoAt>250){trailInfoAt=now;syncTrailUi()}
 }
 // V15.10.22 r43: the editable outline (green line with handles) is stored in screen coordinates, so when the bot moved it stayed where it was clicked while the measured
 // region, which is attached to the surface, moved on with the surface. Now, while the view is moving the stale editable outline is hidden, and once the view has settled
 // it is rebuilt from the region's attached outline so it sits on the surface again. The region it belongs to stays the same (same tag), so it is updated, not duplicated.
 let editorPose='',editorSig='',poseSeen='',poseSince=0,editorStale=false;
 const anchorSig=()=>shapes.anchors().map(a=>a.p[0].toFixed(4)+','+a.p[1].toFixed(4)).join('|');
 function syncEditor(){
  const key=viewCam().matrixWorld.elements.map(v=>v.toFixed(3)).join(''),now=performance.now();
  if(key!==poseSeen){poseSeen=key;poseSince=now}
  if(!editorOn()||!shapes.hasShape()||shapes.dragging()){editorStale=false;editorPose=key;editorSig='';return}
  const sig=anchorSig();
  if(sig!==editorSig){editorSig=sig;editorPose=key;editorStale=false;return}   // just drawn, picked or edited: this is the view it belongs to
  const poly=key===editorPose?null:patches?.attachedPolygon?.();
  if(!poly){editorStale=false;return}                                          // same view, or an outline that is not attached to a surface: nothing to follow
  editorStale=true;if(now-poseSince<350)return;                                // the view is still moving
  const pts=poly.map(p=>[p[0],p[1]]),f=pts[0],l=pts[pts.length-1];if(pts.length>3&&Math.abs(f[0]-l[0])<1e-9&&Math.abs(f[1]-l[1])<1e-9)pts.pop();
  const vp=measurementViewport,simple=simplifyRDP(pts,1.5/Math.max(vp?.width||896,vp?.height||896));
  editorPose=key;editorStale=false;                                            // set first: loading redraws, which calls this again
  if(simple.length>=3&&simple.length<=150){shapes.load(simple.map(p=>({p,i:null,o:null,smooth:false})),true,{tag:shapes.tag()});editorSig=anchorSig()}
 }
 function syncShapeUi(){const on=editorOn();$('depthShapeTools').hidden=!on;$('depthScopeLabel').hidden=$('depthMode').value!=='object';$('depthFillLabel').hidden=!isPartMode();syncContourUi();if(on){$('depthFinishShape').disabled=shapes.count()<3;$('depthFinishShape').textContent='Measure this outline';$('depthShapeDelete').disabled=shapes.selected()<0;$('depthShapeUndo').disabled=false}else{$('depthFinishShape').textContent='Finish polygon';$('depthFinishShape').disabled=points.length<3}$('depthShapeAdjust').disabled=shapes.count()<3;$('depthShapeHint').textContent=legacyEdit()?($('depthMode').value==='rectangle'?'Rectangle':'Polygon')+': the outline stays editable after Enter. Drag a corner to reshape it, double-click an edge to add a point, Delete removes the selected point, Ctrl+Z undoes (also a new outline, Clear and Esc), Enter measures again. Draw away from it to start a new one.':isPartMode()?'Precise part: click a part and only what the camera can see of it is outlined. Drag a point to reshape it, double-click an edge to add a point, double-click a point for corner / smooth. ✦ Auto-adjust straightens edges and makes rectangles exact. Click another part to outline it.':$('depthMode').value==='freehand'?'Freehand: hold the mouse button and draw around the area. The line becomes editable smooth points when you let go.':'Curve: click to place corner points, click-drag to pull a smooth curve, click the first point (or press Enter) to close.'}
 const point=(e,r)=>[clamp((e.clientX-r.left)/r.width),clamp((e.clientY-r.top)/r.height)];
 const isPartMode=()=>$('depthMode').value==='object'&&$('depthObjectScope').value==='precise';
 const isEditable=()=>isShapeMode()||isPartMode();
 // V15.10.22: a finished Rectangle or Polygon is an editable outline too (drag points, double-click an edge to add one,
 // Delete, Ctrl+Z, Enter measures again); a press away from it still starts a new rectangle / polygon
 const legacyEdit=()=>['rectangle','polygon'].includes($('depthMode').value)&&shapes.visible(),editorOn=()=>isEditable()||legacyEdit();
 const pauseRobot=()=>{if($('depthPause').checked){const b=document.getElementById('bPause');if(b&&!b.classList.contains('on'))b.click()}};
 // ---- free camera: fly anywhere in the environment. Every selection goes through viewCam(), which is the robot camera
 // normally and this camera while Free cam is on. Recordings and snaps still use the robot camera. ----
 const freeCamera=new THREE.PerspectiveCamera(),fly=new FreeCamera({position:[0,1.4,0],options:{ground:(x,z)=>ground(x,z),level:true,follow:true}})   /* V15.10.22: stays above the track's surface, moves level */,free={on:false,keys:new Set(),look:null,truck:null,t:0};
 const viewCam=()=>{if(free.on)syncFreeLens();return free.on?freeCamera:camera};
 const FLY_KEYS={KeyO:'orbit',KeyR:'aerial',KeyW:'forward',ArrowUp:'forward',KeyS:'back',ArrowDown:'back',KeyA:'left',ArrowLeft:'left',KeyD:'right',ArrowRight:'right',KeyQ:'down',PageDown:'down',KeyE:'up',PageUp:'up',ShiftLeft:'fast',ShiftRight:'fast',AltLeft:'slow',AltRight:'slow'};
 function syncFreeLens(){
  freeCamera.fov=camera.fov;freeCamera.near=camera.near;freeCamera.far=camera.far;freeCamera.zoom=camera.zoom;freeCamera.filmGauge=camera.filmGauge;freeCamera.filmOffset=camera.filmOffset;freeCamera.aspect=camera.aspect;freeCamera.updateProjectionMatrix();
  freeCamera.projectionMatrix.elements[8]=camera.projectionMatrix.elements[8];freeCamera.projectionMatrix.elements[9]=camera.projectionMatrix.elements[9];freeCamera.projectionMatrixInverse.copy(freeCamera.projectionMatrix).invert();
 }
 const flyInput=()=>{const o={};for(const k of free.keys)o[k]=true;return o};
 function applyFly(){fly.speed=Number($('depthFreeSpeed').value)||FREE_DEFAULTS.speed;fly.apply(freeCamera);rectCache.clear()}
 function syncFreeUi(){
  $('depthFreeOn').checked=free.on;$('depthFreeTools').hidden=!free.on;workspace.classList.toggle('free-cam',free.on);
  workspace.querySelector('#depthFreeToggle').classList.toggle('on',free.on);$('depthFreeOrbit').classList.toggle('on',!!fly.orbit);$('depthFreeOrbit').textContent=fly.orbit?'🔄 Orbit on (O to stop)':'🔄 Orbit';
  workspace.querySelector('#depthCamTitle').textContent=free.on?(fly.orbit?'FREE CAMERA · ORBIT':'FREE CAMERA'):'LIVE BOT CAMERA';
  workspace.querySelector('#depthCamHint').textContent=free.on?'Fly anywhere · click a part or draw a region':'Click a surface or drag a region';
  const list=$('depthFreeViews');list.replaceChildren(new Option(fly.views.length?fly.views.length+' saved viewpoints':'None saved yet',''),...fly.views.map((v,i)=>new Option((i+1)+' · '+v.name,String(i))));
 }
 // V15.10.22: orbit 360° around the spot in the middle of the view (free-camera.js orbitStart / orbitStop)
 function toggleOrbit(){if(!free.on)return;if(fly.orbit)fly.orbitStop();else fly.orbitStart();applyFly();syncFreeUi();draw()}
 function setFree(on){
  on=!!on&&enabled;if(on===free.on){syncFreeUi();return}
  if(on){const bot=document.getElementById('bCam');if(bot&&!bot.classList.contains('on'))bot.click();   // the depth view is the Bot cam view
   fly.setBounds(sceneBounds(scene));fly.setFromCamera(camera);syncFreeLens();fly.apply(freeCamera);free.t=performance.now();$('depthAttach').checked=true}
  free.on=on;free.keys.clear();free.look=free.truck=null;rectCache.clear();patches?.invalidate?.();resetContour();lastPick=null;syncFreeUi();
  $('depthFreeStatus').textContent=on?'Flying from the robot camera position. Outlines attach to surfaces, so they apply to the robot camera too.':'';draw();
 }
 function freeEvent(type,e){
  const r=cameraViewport();if(!r)return false;
  const el=e.target,typing=el?.tagName==='TEXTAREA'||el?.tagName==='SELECT'||(el?.tagName==='INPUT'&&/^(text|search|number|email|url|tel|password)$/i.test(el.type||'text'));
  if(type==='keydown'||type==='keyup'){
   if(type==='keydown'&&e.code==='KeyF'&&!typing&&!e.ctrlKey&&!e.metaKey&&!e.repeat){protect(e);setFree(false);return true}
   const key=FLY_KEYS[e.code];if(!key||typing||e.ctrlKey||e.metaKey)return false;
   if(key==='aerial'){protect(e);if(type==='keydown'&&!e.repeat){fly.aerial();applyFly();syncFreeUi();draw()}return true}
   if(key==='orbit'){protect(e);if(type==='keydown'&&!e.repeat)toggleOrbit();return true}
   if(type==='keydown')free.keys.add(key);else free.keys.delete(key);protect(e);return true;
  }
  const c=r.clip,inside=e.clientX>=c.left&&e.clientX<=c.right&&e.clientY>=c.top&&e.clientY<=c.bottom,overUi=!!e.target?.closest?.('.depth-panel,.depth-zoom,.depth-free-toggle,.depth-grid-toggle');
  if(type==='contextmenu'){if(inside&&!overUi){e.preventDefault();return true}return false}
  if(type==='wheel'){if(!inside||overUi||e.ctrlKey)return false;protect(e);fly.dolly(-Math.sign(e.deltaY)*Math.max(.4,Math.min(3,Math.abs(e.deltaY)/100)));applyFly();draw();return true}
  if(type==='pointerdown'){if(!inside||overUi)return false;if(e.button===2){protect(e);free.look={x:e.clientX,y:e.clientY};return true}if(e.button===1){protect(e);free.truck={x:e.clientX,y:e.clientY};return true}return false}
  if(type==='pointermove'){
   if(free.look){protect(e);fly.look(e.clientX-free.look.x,e.clientY-free.look.y);free.look={x:e.clientX,y:e.clientY};applyFly();draw();return true}
   if(free.truck){protect(e);fly.truck(e.clientX-free.truck.x,e.clientY-free.truck.y);free.truck={x:e.clientX,y:e.clientY};applyFly();draw();return true}
   return false;
  }
  if(type==='pointerup'){const was=free.look||free.truck;free.look=free.truck=null;if(was){protect(e);return true}return false}
  return false;
 }
 function drawFreeHud(r,cam,xy){
  if(!free.on)return;
  if(fly.orbit){const t=fly.orbit.target.clone().project(cam);if(t.z<1&&t.z>-1){const[x,y]=xy([(t.x+1)/2,(1-t.y)/2]);ctx.save();ctx.strokeStyle='#ffd98a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x-9,y);ctx.lineTo(x+9,y);ctx.moveTo(x,y-9);ctx.lineTo(x,y+9);ctx.stroke();ctx.restore()}}
  const p=fly.position,text=(fly.orbit?`ORBIT · ${fly.orbit.dist.toFixed(2)} m from the spot · `:'')+`FREE CAMERA · x ${p.x.toFixed(2)}  y ${p.y.toFixed(2)}  z ${p.z.toFixed(2)} m · heading ${((((-fly.yaw*180/Math.PI)%360)+360)%360)|0}°`;
  ctx.save();ctx.font='bold 11px system-ui';const w=ctx.measureText(text).width+14;ctx.fillStyle='rgba(6,30,40,.82)';ctx.fillRect(r.left+8,r.top+8,w,20);ctx.fillStyle='#ffd98a';ctx.fillText(text,r.left+15,r.top+22);
  // where the robot camera is, so you can find your way back
  const bot=camera.getWorldPosition(new THREE.Vector3()),q=bot.clone().project(cam);
  if(q.z<1&&q.z>-1){const[x,y]=xy([(q.x+1)/2,(1-q.y)/2]);if(x>r.left&&x<r.left+r.width&&y>r.top&&y<r.top+r.height){ctx.strokeStyle='#ffd98a';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.stroke();const f=new THREE.Vector3(0,0,-1).transformDirection(camera.matrixWorld).multiplyScalar(.5).add(bot).project(cam),[fx,fy]=xy([(f.x+1)/2,(1-f.y)/2]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(fx,fy);ctx.stroke();ctx.fillStyle='#ffd98a';ctx.fillText('robot camera',x+10,y-9)}}
  ctx.restore();
 }
 // ---- precise part picking: outline only the visible piece under the click, then make it editable ----
 function partMessage(text){$('depthResult').textContent=text;patches?.error?.(text)}
 function pickPart(p,r){
  const [W,H]=imageSize(),cam=cameraForViewport(viewCam(),W,H),query=createQuery(true);
  try{
   const hit=query.point(cam,p[0],p[1]);
   if(!hit){partMessage('No visible surface within '+settings.maxRange+' m at this pixel.');return}
   const mesh=query.meshes.find(m=>m.uuid===hit.mesh_id);
   // models that deform every frame cannot keep a fixed outline: use the old whole-model outline that re-traces each frame
   if(!mesh||mesh.isSkinnedMesh||mesh.isInstancedMesh||mesh.userData.depthDeforming||mesh.morphTargetInfluences?.length){
    partMessage(mesh?.isSkinnedMesh?'Animated model: using its live whole-model outline (it moves every frame).':'Using the live whole-mesh outline for this object.');
    selection={kind:'object',point:p,viewport:r,objectScope:'part'};points=[];shapes.reset();measure();return;
   }
   const mat=Array.isArray(mesh.material)?null:mesh.material;
   const source={id:mesh.uuid,position:mesh.geometry.attributes.position,index:mesh.geometry.index,matrixWorld:mesh.matrixWorld,side:mat?mat.side:THREE.DoubleSide,geometry:mesh.geometry};
   let lastPass=null;const nearest=(bounds,maxEdge,supersample=1)=>{const m=patches.renderBoundary(cam,W,H,{bounds,maxEdge,supersample,contours:false});if(!m)throw Error('The graphics card could not render the visibility pass.');lastPass=m;return{width:m.width,height:m.height,z:m.z,meshAt:i=>{const id=m.ids[i];return id?m.parts.get(id)?.mesh_id??null:null}}};
   const result=tracePartOutline({source,faceIndex:hit.face_index,camera:cam,imageSize:[W,H],click:p,nearest,far:cam.far,complete:$('depthPartFill').value==='complete',maxEdge:1800,supersample:4,tolPx:.45,precision:.3});
   if(!result.ok){if(import.meta.env?.DEV&&lastPass){const hist=new Map();for(let i=0;i<lastPass.ids.length;i++){const id=lastPass.ids[i],mid=id?lastPass.parts.get(id)?.mesh_id:'none';hist.set(mid,(hist.get(mid)||0)+1)}console.log('PICKFAIL '+JSON.stringify({reason:result.reason,diag:result.diagnostics,mesh:hit.mesh_id.slice(0,6),top:[...hist].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([id,n])=>{const o=scene.getObjectByProperty('uuid',id);return[String(id).slice(0,6),n,o?.userData?.label||o?.name||(o?.material?.color?.getHexString?.())||'',o?.material?.transparent?'transparent':'',o?.material?.opacity]})}))}partMessage(result.message);return}
   resetContour();lastPick={p,r,matrix:cam.matrixWorld.elements.slice()};shapes.setImageSize([W,H]);shapes.load(result.anchors,true,{rectangle:result.kind==='rectangle'});
   const hidden=Math.round(result.hidden_share*100),kind=result.kind==='rectangle'?'exact rectangle':result.kind==='curve'?'smooth curve':'straight-edged polygon';
   partMessage(`${hit.surface||'Part'}: ${result.points} editable points · ${kind}${hidden>=1?' · '+hidden+'% of this part is hidden behind other objects and '+(result.complete?'filled in (set Outline covers to Visible only to leave it out)':'left out (set Outline covers to Complete part to fill it in)'):''}.\nDrag a point to reshape · double-click an edge to add a point · ✦ Auto-adjust straightens · Enter re-measures after editing.`);
   syncShapeUi();pendingMeshHint=hit.mesh_id;shapes.measure();pendingMeshHint=null;
  }catch(error){pendingMeshHint=null;partMessage(error.message)}finally{query.dispose()}
 }

 const chosen=()=>live?.visibility==='visible'&&$('depthLive').checked?live:last?.kind==='point'?last:last?.anchor;
 const liveRows=new Map(),stateLabel={visible:'Live',occluded:'Blocked',outside_view:'Off screen',out_of_range:'Range',hidden:'Hidden',removed:'Removed',animated_surface:'Remeasure',paused:'Paused',pending:'Waiting',error:'Error'};
 const setText=(el,value)=>{if(el.textContent!==value)el.textContent=value};
 function renderLiveBoard(){
  const items=targets.liveItems(),updating=enabled&&$('depthLive').checked,batch=targets.latestBatch;
  setText($('depthLiveCount'),items.length+'/'+MAX_LIVE_TARGETS);
  setText($('depthLiveStatus'),!items.length?'Choose a surface to begin.':!updating?'Updates paused':batch?'Batch '+batch.id+' · '+new Date(batch.sampled_at_iso).toLocaleTimeString([], {hour12:false}):'Waiting for the next shared update');
  for(const[id,row]of liveRows)if(!targets.isLive(id)){row.tr.remove();liveRows.delete(id)}
  for(const item of items){
   let row=liveRows.get(item.id);
   if(!row){const tr=document.createElement('tr'),name=document.createElement('button'),stop=document.createElement('button'),cells=Array.from({length:5},()=>document.createElement('td'));name.className='depth-live-name';name.onclick=()=>selectTarget(item.id);stop.textContent='×';stop.setAttribute('aria-label','Stop live tracking target '+item.id);stop.onclick=()=>{targets.setLive(item.id,false);if(!enabled||!$('depthLive').checked)targets.invalidateLive('paused');lastLive=-Infinity;refreshTargets();show()};cells[0].append(name);cells[4].append(stop);tr.append(...cells);$('depthLiveRows').append(tr);row={tr,name,cells};liveRows.set(item.id,row)}
   const state=updating?item.live?.visibility||targets.liveState:'paused',valid=state==='visible';
   setText(row.name,'#'+item.id+' '+item.label);row.name.title=item.label;row.tr.dataset.state=state;row.tr.classList.toggle('selected',item.id===activeTarget);
   setText(row.cells[1],valid?format(item.live.range_m):'—');setText(row.cells[2],valid?format(item.live.z_depth_m):'—');setText(row.cells[3],stateLabel[state]||state);
  }
  const tracked=targets.isLive(activeTarget);$('depthTrackSelected').checked=tracked;$('depthTrackSelected').disabled=activeTarget===null||!tracked&&items.length>=MAX_LIVE_TARGETS;
  setText($('depthLiveHint'),activeTarget===null?'Click surfaces to save and track up to five targets.':tracked?'This target stays live when you inspect another target.':items.length>=MAX_LIVE_TARGETS?'Five live slots are in use. Stop a row to track this saved target.':'Enable Track selected target live to add this saved target.');
  $('depthExportLive').disabled=!targets.liveHistory.length;
 }
 function refreshTargets(){targets.activate(activeTarget);const id=String(activeTarget??'');$('depthTargets').replaceChildren(new Option(targets.items.length?targets.items.length+' saved targets':'No saved targets',''),...targets.items.map(v=>new Option('#'+v.id+(targets.isLive(v.id)?' LIVE':' SNAP')+' · '+v.label,v.id)));$('depthTargets').value=id;$('depthExportTargets').disabled=!targets.items.length;$('depthRemoveTarget').disabled=activeTarget===null;renderLiveBoard()}
 function saveTarget(){if(!last||!anchor)return;const isNew=activeTarget===null,item=isNew?targets.add(last,anchor,selection,scene):targets.update(activeTarget,last,anchor,selection,scene);if(!item)return;const name=$('depthTargetName').value.trim();if(name)item.label=name;activeTarget=item.id;if(isNew&&$('depthAutoLive').checked&&targets.liveIds.size<MAX_LIVE_TARGETS)targets.setLive(item.id,true);if(!$('depthLive').checked)targets.invalidateLive('paused');lastLive=-Infinity;refreshTargets();show();return item}
 function show(){live=targets.liveFor(activeTarget);renderLiveBoard();if(!last){draw();return}const key=$('depthMetric').value;let text;if(last.kind==='point')text=last.surface+'\nSnapshot distance '+format(last.range_m)+' · Z '+format(last.z_depth_m);else{const s=key==='range_m'?last.range:last.z_depth;text=(last.surface||'No surface in region')+'\nRegion snapshot · '+last.method+' · '+last.count+' valid samples\nMin '+format(s?.min_m)+' · mean '+format(s?.mean_m)+' · max '+format(s?.max_m)+'\nMedian '+format(s?.median_m)}
  if(surface.data)text+='\nAttached surface · '+surface.data.patches.reduce((n,p)=>n+p.positions.length/9,0)+' clipped triangles'+(surface.data.truncated?' · detail cap reached':'');text+='\nSnapshot at '+last.sim_time_s.toFixed(3)+' s';if(last.samples_retained)text+='\nSaved region anchor / summary. Update depth for a fresh surface patch and full pixel CSV.';
  if($('depthLive').checked&&live){if(live.visibility==='visible'){const base=last.kind==='point'?last[key]:last.anchor?.[key],delta=live[key]-base;text+='\nLIVE '+(last.kind==='region'?'anchor':'point')+' · distance '+format(live.range_m)+' · Z '+format(live.z_depth_m)+'\nChange since snapshot: '+(delta>=0?'+':'−')+format(Math.abs(delta))+'\nOptical XYZ: '+live.camera_xyz_m.map(format).join(' / ')+'\nVisible · checked at '+live.sim_time_s.toFixed(3)+' s'}else text+='\nLIVE INVALID · '+({occluded:'another surface blocks the target',outside_view:'target is outside Bot Cam',out_of_range:'target exceeds the configured depth range',hidden:'target is hidden',removed:'target was removed or its geometry changed',animated_surface:'animated skin: take a fresh snapshot'}[live.visibility]||live.visibility)}
  if($('depthLive').checked&&!live)text+='\n'+(targets.isLive(activeTarget)?'LIVE waiting for next update.':activeTarget===null?'Save this target to track its depth live.':'SNAP · this saved target is not live.');
  $('depthResult').textContent=text;$('depthExport').textContent=last.samples_retained?'Export region anchor CSV':'Export depth CSV';draw();
 }
 async function measure(){if(!selection)return;selection.selection_key??='shape_'+(++shapeSerial);delete selection.surface_parts;if(selection.kind==='region'){let meshId=null;try{if(!selection.allowAll&&$('depthSurface').checked){const [w,h]=imageSize(),c=cameraForViewport(viewCam(),w,h),q=createQuery(true),poly=selection.polygon;try{meshId=selection.mesh_hint||q.point(c,poly.reduce((v,p)=>v+p[0],0)/poly.length,poly.reduce((v,p)=>v+p[1],0)/poly.length)?.mesh_id||null;}finally{q.dispose();}}}catch{}patches?.setRegion({kind:'region',label:'Latest drawn shape',selection_key:selection.selection_key,polygon:structuredClone(selection.polygon),mesh_ids:meshId?[meshId]:null,follow:false});}else patches?.setRegion(null);patches?.error('Measuring the selected surface…');const own=++token;measuring=true;$('depthExport').disabled=true;surface.clear();heatReading=null;
  try{if($('depthPause').checked){const pause=document.getElementById('bPause');if(pause&&!pause.classList.contains('on'))pause.click()}const r=rect(selection.viewport.kind);if(!r?.width||!r?.height)throw Error('Camera viewport is hidden');measurementViewport=r;const [sourceW,sourceH]=imageSize(),cam=cameraForViewport(viewCam(),sourceW,sourceH),capturedTime=clock(),query=createQuery(['point','object'].includes(selection.kind));
   try{let reading;if(['point','object'].includes(selection.kind)){const hit=query.point(cam,...selection.point);if(!hit)throw Error('No visible surface within '+settings.maxRange+' m at this pixel');reading={kind:'point',...hit}}else{$('depthResult').textContent='Measuring surface…';reading=await query.regionAsync(cam,{polygon:selection.polygon,width:sourceW,height:sourceH,dense:$('depthDetail').value==='dense',surfaceOnly:selection.allowAll?false:$('depthSurface').checked,anchorMeshId:selection.mesh_hint||null,anchorMinShare:selection.hint_fresh?0:.3,cancelled:()=>own!==token,onProgress:p=>$('depthResult').textContent='Measuring '+Math.round(p*100)+'%…'});if($('depthAttach').checked){const patch=await buildSurfacePatch(query,cam,reading,{cancelled:()=>own!==token,onProgress:n=>$('depthResult').textContent='Attaching selection · '+n+' faces…'});if(own===token)surface.set(patch)}}if(own!==token)return;
    reading.sim_time_s=capturedTime;reading.source_frame_index=sourceFrame;reading.camera_world_matrix=cam.matrixWorld.toArray();reading.projection_matrix=cam.projectionMatrix.toArray();reading.viewport_px=[sourceW,sourceH];reading.source_image_px=[sourceW,sourceH];const ids=new Set((reading.samples||[reading]).map(h=>h.mesh_id));reading.object_matrices=Object.fromEntries(query.meshes.filter(m=>ids.has((m.userData.original||m).uuid)).map(m=>[(m.userData.original||m).uuid,m.matrixWorld.toArray()]));last=reading;anchor=makeDepthAnchor(scene,reading);measuredCamera=cam;live=null;lastLive=-Infinity;const{samples,...summary}=reading;history.push(summary);if(history.length>256)history.shift();activateRegion(cam);show();if(selection.kind==='point'&&($('depthAutoKeep').checked||activeTarget!==null))try{saveTarget()}catch(e){$('depthResult').textContent+='\nTarget not saved: '+e.message}draw();
   }finally{query.dispose()}
  }catch(e){if(own===token&&e.name!=='AbortError'){last=anchor=live=activeTarget=null;refreshTargets();guides.hide();surface.clear();heatReading=null;draw();$('depthResult').textContent=e.message;patches?.error(e.message)}}finally{if(own===token){measuring=false;$('depthExport').disabled=!last}}
 }
 function activateRegion(cam){
  if(!last||selection?.kind==='point'){patches?.setRegion(null);return;}
  if(selection.kind==='object'){patches.setRegion({kind:'object',label:last.surface,selection_key:selection.selection_key,mesh_ids:partIds(scene,last.mesh_id,selection.objectScope==='object')});return;}
  const meshId=!selection.allowAll&&$('depthSurface').checked?last.anchor?.mesh_id:null,object=meshId?scene.getObjectByProperty('uuid',meshId):null,patch=surface.data?.patches.find(p=>p.mesh_id===meshId&&!p.skinned),matrix=last.object_matrices?.[meshId];
  const localToClip=patch&&matrix?new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(new THREE.Matrix4().fromArray(matrix)).toArray():null;
  const surfaceParts=surface.data?(surface.data.patches||[]).map(p=>({mesh_id:p.mesh_id,geometry_id:p.geometry_id,boundary:p.boundary,face_ids:[...new Set(p.face_ids)],skinned:p.skinned,skin_pose:p.skin_pose,local_to_clip:last.object_matrices?.[p.mesh_id]?new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse).multiply(new THREE.Matrix4().fromArray(last.object_matrices[p.mesh_id])).toArray():null})):structuredClone(selection.surface_parts||[]);
  selection.surface_parts=structuredClone(surfaceParts);
  patches.setRegion({kind:'region',label:last.surface||'Selected image area',selection_key:selection.selection_key,polygon:structuredClone(selection.polygon),mesh_ids:meshId?[meshId]:null,local_to_clip:localToClip||surfaceParts[0]?.local_to_clip,face_ids:patch?[...new Set(patch.face_ids)]:null,local_boundary:patch?.boundary||null,surface_parts:surfaceParts,follow:surfaceParts.length>0});
 }
 function finish(){if(isEditable()){shapes.measure();return}points=points.filter((p,i)=>!i||Math.hypot(p[0]-points[i-1][0],p[1]-points[i-1][1])>1e-6);if(points.length<3){$('depthResult').textContent='Choose at least three polygon vertices.';return}const list=points.map(p=>({p:[...p],i:null,o:null,smooth:false}));points=[];shapes.setMode('object');shapes.setImageSize(imageSize());shapes.load(list,true);shapes.measure();syncShapeUi()}
 function buildHeat(){if(heatReading===last&&heatMetric===$('depthMetric').value)return;heatReading=last;heatMetric=$('depthMetric').value;heat.width=last?.viewport_px?.[0]||1;heat.height=last?.viewport_px?.[1]||1;if(!last?.samples?.length)return;const key=heatMetric;let min=Infinity,max=-Infinity;for(const s of last.samples){min=Math.min(min,s[key]);max=Math.max(max,s[key])}for(const s of last.samples){const t=(s[key]-min)/Math.max(1e-9,max-min),size=last.sampling_step_px||2;heatContext.fillStyle=`hsl(${220*(1-t)} 95% 52%)`;heatContext.fillRect(s.x_px-size/2,s.y_px-size/2,Math.max(2,size),Math.max(2,size))}}
 function draw(){const width=innerWidth,height=innerHeight;if(overlay.width!==width)overlay.width=width;if(overlay.height!==height)overlay.height=height;ctx.clearRect(0,0,width,height);if(!enabled)return;const pointMode=$('depthMode').value==='point',hovering=pointMode&&hoverActive()&&!!hover?.hit&&!!hoverPos,valid=hovering||!$('depthLive').checked||!live||live.visibility==='visible',reading=hovering?hover.hit:pointMode?chosen():null;surface.update(pointMode&&$('depthAttach').checked);guides.update(hovering?hover.cam:live?.visibility==='visible'&&$('depthLive').checked?liveCamera:measuredCamera,reading,{visible:pointMode&&$('depthGuides').checked&&valid,normal:pointMode&&$('depthNormal').checked});const r=cameraViewport();if(!r?.width||!r?.height)return;const cam=cameraForViewport(viewCam(),r.width,r.height),xy=p=>[r.left+p[0]*r.width,r.top+p[1]*r.height];
  const objectsMatch=last&&Object.entries(last.object_matrices||{}).every(([id,matrix])=>{const o=scene.getObjectByProperty('uuid',id);return !!o&&matrix.every((v,i)=>Math.abs(v-o.matrixWorld.elements[i])<1e-6)}),sameFrame=last&&objectsMatch&&last.camera_world_matrix.every((v,i)=>Math.abs(v-cam.matrixWorld.elements[i])<1e-6)&&Math.abs(last.viewport_px[0]/last.viewport_px[1]-r.width/r.height)<.001;
  ctx.save();ctx.beginPath();{const c=r.clip||r;ctx.rect(c.left,c.top,c.width,c.height)}ctx.clip();patches?.draw(ctx,r);drawDots(ctx,r,cam);if(pointMode&&!patches?.hasRegion()&&sameFrame&&$('depthHeatmap').checked&&last?.samples?.length){buildHeat();ctx.globalAlpha=.45;ctx.drawImage(heat,r.left,r.top,r.width,r.height);ctx.globalAlpha=1}
  const occupied=[];if(reading?.world_xyz_m&&valid&&$('depthGuides').checked){const p=new THREE.Vector3(...reading.world_xyz_m).project(cam),[x,y]=xy([(p.x+1)/2,(1-p.y)/2]);occupied.push({x:Math.min(r.left+r.width-185,x+14)-4,y:Math.max(r.top+22,y-14)-17,w:185,h:25})}
  function labelAt(x,y,w,h){for(const[dx,dy]of [[9,-22],[9,6],[-w-9,-22],[-w-9,6],[9,-44],[-w-9,28]]){const a={x:x+dx,y:y+dy,w,h};if(a.x<r.left+2||a.y<r.top+2||a.x+w>r.left+r.width-2||a.y+h>r.top+r.height-2||occupied.some(b=>a.x<b.x+b.w+3&&a.x+a.w+3>b.x&&a.y<b.y+b.h+3&&a.y+a.h+3>b.y))continue;occupied.push(a);return a}return null}
  if(pointMode&&$('depthShowTargets').checked)for(const p of targets.project(cam)){if(p.id===activeTarget)continue;const[x,y]=xy([p.u,p.v]);ctx.strokeStyle=p.tracking?(p.visibility==='visible'?'#45f5bd':'#ffc465'):'#8bdacb';ctx.beginPath();ctx.arc(x,y,p.tracking?5:4,0,Math.PI*2);ctx.stroke();ctx.font='11px system-ui';const label=p.tracking?(p.visibility==='visible'?' LIVE ':' '+(stateLabel[p.visibility]||p.visibility)+' '):' SNAP ',text=$('depthTargetLabels').checked?'#'+p.id+label+format(p.range_m):String(p.id)+(p.tracking?' L':''),box=labelAt(x,y,ctx.measureText(text).width+8,18);if(box){ctx.fillStyle='#091e25db';ctx.fillRect(box.x,box.y,box.w,box.h);ctx.fillStyle='#c5efeb';ctx.fillText(text,box.x+4,box.y+13)}}
  let poly=points.length?points:!patches?.hasRegion()&&!surface.data&&sameFrame?selection?.polygon:null;if(drag)poly=[drag.start,[drag.end[0],drag.start[1]],drag.end,[drag.start[0],drag.end[1]]];if(editorOn()&&shapes.visible()&&!drag&&!points.length)poly=null;if(poly?.length){ctx.beginPath();poly.forEach((p,i)=>i?ctx.lineTo(...xy(p)):ctx.moveTo(...xy(p)));if(!points.length||poly.length>2)ctx.closePath();ctx.strokeStyle='#2ef2c5';ctx.lineWidth=2;ctx.setLineDash([7,5]);ctx.stroke();ctx.setLineDash([])}
  if(editorOn()){syncEditor();if(!editorStale)shapes.draw(ctx,r,xy);contour.draw(ctx,r,xy)}
   drawFreeHud(r,cam,xy);
  if(pointMode&&!patches?.hasRegion()&&surface.data&&$('depthAttach').checked&&$('depthGuides').checked){ctx.beginPath();for(const[a,b,c,d]of surface.project(cam)){ctx.moveTo(...xy([a,b]));ctx.lineTo(...xy([c,d]))}ctx.strokeStyle='#48f5c9';ctx.lineWidth=2;ctx.setLineDash([6,4]);ctx.stroke();ctx.setLineDash([])}
  if(reading?.world_xyz_m&&valid&&$('depthGuides').checked&&(!patches?.hasRegion()||patches.showValues())){const p=new THREE.Vector3(...reading.world_xyz_m).project(cam);let u=(p.x+1)/2,v=(1-p.y)/2;if(hovering){u=(hoverPos.x-r.left)/r.width;v=(hoverPos.y-r.top)/r.height}if(p.z<1&&u>=0&&u<=1&&v>=0&&v<=1){const optical=new THREE.Vector3(0,0,-1).applyMatrix4(cam.matrixWorld).project(cam),[x,y]=xy([u,v]),[ox,oy]=xy([(optical.x+1)/2,(1-optical.y)/2]);ctx.lineWidth=1.3;ctx.setLineDash([7,5]);ctx.strokeStyle='#ffc465';ctx.beginPath();ctx.moveTo(r.left,y);ctx.lineTo(r.left+r.width,y);ctx.moveTo(x,r.top);ctx.lineTo(x,r.top+r.height);ctx.stroke();ctx.strokeStyle='#51cbff';ctx.beginPath();ctx.moveTo(ox,oy);ctx.lineTo(x,oy);ctx.stroke();ctx.strokeStyle='#c5a0ff';ctx.beginPath();ctx.moveTo(x,oy);ctx.lineTo(x,y);ctx.stroke();ctx.setLineDash([]);ctx.strokeStyle='#22ffd2';ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.stroke();const tx=Math.min(r.left+r.width-185,x+14),ty=Math.max(r.top+22,y-14);ctx.fillStyle='#071c19';ctx.fillRect(tx-4,ty-17,185,25);ctx.fillStyle='#fff';ctx.font='bold 12px system-ui';ctx.fillText((hovering||live?.visibility==='visible'&&$('depthLive').checked?'LIVE ':'SNAP ')+format(reading[$('depthMetric').value]),tx,ty)}}drawHover(r);ctx.restore();
 }
 // ---- hover probe: in Point mode a marker follows the mouse and shows the live distance under it. Clicking still pins a point as before. ----
 const hoverActive=()=>enabled&&$('depthMode').value==='point'&&!patches?.isMode()&&$('depthHover').checked&&!drag&&!holdPoint;
 const syncFollowUi=()=>{$('depthFollowAgain').hidden=!(enabled&&holdPoint&&$('depthMode').value==='point'&&$('depthHover').checked)};
 function releasePoint(){holdPoint=false;hoverPos=hover=null;syncFollowUi()}
 function queueHoverDraw(){if(!hoverRaf)hoverRaf=requestAnimationFrame(()=>{hoverRaf=0;draw()})}
 function trackHover(type,e){
  if(type!=='pointermove')return;
  const r=hoverActive()&&e.target===renderer.domElement&&!document.querySelector('.snap-review')?viewport(e):null;
  if(!r){if(hoverPos){hoverPos=hover=null;queueHoverDraw()}return}
  hoverPos={x:e.clientX,y:e.clientY};hoverDirty=true;queueHoverDraw();   // the marker moves with the mouse at once; the distance follows a moment later
 }
 function sampleHover(r,now){
  lastHover=now;hoverDirty=false;if(!r?.width||!r?.height||!hoverPos)return;
  const t0=performance.now(),p=[clamp((hoverPos.x-r.left)/r.width),clamp((hoverPos.y-r.top)/r.height)];let query;
  try{const [W,H]=imageSize(),cam=cameraForViewport(viewCam(),W,H);query=createQuery(true);const hit=query.point(cam,p[0],p[1]);hover=hit?{hit,p,cam}:{hit:null,p}}
  catch(error){hover={hit:null,p,error:error.message}}
  finally{query?.dispose()}
  hoverGap=Math.max(hoverDirty?.1:.1,Math.min(.5,(performance.now()-t0)/1000*8));   // keeps the probe to roughly 12% of a frame budget, so driving stays smooth
  draw();
 }
 function drawHover(r){
  if(!hoverPos||!hoverActive()||(hover?.hit&&$('depthGuides').checked))return;
  const c=r.clip||r,x=clampNum(hoverPos.x,c.left,c.left+c.width),y=clampNum(hoverPos.y,c.top,c.top+c.height),ok=!!hover?.hit,color=ok?'#22ffd2':'#ffc465';
  ctx.save();ctx.lineWidth=1.5;ctx.strokeStyle=color;ctx.fillStyle=color;
  ctx.beginPath();ctx.arc(x,y,9,0,Math.PI*2);ctx.stroke();
  ctx.beginPath();ctx.moveTo(x-16,y);ctx.lineTo(x-4,y);ctx.moveTo(x+4,y);ctx.lineTo(x+16,y);ctx.moveTo(x,y-16);ctx.lineTo(x,y-4);ctx.moveTo(x,y+4);ctx.lineTo(x,y+16);ctx.stroke();
  ctx.beginPath();ctx.arc(x,y,2,0,Math.PI*2);ctx.fill();
  const line1=ok?'HOVER '+format(hover.hit[$('depthMetric').value]):hover?.error?'Probe error':hover?'No surface in range':'Measuring…',line2=ok&&hover.hit.surface?String(hover.hit.surface):'';
  ctx.font='bold 12px system-ui';const w1=ctx.measureText(line1).width;ctx.font='11px system-ui';const w=Math.max(w1,line2?ctx.measureText(line2).width:0)+12,h=line2?36:22;
  let tx=x+16,ty=y+14;if(tx+w>c.left+c.width-4)tx=x-16-w;if(ty+h>c.top+c.height-4)ty=y-14-h;
  ctx.fillStyle='rgba(7,28,25,.88)';ctx.fillRect(tx,ty,w,h);ctx.fillStyle='#fff';ctx.font='bold 12px system-ui';ctx.fillText(line1,tx+6,ty+15);
  if(line2){ctx.font='11px system-ui';ctx.fillStyle='#9fe8d8';ctx.fillText(line2,tx+6,ty+30)}
  ctx.restore();
 }

 function update(){
  syncGridBox();if(!enabled)return;const now=performance.now()/1000,r=cameraViewport();
   if(free.on){const t=performance.now(),dt=(t-free.t)/1000;free.t=t;fly.speed=Number($('depthFreeSpeed').value)||FREE_DEFAULTS.speed;fly.step(dt,flyInput());syncFreeLens();applyFly()}
  if(!measuring)patches?.tick(r); 
  if($('depthMode').value==='point'&&targets.liveIds.size&&$('depthLive').checked&&now-lastLive>=.2){lastLive=now;const view=r?.width?r:measurementViewport;if(view?.width&&view?.height){liveCamera=cameraForViewport(viewCam(),view.width,view.height);try{sampleLiveDepth(targets,scene,liveCamera,{exclude,simTime:clock()});if(measuring)renderLiveBoard();else show()}catch(error){show();$('depthLiveStatus').textContent='Live update failed: '+error.message}}}
  if(hoverPos&&!measuring&&now-lastHover>=(hoverDirty?hoverGap:Math.max(.25,hoverGap))&&hoverActive())sampleHover(r,now);
  if((dots.count()||trailRun.dots.count())&&r?.width&&now-lastDots>=.2){lastDots=now;refreshDots()}
  surface.update($('depthMode').value==='point'&&$('depthAttach').checked);const key=[r?.left,r?.top,r?.width,r?.height,surface.version,free.on,...viewCam().matrixWorld.elements,Math.floor(now*10)].join('|');if(key!==lastKey&&now-lastDraw>=1/30){lastKey=key;lastDraw=now;draw()}
 }
 // Changing the depth range must NOT delete the selected region(s). Only drop the stale single-measurement state; keep shapes + patch regions.
 function refreshAfterRangeChange(){releasePoint();token++;measuring=false;last=live=null;heatReading=null;refreshTargets();draw()}
 function clearCurrent(){releasePoint();shapes.reset();patches?.removeActive();token++;measuring=false;last=selection=anchor=live=activeTarget=null;points=[];surface.clear();guides.hide();heatReading=null;$('depthResult').textContent='Choose a point or draw a region.';refreshTargets();draw()}
 function resetSelections(){releasePoint();shapes.reset();token++;measuring=false;drag=null;points=[];last=selection=anchor=live=activeTarget=measuredCamera=liveCamera=measurementViewport=null;history=[];heatReading=heatMetric=null;lastKey='';lastLive=lastDraw=-Infinity;rectCache.clear();targets.clear();dots.clear();syncDotsUi();trailRun.clear();replaying=false;replayNote='';syncTrailUi();surface.clear();guides.hide();patches.resetSelections();$('depthExport').disabled=true;$('depthResult').textContent='Scene changed. Choose a new point or region.';refreshTargets();draw();}
 function setEnabled(on){rectCache.clear();if(!on)releasePoint();if(!on&&free.on){free.on=false;free.keys.clear();free.look=free.truck=null;syncFreeUi()}enabled=on;if(!on){view.zoom=1;view.x=view.y=0;view.pan=null;view.space=false;syncZoomUi()}patches?.setActive(on);document.body.classList.toggle('depth-measuring',on);panel.hidden=!on;overlay.hidden=!on;button.classList.toggle('on',on);drag=null;points=[];if(on){originalFar=camera.far;camera.far=Math.max(originalFar,settings.maxRange);camera.updateProjectionMatrix();onActivate();const bot=document.getElementById('bCam');if(bot&&!bot.classList.contains('on'))bot.click();targets.invalidateLive('pending');lastLive=-Infinity;show()}else{targets.invalidateLive('paused');live=null;renderLiveBoard();camera.far=originalFar;camera.updateProjectionMatrix();workspace.hidden=true;token++;measuring=false;guides.hide();surface.update(false)}draw();window.dispatchEvent(new Event('resize'))}
 function handle(type,e){if(e.target?.closest?.('.depth-grid-toggle')||gridHit(e)){if(type==='click'){toggleGrid();protect(e)}else if(type==='pointerdown'||type==='pointerup'||type==='dblclick')protect(e);return}if(document.querySelector('.snap-review'))return;if(zoomEvent(type,e))return;rectCache.clear();trackHover(type,e);if(enabled&&dotInput(type,e))return;
  if(enabled&&patches?.isMode()){
   if(type==='keydown'){if(!/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)&&e.key==='Escape'){protect(e);setEnabled(false)}return;}
   const dragging=patches.dragViewport(),overPanel=e.target.closest?.('.depth-panel')||e.target.closest?.('#bDepth');
   if(overPanel&&!dragging)return;
   const view=dragging||viewport(e);if(view&&(dragging||e.target===renderer.domElement)&&patches.handle(type,e,view))protect(e);return;
  }
  // V15.10.22: a press on the camera picture takes the keyboard back from a side-panel control (for example the Region to
  // edit list), so Enter, Ctrl+Z and Delete reach the outline; otherwise those keys went to the control and were lost
  if(enabled&&type==='pointerdown'&&e.target===renderer.domElement)releasePanelFocus();
  if(!enabled||e.target.closest?.('.depth-panel')||e.target.closest?.('#bDepth'))return;if(type==='keydown'){if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if(e.key==='Enter'&&points.length){protect(e);finish();return}if(editorOn()&&contour.visible()&&layer==='contour'&&e.key!=='Enter'&&contour.key(e)){protect(e);if(!contour.visible())layer='outline';syncContourUi();draw();return}if(editorOn()&&shapes.key(e)){protect(e);syncShapeUi();return}if(e.key==='Escape'){protect(e);setEnabled(false)}else if(e.key==='Enter'&&points.length){protect(e);finish()}return}const shapeDrag=editorOn()&&(shapes.dragging()||contour.dragging()),r=drag||shapeDrag?measurementViewport:viewport(e);if(!r||(!drag&&!shapeDrag&&e.target!==renderer.domElement))return;
  if(routeContour(type,e,r))return;if(type==='pointerdown')layer='outline';
 if(isShapeMode()){if(type==='click'){protect(e);return}if(type==='dblclick'){if(shapes.handle('dblclick',e,r))protect(e);else if(shapes.count()>=3)shapes.measure();return}if(type==='pointerdown'){if(e.button!==0)return;protect(e);measurementViewport=r;if(!shapes.visible()){activeTarget=null;last=anchor=live=null;surface.clear();guides.hide();refreshTargets();$('depthTargetName').value='';if($('depthPause').checked){const b=document.getElementById('bPause');if(b&&!b.classList.contains('on'))b.click()}}shapes.handle('pointerdown',e,r);syncShapeUi();return}if(type==='pointermove'){if(shapes.handle('pointermove',e,r))protect(e);return}if(type==='pointerup'){if(shapes.handle('pointerup',e,r))protect(e);syncShapeUi();return}return}
 if(isPartMode()){
  if(type==='click'){protect(e);return}
  if(type==='dblclick'){if(shapes.handle('dblclick',e,r))protect(e);return}
  if(type==='pointermove'){if(shapes.handle('pointermove',e,r))protect(e);return}
  if(type==='pointerup'){if(shapes.handle('pointerup',e,r))protect(e);syncShapeUi();return}
  if(type==='pointerdown'){
   if(e.button!==0)return;protect(e);measurementViewport=r;
   if(!editorStale&&shapes.handle('pointerdown',e,r)){syncShapeUi();return}     // grabbed a point or handle (or double-clicked an edge): edit
   if(shapes.edgeAt(e,r)){return}                                 // a single press on the outline itself waits for a possible double-click (add point)
   pauseRobot();activeTarget=null;last=anchor=live=null;surface.clear();guides.hide();refreshTargets();$('depthTargetName').value='';
   pickPart(point(e,r),r);return;
  }
  return;
 }
if(legacyEdit()&&!drag&&!points.length){   // edit the finished rectangle / polygon
  if(type==='pointerdown'&&e.button===0&&!editorStale&&shapes.handle('pointerdown',e,r)){protect(e);measurementViewport=r;syncShapeUi();return}
  if((type==='pointermove'||type==='pointerup')&&shapes.dragging()){shapes.handle(type,e,r);protect(e);if(type==='pointerup')syncShapeUi();return}
  if(type==='dblclick'&&shapes.handle('dblclick',e,r)){protect(e);syncShapeUi();return}}
 if(type==='click'||type==='dblclick'){protect(e);if(type==='dblclick'&&points.length)finish();return}if(type==='pointerdown'&&e.button===0){protect(e);measurementViewport=r;const p=point(e,r),mode=$('depthMode').value;if($('depthPause').checked){const b=document.getElementById('bPause');if(b&&!b.classList.contains('on'))b.click()}if(!points.length){activeTarget=null;last=anchor=live=null;surface.clear();guides.hide();refreshTargets();$('depthTargetName').value=''}if(mode==='point'){holdPoint=true;hoverPos=hover=null;syncFollowUi()}if(mode==='point'||mode==='object'){selection={kind:mode,point:p,viewport:r,objectScope:$('depthObjectScope').value};points=[];measure()}else if(mode==='rectangle'){drag={start:p,end:p};points=[]}else{points.push(p);$('depthFinishShape').disabled=points.length<3;patches?.error(points.length+' vertices · Enter or Finish polygon to measure.');$('depthResult').textContent=points.length+' vertices · Enter or Finish polygon to measure.';draw()}}if(type==='pointermove'&&drag){protect(e);drag.end=point(e,r);draw()}if(type==='pointerup'){protect(e);if(!drag)return;const a=drag.start,b=point(e,r);drag=null;if(Math.hypot((b[0]-a[0])*r.width,(b[1]-a[1])*r.height)<4)return;shapes.setMode('object');shapes.setImageSize(imageSize());shapes.load(rectangleAnchors(Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])),true,{rectangle:true});shapes.measure();syncShapeUi()}}
 const exportText=(name,text)=>{const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type:'text/csv'}));a.href=url;a.download=name;a.textContent='Download '+name;panel.querySelector('.depth-actions').append(a);a.click();setTimeout(()=>{URL.revokeObjectURL(url);a.remove()},30000)};
 button.onclick=()=>setEnabled(!enabled);$('depthClose').onclick=()=>setEnabled(false);$('depthMode').onchange=()=>{releasePoint();token++;measuring=false;drag=null;points=[];shapes.reset();resetContour();lastPick=null;shapes.setMode(isPartMode()||['rectangle','polygon'].includes($('depthMode').value)?'object':$('depthMode').value);syncShapeUi();patches.useShapes();if($('depthMode').value==='point')patches.setRegion(null);$('depthPatchMount').hidden=$('depthMode').value==='point';$('depthLegacy').open=$('depthMode').value==='point';for(const b of panel.querySelectorAll('[data-depth-mode]'))b.classList.toggle('on',b.dataset.depthMode===$('depthMode').value);draw()};$('depthMetric').onchange=$('depthUnits').onchange=()=>{heatReading=null;show();patches?.refresh()};$('depthFinish').onclick=$('depthFinishShape').onclick=finish;$('depthFullImage').onclick=()=>{patches.useShapes();selection={kind:'region',allowAll:true,polygon:[[0,0],[1,0],[1,1],[0,1]],viewport:cameraViewport()};measure();};for(const b of panel.querySelectorAll('[data-depth-mode]'))b.onclick=()=>{$('depthMode').value=b.dataset.depthMode;$('depthMode').dispatchEvent(new Event('change'));};$('depthRefresh').onclick=measure;{const zoomBy=f=>{const c=cameraViewport()?.clip;if(c)zoomAt(c.left+c.width/2,c.top+c.height/2,f)};workspace.querySelector('#depthZoomIn').onclick=()=>zoomBy(1.4);workspace.querySelector('#depthZoomOut').onclick=()=>zoomBy(1/1.4);workspace.querySelector('#depthZoomFit').onclick=resetView}for(const b of panel.querySelectorAll('[data-shape-preset]'))b.onclick=()=>{const r=cameraViewport();if(!r?.width)return;measurementViewport=r;shapes.preset(b.dataset.shapePreset,r);syncShapeUi()};$('depthShapeSmooth').onclick=()=>{shapes.toggleSmooth()};$('depthShapeDelete').onclick=()=>{(layer==='contour'&&contour.visible()?contour:shapes).removeSelected();syncShapeUi();syncContourUi()};$('depthShapeUndo').onclick=()=>{(layer==='contour'&&contour.visible()?contour:shapes).undo();syncShapeUi();syncContourUi()};$('depthShapeClear').onclick=()=>{shapes.clear();resetContour();lastPick=null;syncShapeUi();$('depthResult').textContent='Outline cleared.'};$('depthClear').onclick=clearCurrent;
  panel.addEventListener('click',e=>{const b=e.target.closest?.('button');if(b&&e.detail>0&&b.id!=='depthClose')setTimeout(()=>b.blur(),0)});   // after a mouse click the keyboard goes back to the viewport (Enter measures, Delete removes a point, Ctrl+Z undoes); keyboard activation is unaffected
  $('depthObjectScope').onchange=()=>{shapes.reset();resetContour();lastPick=null;shapes.setMode(isPartMode()?'object':$('depthMode').value);syncShapeUi();draw()};
  for(const b of panel.querySelectorAll('[data-contour]'))b.onclick=()=>addContourShape(b.dataset.contour);
  $('depthContourDraw').onclick=()=>{if(contourArmed){contourArmed=false;contour.reset();syncContourUi();draw()}else armContourDraw()};
  $('depthContourAdd').onclick=()=>applyContour('add');$('depthContourCut').onclick=()=>applyContour('cut');$('depthContourKeep').onclick=()=>applyContour('intersect');
  $('depthContourDrop').onclick=()=>{resetContour();syncContourUi();draw();$('depthResult').textContent='Contour discarded.'};
  $('depthHover').checked=(()=>{try{return localStorage.getItem('robolab.depth.hover')!=='0'}catch{return true}})();
  $('depthHover').onchange=()=>{try{localStorage.setItem('robolab.depth.hover',$('depthHover').checked?'1':'0')}catch{}hoverPos=hover=null;syncFollowUi();draw()};
  $('depthFollowAgain').onclick=()=>{releasePoint();activeTarget=null;last=anchor=live=null;surface.clear();guides.hide();refreshTargets();$('depthTargetName').value='';$('depthResult').textContent='Move the mouse over the camera view. Click to pin the point.';draw()};
  $('depthPartFill').value=(()=>{try{return localStorage.getItem('robolab.depth.partFill')==='visible'?'visible':'complete'}catch{return'complete'}})();
  $('depthPartFill').onchange=()=>{try{localStorage.setItem('robolab.depth.partFill',$('depthPartFill').value)}catch{}
   if(!lastPick||!isPartMode())return;
   const now=viewCam().matrixWorld.elements,same=lastPick.matrix.every((v,i)=>Math.abs(v-now[i])<1e-6);
   if(!same){$('depthResult').textContent='The view has moved since you clicked. Click the part again to outline it with the new setting.';return}
   pickPart(lastPick.p,lastPick.r)};
  $('depthShapeAdjust').onclick=()=>{shapes.setImageSize(imageSize());if(shapes.autoAdjust())$('depthResult').textContent='Outline straightened. Press Enter or Measure this outline to update the depth.';syncShapeUi()};
  $('depthFreeOn').onchange=()=>setFree($('depthFreeOn').checked);workspace.querySelector('#depthFreeToggle').onclick=()=>setFree(!free.on);
  $('depthFreeSpeed').oninput=()=>{fly.speed=Number($('depthFreeSpeed').value)||FREE_DEFAULTS.speed};
  $('depthFreeGround').onchange=()=>{const on=$('depthFreeGround').checked;fly.options.level=fly.options.follow=on};
  $('depthFreeAerial').onclick=()=>{if(!free.on)return;fly.aerial();applyFly();syncFreeUi();draw()};
  $('depthFreeOrbit').onclick=toggleOrbit;
  $('depthFreeRobot').onclick=()=>{if(!free.on)return;fly.setFromCamera(camera);applyFly();syncFreeUi();draw()};
  $('depthFreeTop').onclick=()=>{if(!free.on)return;fly.topDown();applyFly();syncFreeUi();draw()};
  $('depthFreeSave').onclick=()=>{if(!free.on)return;const i=fly.saveView();syncFreeUi();$('depthFreeViews').value=String(i)};
  $('depthFreeViews').onchange=()=>{const v=$('depthFreeViews').value;if(v!==''&&free.on&&fly.jump(Number(v))){applyFly();syncFreeUi();draw()}};
  window.addEventListener('blur',()=>{free.keys.clear();free.look=free.truck=null});
 for(const id of ['depthGuides','depthNormal','depthHeatmap','depthAttach','depthShowTargets','depthTargetLabels'])$(id).onchange=draw;$('depthLive').onchange=()=>{targets.invalidateLive($('depthLive').checked?'pending':'paused');lastLive=-Infinity;show()};
 $('depthTrackSelected').onchange=()=>{try{targets.setLive(activeTarget,$('depthTrackSelected').checked);if(!$('depthLive').checked)targets.invalidateLive('paused');lastLive=-Infinity;refreshTargets();show()}catch(error){renderLiveBoard();$('depthLiveHint').textContent=error.message}};
 $('depthExportLive').onclick=()=>exportText('robolab-live-depth.csv',targets.liveCSV());
 $('depthOrbit').onclick=()=>{const bot=document.getElementById('bCam');if(bot?.classList.contains('on'))bot.click();document.getElementById('bIso')?.click();draw()};$('depthBot').onclick=()=>{const bot=document.getElementById('bCam');if(bot&&!bot.classList.contains('on'))bot.click();draw()};
 $('depthKeep').onclick=()=>{try{saveTarget();draw()}catch(e){$('depthResult').textContent+='\n'+e.message}};$('depthRemoveTarget').onclick=()=>{if(activeTarget!==null)targets.remove(activeTarget);clearCurrent()};$('depthClearTargets').onclick=()=>{targets.clear();clearCurrent()};$('depthExportTargets').onclick=()=>exportText('robolab-depth-targets.csv',targets.csv());
 function selectTarget(id){const item=targets.items.find(v=>v.id===id);if(!item)return;token++;measuring=false;activeTarget=item.id;refreshTargets();last=item.reading;anchor=item.anchor;selection=structuredClone(item.selection);measurementViewport=selection.viewport;live=targets.liveFor(item.id);surface.clear();heatReading=null;measuredCamera=cameraForViewport(viewCam(),last.viewport_px[0],last.viewport_px[1]);const matrix=new THREE.Matrix4().fromArray(last.camera_world_matrix);matrix.decompose(measuredCamera.position,measuredCamera.quaternion,measuredCamera.scale);measuredCamera.updateMatrixWorld(true);$('depthTargetName').value=item.label;lastLive=-Infinity;activateRegion(measuredCamera);show()}
 $('depthTargets').onchange=()=>selectTarget(Number($('depthTargets').value));$('depthTargetName').onchange=()=>{const item=targets.items.find(v=>v.id===activeTarget);if(item){item.label=$('depthTargetName').value.trim()||item.label;refreshTargets()}};
 const applySettings=()=>{try{settings=targets.configure({maxRange:Number($('depthRange').value),targetLimit:Number($('depthTargetLimit').value)});localStorage.setItem('robolab-depth-13',JSON.stringify(settings));patches?.invalidate();if(enabled){camera.far=Math.max(originalFar,settings.maxRange);camera.updateProjectionMatrix()}refreshAfterRangeChange()}catch(e){patches?.error(e.message);$('depthResult').textContent=e.message;$('depthRange').value=settings.maxRange;$('depthTargetLimit').value=settings.targetLimit}};$('depthRange').onchange=$('depthTargetLimit').onchange=applySettings;
 // V15.10.22 r36: camera image effects for the live depth camera view. Visual only: the depth numbers are not changed.
 {const fxView=workspace.querySelector('#depthViewport'),grain=workspace.querySelector('.depth-img-noise'),blurIn=$('depthImgBlur'),noiseIn=$('depthImgNoise');
  const tile=document.createElement('canvas');tile.width=tile.height=128;const tg=tile.getContext('2d'),td=tg.createImageData(128,128);for(let i=0;i<td.data.length;i+=4){td.data[i]=td.data[i+1]=td.data[i+2]=Math.random()*255;td.data[i+3]=255}tg.putImageData(td,0,0);grain.style.backgroundImage='url('+tile.toDataURL()+')';
  const applyFx=save=>{const blur=Math.max(0,Math.min(10,Number(blurIn.value)||0)),noise=Math.max(0,Math.min(100,Number(noiseIn.value)||0));
   $('depthImgBlurOut').textContent=blur;$('depthImgNoiseOut').textContent=noise;
   fxView.style.backdropFilter=fxView.style.webkitBackdropFilter=blur?'blur('+blur+'px)':'';
   grain.style.opacity=noise/100*.5;grain.style.display=noise?'block':'none';
   if(save)try{localStorage.setItem('robolab-depth-imgfx',JSON.stringify({blur,noise}))}catch(e){}};
  try{const saved=JSON.parse(localStorage.getItem('robolab-depth-imgfx')||'null');if(saved){blurIn.value=saved.blur;noiseIn.value=saved.noise}}catch(e){}
  blurIn.oninput=noiseIn.oninput=()=>applyFx(true);$('depthImgReset').onclick=()=>{blurIn.value=0;noiseIn.value=0;applyFx(true)};applyFx(false)}
 $('depthDotsUndo').onclick=()=>{dots.removeLast();refreshDots();syncDotsUi();draw()};$('depthDotsClear').onclick=()=>{dots.clear();syncDotsUi();draw()};
 if(trail){$('depthTrailBox').hidden=false;syncTrailUi();
  $('depthDotsExport').onclick=()=>{if(!hasDots()){$('depthResult').textContent='No dots yet: click a surface with Sample dots ticked, or record a Trail run';return}const url=URL.createObjectURL(new Blob([dotsCSV()],{type:'text/csv'})),a=document.createElement('a');a.href=url;a.download='robolab-depth-dots.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);$('depthResult').textContent='Saved robolab-depth-dots.csv: '+dots.count()+' clicked dots, '+trailRun.dots.count()+' trail dots, '+trailRun.path.length+' trail path points'};$('depthTrailRec').onclick=()=>{if(trailRun.state==='recording'){trailRun.stop();$('depthResult').textContent=trailRun.state==='ready'?'Trail recorded: '+trailRun.dots.count()+' dots, '+trailRun.length().toFixed(1)+' m':'Trail run stopped: '+trailRun.note}else{replaying=false;replayNote='';trailRun.start(Number($('depthTrailStep').value)||.1);$('depthResult').textContent='Trail run started: drive the bot; dots fall under the front wheels'}syncTrailUi();draw()};
  $('depthTrailPlay').onclick=()=>{const route=trailRun.route(.1);if(!route){$('depthResult').textContent='Record a trail first';return}replaying=trail.play(route)!==false;replayNote=replaying?'Replaying 0%':'Could not start the replay';
   // V15.10.22 r49: the replay starts the recording too (the same as pressing Record), so the whole run is captured from its first moment
   let rec='';if(replaying)try{rec=String(trail.startRecording?.()||'')}catch(error){rec='error'}   // a recording that cannot start never stops the replay
   replayRec=rec==='started';
   $('depthResult').textContent=replaying?'Replaying the trail: the bot is back at the start and follows the path'+(rec==='started'?' · recording started':rec==='already'?' · recording was already on':rec==='busy'?' · recording not started (Record is busy, an export may be running)':rec==='error'?' · recording could not start':''):replayNote;syncTrailUi()};
  $('depthTrailClear').onclick=()=>{trailRun.clear();replaying=false;replayNote='';syncTrailUi();draw()};
  $('depthTrailNear').onchange=()=>{const v=Math.max(0,Math.round(Number($('depthTrailNear').value)||0));$('depthTrailNear').value=v;try{localStorage.setItem('robolab.trail.near',String(v))}catch(e){}draw()};try{const v=localStorage.getItem('robolab.trail.near');if(v!=null)$('depthTrailNear').value=v}catch(e){}$('depthTrailShow').onchange=()=>{refreshDots();draw()};
  // r62: the measure option is kept per browser like the near distance
  const saveMeasure=()=>{const v=measureCount()||Math.max(1,Math.min(50,Math.round(Number($('depthTrailMeasureN').value)||2)));$('depthTrailMeasureN').value=v;try{localStorage.setItem('robolab.trail.measure',JSON.stringify({on:$('depthTrailMeasure').checked,n:v}))}catch(e){}refreshDots();draw()};
  try{const m=JSON.parse(localStorage.getItem('robolab.trail.measure')||'null');if(m){$('depthTrailMeasure').checked=!!m.on;$('depthTrailMeasureN').value=m.n||2}}catch(e){}$('depthTrailMeasure').onchange=$('depthTrailMeasureN').onchange=saveMeasure;
 }
 $('depthExport').onclick=()=>{if(!last)return;if(last.kind==='point'&&targets.isLive(activeTarget)&&$('depthLive').checked&&live?.visibility!=='visible'){$('depthResult').textContent+='\nLive target is unavailable. All-targets CSV includes its status.';return}const reading=last.kind==='point'&&$('depthLive').checked&&live?live:last.samples_retained?{...last.anchor,sim_time_s:last.sim_time_s}:last;if(reading.visibility&&reading.visibility!=='visible'){$('depthResult').textContent+='\nLive target is invalid; take a fresh snapshot.';return}exportText('robolab-depth.csv',depthCSV(reading))};
 patches=initDepthPatches({mount:$('depthPatchMount'),scene,camera,viewCamera:viewCam,renderer,exclude,clock,imageSize,cameraMode,frameIndex:()=>sourceFrame,dotRows:(entry,cam)=>buildDotRows(entry,cam),onClear:clearCurrent,onRegionSelected:r=>{activeTarget=null;last=anchor=live=null;surface.clear();guides.hide();refreshTargets();draw();editRegion(r);},onObjectMode:()=>{$('depthMode').value='object';$('depthMode').dispatchEvent(new Event('change'));},range:()=>settings.maxRange,isRecording,format,redraw:draw,pause:()=>{const b=document.getElementById('bPause');if(b&&!b.classList.contains('on'))b.click()}});
 panel.insertBefore($('depthPause').closest('label'),$('depthPatchMount'));panel.insertBefore($('depthHover').closest('label'),$('depthPatchMount'));
 {const real=$('patchShowGrid'),box=document.createElement('label');box.className='depth-grid-toggle';box.title='Show the 16 × 16 patch grid over the selected target';box.style.cssText='display:flex;align-items:center;gap:6px;flex:none;margin:0 10px;font-size:12px;white-space:nowrap;cursor:pointer;color:inherit;pointer-events:auto;position:relative;z-index:5;user-select:none';box.innerHTML='<input type="checkbox" id="depthGridMirror" style="margin:0;cursor:pointer;pointer-events:auto"><span>Show target grid</span>';workspace.querySelector('#depthCamHint').after(box);
  const mirror=box.querySelector('input');real.closest('label').style.display='none';
  mirror.onchange=()=>{real.checked=mirror.checked;real.dispatchEvent(new Event('change'));draw()};
  gridHit=e=>{if(box.hidden||!Number.isFinite(e.clientX))return false;const b=box.getBoundingClientRect();return b.width>0&&e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom};
  toggleGrid=()=>{real.checked=!real.checked;mirror.checked=real.checked;real.dispatchEvent(new Event('change'));draw()};
  syncGridBox=()=>{box.hidden=!enabled||$('depthPatchMount').hidden;if(mirror.checked!==real.checked)mirror.checked=real.checked}}panel.insertBefore($('depthFollowAgain'),$('depthPatchMount'));$('depthShapeTools').before($('depthScopeLabel'),$('depthFillLabel'));
 active={handle};window.addEventListener('resize',()=>{rectCache.clear();heatReading=null;draw()});refreshTargets();
 return{resetSelections,trailTick,captureStandalone:context=>patches.captureStandalone(context),captureImage:context=>patches.captureImage(context),captureReady:()=>patches.captureReady(),deferCapture:()=>patches.deferCapture(),recordingFiles:async()=>[...((await patches.recordingFiles())||[]),...(hasDots()?[['visual/depth-dots.csv',dotsCSV()]]:[])],clearRecording:()=>patches.clearRecording(),update,beginFrame,frameIndex:()=>sourceFrame,cancel:()=>setEnabled(false),enabled:()=>enabled,viewCamera:()=>enabled&&free.on?freeCamera:null,contours:()=>({visible:contour.visible(),armed:contourArmed,layer,state:contour.state(),anchors:contour.anchors()}),outline:()=>({state:shapes.state(),anchors:shapes.anchors(),polygon:shapes.polygon()?.polygon||null}),viewport:()=>cameraViewport(),flyTo:(position,target=null)=>{if(!enabled)return false;setFree(true);fly.position.set(...position);if(target)fly.lookAt(target);fly.clampPosition();applyFly();draw();return true},cameraViewport,metadata:()=>({model:'Visible triangle intersections; selected 256-patch batches, static regions and up to five live anchors',settings,source_image_px:imageSize(),display_viewport:cameraViewport(),patch_grid:patches.metadata(),targets:targets.metadata(),live_target:live,surface_selection:surface.data?{patches:surface.data.patches.length,considered_faces:surface.data.considered_faces,truncated:surface.data.truncated}:null,history}),files:()=>[...patches.files(),['visual/depth-measurements.json',JSON.stringify(history)],['visual/depth-targets.json',JSON.stringify(targets.metadata())],['visual/depth-targets.csv',targets.csv()],['visual/live-depth-samples.csv',targets.liveCSV()],...(surface.data?[['visual/depth-surface-patch.json',JSON.stringify(surface.data)]]:[]),...(live?[['visual/live-depth-target.json',JSON.stringify(live)]]:[]),...(last?[['visual/last-depth.csv',depthCSV(last.samples_retained?{...last.anchor,sim_time_s:last.sim_time_s}:last)]]:[])]};
}