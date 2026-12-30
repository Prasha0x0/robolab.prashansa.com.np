import {checkRoomViews} from './room-views.mjs';
import {checkCanteen} from './canteen.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {chromium} from 'playwright';
import JSZip from 'jszip';

const root = (process.env.SIM_PREVIEW_ORIGIN || 'http://127.0.0.1:4189')+'/sim/';
const server = process.env.SIM_PREVIEW_ORIGIN ? null : spawn(process.execPath, ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', '4189', '--strictPort'], {stdio: 'inherit'});
async function checkDepthToolbar(page, room) {
  const original = page.viewportSize();
  for (const [width, height, wideFont] of [[320,568],[320,568,true],[375,667],[390,844]]) {
    await page.setViewportSize({width,height});
    // Exercise the wrap when fallback font metrics make the controls wider.
    const fontStyle = wideFont ? await page.addStyleTag({content:
      '.depth-camera button, .depth-camera output { font-family: "DejaVu Sans Mono", monospace !important; font-size: 14px !important; }',
    }) : null;
    const viewport = width+' px'+(wideFont ? ' with wider toolbar text' : '');
    await page.locator('#bDepth').click();
    const controls = ['depthGridMirror','depthZoomOut','depthZoomIn','depthZoomFit','depthFreeToggle'];
    const problems = await page.locator('.depth-camera').evaluate((camera, ids) => {
      const frame = camera.getBoundingClientRect();
      const header = camera.querySelector('header');
      const issues = [];
      if (document.documentElement.scrollWidth > innerWidth || document.body.scrollWidth > innerWidth ||
          header.scrollWidth > header.clientWidth || camera.scrollWidth > camera.clientWidth) {
        issues.push('horizontal overflow');
      }
      for (const id of ids) {
        const control = document.getElementById(id);
        const box = control.getBoundingClientRect();
        if (!box.width || !box.height || box.left < Math.max(0,frame.left) || box.right > Math.min(innerWidth,frame.right) ||
            box.top < Math.max(0,frame.top) || box.bottom > Math.min(innerHeight,frame.bottom)) {
          issues.push(id + ' is clipped');
        }
        for (const x of [box.left+2, box.right-2]) {
          for (const y of [box.top+2, box.bottom-2]) {
          const hit = document.elementFromPoint(x,y);
          if (!control.contains(hit)) issues.push(id+' is covered by '+(hit?.id || hit?.tagName || 'nothing'));
          }
        }
      }
      return issues;
    }, controls);
    assert.deepEqual(problems, [], room+' at '+viewport);
    const grid = page.locator('#depthGridMirror');
    await grid.focus();
    assert.equal(await page.evaluate(() => document.activeElement.id), controls[0]);
    const checked = await grid.isChecked();
    await page.keyboard.press('Space');
    assert.equal(await grid.isChecked(), !checked);
    for (const id of controls.slice(1)) {
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement.id), id);
      await page.keyboard.press('Space');
      if (id === 'depthZoomIn') assert.notEqual(await page.locator('#depthZoomLevel').textContent(), '100%');
      if (id === 'depthZoomFit') assert.equal(await page.locator('#depthZoomLevel').textContent(), '100%');
      if (id === 'depthFreeToggle') assert.ok(await page.locator('.depth-camera.free-cam').isVisible());
    }
    await page.locator('#bDepth').click();
    await fontStyle?.evaluate(style => style.remove());
    console.log(room, viewport+' depth toolbar in bounds and keyboard operable');
  }
  await page.setViewportSize(original);
}

