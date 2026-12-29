import { rangeReading } from './story-range';
interface Frame {
  room: string;
  depth: string;
  values: string[];
  x: number;
  y: number;
  run: string;
}
for (const replay of document.querySelectorAll<HTMLElement>('[data-replay]')) {
  const fields: string[] = JSON.parse(replay.dataset.fields!);
  const frames: Frame[] = JSON.parse(replay.dataset.frames!);
  const slider = replay.querySelector<HTMLInputElement>('[data-playhead]')!;
  const camera = replay.querySelector<HTMLImageElement>('[data-camera]')!;
  const cells = replay.querySelectorAll<HTMLElement>('[data-field]');
  const distances = replay.querySelectorAll<HTMLElement>('[data-distance]');
  const button = replay.querySelector<HTMLButtonElement>('[data-play-replay]')!;
  const room = replay.querySelector<HTMLSelectElement>('[data-run]');
  const timestamp = (frame: Frame) => Number(frame.values[fields.indexOf('sim_time_s')]);
  let timer: number | undefined;
  function stop() {
    window.clearTimeout(timer);
    timer = undefined;
    button.textContent = 'Play replay';
  }
  function render() {
    const frame = frames[slider.valueAsNumber];
    const value = (name: string) => frame.values[fields.indexOf(name)];
    const sample = value('sample');
    if (room) room.value = frame.run;
    camera.alt = 'Onboard camera at sample ' + sample;
    camera.src = '/data/sample/' + value('image');
    slider.setAttribute('aria-valuetext', 'Sample ' + sample);
    replay.querySelector('[data-sample]')!.textContent = sample;
    replay.querySelector('[data-clock]')!.textContent =
      '+' +
      (timestamp(frame) - timestamp(frames.find((f) => f.run === frame.run)!)).toFixed(3) +
      ' s';
    replay.querySelector('[data-coordinates]')!.textContent =
      'x ' + value('x_m') + ' m · y ' + value('y_m') + ' m · ' + value('yaw_deg') + '°';
    replay
      .querySelector('[data-rover]')!
      .setAttribute(
        'transform',
        `translate(${frame.x} ${frame.y}) rotate(${-Number(value('yaw_deg'))})`,
      );
    replay
      .querySelectorAll<SVGElement>('[data-path]')
      .forEach((path) =>
        path.setAttribute('visibility', path.dataset.path === frame.run ? 'visible' : 'hidden'),
      );
    const row = Object.fromEntries(fields.map((key, i) => [key, frame.values[i]]));
    distances.forEach((el) => (el.textContent = rangeReading(row, el.dataset.distance!)));
    replay.querySelector('[data-room]')!.textContent = frame.room;
    const depth = replay.querySelector<HTMLElement>('[data-depth]')!;
    depth.hidden = !frame.depth;
    depth.textContent = frame.depth;
    cells.forEach((el) => (el.textContent = frame.values[Number(el.dataset.field)] || 'Not recorded'));
  }
  const jump = (index: number) => {
    slider.value = String(index);
    render();
  };
  function schedule() {
    const i = slider.valueAsNumber,
      next = frames[i + 1];
    if (!next || next.run !== frames[i].run) {
      stop();
      return;
    }
    timer = window.setTimeout(
      () => {
        jump(i + 1);
        schedule();
      },
      1000 * (timestamp(next) - timestamp(frames[i])),
    );
  }
  room?.addEventListener('change', () => {
    stop();
    jump(frames.findIndex((frame) => frame.run === room.value));
  });
  button.hidden = false;
  button.addEventListener('click', () => {
    if (timer !== undefined) {
      stop();
      return;
    }
    const frame = frames[slider.valueAsNumber];
    if (frames[slider.valueAsNumber + 1]?.run !== frame.run)
      jump(frames.findIndex((f) => f.run === frame.run));
    button.textContent = 'Pause replay';
    schedule();
  });
  slider.addEventListener('input', () => {
    stop();
    render();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
  });
  document.addEventListener('site:still', () => {
    if (document.documentElement.hasAttribute('data-still')) stop();
  });
  const strip = replay.querySelector<HTMLElement>('.field-strip')!;
  strip.addEventListener('keydown', (event) => {
    const step = Math.min(strip.clientWidth * .8, 220);
    const positions: Record<string, number> = {
      Home: 0, End: strip.scrollWidth,
      ArrowLeft: strip.scrollLeft - step, ArrowRight: strip.scrollLeft + step,
    };
    if (!Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    strip.scrollTo({left: positions[event.key], behavior: 'instant'});
  });
  let start = 0,
    offset = 0;
  strip.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse' || event.button !== 0) return;
    strip.setPointerCapture(event.pointerId);
    start = event.clientX;
    offset = strip.scrollLeft;
  });
  strip.addEventListener('pointermove', (event) => {
    if (strip.hasPointerCapture(event.pointerId)) strip.scrollLeft = offset + start - event.clientX;
  });
}
