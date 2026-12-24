import type { PlayableStream } from "@/lib/streams";

// YouTube's HLS needs three requests in a row before the first picture (master
// playlist, track playlists, segment): about 1.4 s. The same video is also
// offered as indexed files. A small DASH manifest that points at those lets the
// player fetch the picture directly, which takes about 0.2 s.

export type DashPart = {
  itag: number;
  mime: string;
  codecs: string;
  bitrate: number;
  width?: number;
  height?: number;
  fps?: number;
  /** YouTube's name for the size: 1080 even when the picture is 1920x804. */
  label?: number;
  sampleRate?: number;
  channels?: number;
  init: [number, number];
  index: [number, number];
  duration: number;
  url: string;
};

export type VideoCodec = "avc1" | "vp9" | "av01";

const escapeXml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const codecOf = (part: DashPart): VideoCodec | null => {
  if (/^avc1/i.test(part.codecs)) return "avc1";
  // Profile 2 is HDR, which most phones show washed out.
  if (/^vp0?9/i.test(part.codecs)) return /^vp09\.02/i.test(part.codecs) ? null : "vp9";
  if (/^av01/i.test(part.codecs)) return "av01";
  return null;
};

export const dashParts = (streams: PlayableStream[]): DashPart[] =>
  streams
    .filter((s) => s.raw?.kind === "dash" && s.raw?.dash)
    .map((s) => ({ ...s.raw.dash, url: s.link }));

const isVideo = (part: DashPart) => part.mime.startsWith("video/") && !!codecOf(part);

/** Heights a video can be played in, tallest first. */
export const dashLabels = (parts: DashPart[]): number[] =>
  [...new Set(parts.filter(isVideo).map((p) => p.label || 0))]
    .filter(Boolean)
    .sort((a, b) => b - a);

/** The wanted height, or the next lower one, or the lowest there is. */
export const nearestLabel = (labels: number[], wanted: number): number => {
  const sorted = [...labels].sort((a, b) => b - a);
  return sorted.find((l) => l <= wanted) ?? sorted[sorted.length - 1] ?? 0;
};

const bestAudio = (parts: DashPart[]): DashPart | undefined => {
  const byBitrate = (a: DashPart, b: DashPart) => b.bitrate - a.bitrate;
  const audio = parts.filter((p) => p.mime.startsWith("audio/"));
  return (
    audio.filter((p) => p.mime === "audio/mp4").sort(byBitrate)[0] || audio.sort(byBitrate)[0]
  );
};

function representation(part: DashPart): string {
  const size = part.height
    ? ` width="${part.width || 0}" height="${part.height}"${part.fps ? ` frameRate="${part.fps}"` : ""}`
    : part.sampleRate
      ? ` audioSamplingRate="${part.sampleRate}"`
      : "";
  return (
    `<Representation id="${part.itag}" codecs="${escapeXml(part.codecs)}" bandwidth="${part.bitrate || 1}"${size}>` +
    `<BaseURL>${escapeXml(part.url)}</BaseURL>` +
    `<SegmentBase indexRange="${part.index[0]}-${part.index[1]}">` +
    `<Initialization range="${part.init[0]}-${part.init[1]}"/></SegmentBase></Representation>`
  );
}

const adaptationSet = (id: number, parts: DashPart[]) =>
  `<AdaptationSet id="${id}" mimeType="${parts[0].mime}" contentType="${parts[0].mime.split("/")[0]}" ` +
  `subsegmentAlignment="true" subsegmentStartsWithSAP="1">${parts.map(representation).join("")}</AdaptationSet>`;

/**
 * A manifest for one height (`label` > 0) or, with `label` 0, for every height
 * of one codec so the player can adapt. Null when that codec cannot serve it.
 */
export function buildManifest(
  parts: DashPart[],
  codec: VideoCodec,
  label: number,
  maxAuto = 1080,
): string | null {
  const audio = bestAudio(parts);
  if (!audio) return null;
  const family = parts
    .filter((p) => codecOf(p) === codec)
    .filter((p) => (label > 0 ? p.label === label : (p.label || 0) <= maxAuto))
    .sort((a, b) => b.bitrate - a.bitrate);
  if (family.length === 0) return null;
  const video = label > 0 ? [family[0]] : family;
  const duration = Math.max(video[0].duration || 0, audio.duration || 0);
  if (!(duration > 0)) return null;
  return (
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" profiles="urn:mpeg:dash:profile:isoff-on-demand:2011" ` +
    `type="static" mediaPresentationDuration="PT${duration.toFixed(3)}S" minBufferTime="PT1.5S">` +
    `<Period>${adaptationSet(0, video)}${adaptationSet(1, [audio])}</Period></MPD>`
  );
}

