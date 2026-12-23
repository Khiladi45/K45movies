import { createMMKV } from "react-native-mmkv";
import {
  fetchRelated,
  fetchShorts,
  fetchShortsAfter,
  fetchVideos,
} from "./api";
import { useYtHistoryStore, useYtLikesStore, watchedRatio } from "./history";
import { useYtHiddenStore, useYtSearchStore, useYtSubsStore } from "./store";
import type { YtHomeTab, YtVideo } from "./types";

// What the Home and Shorts feeds show. YouTube's signed-in feeds need an
// account, so the app builds its own from the same ingredients: videos YouTube
// relates to what was watched and liked, new uploads from favourite channels
// and searches, and what is trending now. Everything stays on the device.

const mmkv = createMMKV();

/** Seeded random numbers, so one feed stays the same while it is scrolled. */
export function randomFrom(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** One from each list in turn, so no source dominates. */
export function interleave<T>(lists: T[][]): T[] {
  const out: T[] = [];
  const longest = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < longest; i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}

// ---- videos already offered ------------------------------------------------

/** Remembers what was shown, so a refresh brings something else. */
class SeenList {
  private ids: string[];
  private set: Set<string>;
  private timer: ReturnType<typeof setTimeout> | null = null;
  constructor(
    private key: string,
    private limit: number,
  ) {
    try {
      this.ids = JSON.parse(mmkv.getString(key) || "[]");
    } catch {
      this.ids = [];
    }
    this.set = new Set(this.ids);
  }
  has(id: string) {
    return this.set.has(id);
  }
  add(ids: string[]) {
    for (const id of ids) {
      if (this.set.has(id)) continue;
      this.set.add(id);
      this.ids.push(id);
    }
    while (this.ids.length > this.limit) this.set.delete(this.ids.shift()!);
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      mmkv.set(this.key, JSON.stringify(this.ids));
    }, 1000);
  }
}

const shownVideos = new SeenList("k45-yt-shown-videos", 400);
const watchedShorts = new SeenList("k45-yt-watched-shorts", 800);

export const markShortWatched = (id: string) => watchedShorts.add([id]);

// ---- interests -------------------------------------------------------------

/** Newest results of the week by views, today's by views, and the week's best. */
const FRESH_FILTERS = ["CAMSBAgDEAE=", "CAMSBAgCEAE=", "EgQIAxAB"];

const isHidden = (v: YtVideo) => useYtHiddenStore.getState().isHidden(v);

/** Watched and liked videos to branch out from; recent and finished ones first. */
function videoSeeds(random: () => number): YtVideo[] {
  const history = useYtHistoryStore.getState().items.filter((v) => !v.isShort).slice(0, 40);
  const liked = useYtLikesStore.getState().liked.filter((v) => !v.isShort).slice(0, 20);
  const scored = [
    ...history.map((v, i) => ({
      v: v as YtVideo,
      score: (1 - i / 60) * (0.5 + watchedRatio(v) * 0.5) * (0.35 + random()),
    })),
    ...liked.map((v) => ({ v, score: 0.9 * (0.35 + random()) })),
  ].sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  return scored.map((s) => s.v).filter((v) => !seen.has(v.id) && !!seen.add(v.id));
}

/** Channels and searches the user keeps coming back to. */
function interestQueries(random: () => number): string[] {
  const counts = new Map<string, number>();
  for (const v of useYtHistoryStore.getState().items.slice(0, 80)) {
    if (v.channelName) counts.set(v.channelName, (counts.get(v.channelName) || 0) + 1);
  }
  const channels = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12)
    .map(([name]) => name);
  const subs = useYtSubsStore.getState().channels.slice(0, 20);
  const searches = useYtSearchStore.getState().recent.slice(0, 8).map((r) => r.term);
  return shuffled([...new Set([...subs, ...channels, ...searches])], random);
}

// ---- Home ------------------------------------------------------------------

export type HomeCursor = { page: number };
type HomeSession = {
  random: () => number;
  topics: string[];
  queries: string[];
  seeds: YtVideo[];
  shown: Set<string>;
  /** Answers that came too late for their page; the next one shows them. */
  late: Promise<YtVideo[]>[];
  /** Videos this feed already offered, to branch out from when it runs low. */
  pool: YtVideo[];
};

const homeSessions = new Map<string, HomeSession>();

