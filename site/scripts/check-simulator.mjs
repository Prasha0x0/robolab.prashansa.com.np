import assert from 'node:assert/strict';
import AxeBuilder from '@axe-core/playwright';
import {withBrowser} from './preview.mjs';

await withBrowser(async (origin, browser) => {
  for (const route of ['/sim/', '/sim/?environment=apartment', ...['motion','research','showroom','test-lab','verification'].map(name => '/sim/'+name+'.html')]) {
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
        if (route === '/sim/' && width === 1440) {
          for (const tab of await page.locator('.tabs button:visible').all()) {
            await tab.click();
            await scan(await tab.textContent());
          }
        }
        if (route === '/sim/') {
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
