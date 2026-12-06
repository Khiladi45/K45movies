import { isAbsolute, relative } from "node:path";
import type { LocalMetadata, LocalTrack } from "../lib/local-video-types";

export class LocalVideoError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export function assertLocalRequest(request: Request) {
  const url = new URL(request.url);
  const host = request.headers.get("host") ?? url.host;
  if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d{1,5})?$/i.test(host) || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new LocalVideoError("Local Videos is available only on this computer through localhost.", 403);
  }
  // Next.js may normalize request.url to localhost while preserving the browser's Host.
  const expectedOrigin = new URL(url.protocol + "//" + host).origin;
  const origin = request.headers.get("origin");
  if ((origin && origin !== expectedOrigin) || request.headers.get("sec-fetch-site") === "cross-site" ||
      (request.method !== "GET" && request.method !== "HEAD" && origin !== expectedOrigin)) {
    throw new LocalVideoError("Local video requests must come from this website on localhost.", 403);
  }
}

export function insideRoot(root: string, file: string) {
  const path = relative(root, file);
  return path !== ".." && !path.startsWith("..\\") && !path.startsWith("../") && !isAbsolute(path);
}

export function byteRange(header: string | null, size: number) {
  if (!header) return { start: 0, end: size - 1 };
  const range = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!range || (!range[1] && !range[2])) throw new LocalVideoError("Invalid byte range.", 416);
  const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
  const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= size) throw new LocalVideoError("Byte range is outside the file.", 416);
  return { start, end };
}

type ProbeStream = { index: number; codec_type?: string; codec_name?: string; width?: number; height?: number; tags?: { language?: string; title?: string }; disposition?: { default?: number; attached_pic?: number } };
export function videoMetadata(probe: { format?: { duration?: string }; streams?: ProbeStream[] }): LocalMetadata {
  const streams = probe.streams ?? [];
  const video = streams.find((stream) => stream.codec_type === "video" && !stream.disposition?.attached_pic);
  if (!video) throw new LocalVideoError("This file has no video track.", 422);
  const duration = Number(probe.format?.duration);
  if (!Number.isFinite(duration) || duration <= 0 || duration > 7 * 24 * 3600) throw new LocalVideoError("The file has no supported playback duration.", 422);
  const tracks = (type: string): LocalTrack[] => streams.filter((stream) => stream.codec_type === type).map((stream) => ({
    index: stream.index, language: stream.tags?.language ?? "und", codec: stream.codec_name ?? "unknown", default: !!stream.disposition?.default,
    label: [stream.tags?.title || stream.tags?.language || `Track ${stream.index}`, stream.codec_name?.toUpperCase()].filter(Boolean).join(" · "),
    supported: type !== "subtitle" || ["subrip", "ass", "ssa", "webvtt", "mov_text", "text"].includes(stream.codec_name ?? ""),
  }));
  return { duration, width: video.width ?? 0, height: video.height ?? 0, videoCodec: video.codec_name ?? "unknown", audio: tracks("audio"), subtitles: tracks("subtitle") };
}

export const segmentSeconds = 6;
export function vodPlaylist(duration: number, url: (index: number) => string) {
  const count = Math.ceil(duration / segmentSeconds);
  const lines = ["#EXTM3U", "#EXT-X-VERSION:3", `#EXT-X-TARGETDURATION:${segmentSeconds}`, "#EXT-X-MEDIA-SEQUENCE:0", "#EXT-X-PLAYLIST-TYPE:VOD", "#EXT-X-INDEPENDENT-SEGMENTS"];
  for (let index = 0; index < count; index++) lines.push(`#EXTINF:${Math.min(segmentSeconds, duration - index * segmentSeconds).toFixed(3)},`, url(index));
  return [...lines, "#EXT-X-ENDLIST", ""].join("\n");
}
