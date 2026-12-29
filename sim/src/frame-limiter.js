// ===== Frame-rate limit and Eco mode (V15.10.22) =====
// The render loops (apartment, obstacle track) draw on every requestAnimationFrame, so a 120 or 144 Hz screen made
// the graphics chip draw the shadowed scene up to 144 times a second, and a laptop with integrated graphics ran hot.
// FrameLimiter lets a loop skip display refreshes so it draws at most `fps` frames a second.
//  - Simulation time is unchanged: a loop measures the time since the frame it last drew, so skipped refreshes are
//    simply part of the next step. The loops clamp one step to 0.05 s (20 fps), so the lowest limit is 30 fps: every
//    step stays well inside the clamp, and no simulated time is dropped.
//  - The limit is met on average: a frame is drawn at the first refresh at or after its due time (2 ms early is
//    allowed for timer jitter), and the next is due one interval later. On a 60 Hz screen a 45 fps limit therefore
//    gives 30 fps (every second refresh); on a 144 Hz screen it gives about 41-48 fps.
export const FPS_LIMITS=[0,60,45,30];   // 0 = no limit (every refresh)
export const ECO={fps:30,maxPixelRatio:.85};   // Eco mode: 30 fps and at most 0.85x display pixels

export class FrameLimiter{
 constructor(fps=0){this.next=0;this.set(fps)}
 // fps: the most frames a second to draw (0 or anything not finite = no limit)
 set(fps){fps=Number(fps);this.fps=Number.isFinite(fps)&&fps>0?fps:0;this.interval=this.fps?1000/this.fps:0;this.next=0;return this.fps}
 // true: draw at this refresh (timestamp `now`, ms); false: skip it
 tick(now){if(!this.interval)return true;if(this.next&&now+2<this.next)return false;
  // next one interval after the last due time; after a long gap (hidden tab, slow frame), one interval from now
  this.next=this.next&&now-this.next<this.interval?this.next+this.interval:now+this.interval;return true}
}

// the limit in force: Eco mode caps it at ECO.fps; otherwise the chosen limit (0 = none)
export const effectiveLimit=(fps,eco)=>{const f=FPS_LIMITS.includes(+fps)?+fps:0;return eco?(f?Math.min(f,ECO.fps):ECO.fps):f};
