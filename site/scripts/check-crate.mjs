import assert from 'node:assert/strict';
import sharp from 'sharp';
import {parseArgs} from 'node:util';
import {chromium} from 'playwright';
import {withBrowser} from './preview.mjs';

const {values}=parseArgs({options:{url:{type:'string'}}});
const sizes=[[320,568],[768,1024],[390,844],[1280,800],[1440,900]];
const args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
const readings=['0.903 m','0.671 m','0.456 m','0.392 m'];
const overlap=(a,b)=>a.left<b.right && a.right>b.left && a.top<b.bottom && a.bottom>b.top;

async function check(origin,browser){
  for(const [width,height] of sizes){
    const mobile=width<height;
    const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,deviceScaleFactor:1});
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{
      if(message.type()==='error' || /program not valid/i.test(message.text()))errors.push(message.text());
    });
    const url=new URL(origin);
    url.searchParams.set('film','9');
    await page.goto(url.href);
    await page.waitForFunction(()=>window.__film && document.querySelector('#film').dataset.tier==='scene');
    await page.evaluate(()=>document.fonts.ready);
    const slider=page.locator('[data-crate]');
    let frames=0,coverage=[];
    for(const t of [9,10,11,12,13]){
      await page.evaluate(t=>window.__film.seek(t),t);
      assert.ok(await slider.isVisible(),'The paused chapter must offer crate controls');
      for(const offset of [0,-.2,.65]){
        const {crate,rover,hits,overlays,reading}=await page.evaluate(offset=>{
          if(offset){
            const slider=document.querySelector('[data-crate]');
            slider.value=offset;
            slider.dispatchEvent(new Event('input'));
          }
          const overlays=[...document.querySelectorAll('.mast.over-film,.film-copy,.transport,.crate-control,.measure')]
            .filter(el=>el.getClientRects().length).map(el=>({name:el.className,...el.getBoundingClientRect().toJSON()}));
          return {...window.__film.inspectCrate(),overlays,reading:document.querySelector('.measure b').textContent};
        },offset);
        const context=`${width}×${height} at ${t} s and offset ${offset}`;
        const copy=overlays.find(el=>el.name==='film-copy');
        for(const [name,box] of [['crate',crate],['rover',rover]]){
          assert.ok(box.left>4 && box.right<width-4 && box.top>4 && box.bottom<height-4,`${context}: ${name} outside viewport`);
          assert.ok(mobile ? box.bottom<copy.top : box.left>copy.right,`${context}: ${name} outside picture area`);
          for(const overlay of overlays)
            assert.ok(!overlap(box,overlay),`${context}: ${name} overlaps ${overlay.name}`);
        }
        if(mobile){
          assert.ok(crate.right-crate.left>=44 && crate.bottom-crate.top>=44,`${context}: crate touch target`);
        }else if(offset===0){
          const pictureShare=(Math.max(crate.right,rover.right)-Math.min(crate.left,rover.left))/(width-copy.right);
          coverage.push(Math.round(100*pictureShare));
          assert.ok(pictureShare>.60,`${context}: subjects cover ${Math.round(100*pictureShare)}% of picture width`);
        }
        if(t===9){
          assert.equal(hits.length,0,'The ray fade begins at the chapter cut');
          continue;
        }
        if(offset===0)assert.equal(reading,readings[t-10],context);
        assert.equal(hits.length,offset===.65 ? [5,7,7,9][t-10] : 9,`${context}: crate hit count`);
        const left=Math.floor(crate.left),top=Math.floor(crate.top);
        const clip={x:left,y:top,width:Math.ceil(crate.right)-left,height:Math.ceil(crate.bottom)-top};
        const {data,info}=await sharp(await page.screenshot({clip,timeout:30000})).removeAlpha().raw().toBuffer({resolveWithObject:true});
        for(const {x,y,blocked} of hits){
          assert.ok(!blocked,`${context}: a crate hit is occluded in the scene`);
          const px=Math.round(x)-left,py=Math.round(y)-top;
          let lit=false;
          for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
            const i=((py+dy)*info.width+px+dx)*info.channels;
            if(data[i]>160 && data[i+1]>145 && data[i]-data[i+2]>40)lit=true;
          }
          assert.ok(lit,`${context}: no rendered light at (${x.toFixed(1)}, ${y.toFixed(1)})`);
        }
        frames++;
      }
    }
    await page.evaluate(()=>window.__film.seek(11));
    const {grab}=await page.evaluate(()=>window.__film.inspectCrate());
    const initialScroll=await page.evaluate(()=>scrollY);
    if(mobile)assert.ok((await slider.boundingBox()).height>=44,'Slider touch target');
    const input=async()=>Number(await slider.inputValue());
    const dx=mobile?34:65,dy=mobile?-13:-30;
    if(mobile){
      const cdp=await page.context().newCDPSession(page);
      const touch=(type,touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints});
      await touch('touchStart',[grab]);
      await touch('touchMove',[{x:grab.x+dx,y:grab.y+dy}]);
      await touch('touchEnd',[]);
    }else{
      await page.mouse.move(grab.x,grab.y);
      await page.mouse.down();
      await page.mouse.move(grab.x+dx,grab.y+dy,{steps:3});
      await page.mouse.up();
    }
    assert.ok(await input()>.05,`Real ${mobile?'touch':'mouse'} drag did not move the crate`);
    assert.equal(await page.evaluate(()=>scrollY),initialScroll,'Dragging must not scroll the page');
    const reading=()=>page.locator('.measure b').textContent();
    assert.ok(parseFloat(await reading())>.671,'The drag must update the displayed distance');
    await slider.press('Home');
    assert.equal(await input(),-.2);
    assert.equal(await reading(),'0.471 m');
    await slider.press('End');
    assert.equal(await input(),.65);
    assert.equal(await reading(),'1.321 m');
    await page.locator('[data-play]').click();
    await page.waitForFunction(()=>Number(document.querySelector('#film-time').value)>11.05);
    assert.ok(parseFloat(await reading())>1.2,'Resuming must keep the moved crate in place');
    await page.evaluate(()=>window.__film.seek(14));
    assert.ok(await slider.isHidden(),'The crate control must close at the end of its shot');
    assert.deepEqual(errors,[]);
    console.log(`${width}×${height}: 15 projected frames, ${frames} rendered hit checks and ${mobile?'touch':'mouse'} plus keyboard slider`);
    if(coverage.length)console.log(`Desktop subject span: ${Math.min(...coverage)}–${Math.max(...coverage)}% of the free picture width`);
    await page.close();
  }
}
if(values.url){
  const browser=await chromium.launch({executablePath:chromium.executablePath(),args});
  try { await check(values.url,browser); }
  finally { await browser.close(); }
}else{
  await withBrowser(check,args);
}
