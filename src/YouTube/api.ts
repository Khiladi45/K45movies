import { executeProvider, providerApi } from "@/lib/providerApi";
import { normalizeStreams, type PlayableStream } from "@/lib/streams";
import { Directory, File, Paths } from "expo-file-system";
import type { SubtitleCue } from "@/lib/subtitles";
import {
  buildManifest,
  codecOrder,
  dashLabels,
  dashParts,
  narrowPlaylist,
  playlistLabels,
  nearestLabel,
  type DashPart,
} from "./manifest";
import { useYtPrefsStore } from "./prefs";
import type { YtCommentsPage, YtDownloadOption, YtHomeTab, YtQuality, YtVideo, YtWatch } from "./types";

/** The bundled YouTube provider. It ships with the app, so it is always there. */
export const YT_PROVIDER = "youtube";

/**
 * Home tabs. Each mixes its topics in a new order on every refresh; "home" also
 * draws on what was watched (see recommend.ts).
 */
export const HOME_TABS: YtHomeTab[] = [
  {
    key: "home",
    label: "Home",
    personal: true,
    topics: [
      "tamil movie trailer",
      "tamil songs",
      "tamil news",
      "tech news",
      "telugu songs",
      "movie review",
      "malayalam songs",
      "cricket highlights",
      "gadget review",
      "hindi songs",
      "tamil comedy",
      "movie scenes",
      "korean drama",
      "gaming",
      "science",
      "cooking recipe",
      "motivation",
      "bike review",
      "vlog",
      "interview",
      "documentary",
      "hollywood trailer",
      "football highlights",
      "travel",
      "live concert",
      "short film",
      "podcast",
      "how it is made",
    ],
  },
  {
    key: "trending",
    label: "Trending",
    topics: ["tamil", "trending today", "official trailer", "official video song", "india", "highlights", "viral", "teaser"],
  },
  {
    key: "music",
    label: "Music",
    topics: ["tamil songs", "official music video", "telugu songs", "hindi songs", "malayalam songs", "english songs", "live performance", "lofi mix", "anirudh", "ar rahman", "ilaiyaraaja hits", "k-pop"],
  },
  { key: "live", label: "Live", fresh: false, topics: ["live {sp:EgJAAQ==}", "news live {sp:EgJAAQ==}", "gaming live {sp:EgJAAQ==}", "music live {sp:EgJAAQ==}", "cricket live {sp:EgJAAQ==}"] },
  {
    key: "movies",
    label: "Movies",
    topics: ["official trailer", "tamil movie", "movie review tamil", "hollywood movie", "movie explained tamil", "behind the scenes", "telugu movie trailer", "hindi movie trailer"],
  },
  {
    key: "gaming",
    label: "Gaming",
    topics: ["gaming", "gta", "minecraft", "bgmi", "free fire", "gameplay walkthrough", "esports highlights", "game trailer"],
  },
  {
    key: "news",
    label: "News",
    topics: ["tamil news", "india news", "world news", "tech news", "business news", "sports news"],
  },
  {
    key: "comedy",
    label: "Comedy",
    topics: ["tamil comedy", "stand up comedy", "funny videos", "comedy scenes", "prank", "telugu comedy", "parody"],
  },
];

const idFromLink = (link: string): string => {
  const match = String(link || "").match(
    /(?:v=|\/shorts\/|\/embed\/|youtu\.be\/)([A-Za-z0-9_-]{11})/,
  );
  return match ? match[1] : "";
};

/**
 * Maps one provider post to a YtVideo. Reads the structured fields the API now
 * returns; an older provider bundle that only sends `tag` ("Channel • 1M views")
 * still works through the fallback.
 */
