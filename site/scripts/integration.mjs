import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import sharp from 'sharp';
import {PDFDocument} from 'pdf-lib';
import {withPreview,withBrowser} from './preview.mjs';
import {simulatorPolicy} from '../../sim/headers.mjs';
await withPreview(async origin=>{
  for(const route of ['/','/lab/','/paper/','/about/','/missing-test-page','/sim/','/sim/?environment=canteen','/sim/motion.html']){
    const res=await fetch(origin+route),csp=res.headers.get('content-security-policy');
    assert.equal(res.status,route==='/missing-test-page'?404:200,route);
    assert.ok(csp,route);
    if(route.startsWith('/sim/'))assert.equal(csp,simulatorPolicy,route);
    else {assert.match(csp,/default-src 'none'/);assert.doesNotMatch(csp,/unsafe-inline|unsafe-eval/);}
    await res.body.cancel();
  }
  const smoke=spawn(process.execPath,['checks/smoke.mjs'],{cwd:'../sim',env:{...process.env,SIM_PREVIEW_ORIGIN:origin},stdio:'inherit'});
  const [status]=await once(smoke,'exit');assert.equal(status,0);
});
// Measure the backdrop under the actual prose with the text hidden for one
// capture. Keep the film's gradient, camera, layout and time unchanged.
async function proseContrast(page){
  const prose=page.locator('.film-cue:not([hidden]) .deck');
  const color=await prose.evaluate(el=>getComputedStyle(el).color.match(/[0-9.]+/g).map(Number));
  const box=await prose.boundingBox();
  const linear=Array.from({length:256},(_,i)=>{
    const s=i/255;
    return s<=.04045?s/12.92:((s+.055)/1.055)**2.4;
  });
  const luminance=(r,g,b)=>.2126*linear[r]+.7152*linear[g]+.0722*linear[b];
  await prose.evaluate(el=>el.style.visibility='hidden');
  try{
    const pixels=await sharp(await page.screenshot({clip:box})).removeAlpha().raw().toBuffer();
    let brightest=0;
    for(let i=0;i<pixels.length;i+=3)brightest=Math.max(brightest,luminance(pixels[i],pixels[i+1],pixels[i+2]));
    return (luminance(...color)+.05)/(brightest+.05);
  }finally{await prose.evaluate(el=>el.style.removeProperty('visibility'));}
}
await withBrowser(async (origin,browser)=>{
  const page=await browser.newPage({viewport:{width:320,height:640}});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error' || /program not valid/i.test(m.text()))errors.push(m.text());});
  await page.goto(origin+'/paper/');
  const download=page.locator('a[download][href$=".pdf"]');
  assert.ok(await download.isVisible());
  const paper=await download.getAttribute('href');
  await page.emulateMedia({media:'print'});
  assert.equal(await download.isVisible(),false);
  await page.emulateMedia({media:'screen'});
  const pdf=await PDFDocument.load(await (await page.request.get(origin+paper)).body());
  assert.ok(pdf.getPageCount()>=2 && pdf.getPageCount()<=4);
  await page.goto(origin+'/lab/');
  await page.locator('[data-y]').fill('.52');assert.match(await page.locator('[data-count]').innerText(),/No hits/);
  await page.locator('[data-run]').selectOption({index:1});
  assert.match(await page.locator('[data-depth]').innerText(),/167 returns/);
  const zip=await page.request.get(origin+'/data/sample.zip');
  assert.equal((await zip.body()).subarray(0,2).toString(),'PK');
  for(const width of [320,390,960,1440]){
    await page.setViewportSize({width,height:width>650?900:667});
    await page.goto(origin+'/?film=0');await page.waitForFunction(()=>window.__film);
    for(const seconds of [0,3.2,10.5,16.6,18.8,20.2,22.1,23.95,25.9,26]){
      await page.evaluate(s=>window.__film.seek(s),seconds);
      if(seconds===10.5){
        const crate=page.locator('[data-crate]');
        const before=await page.locator('.measure b').textContent();
        await crate.fill('.32');
        assert.notEqual(await page.locator('.measure b').textContent(),before);
        await page.evaluate(s=>window.__film.seek(s),seconds);
        assert.equal(await page.locator('.measure b').textContent(),before);
      }
      const ok=await page.evaluate(s=>{
        const r=q=>document.querySelector(q).getBoundingClientRect();
        const overlap=(a,b)=>a.right>b.left&&b.right>a.left&&a.bottom>b.top&&b.bottom>a.top;
        return document.querySelector('#film').dataset.tier==='scene'
          &&r('.film-screen').height===innerHeight &&r('.film-screen').width===innerWidth
          && !overlap(r('.film-copy'),r('.transport'))
          && (s!==10.5 || !overlap(r('.measure'),r('.film-copy')))
          && (s!==20.2 || (r('.ledger').height===0 && r('.depth-key').height===0))
          && (s!==22.1 || innerWidth>650 || [...document.querySelectorAll('.ledger tbody tr')].filter(tr=>tr.getBoundingClientRect().height>0).length===1)
          && r('.mast .drive').bottom<=innerHeight;
      },seconds);
      assert.ok(ok,width+' px at '+seconds+' s');
      if(seconds===16.6){
        const ratio=await proseContrast(page);
        console.log(width+' px prose contrast at 16.6 s: '+ratio.toFixed(2));
        assert.ok(ratio>=4.5);
      }
    }
  }
  for(const width of [360,520,600,650,651,700,768,820,1024,1280,1600,1920]){
    await page.setViewportSize({width,height:width>650?820:640});
    await page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(r));await window.__film.seek(10.5);});
    assert.ok(await page.evaluate(()=>{
      const m=document.querySelector('.measure').getBoundingClientRect();
      const p=document.querySelector('.film-copy').getBoundingClientRect();
      return m.width>0 && m.right<=innerWidth && m.left>=0 &&
        (m.bottom<=p.top || m.left>=p.right || m.right<=p.left || m.top>=p.bottom);
    }),'Front label overlaps at '+width+' px');
  }
  for(const [width,height] of [[320,568],[568,320],[640,360],[844,390]]){
    await page.setViewportSize({width,height});
    await page.evaluate(async()=>{await new Promise(r=>requestAnimationFrame(r));await window.__film.seek(16.6);});
    assert.ok(await page.evaluate(()=>{
      const copy=document.querySelector('.film-copy').getBoundingClientRect();
      return copy.bottom<=document.querySelector('.transport').getBoundingClientRect().top &&
        copy.top>=document.querySelector('.mast').getBoundingClientRect().bottom;
    }),width+' × '+height+' film copy clearance');
  }
  for(const variant of ['0','stills']){
    await page.goto(origin+'/?film='+variant);
    await page.waitForFunction(()=>window.__film);
    await page.evaluate(()=>window.__film.seek(20.7));
    for(const selector of ['.capture','.ledger']) {
      assert.ok(await page.locator(selector).evaluate(el=>!el.hidden && Number(getComputedStyle(el).opacity)>0));
    }
    for(const [width,height] of [[320,568],[375,667],[390,844],[650,700],[768,1024],[568,320],[844,390],[1440,900]]){
      await page.setViewportSize({width,height});
      for(const [time,count] of [[22.1,1],[23.25,2],[23.5,3],[23.25,2]]){
        await page.evaluate(t=>window.__film.seek(t),time);
        const problem=await page.evaluate(({count,time})=>{
          const rect=q=>document.querySelector(q).getBoundingClientRect();
          const inside=r=>r.width>0 && r.left>=-.5 && r.top>=0 && r.right<=innerWidth+.5 && r.bottom<=innerHeight+.5;
          const art=rect('.film-art'),copy=rect('.film-copy'),bar=rect('.transport');
          if(art.width!==innerWidth || art.height!==innerHeight)return 'film area';
          if(!inside(copy) || copy.bottom>bar.top || copy.top<rect('.mast').bottom)return 'caption';
          if(!inside(rect('.transport output')) || !inside(rect('.transcript summary')))return 'controls';
          if(document.querySelector('.transport output').textContent!==(time<23?'From the recording':'The log'))return 'chapter';
          const rows=[...document.querySelectorAll('.ledger tbody tr')].filter(row=>row.getClientRects().length);
          if(rows.length!==count)return 'visible row count';
          const ledger=rect('.ledger');
          if(!inside(ledger) || ledger.top<rect('.mast').bottom ||
             (ledger.left<copy.right && ledger.bottom>copy.top && ledger.top<copy.bottom))return 'ledger';
          for(const row of rows)for(const cell of row.cells)if(!inside(cell.getBoundingClientRect()))return 'ledger cell';
          return '';
        },{count,time});
        assert.equal(problem,'',variant+' '+width+' × '+height+' at '+time+' s: '+problem);
      }
    }
    const summary=page.locator('.transport .transcript summary');
    await summary.focus();await page.keyboard.press('Enter');
    assert.equal(await page.locator('.transcript').evaluate(el=>el.open),true);
    await page.keyboard.press('Tab');
    assert.equal(await page.locator('.reading').evaluate(el=>el===document.activeElement),true);
    await page.keyboard.press('Escape');
    assert.equal(await summary.evaluate(el=>el===document.activeElement && !el.parentElement.open),true);
  }
  await page.goto(origin+'/?film=0');await page.waitForFunction(()=>window.__film);
  await page.setViewportSize({width:1152,height:720});
  await page.evaluate(()=>window.__film.seek(12.85));
  const initial=await page.locator('.measure b').textContent();
  const {grab}=await page.evaluate(()=>window.__film.inspectCrate());
  await page.mouse.move(grab.x,grab.y);
  await page.mouse.down();
  await page.mouse.move(grab.x+50,grab.y-14,{steps:6});
  await page.mouse.up();
  assert.notEqual(await page.locator('[data-crate]').inputValue(),'0');
  assert.notEqual(await page.locator('.measure b').textContent(),initial);
  assert.doesNotMatch(await page.locator('#film').textContent(),/selected depth samples|depth selection|zero depth/i);
  assert.deepEqual(errors,[]);
  await page.close();
},['--use-angle=swiftshader','--enable-unsafe-swiftshader']);
console.log('Combined CSP, drive, capture, download, lab and film checks passed.');
