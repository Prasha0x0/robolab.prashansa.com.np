# Recorded simulator material

Use [sample/data.csv](sample/data.csv) for the 119-column rows and [sample/index.json](sample/index.json) for the room, run ID and per-frame region measurements. The site build serves the contents of this directory’s sample folder at `/data/sample/`.

The first obstacle-track row opens the track replay. Its full depth payload is [sample/depth.json](sample/depth.json). The range median and optical-depth median describe different distances. Use `depth.summary.range.median_m` for the distance along a ray and `depth.summary.z_depth.median_m` for distance along the optical axis. Read the four ToF channels from the row and show their individual status when a distance is blank.

For replay, group rows by `run_id`, order them by `sim_time_s` and use that run’s first recorded timestamp as the local start. One frame ID joins the map position, RGB image, ToF observation, measured depth counts and the complete row. World x points east and y north. The camera image path is relative to the CSV. Preserve the elapsed time between saved frames.

The apartment starts a separate simulation clock. Its [first depth frame](sample/apartment-depth.json) has a median range of 1.346 m on the crate. The first [track depth frame](sample/depth.json) has 96 hits and a median range of 0.471 m in the lower camera field. Recordings used the built-in camera, physics, sensors and ZIP exporter. The classic-loop rover was placed 0.42 m before the speed bumps and driven forward. The apartment rover was driven toward a crate placed ahead of its starting pose. Position, speed and depth come directly from the exports.

The film uses [three consecutive observations](film/) from a separate moving track drive. Across samples 10–12, the front range decreased from 1.033 m to 0.826 m. All four sensors returned a distance in each row.

## Complete telemetry and depth

The [track recording](recordings/track.zip) contains all 21 exported telemetry rows and 17 camera frames. The [apartment recording](recordings/apartment.zip) contains all 38 rows and 12 frames. Each ZIP includes the recorder’s original CSV, JPEGs, every linked full depth JSON and a subset of its metadata. Unzip into separate directories and resolve image and depth paths relative to their own CSV. Compare the lower-field samples with the selected crate by reading each depth payload’s `region_readings`. Both runs report unavailable ToF readings. Their status fields distinguish an unavailable measurement from a measured distance.

## Product captures

[Capture index](captures.json) gives each media URL, intrinsic size and a one-sentence caption. Videos are silent H.264 MP4s with matching WebP first frames. The simulator stills include its interface. The crate loop overlays the selected mesh’s recorded outline, ray hits and median slant range on the corresponding JPEG.

## In-view playback

Use the poster and caption from the capture index. Give the video its intrinsic width and height, `muted`, `loop`, `playsinline` and `preload="none"`. Put its MP4 path in `data-loop-src` so the first page load needs only the still. The figure works with a poster and caption when scripts are unavailable.

The following page script starts a visible video after its first paint, pauses it on exit or when the tab is hidden, and returns to the still when reduced motion is requested.

```js
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const visible = new Set();
const clips = document.querySelectorAll('video[data-loop-src]');

function update(clip) {
  if (motion.matches || document.hidden || !visible.has(clip)) {
    clip.pause();
    if (motion.matches && clip.hasAttribute('src')) {
      clip.removeAttribute('src');
      clip.load();
    }
    return;
  }
  if (!clip.hasAttribute('src')) clip.src = clip.dataset.loopSrc;
  clip.play().catch(() => {});
}

if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.intersectionRatio >= 0.25) visible.add(entry.target);
      else visible.delete(entry.target);
      update(entry.target);
    }
  }, { threshold: [0, 0.25] });
  requestAnimationFrame(() => requestAnimationFrame(() => {
    clips.forEach(clip => observer.observe(clip));
  }));
  motion.addEventListener('change', () => clips.forEach(update));
  document.addEventListener('visibilitychange', () => clips.forEach(update));
}
```