function homeSession(tab: YtHomeTab, session: number): HomeSession {
  const key = `${tab.key}:${session}`;
  let state = homeSessions.get(key);
  if (!state) {
    const random = randomFrom(session + tab.key.length * 7919);
    state = {
      random,
      topics: shuffled(tab.topics, random),
      queries: tab.personal ? interestQueries(random) : [],
      seeds: tab.personal ? videoSeeds(random) : [],
      shown: new Set(),
      late: [],
      pool: [],
    };
    homeSessions.set(key, state);
    if (homeSessions.size > 12) homeSessions.delete(homeSessions.keys().next().value!);
  }
  return state;
}

/** How long a page waits for its other sources once one has something new. */
const PAGE_GRACE = 350;
/** New videos that make an answer worth showing on its own. */
const ENOUGH_NEW = 6;

/**
 * The answers that are in shortly after the first one, so a slow search does
 * not hold up the page. The others go to `late`. Fails when all sources do.
 */
async function firstAnswers(
  jobs: Promise<YtVideo[]>[],
  late: Promise<YtVideo[]>[],
  isNew: (video: YtVideo) => boolean,
): Promise<YtVideo[][]> {
  const lists: (YtVideo[] | null)[] = jobs.map(() => null);
  const tracked = jobs.map((job, i) =>
    job.then(
      (videos) => {
        lists[i] = videos;
      },
      () => {
        lists[i] = [];
      },
    ),
  );
  await Promise.any(jobs.map((job) => job.then((v) => v.filter(isNew).length >= ENOUGH_NEW || Promise.reject())))
    .then(() => Promise.race([Promise.all(tracked), new Promise((r) => setTimeout(r, PAGE_GRACE))]))
    // Nothing new from any source: use what there is, or report the failure.
    .catch(async () => {
      await Promise.all(tracked);
      await Promise.any(jobs).catch(() => {
        throw new Error("Couldn't load videos");
      });
    });
  lists.forEach((list, i) => {
    if (list === null) late.push(jobs[i].catch(() => []));
  });
  return lists.filter((list): list is YtVideo[] => list !== null);
}

/**
 * Page `page` of a Home tab. Mixes sources so that a new user sees what is
 * trending, and the feed turns personal as the history grows. It never ends:
 * once seeds run out it branches out from the videos it already showed.
 */
export async function loadHomePage(
  tab: YtHomeTab,
  session: number,
  page: number,
  signal?: AbortSignal,
): Promise<YtVideo[]> {
  const state = homeSession(tab, session);
  const { random } = state;
  const topic = (n: number) => {
    const name = state.topics[n % state.topics.length];
    const depth = Math.floor(n / state.topics.length) + 1;
    const filter = tab.fresh === false ? "" : ` {sp:${FRESH_FILTERS[(n + session) % FRESH_FILTERS.length]}}`;
    return fetchVideos(`${name}${filter}`, depth, signal);
  };

  const jobs: Promise<YtVideo[]>[] = [];
  const takeSeed = () => {
    const seed = state.seeds.shift() || (page > 0 && state.pool.length > 0
      ? state.pool.splice(Math.floor(random() * state.pool.length), 1)[0]
      : undefined);
    if (seed) jobs.push(fetchRelated(seed.id, signal));
  };
  if (tab.personal) {
    takeSeed();
    if (state.seeds.length > 0) takeSeed();
    const query = state.queries.shift();
    if (query) jobs.push(fetchVideos(`${query} {sp:EgQIBBAB}`, 1, signal));
  }
  let n = page * 3;
  while (jobs.length < (tab.personal ? 4 : 3)) jobs.push(topic(n++));

  const watched = new Set(useYtHistoryStore.getState().items.slice(0, 60).map((v) => v.id));
  const isNew = (v: YtVideo) =>
    !shownVideos.has(v.id) && !state.shown.has(v.id) && !watched.has(v.id) && !isHidden(v);
  const lists = (await firstAnswers([...state.late.splice(0), ...jobs], state.late, isNew)).map(
    // The same seed gives the same list; a new order keeps it from looking so.
    (list) => shuffled(list, random),
  );
  const unique = interleave(lists).filter((v) => {
    if (state.shown.has(v.id) || watched.has(v.id) || isHidden(v)) return false;
    state.shown.add(v.id);
    return true;
  });
  // Prefer what earlier refreshes did not show, unless too little is left.
  const fresh = unique.filter((v) => !shownVideos.has(v.id));
  const result =
    fresh.length >= 8 ? fresh : [...fresh, ...unique.filter((v) => shownVideos.has(v.id))];
  shownVideos.add(result.slice(0, 24).map((v) => v.id));
  state.pool.push(...result.slice(0, 6));
  return result;
}

