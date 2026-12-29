import { mkdir, mkdtemp, rm, stat, copyFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import config from '../site.config.mjs';
import { withBrowser } from './preview.mjs';
const {
  values,
  positionals: [mode],
} = parseArgs({ options: { out: { type: 'string' }, chapter: { type: 'string' } }, allowPositionals: true });
if (!['card', 'stills', 'sheet'].includes(mode)) throw Error('Choose card, stills or sheet');
const dir = resolve(
  values.out ?? (mode === 'card' ? 'reports/card' : mode === 'sheet' ? 'reports' : 'public'),
);
await mkdir(dir, { recursive: true });
const { film } = config;
if (values.chapter && (mode !== 'stills' || !film.chapters.some(c => c.id === values.chapter)))
  throw Error('Choose a film chapter for stills');
await withBrowser(
  async (origin, browser) => {
    const page = await browser.newPage({
      viewport: { width: 1200, height: 750 },
      deviceScaleFactor: 1,
    });
    const art = page.locator(film.capture ?? '.film-art');
    const renderErrors=[];
    page.on('pageerror',error=>renderErrors.push(error.message));
    page.on('console',message=>{
      if(message.type()==='error' || /program not valid/i.test(message.text()))
        renderErrors.push(message.text());
    });
    async function open(standalone) {
      await page.goto(origin + '/?film=0' + (standalone ? '&composition=standalone' : ''));
      await page.waitForFunction(() => window.__film);
      await page.evaluate(() => {
        // Use a constructed stylesheet so the site's CSP can stay in effect.
        const styles = new CSSStyleSheet();
        styles.replaceSync(`
          .film-poster, .film-stills, .film-screen::before, .film-screen::after,
          .crate-control, .film-copy, .mast.over-film, .transport {
            visibility: hidden !important;
          }
        `);
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, styles];
        if (location.search.includes('composition=standalone')) {
          const overlay = new CSSStyleSheet();
          overlay.replaceSync('.measure { visibility: hidden !important; }');
          document.adoptedStyleSheets = [...document.adoptedStyleSheets, overlay];
        }
      });
      await art.evaluate((el) => {
        Object.assign(el.style, {
          position: 'fixed',
          inset: '0',
          height: '100vh',
          width: '100vw',
          zIndex: '20',
          boxSizing: 'border-box',
          margin: '0',
          minWidth: '0',
          minHeight: '0',
          maxWidth: 'none',
          maxHeight: 'none',
        });
        if (getComputedStyle(el).backgroundColor === 'rgba(0, 0, 0, 0)')
          el.style.backgroundColor = 'var(--film-ground)';
        el.parentElement.style.isolation = 'auto';
      });
    }
    await open(mode === 'card');
    async function size(width, height) {
      await page.setViewportSize({ width, height });
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
      );
    }
    async function frame(t) {
      await page.evaluate(async (t) => {
        await window.__film.seek(t);
        await document.fonts.ready;
        const labels = document.querySelectorAll('.instruments img');
        await Promise.all([...labels].filter(img => img.getClientRects().length).map(img => img.decode()));
        if (document.querySelector('#film').dataset.tier !== 'scene')
          throw Error('Capture requires the real scene');
      }, t);
      const image=await art.screenshot({timeout:10000});
      if(renderErrors.length)throw Error('Frame '+t+' failed: '+renderErrors[0].slice(0,240));
      return image;
    }
    if (mode === 'stills') {
      await mkdir(join(dir, 'film'), { recursive: true });
      async function save(t, w, h, path) {
        await size(w, h);
        const dest = join(dir, path);
        await sharp(await frame(t)).toFile(dest);
        if (dir === resolve('public')) {
          await mkdir('dist/film', { recursive: true });
          await copyFile(dest, join('dist', path));
        }
      }
      const representative=film.snapshots;
      for (const [i,c] of film.chapters.entries()) {
        if (values.chapter && c.id !== values.chapter) continue;
        await save(representative[i],1200,750,'film/'+c.id+'.webp');
        await save(representative[i],480,896,'film/'+c.id+'-phone.webp');
        if(i>=2){
          const instruments=page.locator('.instruments');
          await instruments.evaluate(el=>el.hidden=true);
          await save(representative[i],1200,750,'film/'+c.id+'-ground.webp');
          await save(representative[i],480,896,'film/'+c.id+'-ground-phone.webp');
          await instruments.evaluate(el=>el.hidden=false);
        }
      }
      if (!values.chapter) {
        await save(film.poster.wide, 1440, 900, 'film/wide.webp');
        await save(film.poster.tall, 480, 896, 'film/tall.webp');
      }
      const ogChapter=film.chapters.findLast(c=>c.start<=film.poster.og);
      if (!values.chapter || ogChapter?.id===values.chapter) {
        await open(true);
        await save(film.poster.og, 1200, 630, 'og.png');
      }
      if (values.chapter) return;
      await open(false);
      await page.locator('.instruments').evaluate(el=>el.hidden=true);
      await save(15.7,960,600,'film/lens.webp');
      await save(18.8,960,600,'film/raised.webp');
      await sharp(join(dir,'film/raised.webp')).resize(480,300).webp({quality:77}).toFile(join(dir,'film/raised-small.webp'));
      if(dir===resolve('public'))await copyFile(join(dir,'film/raised-small.webp'),'dist/film/raised-small.webp');
    } else if (mode === 'sheet') {
      await size(480, 300);
      const tiles = [];
      for (let i = 0; i < 12; i++)
        tiles.push({
          input: await sharp(await frame((film.duration * i) / 12))
            .resize(240, 150)
            .png()
            .toBuffer(),
          left: (i % 4) * 240,
          top: Math.floor(i / 4) * 150,
        });
      await sharp({ create: { width: 960, height: 450, channels: 3, background: '#172420' } })
        .composite(tiles)
        .png()
        .toFile(join(dir, 'film-sheet.png'));
    } else {
      const { start, length } = film.loop;
      if (!(length >= 6 && length <= 8)) throw Error('Card loop must last 6 to 8 seconds');
      await size(1600, 1000);
      await sharp(await frame(film.poster.card))
        .webp({ quality: 83 })
        .toFile(join(dir, 'poster.webp'));
      await size(960, 600);
      const temp = await mkdtemp(join(tmpdir(), 'film-frames-'));
      const fps = 24;
      try {
        for (let i = 0; i < Math.round(length * fps); i++)
          await sharp(await frame(start + i / fps))
            .png()
            .toFile(join(temp, String(i).padStart(4, '0') + '.png'));
        const input = [
          '-y',
          '-loglevel',
          'error',
          '-framerate',
          String(fps),
          '-i',
          join(temp, '%04d.png'),
          '-an',
        ];
        async function encode(name, limit, steps) {
          const path = join(dir, name);
          for (const options of steps) {
            execFileSync('ffmpeg', [...input, ...options, path]);
            const { size } = await stat(path);
            console.log(name, size);
            if (size <= limit) return;
          }
          throw Error(name + ' exceeds its size limit');
        }
        const bitrate = Math.floor((1800000 * 8) / length);
        await encode('loop.mp4', 2000000, [20, 24, 28, 32].map((crf, step) => {
          const rate = Math.floor(bitrate * 0.8 ** step);
          return [
            '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart',
            '-crf', String(crf), '-maxrate', String(rate), '-bufsize', String(Math.floor(rate / 2)),
          ];
        }));
        await encode('loop.webp', 2500000, [65, 55, 45, 35].map(quality => [
          '-vf', 'fps=12,scale=480:300', '-c:v', 'libwebp_anim',
          '-quality', String(quality), '-loop', '0',
        ]));
        const { size } = await stat(join(dir, 'poster.webp'));
        console.log('poster.webp', size);
        if (size >= 300000) throw Error('poster.webp exceeds its size limit');
      } finally {
        await rm(temp, { recursive: true, force: true });
      }
    }
  },
  ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
);
