import {filmLabels} from './film-labels';
import {frame} from '../scene/timeline.mjs';
import probeUrl from './graphics-probe.ts?worker&url';
import config from '../../site.config.mjs';

interface Scene {
  prepare?(): Promise<void>;
  seek(seconds: number): void;
  resize(w: number, h: number): void;
  dispose(): void;
  touchesCrate?(x:number,y:number):boolean;
  dragPosition?(x:number,y:number):number|undefined;
  moveCrate?(offset:number):void;
  inspectCrate?(): unknown;
  setTheme?(dark: boolean): void;
  setQuality?(q: { pixelRatio: number; detail: number }): void;
}
declare global {
  interface Window {
    __film?: { seek(seconds: number): Promise<void>; inspectCrate(): unknown };
  }
}
const root = document.querySelector<HTMLElement>('#film')!;
const art = root.querySelector<HTMLElement>('.film-art')!;
const fallbackLabels=filmLabels(art);
const stills = art.querySelector<HTMLElement>('.film-stills')!;
const poster = art.querySelector<HTMLImageElement>('.film-poster img')!;
const button = root.querySelector<HTMLButtonElement>('[data-play]')!;
const range = root.querySelector<HTMLInputElement>('#film-time')!;
const crateControl=root.querySelector<HTMLLabelElement>('.crate-control')!;
const crate=root.querySelector<HTMLInputElement>('[data-crate]')!;
crate.addEventListener('input',()=>scene?.moveCrate?.(crate.valueAsNumber));
let drag:{pointer:number;origin:number;offset:number}|undefined;
art.addEventListener('pointerdown',event=>{
  if(!event.isPrimary || event.button!==0 || crateControl.hidden || !scene?.touchesCrate?.(event.clientX,event.clientY))return;
  const origin=scene.dragPosition?.(event.clientX,event.clientY);
  if(origin===undefined)return;
  art.setPointerCapture(event.pointerId);
  drag={pointer:event.pointerId,origin,offset:crate.valueAsNumber};
});
art.addEventListener('pointermove',event=>{
  if(event.pointerId!==drag?.pointer || !drag || crateControl.hidden)return;
  const position=scene?.dragPosition?.(event.clientX,event.clientY);
  if(position===undefined)return;
  crate.valueAsNumber=Math.max(Number(crate.min),Math.min(Number(crate.max),drag.offset+position-drag.origin));
  scene?.moveCrate?.(crate.valueAsNumber);
});
art.addEventListener('lostpointercapture',()=>{drag=undefined;});
function updateCrate(){
  crateControl.hidden=playing() || !scene || time<9 || time>=14;
  art.classList.toggle('adjust-crate',!crateControl.hidden);
  if((time<9 || time>=15 || !scene) && crate.valueAsNumber!==0){
    crate.value='0';
    scene?.moveCrate?.(0);
  }
}
const label = root.querySelector('output')!;
const cues = [...root.querySelectorAll<HTMLElement>('.film-cue')];
const { duration, chapters, snapshots } = config.film;
const parameter = new URLSearchParams(location.search).get('film');
const capture = parameter !== null && parameter.trim() !== '' && Number.isFinite(Number(parameter));
const wrap = (t: number) => ((t % duration) + duration) % duration;
const key = config.slug + '-film';
function saved(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}
let held = capture,
  paused = saved(key) === 'paused',
  globalPause = saved(config.slug + '-still') === '1';
let time = capture ? wrap(Number(parameter)) : 0,
  visible = false,
  ready = false,
  left = false;
let fallback = parameter === 'stills',
  graphicsReady = false,
  building = false,
  generation = 0;
let canvas: HTMLCanvasElement | undefined, scene: Scene | undefined;
let raf = 0,
  previous = 0,
  lastDraw = 0,
  releaseTimer = 0,
  samples = 0,
  sampleTotal = 0,
  tier = 0;
const phone = matchMedia('(max-aspect-ratio:1/1)');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const scheme = matchMedia('(prefers-color-scheme:dark)');
const dark = () =>
  document.documentElement.dataset.theme
    ? document.documentElement.dataset.theme === 'dark'
    : scheme.matches;
