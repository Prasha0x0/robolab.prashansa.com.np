import test from 'node:test';
import assert from 'node:assert/strict';
import {FrameLimiter,effectiveLimit,FPS_LIMITS} from '../src/frame-limiter.js';

// drawn frames per second and the longest gap between drawn frames, over 20 s of refreshes at `hz` (with timer jitter)
function run(hz,fps){const L=new FrameLimiter(fps),dt=1000/hz;let n=0,last=null,gap=0;
 for(let i=0;i<hz*20;i++){const t=1000+i*dt+Math.sin(i*1.7)*.6;if(L.tick(t)){n++;if(last!==null)gap=Math.max(gap,t-last);last=t}}
 return{fps:n/20,gap}}

test('no limit draws every refresh',()=>{for(const hz of[60,144])assert.equal(run(hz,0).fps,hz)});
test('a limit is never exceeded, and no frame gap reaches the 50 ms step clamp',()=>{
 for(const hz of[60,75,120,144,165])for(const fps of FPS_LIMITS.filter(Boolean)){const r=run(hz,fps);
  assert.ok(r.fps<=fps+.5,`${hz} Hz, ${fps} fps limit: drew ${r.fps}`);
  assert.ok(r.fps>=Math.min(hz,fps)*.6,`${hz} Hz, ${fps} fps limit: only ${r.fps}`);
  assert.ok(r.gap<50,`${hz} Hz, ${fps} fps limit: gap ${r.gap.toFixed(1)} ms`)}});
test('a 30 fps limit gives 30 fps on 60, 120 and 144 Hz screens',()=>{for(const hz of[60,120,144]){const r=run(hz,30);assert.ok(Math.abs(r.fps-30)<=1.5,`${hz} Hz: ${r.fps}`)}});
test('a 60 fps limit gives 60 fps on a 120 or 144 Hz screen',()=>{for(const hz of[120,144]){const r=run(hz,60);assert.ok(Math.abs(r.fps-60)<=3,`${hz} Hz: ${r.fps}`)}});
test('after a long pause the limiter starts again at once',()=>{const L=new FrameLimiter(30);assert.ok(L.tick(1000));assert.ok(!L.tick(1010));assert.ok(L.tick(9000));assert.ok(!L.tick(9010));assert.ok(L.tick(9034))});
test('Eco mode caps the limit at 30 fps',()=>{assert.equal(effectiveLimit(0,true),30);assert.equal(effectiveLimit(60,true),30);assert.equal(effectiveLimit(60,false),60);assert.equal(effectiveLimit(17,false),0)});
