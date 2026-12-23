/**
 * When a stream that was playing fine breaks off, the connection is the usual
 * reason, not the server. This decides how often the same server is tried
 * again, and gives the tries back once playback has been healthy for a while,
 * so a film can survive any number of short dropouts.
 */
export const RECONNECT_DELAYS = [300, 1500, 4000, 8000];
/** Playing this long proves that a stream works. */
export const HEALTHY_MS = 12_000;

export type Reconnect = {
  /** Call on every progress event. True once, when the stream has proved itself. */
  progress: (position: number, now?: number) => boolean;
  /** Wait before the next try, or null when it should not be tried again. */
  next: () => number | null;
  /** Where playback was before it broke off. */
  position: () => number;
  /** Another server or video. */
  reset: () => void;
};

export function createReconnect(): Reconnect {
  let tries = 0;
  let proven = false;
  let since = 0;
  let last = 0;
  return {
    progress(position, now = Date.now()) {
      // A reload reports 0 before it has jumped back.
      if (position <= 1 || Math.abs(position - last) < 0.05) return false;
      last = position;
      if (since === 0) since = now;
      if (now - since < HEALTHY_MS) return false;
      const news = !proven || tries > 0;
      proven = true;
      tries = 0;
      return news;
    },
    next() {
      since = 0;
      if (!proven || tries >= RECONNECT_DELAYS.length) return null;
      return RECONNECT_DELAYS[tries++];
    },
    position: () => last,
    reset() {
      tries = 0;
      proven = false;
      since = 0;
      last = 0;
    },
  };
}

/** Resolves when the phone is online, or with false after `limit` ms. */
export async function whenOnline(
  isOnline: () => Promise<boolean>,
  stopped: () => boolean,
  limit = 180_000,
  step = 2000,
): Promise<boolean> {
  const end = Date.now() + limit;
  while (!stopped()) {
    if (await isOnline().catch(() => true)) return true;
    if (Date.now() >= end) return false;
    await new Promise((resolve) => setTimeout(resolve, step));
  }
  return false;
}
