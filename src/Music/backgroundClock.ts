import { AppState } from "react-native";

// Android runs no JavaScript timers while the app is in the background, and
// React Native's fetch hands over every answer through one. Without help the
// links of the song after next would only arrive once the screen is on again.
// So while music plays in the background, short timers run at once and longer
// ones are checked on the player's progress events, which do arrive.

type Job = { run: () => void; at: number; native: any };

const jobs = new Map<number, Job>();
let lastId = 0;
/** Short timers since the last tick; an endless chain of them must not block. */
let burst = 0;
const MAX_BURST = 200;
const SHORT_MS = 20;

const fire = (id: number, clear: (id: any) => void) => {
  const job = jobs.get(id);
  if (!job) return;
  jobs.delete(id);
  clear(job.native);
  job.run();
};

let stop: (() => void) | null = null;
let clearNative: (id: any) => void = () => {};

/** Called on every progress event of the player. */
export function tick(now = Date.now()) {
  burst = 0;
  if (jobs.size === 0) return;
  for (const [id, job] of [...jobs]) if (job.at <= now) fire(id, clearNative);
}

/** Starts helping; returns a function that puts the normal timers back. */
export function startBackgroundClock(inBackground = () => AppState.currentState !== "active"): () => void {
  if (stop) return stop;
  const g = globalThis as any;
  const set = g.setTimeout;
  const clear = g.clearTimeout;
  clearNative = (id) => clear(id);
  g.setTimeout = (fn: any, ms = 0, ...args: any[]) => {
    if (typeof fn !== "function" || !inBackground()) return set(fn, ms, ...args);
    // Negative, so it is never mistaken for one of the system's.
    const id = --lastId;
    // The system's own timer stays set for when the app comes back first.
    jobs.set(id, { run: () => fn(...args), at: Date.now() + (ms || 0), native: set(() => fire(id, clear), ms) });
    if ((ms || 0) <= SHORT_MS && burst < MAX_BURST) {
      burst += 1;
      Promise.resolve().then(() => fire(id, clear));
    }
    return id;
  };
  g.clearTimeout = (id: any) => {
    const job = typeof id === "number" && id < 0 ? jobs.get(id) : undefined;
    if (!job) return clear(id);
    jobs.delete(id);
    clear(job.native);
  };
  const ours = g.setTimeout;
  stop = () => {
    stop = null;
    // Someone else may have wrapped it since; then leave theirs in place.
    if (g.setTimeout === ours) {
      g.setTimeout = set;
      g.clearTimeout = clear;
    }
  };
  return stop;
}
