import type { Song } from "./types";

export type Repeat = "off" | "all" | "one";
export type Queue = {
  songs: Song[];
  index: number;
  /** Order before shuffling; empty while not shuffled. */
  original: Song[];
};

/** "3:20" -> 200 */
export const seconds = (clock?: string): number =>
  (clock || "").split(":").reduce((sum, x) => sum * 60 + (Number(x) || 0), 0);

export const bylineOf = (song: Song) => song.artists.map((a) => a.name).join(", ");

/** Where playback goes when a song ends (`auto`) or on Next. -1 = nowhere. */
export function nextIndex(q: Queue, repeat: Repeat, auto: boolean): number {
  if (q.songs.length === 0) return -1;
  if (auto && repeat === "one") return q.index;
  if (q.index + 1 < q.songs.length) return q.index + 1;
  return repeat === "all" ? 0 : -1;
}

const mix = <T,>(list: T[], random: () => number): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

/** The current song stays; everything else is mixed behind it. */
export function shuffleQueue(q: Queue, random: () => number = Math.random): Queue {
  const current = q.songs[q.index];
  if (!current) return q;
  const rest = q.songs.filter((_, i) => i !== q.index);
  return { songs: [current, ...mix(rest, random)], index: 0, original: q.songs };
}

/** Back to the order from before, still on the current song. */
export function unshuffleQueue(q: Queue): Queue {
  if (q.original.length === 0) return q;
  const current = q.songs[q.index];
  const known = new Set(q.original.map((s) => s.id));
  const songs = [...q.original, ...q.songs.filter((s) => !known.has(s.id))];
  return { songs, index: Math.max(0, songs.findIndex((s) => s.id === current?.id)), original: [] };
}

/** Puts songs right after the current one, moving them when already queued. */
export function insertNext(q: Queue, songs: Song[]): Queue {
  const current = q.songs[q.index];
  const adding = songs.filter((s) => s.id !== current?.id);
  const ids = new Set(adding.map((s) => s.id));
  const before = q.songs.slice(0, q.index).filter((s) => !ids.has(s.id));
  const after = q.songs.slice(q.index + 1).filter((s) => !ids.has(s.id));
  return {
    ...q,
    songs: [...before, ...(current ? [current] : []), ...adding, ...after],
    index: before.length,
  };
}

export function append(q: Queue, songs: Song[]): Queue {
  const known = new Set(q.songs.map((s) => s.id));
  const fresh = songs.filter((s) => !known.has(s.id) && !!known.add(s.id));
  return { ...q, songs: [...q.songs, ...fresh] };
}

/** Any song but the current one. */
export function removeAt(q: Queue, at: number): Queue {
  if (at === q.index || !q.songs[at]) return q;
  const gone = q.songs[at].id;
  return {
    songs: q.songs.filter((_, i) => i !== at),
    index: at < q.index ? q.index - 1 : q.index,
    original: q.original.filter((s) => s.id !== gone),
  };
}

/** Takes turns: one of each list, then the next of each. */
export function weave(lists: Song[][], skip: Set<string> = new Set()): Song[] {
  const seen = new Set(skip);
  const out: Song[] = [];
  for (let i = 0; lists.some((l) => i < l.length); i++) {
    for (const list of lists) {
      const song = list[i];
      if (song && !seen.has(song.id)) {
        seen.add(song.id);
        out.push(song);
      }
    }
  }
  return out;
}
