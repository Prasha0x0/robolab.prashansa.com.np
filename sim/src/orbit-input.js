// ===== camera gestures shared by the apartment and track views =====
// Touchpad: a two-finger swipe looks around (orbits); a pinch zooms. Browsers report both as wheel events,
// a pinch with ctrlKey set, so the swipe no longer zooms. A mouse wheel still zooms.
// Touchscreen: one finger looks around (the scene's own drag handler), a two-finger pinch zooms.
//
// rotate(dx, dy): look around by a drag of dx, dy pixels (the scene applies its own drag sensitivity)
// zoom(f):        multiply the camera distance by f (f < 1 moves closer)
// resetDrag(x, y): restart the one-finger drag at x, y after a pinch, so the view does not jump

// Mouse wheel or touchpad? A pinch is never a mouse. Line/page deltas (Firefox mouse), or whole
// 120-step notches with no sideways part, are a mouse; sideways or fractional pixel deltas are a touchpad.
// A burst of events (less than 250 ms apart) keeps the first answer, unless it shows a touchpad trait.
const TOUCHPAD_TRAIT=e=>e.deltaX!==0||!Number.isInteger(e.deltaY)||(e.deltaMode===0&&Math.abs(e.deltaY)<40);
export function wheelKind(e,state){
 if(e.ctrlKey)return'pinch';
 const now=e.timeStamp||performance.now();
 if(!state.kind||now-state.at>250){
  const notch=e.wheelDeltaY&&Math.abs(e.wheelDeltaY)%120===0;
  state.kind=e.deltaMode!==0||(!TOUCHPAD_TRAIT(e)&&(notch||Math.abs(e.deltaY)>=50))?'mouse':'swipe';
 }else if(state.kind==='mouse'&&e.deltaMode===0&&TOUCHPAD_TRAIT(e))state.kind='swipe';
 state.at=now;return state.kind}

export function initOrbitInput(cv,{rotate,zoom,resetDrag=()=>{}}){
 const wheel={kind:null,at:0};
 cv.addEventListener('wheel',e=>{e.preventDefault();   // also stops the browser zooming the page on a pinch
  const kind=wheelKind(e,wheel);
  if(kind==='pinch')zoom(Math.exp(Math.max(-30,Math.min(30,e.deltaY))*.01));
  else if(kind==='mouse')zoom(Math.exp(Math.max(-300,Math.min(300,e.deltaY*(e.deltaMode===1?33:e.deltaMode===2?400:1)))*.001));
  else rotate(-e.deltaX*.8,-e.deltaY*.8)},{passive:false});
 // two touch points on the canvas: pinch zoom (the one-finger look-around pauses meanwhile)
 const touches=new Map();let dist=0;
 const spread=()=>{const[a,b]=[...touches.values()];return Math.hypot(a.x-b.x,a.y-b.y)};
 cv.addEventListener('pointerdown',e=>{if(e.pointerType!=='touch')return;touches.set(e.pointerId,{x:e.clientX,y:e.clientY});if(touches.size===2)dist=spread()});
 cv.addEventListener('pointermove',e=>{const t=touches.get(e.pointerId);if(!t)return;t.x=e.clientX;t.y=e.clientY;
  if(touches.size===2){const d=spread();if(dist>10&&d>10)zoom(dist/d);dist=d}});
 const lift=e=>{if(!touches.delete(e.pointerId))return;dist=0;if(touches.size===1){const[t]=touches.values();resetDrag(t.x,t.y)}};
 cv.addEventListener('pointerup',lift);cv.addEventListener('pointercancel',lift);
 return{pinching:()=>touches.size>=2}}