// ---- Shorts ----------------------------------------------------------------

export type ShortsCursor = { token?: string; seed?: string; page: number };
export type ShortsPage = { items: YtVideo[]; next: ShortsCursor };

const SHORTS_TOPICS = [
  "trending", "tamil comedy", "funny", "tamil songs", "movie scenes", "cricket",
  "telugu comedy", "malayalam", "tech", "satisfying", "cooking", "dance",
  "hindi comedy", "gaming", "facts", "football", "travel", "animals", "status",
];

const RESERVE_KEY = "k45-yt-shorts-reserve";
const RESERVE_TTL = 12 * 60 * 60_000;

/** Unwatched Shorts kept for the next start, so it opens without a wait. */
export function saveShortsReserve(items: YtVideo[]) {
  const unseen = items.filter((v) => !watchedShorts.has(v.id)).slice(0, 12);
  if (unseen.length >= 3) {
    mmkv.set(RESERVE_KEY, JSON.stringify({ at: Date.now(), items: unseen }));
  }
}

function takeShortsReserve(): YtVideo[] {
  try {
    const saved = JSON.parse(mmkv.getString(RESERVE_KEY) || "null");
    mmkv.remove(RESERVE_KEY);
    if (!saved || Date.now() - saved.at > RESERVE_TTL) return [];
    return (saved.items as YtVideo[]).filter((v) => !watchedShorts.has(v.id));
  } catch {
    return [];
  }
}

/** A Short to start from: something the user watched or liked lately. */
function shortSeed(random: () => number): string | undefined {
  const watched = useYtHistoryStore
    .getState()
    .items.filter((v) => v.isShort)
    // One swiped away at once says little about what the user likes.
    .filter((v) => watchedRatio(v) > 0.4 || v.position > 8)
    .slice(0, 15);
  const liked = useYtLikesStore.getState().liked.filter((v) => v.isShort).slice(0, 15);
  const pool = [...watched, ...liked, ...liked];
  return pool[Math.floor(random() * pool.length)]?.id;
}

const unseenShorts = (items: YtVideo[]) =>
  items.filter((v) => !watchedShorts.has(v.id) && !isHidden(v));

/**
 * The next batch of Shorts. Follows YouTube's own "what comes next" chain from
 * a Short the user enjoyed, and starts a new chain every few batches so the
 * feed keeps following what is being watched now.
 */
export async function loadShorts(
  cursor: ShortsCursor,
  signal?: AbortSignal,
): Promise<ShortsPage> {
  const random = Math.random;
  if (cursor.page === 0 && !cursor.seed) {
    const reserve = takeShortsReserve();
    if (reserve.length >= 3) {
      return { items: reserve, next: { page: 1, seed: shortSeed(random) || reserve[0].id } };
    }
  }
  const seed = cursor.seed || shortSeed(random);
  const chainEnds = cursor.page > 0 && cursor.page % 4 === 0;

  let batch: { items: YtVideo[]; token?: string } = { items: [] };
  try {
    if (cursor.token && !chainEnds) {
      batch = await fetchShortsAfter({ token: cursor.token }, signal);
    } else if (seed) {
      batch = await fetchShortsAfter({ videoId: seed }, signal);
    }
  } catch (error) {
    if (signal?.aborted) throw error;
  }
  let items = unseenShorts(batch.items);
  if (items.length < 4) {
    // First use, or the chain ran dry: this week's popular Shorts on a topic.
    const topic = SHORTS_TOPICS[Math.floor(random() * SHORTS_TOPICS.length)];
    const found = await fetchShorts(`#shorts ${topic} {sp:EgIIAw==}`, 1, signal).catch(
      () => [] as YtVideo[],
    );
    const known = new Set(items.map((v) => v.id));
    items = [...items, ...shuffled(unseenShorts(found), random).filter((v) => !known.has(v.id))];
  }
  if (items.length === 0 && cursor.page === 0) {
    items = await fetchShorts("#shorts trending", 1, signal);
  }
  const last = items[items.length - 1]?.id;
  return {
    items,
    next: { page: cursor.page + 1, token: batch.token, seed: shortSeed(random) || last || seed },
  };
}