const active = () => ready && visible && !left && !document.hidden;
const playing = () => !paused && !held && !globalPause;
let current = -1;
let dataPromise: Promise<unknown> | undefined;
const stillImages = new Map<number, HTMLImageElement>();
const stillLoads = new Map<number, Promise<void>>();
let lastStill = -1;
function loadStill(i: number) {
  const pending = stillLoads.get(i);
  if (pending) return pending;
  const { id } = chapters[i];
  const imageId=i>=2 ? id+'-ground' : id;
  const picture = document.createElement('picture');
  const source = document.createElement('source');
  source.media = phone.media;
  source.srcset = '/film/' + imageId + '-phone.webp';
  picture.append(source);
  const img = new Image();
  img.alt = '';
  picture.append(img);
  stills.append(picture);
  img.src = '/film/' + imageId + '.webp';
  const loaded = img.decode().then(() => {
    stillImages.set(i, img);
    updateCopy();
  }, () => picture.remove());
  stillLoads.set(i, loaded);
  return loaded;
}
function updateCopy() {
  updateCrate();
  const i = chapters.findLastIndex((c) => time >= c.start);
  if (current !== i) {
    current = i;
    cues.forEach((cue, j) => (cue.hidden = j !== i));
    label.textContent = chapters[i].label;
  }
  if (!scene) {
    fallbackLabels(frame(i===2 ? snapshots[i] : time),{front:Number(art.dataset.front)});
    if(i!==0)void loadStill(i);
    const next = (i + 1) % chapters.length;
    const end = next === 0 ? duration : chapters[next].start;
    const fade = Math.min(0.35, (end - chapters[i].start) / 2);
    const loaded = i === 0 || stillImages.has(i);
    if (loaded) {
      lastStill = i;
      if (next !== 0 && end - time <= 1) void loadStill(next);
    }
    const blend = loaded && stillImages.has(next) && !reduced.matches
      ? Math.max(0, 1 - (end - time) / fade)
      : 0;
    const posterTime = phone.matches ? config.film.poster.tall : config.film.poster.wide;
    for (const [j, img] of stillImages) {
      const poster = j === 0 && posterTime === chapters[0].start;
      let opacity = 0;
      if (!poster) {
        if (j === lastStill) opacity = next === 0 && posterTime === 0 ? 1 - blend : 1;
        else if (j === next) opacity = blend;
      }
      const level = String(Math.round(opacity * 1000) / 1000);
      if (img.style.opacity !== level) img.style.opacity = level;
      img.style.zIndex = j === next && j !== lastStill ? '2' : '1';
    }
  }
  range.value = String(time);
  const spoken=time.toFixed(1)+' seconds, '+chapters[i].label;
  if(range.getAttribute('aria-valuetext')!==spoken)range.setAttribute('aria-valuetext',spoken);
}
function release() {
  generation++;
  const old = scene;
  scene = undefined;
  const oldCanvas = canvas;
  canvas = undefined;
  oldCanvas?.remove();
  try {
    old?.dispose();
  } catch {
    /* The context may already be lost. */
  }
  const gl = oldCanvas?.getContext('webgl2');
  if (gl && !gl.isContextLost()) gl.getExtension('WEBGL_lose_context')?.loseContext();
  delete root.dataset.tier;
  if (!fallback) delete window.__film;
}
function useStills() {
  fallback = true;
  release();
  root.dataset.tier = 'stills';
  updateCopy();
}
function draw() {
  try {
    scene?.seek(time);
  } catch {
    useStills();
  }
  updateCopy();
}
function configure() {
  if (!scene) return;
  try {
    scene.setQuality?.({
      pixelRatio: tier === 0 ? Math.min(1.5, devicePixelRatio) : 0.8,
      detail: tier < 2 ? 1 : 0.5,
    });
    scene.resize(art.clientWidth || 1, art.clientHeight || 1);
    scene.setTheme?.(dark());
    draw();
  } catch {
    useStills();
  }
}
async function build() {
  const ticket = generation;
  building = true;
  const fresh = document.createElement('canvas');
  let replacement: Scene | undefined;
  let gl:WebGL2RenderingContext|null=null;
  try {
    if (!capture && 'OffscreenCanvas' in window && 'Worker' in window) {
      const accelerated = await new Promise<boolean>(resolve=>{
        const worker=new Worker(probeUrl,{type:'module'});
        const finish=(result:boolean)=>{clearTimeout(limit);worker.terminate();resolve(result);};
        const limit=setTimeout(()=>finish(false),2000);
        worker.onmessage=event=>finish(event.data===true);
        worker.onerror=()=>finish(false);
      });
      if(!accelerated)throw Error('Accelerated WebGL unavailable');
      if(ticket!==generation || !active())return;
    }
    const api: {
      loadData?: () => Promise<unknown>;
      createScene: (c: HTMLCanvasElement, d: any) => Scene | Promise<Scene>;
    } = await import('../scene/scene');
    const data = await (dataPromise ??= api.loadData?.() ?? Promise.resolve(undefined));
    await backgroundFrame();
    if (ticket !== generation || !active()) return;
    gl = fresh.getContext('webgl2',{antialias:true,alpha:false,failIfMajorPerformanceCaveat:!capture,powerPreference:'low-power'});
    if (!gl) throw Error('WebGL unavailable');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = String(gl.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? gl.RENDERER));
    if (!capture && /swiftshader|llvmpipe|software|softpipe|basic render/i.test(renderer))
      throw Error('Software renderer');
    await backgroundFrame();
    if (ticket !== generation || !active()) return;
    replacement = await api.createScene(fresh, data);
    await backgroundFrame();
    if (ticket !== generation || !active()) return;
    await replacement.prepare?.();
    await backgroundFrame();
    if (ticket !== generation || !active()) return;
    scene = replacement;
    replacement = undefined;
    canvas = fresh;
    art.append(fresh);
    fresh.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      if (canvas === fresh) {
        useStills();
        sync();
      }
    });
    root.dataset.tier = 'scene';
    configure();
  } catch {
    if (ticket === generation) useStills();
  } finally {
    if (replacement) replacement.dispose();
    if(gl && canvas!==fresh && !gl.isContextLost())gl.getExtension('WEBGL_lose_context')?.loseContext();
    building = false;
    sync();
  }
}
function animate(now: number) {
  raf = 0;
  if (!active() || !playing()) return;
  const dt = previous ? now - previous : 0;
  time = wrap(time + Math.min(100, dt) / 1000);
  previous = now;
  if (scene && dt > 0 && !capture) {
    samples++;
    sampleTotal += dt;
    if (samples >= 50) {
      if (sampleTotal / samples > 30) {
        tier++;
        if (tier >= 4) useStills();
        else configure();
      }
      samples = 0;
      sampleTotal = 0;
    }
  }
  const interval=!scene?80:tier<3?0:32;
  if (now-lastDraw>=interval) {
    draw();
    lastDraw = now;
  }
  raf = requestAnimationFrame(animate);
}
function sync() {
  updateCrate();
  const action = playing() ? 'Pause' : 'Play';
  button.textContent = action;
  button.setAttribute('aria-label', action + ' film');
  if (!active() || !playing()) {
    cancelAnimationFrame(raf);
    raf = 0;
    previous = 0;
  }
  if (!active()) return;
  if (!scene && root.dataset.tier !== 'stills') {
    root.dataset.tier = 'stills';
    updateCopy();
  }
  if (graphicsReady && !fallback && !scene && !building) void build();
  if (playing() && !raf) raf = requestAnimationFrame(animate);
  if (parameter !== null && (scene || fallback))
    window.__film = {
      inspectCrate:()=>scene?.inspectCrate?.(),
      async seek(seconds) {
        if (!Number.isFinite(seconds)) throw Error('Expected finite seconds');
        if(crate.valueAsNumber!==0){
          crate.value='0';
          scene?.moveCrate?.(0);
        }
        held = true;
        time = wrap(seconds);
        sync();
        draw();
        if (fallback && current!==0) await loadStill(current);
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      },
    };
}
function toggle() {
  const play = !playing();
  paused = !play;
  held = false;
  if (play && globalPause) document.querySelector<HTMLButtonElement>('#still-toggle')?.click();
  try {
    if (paused) localStorage.setItem(key, 'paused');
    else localStorage.removeItem(key);
  } catch {}
  sync();
  document.dispatchEvent(new CustomEvent('site:film-pause', { detail: paused }));
}
button.addEventListener('click', toggle);
const transcript=root.querySelector<HTMLDetailsElement>('.transcript')!;
transcript.addEventListener('keydown',event=>{
  if(event.key==='Escape' && transcript.open){
    transcript.open=false;
    transcript.querySelector('summary')?.focus();
  }
});
document.addEventListener('keydown', (e) => {
  if (!visible || e.ctrlKey || e.metaKey || e.altKey) return;
  const pageFocus = e.target === document.body || e.target === document.documentElement;
  if (!pageFocus && (!(e.target instanceof Element) || !root.contains(e.target))) return;
  if (
    e.repeat ||
    e.target instanceof HTMLInputElement ||
    (!pageFocus && e.target !== root && e.key === ' ')
  )
    return;
  if (e.key === ' ' || e.key.toLowerCase() === 'k') {
    e.preventDefault();
    toggle();
  }
});
range.addEventListener('input', () => {
  time = Math.min(duration - 0.001, range.valueAsNumber);
  previous = 0;
  draw();
});
for (const mark of root.querySelectorAll<HTMLElement>('.marks span'))
  mark.style.left = (Number(mark.dataset.time) / duration) * 100 + '%';
