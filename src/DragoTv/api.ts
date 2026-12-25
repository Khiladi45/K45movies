import { executeProvider } from "@/lib/providerApi";
import { usePlayerStore } from "@/store/usePlayerStore";
import {
  DRAGO_TV_PROVIDERS,
  classifyChannel,
  normalizeChannelTitle,
  providerInfo,
  type DragoTvProviderId,
  type TvChannel,
  type TvProviderStatus,
} from "./providers";

export type DragoTvLoadResult = {
  channels: TvChannel[];
  statuses: Record<DragoTvProviderId, TvProviderStatus>;
  loadedAt: number;
};

const CACHE_TTL_MS = 3 * 60 * 1000;
let cachedResult: DragoTvLoadResult | null = null;
let inflightLoad: Promise<DragoTvLoadResult> | null = null;

function emptyStatuses(): Record<DragoTvProviderId, TvProviderStatus> {
  const out = {} as Record<DragoTvProviderId, TvProviderStatus>;
  for (const p of DRAGO_TV_PROVIDERS) {
    out[p.id] = { id: p.id, status: "loading", count: 0, tamilCount: 0, indiaCount: 0 };
  }
  return out;
}

function toTvChannel(
  raw: any,
  providerId: DragoTvProviderId,
  forceIndia = false,
): TvChannel | null {
  const title = String(raw?.title || "").trim();
  const link = String(raw?.link || "").trim();
  if (!title || !link) return null;
  const tag = String(raw?.tag || "").trim();
  const image = String(raw?.image || "").trim();
  const info = providerInfo(providerId);
  const meta = classifyChannel(title, tag, providerId, forceIndia);
  return {
    key: `${providerId}:${normalizeChannelTitle(title) || title.toLowerCase()}`,
    title,
    image,
    link,
    tag,
    providerId,
    providerName: info.shortName,
    ...meta,
  };
}

async function fetchSimpleProvider(
  providerId: DragoTvProviderId,
  signal?: AbortSignal,
): Promise<TvChannel[]> {
  const posts = await executeProvider(
    providerId,
    "posts",
    "getPosts",
    { filter: "live", page: 1, providerValue: providerId },
    signal,
  );
  if (!Array.isArray(posts)) return [];
  const forceIndia = providerId === "JioTvplus" || providerId === "PlayZTV";
  const out: TvChannel[] = [];
  for (const p of posts) {
    const ch = toTvChannel(p, providerId, forceIndia);
    if (ch) out.push(ch);
  }
  return out;
}

async function fetchLiveTgTv(signal?: AbortSignal): Promise<TvChannel[]> {
  const posts = await executeProvider(
    "liveTgTv",
    "posts",
    "getPosts",
    { filter: "all", page: 1, providerValue: "liveTgTv" },
    signal,
  );
  if (!Array.isArray(posts)) return [];
  const out: TvChannel[] = [];
  for (const p of posts) {
    const ch = toTvChannel(p, "liveTgTv", false);
    if (ch) out.push(ch);
  }
  return out;
}

/**
 * Fetches maximum Indian, Tamil, and sports channels from `liveTv` across its
 * richest catalogs in parallel.
 */
async function fetchLiveTvMax(signal?: AbortSignal): Promise<TvChannel[]> {
  const slices: { filter: string; pages: number; forceIndia: boolean }[] = [
    { filter: "sunxt:all", pages: 2, forceIndia: true },
    { filter: "playbox:all", pages: 3, forceIndia: true },
    { filter: "tvgarden:in", pages: 3, forceIndia: true },
    { filter: "iptvorg:country:in", pages: 3, forceIndia: true },
    { filter: "dangal:all", pages: 1, forceIndia: true },
    { filter: "clown:IN", pages: 2, forceIndia: true },
    { filter: "sports:all", pages: 2, forceIndia: false },
  ];

  const tasks: Promise<{ items: any[]; forceIndia: boolean }>[] = [];
  for (const slice of slices) {
    for (let page = 1; page <= slice.pages; page++) {
      tasks.push(
        executeProvider(
          "liveTv",
          "posts",
          "getPosts",
          { filter: slice.filter, page, providerValue: "liveTv" },
          signal,
        ).then((res) => ({
          items: Array.isArray(res) ? res : [],
          forceIndia: slice.forceIndia,
        })),
      );
    }
  }

  const settled = await Promise.allSettled(tasks);
  const out: TvChannel[] = [];
  for (const r of settled) {
    if (r.status !== "fulfilled") continue;
    for (const p of r.value.items) {
      const ch = toTvChannel(p, "liveTv", r.value.forceIndia);
      if (ch) out.push(ch);
    }
  }
  return out;
}

