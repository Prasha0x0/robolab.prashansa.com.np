// Advance through due capture slots without moving the cadence to the render time.
// A late render can yield one fresh image. The skipped slots stay empty.
export function elapsedIntervals(elapsed, interval) {
  return Math.floor((elapsed + 1e-9) / interval);
}