new ResizeObserver(configure).observe(art);
phone.addEventListener('change',()=>{if(fallback)updateCopy();});
new MutationObserver(configure).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['data-theme'],
});
scheme.addEventListener('change', configure);
document.addEventListener('site:still', () => {
  globalPause = saved(config.slug + '-still') === '1';
  sync();
});
document.addEventListener('visibilitychange', sync);
new IntersectionObserver(
  (entries) => {
    visible = entries.at(-1)!.intersectionRatio > 0;
    clearTimeout(releaseTimer);
    if (!visible) releaseTimer = window.setTimeout(release, 10000);
    sync();
  },
  { threshold: [0, 0.001] },
).observe(art);
window.addEventListener('pagehide', () => {
  left = true;
  release();
  sync();
});
window.addEventListener('pageshow', () => {
  left = false;
  sync();
});
function afterPaint() {
  return new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
}
async function backgroundFrame() {
  await afterPaint();
  await new Promise<void>(resolve => {
    if (window.requestIdleCallback) window.requestIdleCallback(() => resolve(), { timeout: 350 });
    else setTimeout(resolve, 0);
  });
}
async function start() {
  await afterPaint();
  ready = true;
  sync();
  if (fallback) return;
  await poster.decode().catch(() => {});
  await backgroundFrame();
  graphicsReady = true;
  sync();
}
void start();
sync();