export function toVideo(post: any): YtVideo | null {
  if (!post || typeof post.link !== "string" || !post.title) return null;
  const id = post.videoId || idFromLink(post.link);
  if (!id) return null;

  let channelName = post.channelName || "";
  let views = post.views || "";
  if (!channelName && typeof post.tag === "string") {
    const [channel, count] = post.tag.split(" • ");
    channelName = channel || "";
    views = views || count || "";
  }

  const isShort =
    typeof post.isShort === "boolean" ? post.isShort : /\/shorts\//.test(post.link);

  return {
    id,
    title: String(post.title),
    link: post.link,
    image: thumbnailOf(id, post.image, !!post.isShort),
    channelName,
    channelAvatar: post.channelAvatar || undefined,
    views,
    publishedTime: post.publishedTime || "",
    duration: post.duration || post.cornerTag || "",
    aspectRatio: Number(post.aspectRatio) || (isShort ? 9 / 16 : 16 / 9),
    isShort,
    isLive: !!post.isLive,
  };
}

const dedupe = (videos: (YtVideo | null)[]): YtVideo[] => {
  const seen = new Set<string>();
  const out: YtVideo[] = [];
  for (const video of videos) {
    if (!video || seen.has(video.id)) continue;
    seen.add(video.id);
    out.push(video);
  }
  return out;
};

async function fetchPosts(
  query: string,
  page: number,
  signal?: AbortSignal,
): Promise<YtVideo[]> {
  const raw = await providerApi.getPosts(YT_PROVIDER, query, page, signal);
  return dedupe((Array.isArray(raw) ? raw : []).map(toVideo));
}

/** Regular videos for a Home tab or a search (Shorts live in their own shelf). */
export async function fetchVideos(
  query: string,
  page = 1,
  signal?: AbortSignal,
): Promise<YtVideo[]> {
  return (await fetchPosts(query, page, signal)).filter((v) => !v.isShort);
}

export async function fetchShorts(
  query: string,
  page = 1,
  signal?: AbortSignal,
): Promise<YtVideo[]> {
  const q = /#shorts\b/i.test(query) ? query : `#shorts ${query}`;
  return (await fetchPosts(q, page, signal)).filter((v) => v.isShort);
}

/** Videos YouTube relates to this one. */
export async function fetchRelated(videoId: string, signal?: AbortSignal): Promise<YtVideo[]> {
  const raw: any = await executeProvider(YT_PROVIDER, "posts", "getRelated", { videoId }, signal);
  return dedupe((Array.isArray(raw) ? raw : []).map(toVideo)).filter((v) => !v.isShort);
}

/** YouTube's own Shorts chain: what plays after a Short, or its next batch. */
export async function fetchShortsAfter(
  from: { videoId?: string; token?: string },
  signal?: AbortSignal,
): Promise<{ items: YtVideo[]; token?: string }> {
  const raw: any = await executeProvider(
    YT_PROVIDER,
    "posts",
    "getShortsFeed",
    { videoId: from.videoId, continuation: from.token },
    signal,
  );
  return {
    items: dedupe((Array.isArray(raw?.posts) ? raw.posts : []).map(toVideo)),
    token: raw?.continuation || undefined,
  };
}

/** The automatic mix that starts from a video. */
export async function fetchMix(
  videoId: string,
  signal?: AbortSignal,
): Promise<{ title: string; videos: YtVideo[] }> {
  const raw: any = await executeProvider(YT_PROVIDER, "posts", "getMix", { videoId }, signal);
  const videos = dedupe((Array.isArray(raw?.posts) ? raw.posts : []).map(toVideo));
  // YouTube makes mixes for music only; other videos go on with related ones.
  if (videos.length < 5) {
    const known = new Set(videos.map((v) => v.id));
    const related = await fetchRelated(videoId, signal);
    videos.push(...related.filter((v) => !v.isLive && !known.has(v.id)));
  }
  return { title: String(raw?.title || "Mix"), videos };
}

/** The video a channel streams live now; undefined while it is off the air. */
export async function fetchLive(channelId: string, signal?: AbortSignal): Promise<string | undefined> {
  const raw: any = await executeProvider(YT_PROVIDER, "posts", "getLive", { channelId }, signal);
  return raw?.videoId || undefined;
}

/** One of YouTube's result pages, its Shorts apart. `token` leads to the next. */
export async function fetchSearchPage(
  query: string,
  token?: string,
  signal?: AbortSignal,
): Promise<{ videos: YtVideo[]; shorts: YtVideo[]; token?: string }> {
  const raw: any = await executeProvider(
    YT_PROVIDER,
    "posts",
    "getSearch",
    { query, continuation: token },
    signal,
  );
  return {
    videos: dedupe((raw?.videos ?? []).map(toVideo)),
    shorts: dedupe((raw?.shorts ?? []).map(toVideo)),
    token: raw?.continuation,
  };
}

