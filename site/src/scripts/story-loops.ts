const videos = document.querySelectorAll<HTMLVideoElement>('video[data-loop]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const visible = new Set<HTMLVideoElement>();
function update() {
  const still = reduced.matches || document.documentElement.hasAttribute('data-still');
  for (const video of videos) {
    if (still || document.hidden || !visible.has(video)) {
      video.pause();
      if (still && video.hasAttribute('src')) {
        video.removeAttribute('src');
        video.load();
      }
    } else {
      if (!video.hasAttribute('src')) video.src = video.dataset.loop!;
      void video.play().catch(() => {});
    }
  }
}
if ('IntersectionObserver' in window) {
  const posters = new IntersectionObserver((entries) => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      const video = target as HTMLVideoElement;
      video.poster = video.dataset.poster!;
      posters.unobserve(video);
    }
  }, { rootMargin: '200px' });
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const video = entry.target as HTMLVideoElement;
        if (entry.intersectionRatio >= 0.25) visible.add(video);
        else visible.delete(video);
      }
      update();
    },
    { threshold: [0, 0.25] },
  );
  requestAnimationFrame(() =>
    requestAnimationFrame(() => videos.forEach((video) => { posters.observe(video); observer.observe(video); })),
  );
  document.addEventListener('site:still', update);
  document.addEventListener('visibilitychange', update);
  reduced.addEventListener('change', update);
} else {
  for (const video of videos) video.poster = video.dataset.poster!;
}
