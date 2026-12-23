/**
 * How far ahead every player loads. Playback starts as soon as a moment of
 * video is there; the following minute then keeps loading while it plays, and
 * is topped up all the time instead of in bursts. Very large files stop at the
 * size limit, which the native player also bounds by the phone's memory.
 */
export const BUFFER_AHEAD = {
  minBufferMs: 55000,
  maxBufferMs: 60000,
  bufferForPlaybackMs: 300,
  bufferForPlaybackAfterRebufferMs: 1500,
  forwardBufferMB: 120,
  // A jump of ten seconds back plays at once.
  backBufferDurationMs: 20000,
  backBufferMB: 24,
};
