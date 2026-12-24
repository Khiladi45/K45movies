import { Directory, File, Paths } from "expo-file-system";
import { fetchPlayback, forgetStreams } from "@/YouTube/api";
import { buildAudioManifest, type DashPart } from "@/YouTube/manifest";
import { fetchStreamList } from "@/YouTube/api";
import { downloadFileExists } from "@/lib/localPlayback";
import { deleteDownload, startDownload, type StartResult } from "@/services/downloadManager";
import { useDownloadsStore, type DownloadJob } from "@/store/useDownloadsStore";
import { artwork } from "./parse";
import { bylineOf } from "./queue";
import { useMusicPrefs, type AudioQuality } from "./store";
import type { Song } from "./types";

export type AudioSource = {
  uri: string;
  type?: "mpd" | "m3u8";
  headers?: Record<string, string>;
  /** What the notification and lock screen show. */
  metadata: { title: string; artist: string; imageUri: string };
};

/** What the stream provider is asked for. */
const videoLink = (id: string) => `https://www.youtube.com/watch?v=${id}`;
/** Apart from the YouTube layout's link, so its video download is another job. */
export const songLink = (id: string) => `https://music.youtube.com/watch?v=${id}`;

/** The sound file for a quality, best first. */
export function rankAudio(parts: DashPart[], quality: AudioQuality): DashPart[] {
  const audio = parts.filter((p) => p.mime.startsWith("audio/"));
  const target = quality === "high" ? Infinity : quality === "normal" ? 128000 : 0;
  const distance = (p: DashPart) => (target === Infinity ? -p.bitrate : Math.abs(p.bitrate - target));
  return audio.sort((a, b) => distance(a) - distance(b));
}

const folder = () => {
  const dir = new Directory(Paths.cache, "music-manifests");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
};

/** Manifests of earlier runs point at expired links. */
export function clearManifests() {
  try {
    const dir = new Directory(Paths.cache, "music-manifests");
    if (dir.exists) dir.delete();
  } catch {}
}

const jobOf = (id: string) => useDownloadsStore.getState().jobs.find((j) => j.id === songLink(id));

/** Sources of a song, best first. A downloaded song needs no internet. */
export async function resolveSong(song: Song, fresh = false): Promise<AudioSource[]> {
  const metadata = {
    title: song.title,
    artist: bylineOf(song),
    imageUri: artwork(song.image, 544),
  };
  const job = jobOf(song.id);
  if (job?.status === "completed" && downloadFileExists(job)) return [{ uri: job.fileUri!, metadata }];

  const link = videoLink(song.id);
  if (fresh) forgetStreams(link);
  const playback = await fetchPlayback(link);
  const out: AudioSource[] = [];
  if (!playback.blocked) {
    for (const part of rankAudio(playback.parts, useMusicPrefs.getState().quality).slice(0, 2)) {
      const xml = buildAudioManifest(part);
      const file = new File(folder(), `${song.id}-${part.itag}-${playback.at}.mpd`);
      try {
        if (!file.exists) {
          file.create();
          file.write(xml);
        }
        out.push({ uri: file.uri, type: "mpd", metadata });
      } catch {}
    }
  }
  if (playback.hls) out.push({ uri: playback.hls.uri, type: "m3u8", headers: playback.hls.headers, metadata });
  for (const f of playback.files) out.push({ uri: f.uri, headers: f.headers, metadata });
  if (out.length === 0) throw new Error("No sound for this song");
  return out;
}

// ---- downloads ----

const isSongJob = (job: DownloadJob) => job.type === "music";

export const useSongJob = (id?: string) =>
  useDownloadsStore((s) => (id ? s.jobs.find((j) => j.id === songLink(id)) : undefined));

/** Songs of finished downloads. */
export const downloadedSongs = (jobs: DownloadJob[]): Song[] =>
  jobs.filter((j) => isSongJob(j) && j.status === "completed").map((j) => {
    const [title, artist = ""] = j.title.split(" — ");
    return {
      id: j.link.split("v=")[1] ?? j.link,
      title,
      artists: artist ? [{ name: artist }] : [],
      image: j.image ?? "",
    };
  });

/** Saves the sound of a song (AAC, which every phone plays). */
export async function downloadSong(song: Song): Promise<StartResult> {
  const old = jobOf(song.id);
  // A failed one starts over with fresh links.
  if (old && (old.status === "error" || old.status === "cancelled" || (old.status === "completed" && !downloadFileExists(old)))) {
    await deleteDownload(old.id);
  }
  const link = videoLink(song.id);
  let stream;
  try {
    const streams = await fetchStreamList(link);
    const audio = streams
      .filter((s) => s.raw?.kind === "audio" || (s.raw?.kind === "dash" && s.raw?.dash?.mime === "audio/mp4"))
      .filter((s) => /mp4a/i.test(String(s.raw?.codec ?? s.raw?.dash?.codecs)));
    const rate = (s: (typeof streams)[number]) => Number(s.raw?.bitrate ?? s.raw?.dash?.bitrate) || 0;
    audio.sort((a, b) => rate(b) - rate(a));
    stream = audio[0];
  } catch {}
  if (!stream) return { ok: false, error: "This song can't be downloaded right now." };
  return startDownload({
    link: songLink(song.id),
    sourceLink: link,
    title: `${song.title} — ${bylineOf(song)}`,
    providerId: "youtube",
    type: "music",
    image: artwork(song.image, 544),
    stream,
  });
}