/** Live suggestions while typing (YouTube's own autocomplete, via the API). */
export async function fetchSuggestions(
  query: string,
  signal?: AbortSignal,
): Promise<string[]> {
  const text = query.trim();
  if (!text) return [];
  const raw: any = await executeProvider(
    YT_PROVIDER,
    "posts",
    "getSuggestions",
    { query: text },
    signal,
  );
  return (Array.isArray(raw) ? raw : []).map((v) => String(v)).filter(Boolean).slice(0, 10);
}

type WatchRaw = {
  title: string;
  channelName: string;
  channelAvatar: string;
  views: string;
  publishedTime: string;
  likes: string;
  description: string;
  commentsToken?: string;
  related: any[];
};

const watchCache = new Map<string, Promise<WatchRaw>>();
const WATCH_CACHE_MAX = 30;

/** Details of a video. Shared by its page and its comments. */
function fetchWatchRaw(videoId: string): Promise<WatchRaw> {
  const hit = watchCache.get(videoId);
  if (hit) return hit;
  const promise: Promise<WatchRaw> = executeProvider(YT_PROVIDER, "posts", "getWatch", {
    videoId,
  }) as any;
  watchCache.set(videoId, promise);
  if (watchCache.size > WATCH_CACHE_MAX) watchCache.delete(watchCache.keys().next().value!);
  promise.catch(() => watchCache.delete(videoId));
  return promise;
}

/** One page of comments, or of replies when `continuation` is a reply token. */
export async function fetchComments(
  link: string,
  continuation?: string,
  signal?: AbortSignal,
): Promise<YtCommentsPage> {
  if (!continuation) {
    continuation = await fetchWatchRaw(idFromLink(link)).then(
      (raw) => raw?.commentsToken,
      () => undefined,
    );
  }
  const raw: any = await executeProvider(
    YT_PROVIDER,
    "meta",
    "getComments",
    { link, continuation },
    signal,
  );
  return {
    comments: Array.isArray(raw?.comments) ? raw.comments : [],
    count: String(raw?.count || ""),
    continuation: raw?.continuation || undefined,
    sorts: Array.isArray(raw?.sorts) ? raw.sorts : [],
  };
}

export async function fetchWatch(
  video: YtVideo | undefined,
  link: string,
  signal?: AbortSignal,
): Promise<YtWatch> {
  const meta = await fetchWatchRaw(video?.id || idFromLink(link));
  const base: YtVideo =
    toVideo({
      title: meta.title || video?.title || "YouTube video",
      link,
      image: video?.image,
      videoId: video?.id,
      channelName: meta.channelName || video?.channelName,
      channelAvatar: meta.channelAvatar || video?.channelAvatar,
      views: meta.views || video?.views,
      publishedTime: meta.publishedTime || video?.publishedTime,
      duration: video?.duration,
      isShort: video?.isShort,
      isLive: video?.isLive,
      aspectRatio: video?.aspectRatio,
    }) ?? (video as YtVideo);
  return {
    video: base,
    description: meta.description || "",
    likes: meta.likes || "",
    related: dedupe((meta.related || []).map(toVideo)).filter((v) => v.id !== base.id),
  };
}

export type YtSource = {
  uri: string;
  type?: "m3u8" | "mpd";
  headers?: Record<string, string>;
  /** Height this source is fixed to; 0 when the player adapts. */
  label: number;
};

export type YtPlayback = {
  /** Heights the video can be fixed to, tallest first. */
  labels: number[];
  parts: DashPart[];
  /** The indexed files stop working early; `master` is what to play. */
  blocked?: boolean;
  master?: string;
  hls?: YtSource;
  files: YtSource[];
  captions: { title: string; language: string; uri: string }[];
  info?: { title: string; channelName: string; views: string; description: string; duration: number };
  at: number;
};

/**
 * Everything needed to play a video, from a single request. Deliberately no
 * probing: the player falls back to the next source on error instead.
 */
