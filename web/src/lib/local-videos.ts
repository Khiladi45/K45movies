import type { Source } from "./catalog-types";
import type { LocalVideoInfo } from "./local-video-types";
import { useLibrary } from "./library";
import { usePlayback } from "./playback";
import { usePlayerPreferences } from "./player-preferences";

export function localUrl(op: string, id: string, extra: Record<string, string> = {}) {
  return "/api/local-videos?" + new URLSearchParams({ op, id, ...extra });
}

export async function localJson<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || `Local media returned HTTP ${response.status}.`);
  return result;
}

export function localSources(info: LocalVideoInfo, audio = info.defaultAudio, height = 0): Source[] {
  const subtitles = [
    ...info.subtitles.filter((track) => track.supported).map((track) => ({ label: track.label, language: track.language,
      url: localUrl("subtitle", info.id, { track: String(track.index) }) })),
    ...info.externalSubtitles.map((track) => ({ label: track.label, language: "und", url: localUrl("subtitle", track.id) })),
  ];
  const compatible: Source = {
    server: "Local compatibility", url: localUrl("compatible", info.id, { audio: String(audio), height: String(height) }), hls: true, subtitles,
    languages: info.audio.map((track) => track.language), format: "hls", quality: `${height || info.height}p`,
    local: { info, audio, height, compatibility: true },
  };
  if (!info.direct || audio !== info.defaultAudio || height !== 0) return [compatible];
  return [{ ...compatible, server: "Local file", url: localUrl("media", info.id), hls: false, format: /\.webm$/i.test(info.name) ? "webm" : "mp4",
    local: { info, audio, height, compatibility: false } }, compatible];
}

export async function openLocalVideo(id: string, signal: AbortSignal) {
  const info = await localJson<LocalVideoInfo>(localUrl("inspect", id), { signal });
  signal.throwIfAborted();
  const href = "/local?file=" + encodeURIComponent(id);
  const saved = useLibrary.getState().progress.find((entry) => entry.href === href);
  usePlayback.getState().open({
    target: { title: { title: info.name, href, layout: "provider", note: "Local video" },
      item: { provider: "local", ref: id, title: info.name, series: false }, episodes: [] },
    sources: localSources(info), index: 0, position: usePlayerPreferences.getState().resume ? saved?.position ?? 0 : 0,
  });
}
