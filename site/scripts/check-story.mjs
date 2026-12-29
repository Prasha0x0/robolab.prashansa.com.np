import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { withBrowser } from './preview.mjs';

const csv = await readFile(new URL('../../data/sample/data.csv', import.meta.url), 'utf8');
const manifest = await readFile(new URL('../../data/captures.json', import.meta.url), 'utf8')
  .then(JSON.parse)
  .catch((error) => {
    if (error.code === 'ENOENT') return { loops: [], stills: [] };
    throw error;
  });
const [keys, ...records] = csv
  .trim()
  .split(/\r?\n/)
  .map((line) => line.split(','));
await withBrowser(async (origin, browser) => {
  const page = await browser.newPage({ viewport: { width: 320, height: 667 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() =>
    document.addEventListener('securitypolicyviolation', (event) =>
      console.error(event.violatedDirective),
    ),
  );
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  for (const route of ['/lab/', '/?film=stills']) {
    await page.goto(origin + route);
    const slider = page.locator('[data-playhead]');
    for (const index of records.keys()) {
      await slider.fill(String(index));
      const row = Object.fromEntries(keys.map((key, i) => [key, records[index][i]]));
      assert.equal(await page.locator('[data-sample]').innerText(), row.sample);
      assert.equal(
        await page.locator('[data-camera]').getAttribute('src'),
        '/data/sample/' + row.image,
      );
      await page.locator('[data-camera]').evaluate((img) => img.decode());
      for (const direction of ['front', 'left', 'right', 'back']) {
        assert.equal(
          await page.locator('[data-distance=' + direction + ']').innerText(),
          row['tof_' + direction + '_m']
            ? row['tof_' + direction + '_m'] + ' m'
            : row['tof_' + direction + '_status'].replaceAll('_', ' '),
        );
      }
      assert.ok(
        (await page.locator('[data-coordinates]').innerText()).includes('x ' + row.x_m + ' m'),
      );
      assert.ok(
        (await page.locator('[data-rover]').getAttribute('transform')).endsWith(
          'rotate(' + -Number(row.yaw_deg) + ')',
        ),
      );
      assert.equal(
        await page.locator('[data-path][visibility=visible]').getAttribute('data-path'),
        row.run_id,
      );
      const values = await page
        .locator('[data-field]')
        .evaluateAll((nodes) =>
          Object.fromEntries(nodes.map((el) => [el.dataset.field, el.textContent])),
        );
      assert.deepEqual(
        Object.values(values),
        records[index].map((value) => value || 'Not recorded'),
      );
    }
    await slider.fill('0');
    await page.getByRole('button', { name: 'Play replay' }).click();
    await page.waitForFunction(() => document.querySelector('[data-playhead]').valueAsNumber > 0);
    if (await page.getByRole('button', { name: 'Pause replay' }).count())
      await page.getByRole('button', { name: 'Pause replay' }).click();
    const room = page.locator('[data-run]');
    if (await room.count()) {
      await room.selectOption({ index: 1 });
      assert.equal(await page.locator('[data-clock]').innerText(), '+0.000 s');
      assert.ok((await slider.inputValue()) !== '0');
      assert.ok(await page.locator('[data-depth]').innerText());
    }
    const strip = page.locator('.field-strip');
    await strip.focus();
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => document.querySelector('.field-strip').scrollLeft > 0);
    const filenames = await strip.locator('dd').evaluateAll(cells =>
      cells.filter(cell => /\.(jpg|png|json|csv)$/i.test(cell.textContent))
        .map(cell => {
          const range = document.createRange();
          range.selectNodeContents(cell);
          const box = cell.getBoundingClientRect();
          return [...range.getClientRects()].every(r =>
            r.left >= box.left - .5 && r.right <= box.right + .5 &&
            r.top >= box.top - .5 && r.bottom <= box.bottom + .5);
        }));
    assert.ok(filenames.length && filenames.every(Boolean), 'All recording filenames wrap inside their cells');
    await page.keyboard.press('End');
    assert.ok(await strip.evaluate(el => {
      const last = el.querySelector('.field-group:last-child dl > div:last-child');
      const r = last.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && last.scrollWidth <= last.clientWidth;
    }), 'Entire last field fits at the end of the strip');
    await page.keyboard.press('Home');
    assert.equal(await strip.evaluate(el => el.scrollLeft), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator('.mobile-menu summary').click();
    await page.locator('#theme-toggle').click();
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.mobile-menu').evaluate((menu) => menu.open), false);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  for (const selector of ['.sim-gallery', '.field-strip', '.range-figure']) {
    const bounds = await page.locator(selector).boundingBox();
    assert.equal(bounds.x, 0, selector);
    assert.equal(bounds.width, 1440, selector);
  }
  for (const width of [320, 375, 900, 1440]) {
    await page.setViewportSize({width, height: 810});
    const layout = await page.evaluate(() => {
      const rail = document.querySelector('.story-book .plate');
      const copy = rail.querySelectorAll('h2, figcaption, .study-scale');
      const captures = document.querySelectorAll('.capture-screen');
      return {
        margins: [...copy].every(el => {
          const r = el.getBoundingClientRect();
          return r.left >= 20 && r.right <= innerWidth - 20;
        }),
        frames: [...captures].every(el => {
          const r = el.getBoundingClientRect(), image = el.firstElementChild.getBoundingClientRect();
          return Math.abs(r.height - r.width * 9 / 16) < 1 &&
            Math.abs(r.top - image.top) < 1 && Math.abs(r.bottom - image.bottom) < 1;
        }),
      };
    });
    assert.ok(layout.margins, 'Rail captions and legend at '+width);
    assert.ok(layout.frames, 'Gallery frame edges at '+width);
  }
  await page.setViewportSize({ width: 320, height: 667 });
  await page.goto(origin + '/lab/');
  const box = page.locator('[data-box]');
  await box.scrollIntoViewIfNeeded();
  const rect = await box.boundingBox();
  const before = await page.locator('[data-range]').textContent();
  const x = rect.x + rect.width / 2,
    y = rect.y + rect.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 30, y, { steps: 8 });
  await page.mouse.up();
  assert.notEqual(await page.locator('[data-range]').textContent(), before);
  await page.locator('[data-x]').fill('1.25');
  await page.locator('[data-y]').fill('.52');
  assert.match(await page.locator('[data-count]').innerText(), /No hits/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(origin + '/?film=stills');
  const videos = page.locator('video[data-loop]');
  assert.equal(await videos.count(), manifest.loops.length);
  assert.equal(
    await page.locator('.sim-gallery figure').count(),
    Math.max(1, manifest.stills.length + manifest.loops.length),
  );
  for (const video of await videos.all()) {
    await video.scrollIntoViewIfNeeded();
    assert.equal(await video.getAttribute('src'), null);
    await video.evaluate(el=>new Promise((resolve,reject)=>{
      if(el.hasAttribute('poster'))return resolve();
      const observer=new MutationObserver(()=>{observer.disconnect();clearTimeout(limit);resolve();});
      const limit=setTimeout(()=>{observer.disconnect();reject(Error('Gallery poster did not load near the viewport'));},5000);
      observer.observe(el,{attributes:true,attributeFilter:['poster']});
    }));
  }
  if (await videos.count()) {
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const video of await videos.all()) {
      await video.scrollIntoViewIfNeeded();
      await video.evaluate(
        (el) =>
          new Promise((resolve, reject) => {
            if (!el.paused && el.currentTime > 0) return resolve();
            const limit = setTimeout(() => reject(Error('Visible clip did not play')), 12000);
            el.addEventListener(
              'timeupdate',
              () => {
                clearTimeout(limit);
                resolve();
              },
              { once: true },
            );
          }),
      );
      assert.ok(await video.evaluate((el) => el.muted && !el.paused && el.videoWidth > 0));
      await page.locator('#captures').scrollIntoViewIfNeeded();
      await page.waitForFunction(() =>
        Array.from(document.querySelectorAll('video')).every((v) => v.paused),
      );
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('video')).every((v) => !v.hasAttribute('src')),
    );
  }
  await page.goto(origin + '/paper/');
  const pdf = await page.request.get(
    origin + (await page.getByRole('link', { name: 'Download PDF' }).getAttribute('href')),
  );
  assert.equal((await pdf.body()).subarray(0, 4).toString(), '%PDF');
  assert.deepEqual(errors, []);
  console.log(
    records.length +
      ' replay frames, ' +
      keys.length +
      ' fields, ' +
      manifest.loops.length +
      ' video loops, range drag, keyboard, menu, PDF and narrow layout passed.',
  );
});