let browser;
try {
  for (let i = 0; i < 100; i++) {
    if (server && server.exitCode !== null) throw Error('Preview server stopped');
    if (await fetch(root).then(r => r.ok, () => false)) break;
    await delay(100);
  }
  browser = await chromium.launch({args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  for (const room of ['track','apartment','canteen']) {
    const mobile = room !== 'track';
    const page = await browser.newPage({viewport: mobile ? {width:room==='canteen'?390:375,height:room==='canteen'?844:667} : {width:1000,height:660}, hasTouch: mobile});
    page.setDefaultTimeout(120000);
    const errors = [];
    const cdp = mobile ? await page.context().newCDPSession(page) : null;
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => {if (message.type() === 'error') errors.push(message.text());});
    page.on('response', response => {if (response.status() >= 400) errors.push(response.status()+' '+new URL(response.url()).pathname);});
    await page.goto(root + (room === 'track' ? '' : '?environment='+room));
    await page.waitForFunction(() => !document.getElementById('startup') && document.getElementById('bDrive').classList.contains('on'));
    assert.equal(await page.locator('body').getAttribute('data-graphics'), 'software');
    const metrics = await page.evaluate(() => ({
      ready_ms: Math.round(performance.now()),
      resource_bytes: performance.getEntriesByType('resource').concat(performance.getEntriesByType('navigation')).reduce((sum,r)=>sum+r.decodedBodySize,0),
      canteen_assets: performance.getEntriesByType('resource').filter(r=>/canteen[-.]/.test(r.name)).length,
      human_downloads: performance.getEntriesByType('resource').filter(r=>r.name.includes('/humans/')&&r.name.endsWith('.glb')).length,
    }));
    console.log(room, metrics);
    assert.equal(await page.locator('input[type=password]').count(),0);
    assert.equal(metrics.human_downloads,0);
    assert.equal(metrics.canteen_assets>0,room==='canteen');
    assert.ok(metrics.resource_bytes < 12000000);
    assert.equal(await page.locator('#envSel').inputValue(), room);
    await page.waitForFunction(() => document.getElementById('sPos').textContent.includes(','));
    await checkRoomViews(page,room);
    const start = await page.locator('#sPos').textContent();
    const driveStarted=performance.now();
    if (mobile) {
      assert.ok(await page.locator('#touchDrive').isVisible());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const button = await page.locator('[data-key="ArrowUp"]').boundingBox();
      await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[{x:button.x+10,y:button.y+10}]});
    } else await page.keyboard.down('ArrowUp');
    try { await page.waitForFunction(pos => document.getElementById('sPos').textContent !== pos, start); }
    finally { if (mobile) await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]}); else await page.keyboard.up('ArrowUp'); }
    console.log('Drive response',Math.round(performance.now()-driveStarted),'ms');
    {
      await page.locator('#panels').click();
      await page.locator('[data-t="set"]').click();
      assert.equal(await page.locator('#sRes').inputValue(),'320x240');
      assert.equal(await page.locator('#sFmt').inputValue(),'jpg');
      assert.equal(await page.locator('#sEvery').inputValue(),'0.5');
      assert.equal(await page.locator('#operator').inputValue(),'visitor');
      await page.locator('#operator').fill('field-study');
      await page.locator('#operator').press('Tab');
      await page.locator('#panels').click();
      console.log('Record after drive');
      await page.locator('#bRec').click();
      const started = performance.now();
      try {
        await page.waitForFunction(() => {
          const match = document.querySelector('#recChip').textContent.match(/REC ([\d.]+) s sim/);
          return match && Number(match[1]) >= 10.5;
        }, null, {timeout: 120000, polling: 250});
      } catch (error) {
        const progress = await page.locator('#recChip').textContent({timeout: 5000});
        const counts = await page.locator('#rst').textContent({timeout: 5000});
        throw Error('Recording did not reach 10.5 simulation seconds. Last status: '+progress+'; '+counts,{cause:error});
      }
      console.log('Recording wall time',((performance.now()-started)/1000).toFixed(1),'s');
      console.log('Export recording');
      const download = page.waitForEvent('download');
      await page.locator('#bExp').click();
      const zip = await JSZip.loadAsync(await readFile(await (await download).path()),{checkCRC32:true});
      for (const path of ['data.csv','metadata.json','quality.json','manifest.json']) assert.ok(zip.file(path),path);
      const metadata=JSON.parse(await zip.file('metadata.json').async('string'));
      assert.equal(metadata.operator,'field-study');
      assert.match(metadata.environment.name,new RegExp(room,'i'));
      const jsonLines=async name=>(await zip.file(name).async('string')).trim().split(/\r?\n/).map(line=>JSON.parse(line));
      const captions=await jsonLines('annotations.jsonl');
      assert.ok(captions.length && captions.every(c=>c.environment===(room==='track'?'obstacle track':room)));
      const stationary=captions.find(c=>Math.abs(c.action?.linear_mps)<.03 && Math.abs(c.action?.angular_dps)<3);
      assert.ok(stationary,'Expected a stationary camera observation after releasing the drive control');
      assert.equal(stationary.action.text,'standing still');
      assert.ok((await zip.file('captions.csv').async('string')).includes('"standing still"'));
      console.log(room,'sample caption:',stationary.caption);
      const events=await jsonLines('events.jsonl');
      assert.ok(events.some(e=>e.type==='start'));
      if(room==='canteen'){
        assert.ok(events.every(e=>e.environment===room && e.zone));
        for(const file of ['captions.csv','events.csv']){
          const [header,...lines]=(await zip.file(file).async('string')).trim().split(/\r?\n/);
          assert.ok(header.endsWith(',environment') && lines.length && lines.every(line=>line.endsWith(',"canteen"')));
        }
      }
      const [header,...samples]=(await zip.file('data.csv').async('string')).trim().split(/\r?\n/);
      const timeIndex=header.split(',').indexOf('sim_time_s');
      const time=row=>Number(row.split(',')[timeIndex]);
      const span=time(samples.at(-1))-time(samples[0]);
      assert.ok(span>=10,'CSV should span ten simulation seconds');
      console.log('Exported',samples.length,'rows spanning',span.toFixed(3),'simulation seconds');
      assert.ok(zip.file(/^images\/.+\.(png|jpg)$/i).length);
    }
    await checkDepthToolbar(page, room);
    if(room==='canteen')await checkCanteen(page);
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally {
  await browser?.close();
  server?.kill();
}
