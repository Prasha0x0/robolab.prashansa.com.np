// Per-stage timing of the RGB image capture, kept as a small ring buffer so it costs
// nothing noticeable. The summary is written into depth/sync-report.json of every export,
// so you can see on YOUR machine which stage of a recorded image is slow.
const KEEP=300,stages=new Map();
const clock=()=>globalThis.performance?.now?.()??Date.now();
export const captureTiming={
 now:clock,
 mark(stage,ms){if(!Number.isFinite(ms))return;let a=stages.get(stage);if(!a)stages.set(stage,a=[]);a.push(ms);if(a.length>KEEP)a.shift();},
 reset(){stages.clear();},
 summary(){const out={};for(const [stage,a] of stages){const s=[...a].sort((x,y)=>x-y);out[stage]={count:a.length,mean_ms:+(a.reduce((x,y)=>x+y,0)/a.length).toFixed(2),median_ms:+s[s.length>>1].toFixed(2),p95_ms:+s[Math.min(s.length-1,Math.floor(s.length*.95))].toFixed(2),max_ms:+s.at(-1).toFixed(2)};}return out;}
};