/** A manifest with sound only, for Dragon Music. */
export const buildAudioManifest = (audio: DashPart): string =>
  `<?xml version="1.0" encoding="UTF-8"?>` +
  `<MPD xmlns="urn:mpeg:dash:schema:mpd:2011" profiles="urn:mpeg:dash:profile:isoff-on-demand:2011" ` +
  `type="static" mediaPresentationDuration="PT${(audio.duration || 0).toFixed(3)}S" minBufferTime="PT1.5S">` +
  `<Period>${adaptationSet(0, [audio])}</Period></MPD>`;

/**
 * Codecs to try for a height, best first. From 1080p up VP9 carries the same
 * picture in about a third of the data, so it starts sooner and stalls less.
 */
export const codecOrder = (label: number): VideoCodec[] =>
  label >= 1080 ? ["vp9", "avc1", "av01"] : ["avc1", "vp9", "av01"];

/** Heights of YouTube's own playlist, tallest first, by their 16:9 name. */
export const playlistLabels = (master: string): number[] =>
  [
    ...new Set(
      [...master.matchAll(/RESOLUTION=(\d+)x(\d+)/g)].map(([, w, h]) => {
        const label = Math.max(Math.min(+w, +h), Math.round((Math.max(+w, +h) * 9) / 16));
        // 854x480 and 426x240 are a pixel off.
        return [2160, 1440, 1080, 720, 480, 360, 240, 144].find((l) => Math.abs(l - label) < 4) ?? label;
      }),
    ),
  ].sort((a, b) => b - a);

/**
 * YouTube's own playlist narrowed to one height, so playback starts in the
 * wanted quality and never switches. Null when the playlist has no pictures.
 */
export function narrowPlaylist(master: string, label: number): string | null {
  const lines = master.split(/\r?\n/);
  const variants: { label: number; codec: VideoCodec; bandwidth: number; audio: string; info: string; url: string }[] = [];
  lines.forEach((info, i) => {
    if (!info.startsWith("#EXT-X-STREAM-INF:")) return;
    const size = info.match(/RESOLUTION=(\d+)x(\d+)/);
    const url = lines[i + 1]?.trim();
    const codecs = info.match(/CODECS="([^"]+)"/)?.[1] ?? "";
    const codec = codecOf({ codecs: codecs.split(",")[0] } as DashPart);
    if (!size || !url || url.startsWith("#") || !codec || /VIDEO-RANGE=(PQ|HLG)/.test(info)) return;
    const [w, h] = [Number(size[1]), Number(size[2])];
    variants.push({
      // Wide and tall pictures go by their 16:9 size: 1920x804 is 1080p.
      label: Math.max(Math.min(w, h), Math.round((Math.max(w, h) * 9) / 16)),
      codec,
      bandwidth: Number(info.match(/[:,]BANDWIDTH=(\d+)/)?.[1]) || 0,
      audio: info.match(/AUDIO="([^"]+)"/)?.[1] ?? "",
      info,
      url,
    });
  });
  if (variants.length === 0) return null;
  // Sizes are a few pixels off at times (854x480 counts as 480).
  const near = nearestLabel(variants.map((v) => v.label), label + 8);
  const order = codecOrder(near);
  const best = variants
    .filter((v) => v.label === near)
    .sort((a, b) => order.indexOf(a.codec) - order.indexOf(b.codec) || b.bandwidth - a.bandwidth)[0];
  const audio = lines.filter(
    (l) => l.startsWith("#EXT-X-MEDIA:") && l.includes("TYPE=AUDIO") && l.includes(`GROUP-ID="${best.audio}"`),
  );
  return ["#EXTM3U", "#EXT-X-INDEPENDENT-SEGMENTS", ...audio, best.info, best.url, ""].join("\n");
}
