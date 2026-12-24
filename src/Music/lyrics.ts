import { fetchPlainLyrics } from "./api";
import { seconds } from "./queue";
import type { LyricLine, Lyrics, Song } from "./types";

/** "[01:02.50] words" lines, in order. */
export function parseLrc(text: string): LyricLine[] {
  const out: LyricLine[] = [];
  for (const line of text.split(/\r?\n/)) {
    const stamps = [...line.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (stamps.length === 0) continue;
    const words = line.replace(/\[[^\]]*\]/g, "").trim();
    for (const s of stamps) out.push({ at: Number(s[1]) * 60 + Number(s[2]), text: words });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Index of the line being sung, -1 before the first. */
export function lineAt(lines: LyricLine[], position: number): number {
  let found = -1;
  for (let i = 0; i < lines.length && lines[i].at <= position + 0.15; i++) found = i;
  return found;
}

/** "Hukum (From "Jailer") [Tamil]" -> "Hukum": what lyric sites file it under. */
export const plainTitle = (title: string) =>
  title.replace(/\s*[([](from|feat|ft|official|lyric|video|audio|tamil|telugu|hindi|malayalam|original)\b[^)\]]*[)\]]/gi, "").trim() || title;

/** Timed lyrics from LRCLIB (a free, open library), else YouTube Music's text. */
export async function fetchLyrics(song: Song, signal?: AbortSignal): Promise<Lyrics> {
  const length = seconds(song.duration);
  try {
    const query = new URLSearchParams({
      track_name: plainTitle(song.title),
      artist_name: song.artists[0]?.name ?? "",
    });
    const response = await fetch(`https://lrclib.net/api/search?${query.toString()}`, { signal });
    const list: any[] = response.ok ? await response.json() : [];
    // Another recording has other timing.
    const near = list.filter((x) => !length || Math.abs((x.duration || 0) - length) <= 3);
    const hit = near.find((x) => x.syncedLyrics) || near.find((x) => x.plainLyrics);
    if (hit) {
      return {
        synced: hit.syncedLyrics ? parseLrc(hit.syncedLyrics) : [],
        plain: hit.plainLyrics || "",
        source: "Lyrics from LRCLIB",
      };
    }
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  const { text, source } = await fetchPlainLyrics(song.id, signal);
  return { synced: [], plain: text, source };
}
