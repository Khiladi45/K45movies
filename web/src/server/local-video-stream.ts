import "server-only";
import { extname } from "node:path";
import { inspectVideo, resolveLocalFile } from "./local-video-library";
import { LocalVideoError, segmentSeconds, vodPlaylist } from "./local-video-utils";
import { mediaTool } from "./local-video-tools";

const cache = new Map<string, Buffer>();
let cacheBytes = 0;
const cacheLimit = 128 * 1024 * 1024;
function remember(key: string, buffer: Buffer) {
  if (buffer.length > cacheLimit) return;
  if (cache.has(key)) { cacheBytes -= cache.get(key)!.length; cache.delete(key); }
  while (cacheBytes + buffer.length > cacheLimit) {
    const oldest = cache.keys().next().value!;
    cacheBytes -= cache.get(oldest)!.length;
    cache.delete(oldest);
  }
  cache.set(key, buffer);
  cacheBytes += buffer.length;
}

export async function compatibleLocalVideo(id: string, request: Request) {
  const info = await inspectVideo(id, request.signal);
  const { searchParams } = new URL(request.url);
  const audio = searchParams.has("audio") ? Number(searchParams.get("audio")) : info.defaultAudio;
  const height = Number(searchParams.get("height") || 0);
  if (!Number.isInteger(audio) || (audio !== -1 && !info.audio.some((track) => track.index === audio)) || ![0, 720, 1080].includes(height)) {
    throw new LocalVideoError("That audio track or playback resolution is unavailable.");
  }
  if (!searchParams.has("segment")) {
    const manifest = vodPlaylist(info.duration, (index) => {
      const query = new URLSearchParams({ op: "compatible", id, audio: String(audio), height: String(height), segment: String(index) });
      return "/api/local-videos?" + query;
    });
    return new Response(request.method === "HEAD" ? null : manifest, { headers: { "Content-Type": "application/vnd.apple.mpegurl", "Cache-Control": "private, no-store" } });
  }
  const segment = Number(searchParams.get("segment"));
  if (!Number.isInteger(segment) || segment < 0 || segment >= Math.ceil(info.duration / segmentSeconds)) throw new LocalVideoError("Segment is outside the movie timeline.", 416);
  const headers = { "Content-Type": "video/mp2t", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method === "HEAD") return new Response(null, { headers });
  const key = `${id}:${info.size}:${info.modified}:${audio}:${height}:${segment}`;
  let buffer = cache.get(key);
  if (buffer) { cache.delete(key); cache.set(key, buffer); }
  else {
    const { file } = await resolveLocalFile(id);
    const start = segment * segmentSeconds;
    const scale = height && info.height > height ? `scale=-2:${height}` : "scale=trunc(iw/2)*2:trunc(ih/2)*2";
    const args = ["-nostdin", "-v", "error", "-protocol_whitelist", "file,pipe", "-threads", "2", "-ss", String(start), "-i", file,
      "-t", String(Math.min(segmentSeconds, info.duration - start)), "-map", "0:V:0"];
    if (audio >= 0) args.push("-map", `0:${audio}`);
    args.push("-sn", "-dn", "-vf", scale, "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-threads", "2",
      "-pix_fmt", "yuv420p", "-force_key_frames", "expr:gte(t,n_forced*2)", "-c:a", "aac", "-ac", "2", "-b:a", "192k",
      "-output_ts_offset", String(start), "-mpegts_flags", "+resend_headers", "-muxdelay", "0", "-f", "mpegts", "pipe:1");
    buffer = await mediaTool("convert", args, request.signal);
    request.signal.throwIfAborted();
    remember(key, buffer);
  }
  return new Response(new Uint8Array(buffer), { headers });
}

export async function localSubtitle(id: string, request: Request) {
  const url = new URL(request.url);
  const { file, details } = await resolveLocalFile(id, true);
  const track = Number(url.searchParams.get("track"));
  const sidecar = [".srt", ".vtt", ".ass", ".ssa"].includes(extname(file).toLowerCase());
  if (!sidecar) {
    const info = await inspectVideo(id, request.signal);
    if (!url.searchParams.has("track") || !info.subtitles.some((entry) => entry.index === track && entry.supported)) throw new LocalVideoError("This subtitle track cannot be converted to text. Image subtitles require OCR or burn-in.", 415);
  }
  const headers = { "Content-Type": "text/vtt; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (request.method === "HEAD") return new Response(null, { headers });
  const key = `subtitle:${id}:${details.size}:${details.mtimeMs}:${sidecar ? "file" : track}`;
  let buffer = cache.get(key);
  if (!buffer) {
    buffer = await mediaTool("convert", ["-nostdin", "-v", "error", "-protocol_whitelist", "file,pipe", "-i", file, "-map", sidecar ? "0:s:0" : `0:${track}`, "-f", "webvtt", "pipe:1"], request.signal, 4 * 1024 * 1024, 30000);
    remember(key, buffer);
  }
  return new Response(new Uint8Array(buffer), { headers });
}
