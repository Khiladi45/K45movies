import { useQuery } from "@tanstack/react-query";
import { LocalProviderRunner } from "../services/LocalProviderRunner";
import { SandboxManager } from "../services/SandboxManager";
import { ProviderManager } from "../services/ProviderManager";
import { useProviderStore } from "../store/useProviderStore";
import { scheduleProviderCall } from "./providerScheduler";
import { PERF_LOGS } from "./perf";
import {
  setNetworkProvider,
  waitForNetworkWarmup,
  warmProvider,
} from "./networkWarmup";

// Statically bundled providers run in the app's JS thread. Anything not in the
// registry — a provider installed at runtime from GitHub — still has the
// WebView sandbox to fall back on.
export const executeProvider = (
  providerId: string,
  module: string,
  method: string,
  args: Record<string, any>,
  signal?: AbortSignal,
) => {
  // Opening a title's details is the moment before Play: open connections to
  // the sites this provider's streams came from last time, so the play chain
  // does not pay a fresh DNS + TCP + TLS handshake at each hop.
  if (method === "getMeta") warmProvider(providerId);
  const run = scheduleProviderCall(
    method,
    async () => {
      // The saved provider URLs must be in place before a bundle asks for
      // them, or it would start its own slow urls.json download.
      await waitForNetworkWarmup();
      setNetworkProvider(providerId);
      // Providers whose catalog the sandbox serves from a bundled copy run
      // there even when a local runner exists.
      return !SandboxManager.hasBundledCatalog(providerId, method) &&
        LocalProviderRunner.has(providerId)
        ? LocalProviderRunner.execute(providerId, module, method, args, signal)
        : SandboxManager.execute(providerId, module, method, args, signal);
    },
    signal,
  );
  if (!PERF_LOGS) return run;
  // Dev-only timing, to see which provider step is slow.
  const started = Date.now();
  const done = (outcome: string) =>
    console.log(`[perf] ${providerId}.${method} ${outcome} in ${Date.now() - started}ms`);
  return run.then(
    (value: any) => {
      done(Array.isArray(value) ? `ok(${value.length})` : "ok");
      return value;
    },
    (error: any) => {
      done(`failed: ${error?.message || error}`);
      throw error;
    },
  );
};

/**
 * Providers whose site hands out a session only after a slow server-side
 * check. All NetMirror providers share one session, so warming any of them
 * readies them all.
 */
const SESSION_PROVIDERS = [
  "netflix",
  "primeVideo",
  "hotstar",
  "disneyPlus",
  "marvel",
  "pixar",
  "starWars",
];
const warmedSessions = new Map<string, number>();
const SESSION_WARM_COOLDOWN_MS = 10 * 60 * 1000;

const runWarmup = (providerId: string) => {
  const last = warmedSessions.get(providerId) ?? 0;
  if (Date.now() - last < SESSION_WARM_COOLDOWN_MS) return;
  warmedSessions.set(providerId, Date.now());
  // Straight to the engine, not through the scheduler: an unlock can take
  // ~35s and must not hold a home-row slot or block user calls.
  const run = LocalProviderRunner.has(providerId)
    ? LocalProviderRunner.execute(providerId, "catalog", "warmup", {})
    : SandboxManager.execute(providerId, "catalog", "warmup", {});
  run.then(
    (ready) => {
      if (PERF_LOGS) console.log(`[perf] ${providerId}.warmup -> ${ready}`);
    },
    () => warmedSessions.delete(providerId),
  );
};

/**
 * Starts the slow session unlock in the background: at launch for an
 * installed NetMirror provider, and whenever the user switches to one. The
 * home page and the first video then find a ready session instead of waiting.
 */
export const warmProviderSession = (activeProvider?: string) => {
  const { installedProviders } = useProviderStore.getState();
  const target =
    activeProvider && SESSION_PROVIDERS.includes(activeProvider)
      ? activeProvider
      : SESSION_PROVIDERS.find((id) => installedProviders.includes(id));
  if (!target || !installedProviders.includes(target)) return;
  runWarmup(target);
};

export const useProviders = () => {
  return useQuery({
    queryKey: ["providers"],
    queryFn: () => ProviderManager.fetchAvailableProviders(),
  });
};

export const providerApi = {
  getCatalog: (providerId: string, signal?: AbortSignal) =>
    executeProvider(providerId, "catalog", "catalog", {}, signal),

  getPosts: (
    providerId: string,
    filter: string,
    page: number = 1,
    signal?: AbortSignal,
  ) =>
    executeProvider(
      providerId,
      "posts",
      "getPosts",
      {
        filter,
        page,
        providerValue: providerId,
      },
      signal,
    ),

  getMeta: (providerId: string, link: string, signal?: AbortSignal) =>
    executeProvider(
      providerId,
      "meta",
      "getMeta",
      {
        link,
        provider: providerId,
      },
      signal,
    ),

  getEpisodes: (providerId: string, url: string, signal?: AbortSignal) =>
    executeProvider(
      providerId,
      "episodes",
      "getEpisodes",
      {
        url,
        provider: providerId,
      },
      signal,
    ),

  getStream: (
    providerId: string,
    link: string,
    type: string = "movie",
    signal?: AbortSignal,
  ) =>
    executeProvider(
      providerId,
      "stream",
      "getStream",
      {
        link,
        type,
        provider: providerId,
      },
      signal,
    ),

  // Searches every given provider in parallel and merges the results,
  // tagging each item with the provider it came from.
  search: async (
    query: string,
    providerIds?: string[],
    signal?: AbortSignal,
  ) => {
    const ids = providerIds?.filter(Boolean) ?? [];
    if (ids.length === 0) return [];

    const settled = await Promise.allSettled(
      ids.map((id) =>
        executeProvider(
          id,
          "posts",
          "getSearchPosts",
          {
            searchQuery: query,
            page: 1,
            providerValue: id,
          },
          signal,
        ),
      ),
    );

    return settled.flatMap((result, index) => {
      if (result.status !== "fulfilled" || !Array.isArray(result.value)) {
        return [];
      }
      const providerId = ids[index];
      return result.value.map((item: any) => ({
        ...item,
        providerId: item.providerId || providerId,
      }));
    });
  },
};