export async function fetchPlayback(link: string, signal?: AbortSignal): Promise<YtPlayback> {
  const streams = await fetchFastStreams(link, signal);
  const parts = dashParts(streams);
  const master = streams.find((s) => s.format === "hls" && !s.height);
  const muxed = streams.filter((s) => !s.raw?.kind && s.format === "mp4");
  const first: any = streams[0];
  const facts = streamFacts.get(streams);
  return {
    parts,
    // A live stream has no indexed files, only the playlist.
    labels: parts.length > 0 ? dashLabels(parts) : playlistLabels(facts?.master ?? ""),
    blocked: !!facts?.blocked,
    master: facts?.master,
    hls: master ? { uri: master.link, type: "m3u8", headers: master.headers, label: 0 } : undefined,
    files: muxed.map((s) => ({ uri: s.link, headers: s.headers, label: s.height || 0 })),
    captions: (Array.isArray(first?.subtitles) ? first.subtitles : [])
      .filter((c: any) => c?.uri)
      .map((c: any) => ({
        title: c.title || c.language || "Captions",
        language: c.language || "",
        uri: c.uri,
      })),
    info: first?.raw?.info,
    at: Date.now(),
  };
}

const manifestDir = () => {
  const dir = new Directory(Paths.cache, "yt-manifests");
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
};

/** Removes manifests of earlier runs; their links have expired. */
export function clearOldManifests() {
  try {
    const dir = new Directory(Paths.cache, "yt-manifests");
    if (dir.exists) dir.delete();
  } catch {}
}

function writeManifest(name: string, xml: string): string {
  const file = new File(manifestDir(), name);
  if (file.exists) file.delete();
  file.create();
  file.write(xml);
  return file.uri;
}

/**
 * Sources to try for a wanted height (0 = adapt), best first: indexed files,
 * then YouTube's own playlist, then the plain MP4.
 */
export function sourcesFor(playback: YtPlayback, videoId: string, wanted: number): YtSource[] {
  const out: YtSource[] = [];
  const label = wanted > 0 ? nearestLabel(playback.labels, wanted) : 0;
  if (playback.blocked && playback.master && wanted > 0) {
    try {
      const text = narrowPlaylist(playback.master, wanted);
      const name = `${videoId}-${wanted}-${playback.at}.m3u8`;
      if (text) out.push({ uri: writeManifest(name, text), type: "m3u8", label: label || wanted });
    } catch {}
  }
  if (playback.blocked && playback.hls) return [...out, playback.hls, ...playback.files];
  for (const codec of codecOrder(label)) {
    const xml = buildManifest(playback.parts, codec, label);
    if (!xml) continue;
    try {
      const name = `${videoId}-${codec}-${label}-${playback.at}.mpd`;
      out.push({ uri: writeManifest(name, xml), type: "mpd", label });
    } catch {}
    // One alternative codec is enough before falling back to the playlist.
    if (out.length === 2) break;
  }
  if (playback.hls) out.push(playback.hls);
  return [...out, ...playback.files];
}

/** Starts resolving a video so playback begins sooner. Never throws. */
export function prefetchStreams(link: string) {
  if (link) fetchFastStreams(link).catch(() => {});
}

/** A Short without its own picture has no large 16:9 one either, but always a first frame. */
const thumbnailOf = (id: string, image: string | undefined, isShort: boolean) =>
  isShort && (!image || /\/hq720\.jpg/.test(image))
    ? `https://i.ytimg.com/vi/${id}/frame0.jpg`
    : image || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

type StreamFacts = {
  /** YouTube serves only the first part of the indexed files. */
  blocked: boolean;
  /** Text of YouTube's playlist, loaded when it is going to be played. */
  master?: string;
};
const streamFacts = new WeakMap<PlayableStream[], StreamFacts>();

const within = <T,>(ms: number, job: Promise<T>): Promise<T | undefined> =>
  Promise.race([
    job.catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), ms)),
  ]);

/**
 * Now and then YouTube hands out indexed files that stop working after the
 * first minute: playback starts, then stalls for good. Their last bytes tell.
 * The check opens the connection the player needs anyway, so it costs one round
 * trip. For such a video its playlist, which always works, is loaded instead.
 */
