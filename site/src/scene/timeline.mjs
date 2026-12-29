export const duration = 26;
export const chapterStarts = [0, 5, 9, 15.7, 19.35, 23];
export const chapterNames = ['The track', 'Power on', 'Four fans', 'Camera depth', 'One sample', 'The log'];

export function ease(time, start, end) {
  const x = Math.max(0, Math.min(1, (time - start) / (end - start)));
  return x * x * (3 - 2 * x);
}

export function frame(seconds) {
  const t = Math.max(0, Math.min(duration, seconds));
  return {
    t, chapter: chapterStarts.findLastIndex(start => t >= start),
    approach: ease(t, 0, 5), wake: ease(t, 5, 7.1),
    drive: ease(t, 9, 12.75), rays: ease(t, 9, 10.2) * (1 - ease(t, 14, 15)),
    optical: ease(t, 14, 15.7), lift: ease(t, 15.9, 18.9),
    fold: ease(t, 19, 20.65), table: ease(t, 23, 23.85),
    return: ease(t, 24.15, 26)
  };
}
