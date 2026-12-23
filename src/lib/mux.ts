import { DeviceEventEmitter, NativeModules, Platform } from "react-native";
import type { PlayableStream } from "./streams";

type K45MuxNative = {
  mux(videoUri: string, audioUri: string, outputUri: string): Promise<number>;
  appendFile?(sourceUri: string, targetUri: string): Promise<number>;
  download?(
    id: string,
    url: string,
    headers: Record<string, string>,
    destUri: string,
  ): Promise<number>;
  cancelDownload?(id: string): void;
};

let transferSeq = 0;

/** True when this build can download through the app's own network client. */
export const hasNativeDownload = () => !!native()?.download;

/**
 * Downloads a file through the same network client the player uses, so hosts
 * that only resolve over DNS-over-HTTPS download too. Rejects on abort.
 */
export async function downloadNative(
  url: string,
  headers: Record<string, string>,
  destUri: string,
  signal: AbortSignal,
  onProgress?: (written: number, total: number) => void,
): Promise<number> {
  const module = native();
  if (!module?.download) throw new Error("Native downloads are unavailable.");
  if (signal.aborted) throw new Error("Download cancelled");
  const id = `t${Date.now()}-${transferSeq++}`;
  const subscription = onProgress
    ? DeviceEventEmitter.addListener("K45DownloadProgress", (event: any) => {
        if (event?.id === id) onProgress(event.written, event.total);
      })
    : null;
  const onAbort = () => module.cancelDownload?.(id);
  signal.addEventListener("abort", onAbort);
  try {
    return await module.download(id, url, headers, destUri);
  } finally {
    subscription?.remove();
    signal.removeEventListener("abort", onAbort);
  }
}

/**
 * Appends `sourceUri` to `targetUri` natively and deletes the source.
 * Resolves false when this build has no native append (the caller then
 * copies through JS).
 */
export async function appendFileNative(
  sourceUri: string,
  targetUri: string,
): Promise<boolean> {
  const mux = native();
  if (!mux?.appendFile) return false;
  await mux.appendFile(sourceUri, targetUri);
  return true;
}

const native = (): K45MuxNative | null =>
  Platform.OS === "android"
    ? ((NativeModules as any).K45Mux as K45MuxNative | undefined) ?? null
    : null;

/** True when this build can join separate video and audio downloads. */
export const canMux = () => native() !== null;

/**
 * Joins a video-only file and an audio-only file (MPEG-TS or MP4) into one MP4
 * at `outputUri`, without re-encoding. Resolves with the duration in seconds.
 */
export async function muxAudioVideo(
  videoUri: string,
  audioUri: string,
  outputUri: string,
): Promise<number> {
  const mux = native();
  if (!mux) {
    throw new Error(
      "This video keeps its audio separate, and this app version cannot join them. Update the app and try again.",
    );
  }
  return mux.mux(videoUri, audioUri, outputUri);
}

export type CompanionAudio = { link: string; headers?: Record<string, string> };

const kindOf = (stream: PlayableStream): string =>
  String(stream.raw?.kind || "").toLowerCase();

const codecOf = (stream: PlayableStream): string =>
  String(stream.raw?.codec || "").toLowerCase();

/** AAC muxes into MP4 everywhere; take the best bitrate. */
const bestAudio = (streams: PlayableStream[]): PlayableStream | undefined =>
  streams
    .filter((s) => kindOf(s) === "audio")
    .sort((a, b) => {
      const aac = Number(codecOf(b).startsWith("mp4a")) - Number(codecOf(a).startsWith("mp4a"));
      if (aac) return aac;
      return (Number(b.raw?.bitrate) || 0) - (Number(a.raw?.bitrate) || 0);
    })[0];

const MUXABLE_VIDEO = /^(avc|hev|hvc)/;

/**
 * Prepares a stream list for downloading:
 * - audio-only entries are dropped (they are joined to video, not offered),
 * - each video-only file gets the best audio-only file as its companion,
 *   or is dropped when there is no audio to join or the codec cannot be
 *   put into an MP4 on this device,
 * - video-only HLS variants are dropped: the full master playlist covers
 *   them, with audio.
 */
export function prepareDownloadStreams(streams: PlayableStream[]): PlayableStream[] {
  const audio = bestAudio(streams);
  const out: PlayableStream[] = [];
  for (const stream of streams) {
    const kind = kindOf(stream);
    if (kind === "audio") continue;
    if (kind === "video") {
      if (!audio || !canMux()) continue;
      const codec = codecOf(stream);
      if (codec && !MUXABLE_VIDEO.test(codec)) continue;
      out.push({
        ...stream,
        // It downloads with sound now, so drop the "(video)" marker.
        server: stream.server.replace(/\s*\(video\)\s*$/i, ""),
        companionAudio: {
          link: audio.link,
          headers: audio.headers,
          size: Number(audio.raw?.size) || undefined,
        },
      });
      continue;
    }
    if (
      stream.format === "hls" &&
      /video only/i.test(String(stream.raw?.tag || ""))
    ) {
      continue;
    }
    out.push(stream);
  }
  return out;
}