async function inspectStreams(streams: PlayableStream[]) {
  const wanted = useYtPrefsStore.getState().quality || 1080;
  const parts = dashParts(streams);
  const label = nearestLabel(dashLabels(parts), wanted);
  const files = [
    parts.find((x) => x.label === label && x.mime.startsWith("video/")),
    parts.find((x) => x.mime.startsWith("audio/")),
  ].filter((x): x is DashPart => !!x);
  const refused = await within(
    1500,
    Promise.all(
      files.map(async ({ url }) => {
        const size = Number(url.match(/[?&]clen=(\d+)/)?.[1]) || 0;
        if (size < 2) return false;
        const answer = await fetch(url, { headers: { Range: `bytes=${size - 2}-${size - 1}` } });
        return answer.status === 403;
      }),
    ),
  );
  const facts: StreamFacts = { blocked: files.length < 2 || !!refused?.some(Boolean) };
  const playlist = streams.find((s) => s.format === "hls" && !s.height);
  if (facts.blocked && playlist) {
    facts.master = await within(
      2500,
      fetch(playlist.link, { headers: playlist.headers }).then((r) =>
        r.ok ? r.text() : Promise.reject(new Error(String(r.status))),
      ),
    );
  }
  streamFacts.set(streams, facts);
}

const fastCache = new Map<string, { at: number; promise: Promise<PlayableStream[]> }>();
const FAST_CACHE_MAX = 60;

function fetchFastStreams(link: string, signal?: AbortSignal): Promise<PlayableStream[]> {
  const hit = fastCache.get(link);
  if (hit && Date.now() - hit.at < STREAM_TTL) return hit.promise;
  const promise = (async () => {
    const raw: any = await executeProvider(
      YT_PROVIDER,
      "stream",
      "getStream",
      { link, type: "movie", provider: YT_PROVIDER, fast: true },
      signal,
    );
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.streams) ? raw.streams : [];
    if (list.length === 0) throw new Error("This video has no playable stream.");
    const streams = normalizeStreams(list);
    await inspectStreams(streams);
    return streams;
  })();
  fastCache.delete(link);
  fastCache.set(link, { at: Date.now(), promise });
  if (fastCache.size > FAST_CACHE_MAX) fastCache.delete(fastCache.keys().next().value!);
  promise.catch(() => fastCache.delete(link));
  return promise;
}

/** Forgets a video's links, so the next attempt asks YouTube again. */
export const forgetStreams = (link: string) => {
  fastCache.delete(link);
};

/** Timed lines of a caption track. */
export async function fetchCaptions(uri: string, signal?: AbortSignal): Promise<SubtitleCue[]> {
  const url = /[?&]fmt=/.test(uri) ? uri.replace(/fmt=\w+/, "fmt=json3") : `${uri}&fmt=json3`;
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`Captions failed (${response.status})`);
  return parseCaptionEvents(await response.json());
}

/** YouTube's caption JSON -> cues. Rolling auto-captions never overlap. */
export function parseCaptionEvents(data: any): SubtitleCue[] {
  const cues: SubtitleCue[] = [];
  for (const event of Array.isArray(data?.events) ? data.events : []) {
    if (!Array.isArray(event?.segs) || event.aAppend) continue;
    const text = event.segs.map((s: any) => s?.utf8 || "").join("").trim();
    if (!text) continue;
    const start = (Number(event.tStartMs) || 0) / 1000;
    cues.push({ start, end: start + (Number(event.dDurationMs) || 2000) / 1000, text });
  }
  for (let i = 0; i + 1 < cues.length; i++) {
    if (cues[i].end > cues[i + 1].start) cues[i].end = cues[i + 1].start;
  }
  return cues;
}

const STREAM_TTL = 1000 * 60 * 10;
const streamCache = new Map<string, { at: number; promise: Promise<PlayableStream[]> }>();

