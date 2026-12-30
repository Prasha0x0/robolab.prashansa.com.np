import assert from 'node:assert/strict';
import AxeBuilder from '@axe-core/playwright';
import {withBrowser} from './preview.mjs';

await withBrowser(async (origin, browser) => {
  for (const route of ['/sim/', '/sim/?environment=apartment', '/sim/?environment=canteen', ...['motion','research','showroom','test-lab','verification'].map(name => '/sim/'+name+'.html')]) {
    for (const width of [1440,375]) {
      const ctx = await browser.newContext({viewport:{width,height:width===375?667:810}});
      try {
        const page = await ctx.newPage();
        await page.goto(origin+route);
        if (route.endsWith('/') || route.includes('environment=')) {
          await page.waitForSelector('#startup',{state:'detached',timeout:120000});
        }
        async function scan(state) {
          const {violations} = await new AxeBuilder({page}).analyze();
          const failures = violations.map(v => ({rule:v.id, elements:v.nodes.map(n=>n.target)}));
          console.log(route,width,state,JSON.stringify(failures));
          assert.deepEqual(failures,[]);
        }
        await scan('initial');
        if ((route === '/sim/' || route.includes('canteen')) && width === 1440) {
          await page.locator('#panels').click();
          for (const tab of await page.locator('.tabs button:visible').all()) {
            await tab.click();
            await scan(await tab.textContent());
          }
        }
        if (route === '/sim/' || route.includes('canteen')) {
          await page.locator('#bDepth').evaluate(button => button.click());
          const fit = await page.locator('#depthDotDepths').evaluate(checkbox => {
            const panel = checkbox.closest('.depth-panel');
            checkbox.scrollIntoView({block:'center'});
            const r = checkbox.parentElement.getBoundingClientRect();
            const p = panel.getBoundingClientRect();
            return panel.scrollWidth <= panel.clientWidth && r.left >= p.left && r.right <= p.right &&
              r.top >= p.top && r.bottom <= p.bottom && r.width > p.width * .65;
          });
          assert.ok(fit,'Depth explanation fits the panel');
          await scan('depth panel');
        }
      } finally {await ctx.close();}
    }
  }
},['--use-angle=swiftshader','--enable-unsafe-swiftshader']);

await withBrowser(async (origin, browser) => {
  const context = await browser.newContext({viewport:{width:390,height:844}});
  const page = await context.newPage();
  for (const route of ['/sim/', '/sim/?environment=apartment', '/sim/?environment=canteen']) {
    const response = await page.goto(origin+route);
    assert.equal(response.status(),200);
    await page.getByRole('heading',{name:'This browser can’t open the 3D room'}).waitFor();
    assert.equal(await page.getByRole('button',{name:'Drive',exact:true}).count(),0);
    assert.equal(await page.locator('#simScene canvas').count(),0);
    const {violations}=await new AxeBuilder({page}).analyze();
    assert.deepEqual(violations.map(v=>({rule:v.id,elements:v.nodes.map(n=>n.target)})),[]);
    console.log(route,'WebGL disabled: fallback visible, zero axe violations');
  }
  await page.getByRole('link',{name:'Try the interactive range lab'}).click();
  await page.getByRole('heading',{name:'Find the first hit.'}).waitFor();
  await page.goBack();
  await page.getByRole('link',{name:'Explore the recorded drives'}).click();
  const replay=page.locator('#replay-position');
  const sample=await page.locator('[data-sample]').textContent();
  await replay.press('ArrowRight');
  assert.equal(await replay.inputValue(),'1');
  await page.waitForFunction(before=>document.querySelector('[data-sample]').textContent!==before,sample);
  await page.goto(origin+'/?film=stills');
  await page.getByText('Read the film',{exact:true}).click();
  const transcript=page.getByRole('region',{name:'Film transcript'});
  assert.equal(await transcript.getByRole('table').getByRole('row').count(),4);
  assert.match(await transcript.innerText(),/snapshot at 12\.85 seconds/);
  const {violations}=await new AxeBuilder({page}).include('.transcript').analyze();
  assert.deepEqual(violations.map(v=>({rule:v.id,elements:v.nodes.map(n=>n.target)})),[]);
  console.log('No-WebGL lab, keyboard replay and opening transcript passed');
},['--disable-webgl']);
