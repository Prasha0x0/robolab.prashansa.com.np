import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';
import { withBrowser } from './preview.mjs';

await mkdir('reports', { recursive: true });
await withBrowser(
  async (origin, browser) => {
    for(const [device,width,height,tileWidth] of [['desktop',1440,900,720],['mobile',375,667,300]]){
    const page = await browser.newPage({
      viewport: { width, height },
      colorScheme: 'light',
      reducedMotion: 'reduce',
    });
    await page.goto(origin + '/?film=0');
    await page.waitForFunction(() => window.__film);
    await page.evaluate(async () => {
      await window.__film.seek(0);
      await document.fonts.ready;
      for (const video of document.querySelectorAll('#story video[data-poster]')) {
        const poster = new Image();
        poster.src = video.dataset.poster;
        await poster.decode();
        video.poster = poster.src;
      }
      for (const image of document.querySelectorAll('#story img')) {
        image.loading = 'eager';
        await image.decode();
      }
    });
    const screenshot = await page.screenshot({
      fullPage: true,
      style: '#story > section, #story .capture-screen { content-visibility: visible; }',
    });
    const meta = await sharp(screenshot).metadata();
    const starts=Array.from({length:12},(_,i)=>Math.round(i*(meta.height-height)/11));
    const columns=device==='mobile'?4:2,tileHeight=Math.round(tileWidth*height/width),gap=12;
    const layers = await Promise.all(
      [...starts]
        .sort((a, b) => a - b)
        .map(async (top, i) => ({
          input: await sharp(screenshot)
            .extract({ left: 0, top, width, height })
            .resize(tileWidth, tileHeight)
            .png()
            .toBuffer(),
          left: (i % columns) * (tileWidth + gap),
          top: Math.floor(i / columns) * (tileHeight + gap),
        })),
    );
    await sharp({
      create: {
        width: columns * (tileWidth + gap) - gap,
        height: Math.ceil(layers.length / columns) * (tileHeight + gap) - gap,
        channels: 3,
        background: '#edeae2',
      },
    })
      .composite(layers)
      .jpeg({ quality: 90 })
      .toFile('reports/robolab-story-'+device+'.jpg');
    await page.close();
    console.log('Full-width story sheet with ' + layers.length + ' views.');
    }
  },
  ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
);
