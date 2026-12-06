import "server-only";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { LocalVideoError } from "./local-video-utils";

const requireBinary = createRequire(import.meta.url);
let active = 0;
const queue: (() => void)[] = [];
async function acquire(signal: AbortSignal) {
  signal.throwIfAborted();
  if (active >= 2) {
    if (queue.length >= 12) throw new LocalVideoError("Local conversion is busy. Try again in a moment.", 503);
    await new Promise<void>((resolve, reject) => {
      const start = () => { signal.removeEventListener("abort", abort); resolve(); };
      const abort = () => {
        const index = queue.indexOf(start);
        if (index >= 0) queue.splice(index, 1);
        reject(signal.reason);
      };
      queue.push(start);
      signal.addEventListener("abort", abort, { once: true });
    });
  } else active++;
  if (signal.aborted) { release(); signal.throwIfAborted(); }
}
function release() {
  const next = queue.shift();
  if (next) next();
  else active--;
}

export async function mediaTool(tool: "probe" | "convert", args: string[], signal: AbortSignal, limit = 32 * 1024 * 1024, timeout = 60000) {
  const combined = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
  try { await acquire(combined); }
  catch (error) {
    if (combined.aborted) throw new LocalVideoError(signal.aborted ? "Local playback request was cancelled." : "Local conversion queue timed out.", signal.aborted ? 499 : 504);
    throw error;
  }
  try {
    const executable: string = tool === "probe" ? process.env.K45_FFPROBE_PATH || requireBinary("ffprobe-static").path : process.env.K45_FFMPEG_PATH || requireBinary("ffmpeg-static");
    if (!executable) throw new LocalVideoError("FFmpeg tools are unavailable. Run npm ci or configure K45_FFMPEG_PATH and K45_FFPROBE_PATH.", 503);
    return await new Promise<Buffer>((resolve, reject) => {
      const child = spawn(executable, args, { windowsHide: true, stdio: ["ignore", "pipe", "pipe"], signal: combined });
      const parts: Buffer[] = [];
      let size = 0;
      let diagnostic = "";
      let failure: Error | undefined;
      child.stdout.on("data", (part: Buffer) => {
        size += part.length;
        if (size > limit) {
          failure = new LocalVideoError("Local media output exceeded its memory limit.", 413);
          child.kill();
        } else parts.push(part);
      });
      child.stderr.on("data", (part: Buffer) => { diagnostic = (diagnostic + part.toString()).slice(-3000); });
      child.on("error", (error) => { failure = error; });
      child.once("close", (code) => {
        if (combined.aborted) reject(new LocalVideoError(signal.aborted ? "Local playback request was cancelled." : "Local media conversion timed out. Try a lower playback resolution.", signal.aborted ? 499 : 504));
        else if (failure) reject(new LocalVideoError(failure.message, 503));
        else if (code !== 0) reject(new LocalVideoError(`Local ${tool === "probe" ? "inspection" : "conversion"} failed. ${diagnostic.trim()}`, 422));
        else resolve(Buffer.concat(parts));
      });
    });
  } finally { release(); }
}
