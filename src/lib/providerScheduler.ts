/**
 * Orders provider calls so what the user is waiting for runs first.
 *
 * Providers parse HTML on the app's single JS thread. When the home screen
 * asked for every category row at once (17 for Vega), those parses queued up
 * and anything the user tapped — details, episodes, play — waited behind them:
 * getStream took twice as long while rows loaded in the background.
 *
 * - "user" calls (stream, meta, episodes, search) start immediately.
 * - "background" calls (catalog, home rows) run at most BACKGROUND_LIMIT at a
 *   time, in request order (top rows first), and none start while a user call
 *   is running.
 * - A queued call whose signal is aborted is dropped without ever running.
 */

type Priority = "user" | "background";

const BACKGROUND_LIMIT = 3;
const BACKGROUND_METHODS = new Set(["catalog", "getPosts"]);

/**
 * How long one provider call may run. NetMirror's first catalog has to sit
 * through a ~35s server-side session unlock, and warmup exists to run exactly
 * that unlock in the background, so both get more than the 30s default.
 */
export const executionTimeoutFor = (method: string): number =>
  method === "warmup" ? 90000 : method === "catalog" ? 60000 : 30000;

export const priorityOf = (method: string): Priority =>
  BACKGROUND_METHODS.has(method) ? "background" : "user";

type Job = {
  run: () => Promise<any>;
  resolve: (value: any) => void;
  reject: (error: any) => void;
  signal?: AbortSignal;
  onAbort?: () => void;
};

let userRunning = 0;
let backgroundRunning = 0;
const backgroundQueue: Job[] = [];

const pump = () => {
  while (
    userRunning === 0 &&
    backgroundRunning < BACKGROUND_LIMIT &&
    backgroundQueue.length > 0
  ) {
    const job = backgroundQueue.shift()!;
    if (job.onAbort) job.signal?.removeEventListener("abort", job.onAbort);
    if (job.signal?.aborted) {
      job.reject(new Error("canceled"));
      continue;
    }
    backgroundRunning++;
    job
      .run()
      .then(job.resolve, job.reject)
      .finally(() => {
        backgroundRunning--;
        pump();
      });
  }
};

export function scheduleProviderCall<T>(
  method: string,
  run: () => Promise<T>,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) return Promise.reject(new Error("canceled"));

  if (priorityOf(method) === "user") {
    userRunning++;
    return run().finally(() => {
      userRunning--;
      pump();
    });
  }

  return new Promise<T>((resolve, reject) => {
    const job: Job = { run, resolve, reject, signal };
    if (signal) {
      job.onAbort = () => {
        const index = backgroundQueue.indexOf(job);
        if (index !== -1) {
          backgroundQueue.splice(index, 1);
          reject(new Error("canceled"));
        }
      };
      signal.addEventListener("abort", job.onAbort, { once: true });
    }
    backgroundQueue.push(job);
    pump();
  });
}
