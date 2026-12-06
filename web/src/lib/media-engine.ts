import type Hls from "hls.js";
import type { Source } from "./catalog-types";

export type TrackOption = { label: string; language?: string };
export type MediaTracks = { levels: TrackOption[]; audio: TrackOption[]; captions: TrackOption[] };
export const emptyTracks: MediaTracks = { levels: [], audio: [], captions: [] };

type NativeAudioTrack = { label: string; language: string; enabled: boolean };
type NativeAudioTracks = ArrayLike<NativeAudioTrack> & EventTarget;
type NativeMedia = HTMLVideoElement & { audioTracks?: NativeAudioTracks };

export function attachMedia(video: HTMLVideoElement, source: Source, events: {
  tracks: (tracks: MediaTracks) => void;
  failed: (reason?: "format", diagnostic?: string) => void;
  startPosition?: number;
}) {
  let engine: Hls | undefined;
  let disposed = false;
  let networkRecovered = false;
  let initialAudio = 0;
  let nativeDefaultAudio: NativeAudioTrack | undefined;
  let mediaRecovered = false;
  const native = video as NativeMedia;
  const textTracks = () => Array.from(video.textTracks).filter((track) => track.kind === "subtitles" || track.kind === "captions");
  let working = true;

  function fail(reason?: "format", diagnostic?: string) {
    if (!disposed && working) { working = false; events.failed(reason, diagnostic); }
  }

  function update() {
    if (disposed) return;
    const nativeAudio = Array.from(native.audioTracks ?? []);
    nativeDefaultAudio ??= nativeAudio.find((track) => track.enabled) ?? nativeAudio[0];
    events.tracks({
      levels: engine?.levels.map(({ height, name }) => ({ label: height ? height + "p" : name || "HLS" })) ?? [],
      audio: engine?.audioTracks.map(({ name, lang }) => ({ label: name, language: lang })) ??
        nativeAudio.map(({ label, language }, i) => ({ label: label || language || "Track " + (i + 1), language })),
      captions: engine?.subtitleTracks.map(({ name, lang }) => ({ label: name, language: lang })) ??
        textTracks().map(({ label, language }, i) => ({ label: label || language || "Track " + (i + 1), language })),
    });
  }

  const nativeFailed = () => {
    const code = video.error?.code;
    const diagnostic = code === 4 ? "Codec or container unsupported by the browser." :
      code === 3 ? "The browser could not decode the media." : code ? "Browser media error " + code + "." : undefined;
    fail(code === 3 || code === 4 ? "format" : undefined, diagnostic);
  };
  video.addEventListener("error", nativeFailed);
  video.addEventListener("loadedmetadata", update);
  video.textTracks.addEventListener("addtrack", update);
  const nativeAudioTracks = native.audioTracks;
  nativeAudioTracks?.addEventListener("addtrack", update);
  nativeAudioTracks?.addEventListener("removetrack", update);

  async function load() {
    if (!source.hls) {
      video.src = source.url;
      return;
    }
    const { default: Hls } = await import("hls.js");
    if (disposed) return;
    if (Hls.isSupported()) {
      engine = new Hls({
        startPosition: Math.max(0, events.startPosition ?? 0),
        enableWorker: true, capLevelToPlayerSize: true, maxBufferLength: 22, maxMaxBufferLength: 45,
        backBufferLength: 30, maxBufferSize: 35 * 1024 * 1024, renderTextTracksNatively: true,
      });
      engine.on(Hls.Events.MEDIA_ATTACHED, () => engine?.loadSource(source.url));
      engine.on(Hls.Events.MANIFEST_PARSED, () => { initialAudio = Math.max(0, engine?.audioTrack ?? 0); update(); });
      engine.on(Hls.Events.AUDIO_TRACKS_UPDATED, update);
      engine.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, update);
      engine.on(Hls.Events.ERROR, (_, data) => {
        if (!data.fatal || !engine || disposed) return;
        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !networkRecovered) {
          networkRecovered = true;
          engine.startLoad(video.currentTime || -1);
        } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && !mediaRecovered) {
          mediaRecovered = true;
          engine.recoverMediaError();
        } else {
          const status = data.response?.code;
          fail(data.type === Hls.ErrorTypes.MEDIA_ERROR ? "format" : undefined,
            "HLS " + data.details + (status ? " · HTTP " + status : ""));
        }
      });
      engine.attachMedia(video);
    } else if (video.canPlayType("application/vnd.apple.mpegurl")) video.src = source.url;
    else fail("format", "HLS is unsupported in this browser.");
  }
  void load().catch(() => fail());

  return {
    fail,
    quality(index: number) { if (engine) engine.loadLevel = index; },
    audio(index: number) {
      if (engine) engine.audioTrack = index < 0 ? initialAudio : index;
      else {
        const tracks = Array.from(native.audioTracks ?? []);
        const selected = index >= 0 ? tracks[index] : tracks.find((track) => track === nativeDefaultAudio) ?? tracks[0];
        if (selected) tracks.forEach((track) => { track.enabled = track === selected; });
      }
    },
    cues(index: number) {
      if (index < 0) return [];
      const selected = engine?.subtitleTracks[index];
      const track = selected ? textTracks().find((item) => item.label === selected.name ||
        (!!selected.lang && item.language === selected.lang)) : textTracks()[index];
      if (!track) return [];
      if (track.mode !== "hidden") track.mode = "hidden";
      return Array.from(track.cues ?? []);
    },
    captions(index: number) {
      if (engine) {
        engine.subtitleTrack = index;
        engine.subtitleDisplay = false;
      } else textTracks().forEach((track, i) => { track.mode = i === index ? "hidden" : "disabled"; });
    },
    destroy() {
      disposed = true;
      video.removeEventListener("error", nativeFailed);
      video.removeEventListener("loadedmetadata", update);
      video.textTracks.removeEventListener("addtrack", update);
      nativeAudioTracks?.removeEventListener("addtrack", update);
      nativeAudioTracks?.removeEventListener("removetrack", update);
      engine?.destroy();
      video.removeAttribute("src");
      video.load();
    },
  };
}