/** All streams of a video, normalised. Shared by playback, gear menu and downloads. */
export function fetchStreamList(
  link: string,
  signal?: AbortSignal,
): Promise<PlayableStream[]> {
  const hit = streamCache.get(link);
  if (hit && Date.now() - hit.at < STREAM_TTL) return hit.promise;
  const promise = (async () => {
    const raw: any = await providerApi.getStream(YT_PROVIDER, link, "movie", signal);
    const list = Array.isArray(raw) ? raw : Array.isArray(raw?.streams) ? raw.streams : [];
    return normalizeStreams(list);
  })();
  streamCache.set(link, { at: Date.now(), promise });
  promise.catch(() => streamCache.delete(link));
  return promise;
}

const isMuxedStream = (s: PlayableStream) =>
  !s.raw?.kind && !/video only/i.test(String(s.raw?.tag || ""));

/**
 * Qualities for the gear menu: heights the player can switch between on the
 * adaptive playlist (highest first). Single-track files are not included.
 */
export function qualitiesOf(streams: PlayableStream[]): YtQuality[] {
  const byHeight = new Map<number, YtQuality>();
  for (const s of streams) {
    const h = s.height || 0;
    if (!h || s.raw?.kind) continue;
    const muxed = isMuxedStream(s);
    const prev = byHeight.get(h);
    if (!prev) byHeight.set(h, { height: h, label: qualityName(h), muxed });
    else if (muxed) prev.muxed = true;
  }
  return [...byHeight.values()].sort((a, b) => b.height - a.height);
}

export const qualityName = (h: number) =>
  h >= 4320 ? "4320p · 8K" : h >= 2160 ? "2160p · 4K" : h >= 1440 ? "1440p · 2K" : `${h}p`;

const formatSize = (bytes: number) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1e6))} MB`;

/**
 * Everything the download sheet can offer, tallest first, one row per height:
 * a single audio+video file when one exists, otherwise a video-only MP4 paired
 * with the best audio-only MP4 (joined by the app after download).
 */
export function downloadOptions(streams: PlayableStream[]): YtDownloadOption[] {
  const audios = streams
    .filter((s) => s.raw?.kind === "audio" && Number(s.raw?.size) > 0)
    .sort((a, b) => (Number(b.raw.bitrate) || 0) - (Number(a.raw.bitrate) || 0));
  const bestAudio = audios.find((s) => /mp4a/i.test(String(s.raw?.codec))) || audios[0];

  const rows = new Map<number, YtDownloadOption>();
  // Merged pairs first, then a muxed file replaces them at the same height.
  const videos = streams.filter((s) => s.raw?.kind === "video" && Number(s.raw?.size) > 0 && s.height);
  for (const v of videos) {
    if (!bestAudio) break;
    const h = v.height as number;
    const prev = rows.get(h);
    // H.264 plays everywhere; AV1 only when nothing else exists at that height.
    const codecRank = (x: PlayableStream) => (/avc1/i.test(String(x.raw?.codec)) ? 0 : 1);
    if (prev && codecRank(prev.video) <= codecRank(v)) continue;
    const bytes = Number(v.raw.size) + Number(bestAudio.raw.size);
    const codec = /av01/i.test(String(v.raw?.codec)) ? "AV1" : "MP4";
    rows.set(h, {
      height: h,
      label: qualityName(h),
      detail: `${codec} · ${formatSize(bytes)}`,
      video: v,
      audio: bestAudio,
    });
  }
  for (const s of streams) {
    if (!isMuxedStream(s) || !s.height || s.format === "dash") continue;
    // HLS with a separate audio group can't be saved; only muxed MP4 or muxed HLS.
    if (rows.has(s.height) && rows.get(s.height)!.audio) {
      // Prefer the real file over a merge only when it's an MP4 of equal height.
      if (s.format !== "mp4") continue;
    }
    if (rows.has(s.height) && !rows.get(s.height)!.audio) continue;
    rows.set(s.height, {
      height: s.height,
      label: qualityName(s.height),
      detail: s.format === "mp4" ? "MP4" : "HLS",
      video: s,
    });
  }
  return [...rows.values()].sort((a, b) => b.height - a.height);
}

/** The master adaptive playlist (Auto), when the provider returned one. */
export const masterStream = (streams: PlayableStream[]): PlayableStream | undefined =>
  streams.find((s) => s.format === "hls" && !s.height);