function dedupeAndSort(all: TvChannel[]): TvChannel[] {
  const map = new Map<string, TvChannel>();
  for (const ch of all) {
    const norm = normalizeChannelTitle(ch.title);
    const dedupKey = norm || ch.title.toLowerCase();
    const existing = map.get(dedupKey);
    if (!existing) {
      map.set(dedupKey, ch);
      continue;
    }
    // Prefer higher priority, then channel with a valid image logo.
    if (
      ch.priority > existing.priority ||
      (ch.priority === existing.priority && !existing.image && ch.image)
    ) {
      map.set(dedupKey, ch);
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.priority !== a.priority) return b.priority - a.priority;
    const aHasImg = a.image ? 0 : 1;
    const bHasImg = b.image ? 0 : 1;
    if (aHasImg !== bHasImg) return aHasImg - bHasImg;
    return a.title.localeCompare(b.title);
  });
}

export function getCachedDragoTv(): DragoTvLoadResult | null {
  return cachedResult;
}

export async function loadAllDragoTv(force = false): Promise<DragoTvLoadResult> {
  if (!force && cachedResult && Date.now() - cachedResult.loadedAt < CACHE_TTL_MS) {
    return cachedResult;
  }
  if (!force && inflightLoad) return inflightLoad;

  inflightLoad = (async () => {
    const statuses = emptyStatuses();
    const tasks: { id: DragoTvProviderId; run: () => Promise<TvChannel[]> }[] = [
      { id: "JioTvplus", run: () => fetchSimpleProvider("JioTvplus") },
      { id: "PlayZTV", run: () => fetchSimpleProvider("PlayZTV") },
      { id: "liveTv", run: () => fetchLiveTvMax() },
      { id: "CricfyProvider", run: () => fetchSimpleProvider("CricfyProvider") },
      { id: "Sportzx", run: () => fetchSimpleProvider("Sportzx") },
      { id: "liveTgTv", run: () => fetchLiveTgTv() },
    ];

    const settled = await Promise.allSettled(tasks.map((t) => t.run()));
    const combined: TvChannel[] = [];

    settled.forEach((res, idx) => {
      const id = tasks[idx].id;
      if (res.status === "fulfilled") {
        const list = res.value;
        combined.push(...list);
        statuses[id] = {
          id,
          status: list.length > 0 ? "ok" : "error",
          count: list.length,
          tamilCount: list.filter((c) => c.isTamil).length,
          indiaCount: list.filter((c) => c.isIndia).length,
          ...(list.length === 0 ? { error: "No channels returned" } : {}),
        };
      } else {
        statuses[id] = {
          id,
          status: "error",
          count: 0,
          tamilCount: 0,
          indiaCount: 0,
          error: res.reason?.message || "Unavailable",
        };
      }
    });

    const result: DragoTvLoadResult = {
      channels: dedupeAndSort(combined),
      statuses,
      loadedAt: Date.now(),
    };
    cachedResult = result;
    return result;
  })().finally(() => {
    inflightLoad = null;
  });

  return inflightLoad;
}

/**
 * Resolves a channel's meta + stream via its owning provider and opens the
 * shared PlayerOverlay (including ClearKey DRM support for Android).
 */
export async function playDragoTvChannel(channel: TvChannel): Promise<{ ok: boolean; error?: string }> {
  try {
    const meta = await executeProvider(channel.providerId, "meta", "getMeta", {
      link: channel.link,
      provider: channel.providerId,
    });
    const streamLink =
      meta?.linkList?.[0]?.directLinks?.[0]?.link || channel.link;
    const streams = await executeProvider(
      channel.providerId,
      "stream",
      "getStream",
      {
        link: streamLink,
        type: "movie",
      },
    );
    if (!Array.isArray(streams) || streams.length === 0) {
      return { ok: false, error: "No playable stream found for this channel." };
    }
    usePlayerStore.getState().open(streams[0].link, streams, 0, {
      title: channel.title,
      poster: channel.image || meta?.poster || meta?.image || "",
      image: channel.image || meta?.image || "",
      link: channel.link,
      providerId: channel.providerId,
      type: "live",
      isSeries: false,
    });
    return { ok: true };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || "Unable to start live stream.",
    };
  }
}
