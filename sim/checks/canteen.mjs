import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

// Exercise the actual written-place resolver and the same experiment import
// that a teacher can use to stage a predictable encounter in class.
export async function checkCanteen(page){
  const names=await page.evaluate(()=>{
    const el=id=>document.getElementById(id);
    el('bTask').click();
    const names=[...el('tpList').options].map(o=>o.value);
    for(const k of ['src','dst'])document.querySelector('[data-k="'+k+'"] [data-v="text"]').click();
    for(const name of names){
      el('tp_src').value=name==='entrance area'?'cashier':'entrance area';
      el('tp_dst').value=name;
      el('tpGo').click();
      if(!el('tpErr').hidden)throw Error(name+' / '+el('tpErr').textContent);
      if(!el('taskPop').hidden)throw Error('Task dialog stayed open for '+name);
      el('bTask').click();
    }
    el('tpX').click();el('tkEnd').click();return names;
  });
  console.log(names.length+' written destinations passed');
  for(const place of ['entrance area','cashier','serving line','kitchen','vending area','dining hall'])assert.ok(names.includes(place));
  const download=page.waitForEvent('download');
  await page.locator('#labScenarioSave').evaluate(el=>el.click());
  const file=JSON.parse(await readFile(await (await download).path(),'utf8'));
  file.route={points:[[-7,.03,-.45],[-5,.03,-.45]],loop:false};
  file.pose={x:-7,y:.45,yaw:0};
  file.people.forEach(w=>w.mode='stand');
  file.people[0].position=[-6.45,0,-.45];file.people[0].yaw=0;
  await page.locator('#labScenarioFile').setInputFiles({name:'lunch.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(file))});
  await page.waitForFunction(()=>document.querySelector('#labStatus').textContent.includes('Experiment restored'));
  await page.waitForFunction(()=>document.querySelector('#tof').textContent.includes('Avoidance brake'));
  await page.waitForFunction(()=>/Bot stopped: walking person/.test(document.querySelector('#nList').textContent));
  // The brake command precedes the measured stop. The drive can roll a
  // few centimetres while the wheels decelerate under load.
  await page.waitForFunction(()=>document.getElementById('gVt').textContent==='0.00' && document.getElementById('mode').textContent.includes('OBSTACLE_STOP'));
  const stopped=await page.locator('#sPos').textContent();
  await page.waitForTimeout(1200);
  assert.equal(await page.locator('#sPos').textContent(),stopped);
  console.log(names.length+' reachable task names, front ToF stop and spoken-text cue verified');
}
