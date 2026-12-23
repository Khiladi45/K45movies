// Providers whose listing pages carry no posters (e.g. 1TamilMV) still know
// the release name, so missing thumbnails are backfilled from TMDB by title.
//
// Backfill must never block rendering: on networks where TMDB is blocked or
// slow, waiting for lookups made Home sit on skeletons indefinitely. Callers
// get the list immediately and receive the poster-enriched list via onUpdate.

import { createMMKV } from "react-native-mmkv";
import { tmdbConfigured, searchTmdb, tmdbImage } from "./tmdbApi";
import { fuzzyTitleScore } from "./fuzzy";

const mmkv = createMMKV();
const STORE_KEY = "k45-poster-cache-v1";
const STORE_LIMIT = 800;
/** A title TMDB does not know yet is looked up again after this long. */
const MISS_TTL_MS = 24 * 60 * 60_000;

const cache = new Map<string, string | null>();
try {
  const saved = JSON.parse(mmkv.getString(STORE_KEY) || "[]") as [
    string,
    string | null,
    number,
  ][];
  for (const [key, poster, at] of saved) {
    if (poster || Date.now() - at < MISS_TTL_MS) cache.set(key, poster);
  }
} catch {}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
const saveSoon = () => {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    const now = Date.now();
    const entries = [...cache.entries()]
      .slice(-STORE_LIMIT)
      .map(([key, poster]) => [key, poster, now]);
    mmkv.set(STORE_KEY, JSON.stringify(entries));
  }, 1500);
};
const pending = new Map<string, Promise<string | null>>();

const MAX_LOOKUPS = 60;
const CONCURRENCY = 6;
const NETWORK_FAILURE_LIMIT = 3;
const COOLDOWN_MS = 5 * 60_000;

let consecutiveFailures = 0;
let cooldownUntil = 0;

// "The Odyssey - [Multi Lang] [BluRay]", "Leo (2023) Tamil 1080p" and
// "Alpha.2026.Hindi.WEB-DL" all have to become just the film's name.
const RELEASE_WORDS =
  /\b(hdrip|web-?rip|web-?dl|hdtv|hdtc|hdts|hdcam|camrip|dvd-?(rip|scr)|b[rd]-?rip|blu-?ray|pre-?dvd|proper|true web|x26[45]|hevc|aac|esubs?|dual audio|multi audio|(hindi|tamil|telugu|malayalam|kannada|english)\s+dub(bed)?|dubbed|uncut|org)\b.*$/i;

const nameOf = (title: string) => {
  const raw = String(title || "");
  const cleaned = raw
    .replace(/^\s*(download|watch)\s+/i, "")
    .replace(/[._]+(?=\S)/g, " ")
    .replace(/\s*\(\d{4}\).*$/, "")
    .replace(/[\[({].*$/, "")
    .replace(/\s+\d{3,4}p.*$/i, "")
    .replace(RELEASE_WORDS, "")
    .replace(/\bS\d{1,2}\s*(E\d.*)?$/i, "")
    .replace(/\bseason\s*\d+.*$/i, "")
    .replace(/(?<=\S)\s+(?:19\d{2}|20[0-3]\d)\b.*$/, "")
    .replace(/[\s\-–|:]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return cleaned || raw.trim();
};

// Some sites put the year only in the address (/page-12-Leo-2023-Tamil/).
const yearOf = (title: string, link?: string) =>
  title?.match(/\((19\d{2}|20[0-3]\d)\)/)?.[1] ||
  title?.match(/\S\s+(19\d{2}|20[0-3]\d)\b/)?.[1] ||
  link?.match(/-(19\d{2}|20[0-3]\d)[-/]/)?.[1];

const cacheKey = (title: string, link?: string) =>
  `${nameOf(title).toLowerCase()}|${yearOf(title, link) || ""}`;

async function lookupPoster(
  title: string,
  link?: string,
  signal?: AbortSignal,
): Promise<string | null> {
  const name = nameOf(title);
  if (!name) return null;

  const results = await searchTmdb(name, signal);
  const year = yearOf(title, link);
  let best: { poster: string | null; title: string; year: string } | null = null;
  let bestScore = 0;
  for (const item of results.slice(0, 8)) {
    let score = fuzzyTitleScore(name, item.title || item.originalTitle);
    if (year && item.year) {
      score += Math.abs(Number(year) - Number(item.year)) <= 1 ? 0.2 : -0.3;
    }
    if (!item.poster) score -= 0.5;
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }
  if (!best || bestScore < 0.6) return null;
  return tmdbImage(best.poster, "w342");
}

/** The TMDB poster for a provider's title, or null when there is none. */
export function posterFor(
  title: string,
  link?: string,
  signal?: AbortSignal,
): Promise<string | null> {
  if (!tmdbConfigured() || Date.now() < cooldownUntil) return Promise.resolve(null);
  const key = cacheKey(title, link);
  if (cache.has(key)) return Promise.resolve(cache.get(key) ?? null);

  const inflight = pending.get(key);
  if (inflight) return inflight;

  const task = lookupPoster(title, link, signal)
    .then((poster) => {
      cache.set(key, poster);
      saveSoon();
      consecutiveFailures = 0;
      return poster;
    })
    .catch((error) => {
      // A cancelled lookup (navigation / provider switch) is not a TMDB
      // outage and must not open the circuit.
      if (!signal?.aborted) {
        consecutiveFailures += 1;
        if (consecutiveFailures >= NETWORK_FAILURE_LIMIT) {
          cooldownUntil = Date.now() + COOLDOWN_MS;
        }
      }
      return null;
    })
    .finally(() => {
      pending.delete(key);
    });

  pending.set(key, task);
  return task;
}

const withCachedPosters = (posts: any[]) =>
  posts.map((post) => {
    if (!post || post.image) return post;
    const poster = cache.get(cacheKey(post.title, post.link));
    return poster ? { ...post, image: poster } : post;
  });

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type FillOptions = {
  /** How long to wait for fresh lookups before returning. 0 = immediate. */
  waitMs?: number;
  /** Called with the poster-enriched list once background lookups finish. */
  onUpdate?: (posts: any[]) => void;
};

export const fillMissingPosters = async (
  posts: any[],
  signal?: AbortSignal,
  options: FillOptions = {},
): Promise<any[]> => {
  if (!Array.isArray(posts) || posts.length === 0 || !tmdbConfigured()) {
    return posts;
  }

  const initial = withCachedPosters(posts);
  if (Date.now() < cooldownUntil) return initial;

  const seen = new Set<string>();
  const queue = initial
    .filter((post) => post && !post.image)
    .filter((post) => {
      const key = cacheKey(post.title, post.link);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, MAX_LOOKUPS);

  if (queue.length === 0) return initial;

  let cursor = 0;
  const run = Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
      while (cursor < queue.length) {
        const post = queue[cursor++];
        await posterFor(post.title, post.link, signal);
      }
    }),
  ).then(() => {
    options.onUpdate?.(withCachedPosters(posts));
  });

  if (!options.waitMs) return initial;
  await Promise.race([run, delay(options.waitMs)]);
  return withCachedPosters(posts);
};
