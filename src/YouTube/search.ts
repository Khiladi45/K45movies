import { fetchRelated, fetchSearchPage, fetchSuggestions } from "./api";
import type { YtVideo } from "./types";

/** YouTube's own "Type: Video" result filter. */
const ONLY_VIDEOS = "{sp:EgIQAQ==}";
/** New videos a page brings at least, so a short answer never looks like the end. */
const PAGE_MIN = 12;
const MAX_ROUNDS = 4;

export type SearchPage = { videos: YtVideo[]; shorts: YtVideo[]; more: boolean };

/** One result list of YouTube, read page by page. */
type Source = { query: string; token?: string; done: boolean };

type Session = {
  query: string;
  seen: Set<string>;
  sources: Source[];
  /** Searches YouTube suggests for this one, for when its own results run out. */
  next: string[] | null;
  /** Results to branch out from after that. */
  pool: YtVideo[];
};

const sessions = new Map<string, Session>();

const newSession = (query: string): Session => ({
  query,
  seen: new Set(),
  sources: [
    { query, done: false },
    { query: `${query} ${ONLY_VIDEOS}`, done: false },
  ],
  next: null,
  pool: [],
});

async function read(source: Source, signal?: AbortSignal) {
  const page = await fetchSearchPage(source.query, source.token, signal);
  source.token = page.token;
  source.done = !page.token;
  return page;
}

/**
 * Page `page` (from 0) of the results for a search. YouTube's pages can hold
 * four videos or none at all between Shorts, so a page here is filled from
 * several of them. When a search is used up it goes on with the searches
 * YouTube suggests for it, then with videos related to the results.
 */
export async function loadSearch(
  query: string,
  page: number,
  signal?: AbortSignal,
): Promise<SearchPage> {
  const key = query.trim().toLowerCase();
  let state = sessions.get(key);
  if (page === 0 || !state) {
    state = newSession(query.trim());
    sessions.delete(key);
    sessions.set(key, state);
    if (sessions.size > 8) sessions.delete(sessions.keys().next().value!);
  }
  const { seen, pool } = state;
  const videos: YtVideo[] = [];
  const shorts: YtVideo[] = [];
  const take = (from: YtVideo[], to: YtVideo[]) => {
    for (const v of from) {
      if (seen.has(v.id)) continue;
      seen.add(v.id);
      to.push(v);
    }
  };

  let failure: unknown;
  let failed = 0;
  for (let round = 0; round < MAX_ROUNDS && videos.length < PAGE_MIN; round++) {
    const open = state.sources.filter((s) => !s.done);
    if (open.length > 0) {
      const before = videos.length;
      const answers = await Promise.allSettled(open.map((s) => read(s, signal)));
      if (signal?.aborted) throw new Error("Search cancelled");
      let good = 0;
      for (const answer of answers) {
        if (answer.status === "rejected") {
          failure = answer.reason;
          continue;
        }
        good += 1;
        take(answer.value.videos, videos);
        take(answer.value.shorts, shorts);
      }
      if (good === 0 && ++failed >= 2) break;
      // Nothing new twice in a row: this search has shown what it has.
      if (good > 0 && videos.length === before && round > 0) open.forEach((s) => (s.done = true));
      continue;
    }
    if (state.next === null) {
      const same = state.query.toLowerCase();
      state.next = (await fetchSuggestions(state.query, signal).catch(() => [])).filter(
        (term) => term.toLowerCase() !== same,
      );
    }
    const term = state.next.shift();
    if (term) {
      state.sources = [{ query: `${term} ${ONLY_VIDEOS}`, done: false }];
      continue;
    }
    const seed = pool.shift();
    if (!seed) break;
    const related = await fetchRelated(seed.id, signal).catch((error) => {
      failure = error;
      return [] as YtVideo[];
    });
    take(related, videos);
  }

  if (videos.length === 0 && shorts.length === 0 && failure) throw failure;
  pool.push(...videos.slice(0, 4));
  const more =
    pool.length > 0 || state.sources.some((s) => !s.done) || !!state.next?.length;
  return { videos, shorts, more: more && (videos.length > 0 || shorts.length > 0) };
}
