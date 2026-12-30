// Run against a production preview. Each visit gets fresh browser storage and
// a cold HTTP cache. Measure presented scene draws as well as animation ticks.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';

const base=process.env.SIM_PREVIEW_ORIGIN||'http://127.0.0.1:4173';
const rooms=process.argv.slice(2);
if(!rooms.length)rooms.push('track','apartment','canteen');
const browser=await chromium.launch({args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const samples=Object.fromEntries(rooms.map(room=>[room,[]]));
try{
  for(let round=0;round<3;round++)for(const room of rooms){
    const page=await browser.newPage({viewport:{width:1000,height:660}});
    await page.addInitScript(()=>{
      for(const key of ['apartment','obstacle track','canteen'])localStorage.setItem('rsw_light_'+key,JSON.stringify({mode:'manual',min:720}));
      new MutationObserver(()=>{
        if(!window.readyAt && document.body?.dataset.room==='ready')window.readyAt=performance.now();
      }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-room']});
      window.screenDraws=0;
      for(const type of [window.WebGLRenderingContext,window.WebGL2RenderingContext]){
        if(!type)continue;
        const clear=type.prototype.clear;
        type.prototype.clear=function(mask){
          if(this.canvas.parentElement?.id==='simScene' && mask & this.COLOR_BUFFER_BIT)window.screenDraws++;
          return clear.call(this,mask);
        };
      }
    });
    await page.goto(base+'/sim/'+(room==='track'?'':'?environment='+room));
    await page.waitForFunction(()=>window.readyAt);
    assert.equal(await page.locator('body').getAttribute('data-graphics'),'software');
    await page.waitForTimeout(1500);
    const sample=await page.evaluate(()=>new Promise(resolve=>{
      let n=0;const start=performance.now(),initial=window.screenDraws;
      function tick(now){
        n++;
        if(now-start<8000)return requestAnimationFrame(tick);
        resolve({ready_ms:Math.round(window.readyAt),fps:+(1000*(window.screenDraws-initial)/(now-start)).toFixed(2),
          ticks_per_s:+(1000*n/(now-start)).toFixed(2),resource_bytes:performance.getEntriesByType('navigation')
            .concat(performance.getEntriesByType('resource')).reduce((s,r)=>s+r.decodedBodySize,0)});
      }
      requestAnimationFrame(tick);
    }));
    assert.ok(sample.fps>0);
    console.log(room,JSON.stringify(sample));samples[room].push(sample);await page.close();
  }
}finally{await browser.close()}
const median=(rows,key)=>rows.map(r=>r[key]).sort((a,b)=>a-b)[1];
const summary=Object.fromEntries(rooms.map(room=>[room,Object.fromEntries(Object.keys(samples[room][0]).map(k=>[k,median(samples[room],k)]))]));
console.log(JSON.stringify(summary,null,2));
if(summary.canteen&&summary.apartment){
  assert.ok(summary.canteen.ready_ms<=1.5*summary.apartment.ready_ms,'Canteen startup budget');
  assert.ok(summary.canteen.fps>=.7*summary.apartment.fps,'Canteen frame rate budget');
}
