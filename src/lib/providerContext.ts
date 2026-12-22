import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import * as cheerio from "cheerio";
import { CryptoDigestAlgorithm, CryptoEncoding, digestStringAsync } from "expo-crypto";

import { installRuntimeGlobals } from "../providers/runtimeGlobals";
import { solveWaf } from "../services/wafSolver";
import { noteProviderRequest } from "./networkWarmup";
import { PERF_LOGS } from "./perf";

// Provider bundles are plain browser CJS and expect Buffer/atob/TextEncoder to
// already exist. Installing here means requiring a bundle is always safe.
installRuntimeGlobals();

// Remember which hosts each provider talks to, so their connections can be
// opened ahead of time on the next launch (see networkWarmup).
axios.interceptors.request.use((config: any) => {
  const url = String(config?.url || "");
  noteProviderRequest(
    /^https?:/i.test(url) ? url : String(config?.baseURL || "") + url,
  );
  return config;
});

// Dev-only: time each HTTP call local providers make, to find slow steps.
if (PERF_LOGS) {
  axios.interceptors.request.use((config: any) => {
    config.__perfStart = Date.now();
    return config;
  });
  const logTiming = (config: any, status: string | number) => {
    if (!config?.__perfStart) return;
    console.log(
      `[perf] local http ${String(config.method || "get").toUpperCase()} ${String(config.url || "").replace(/\?.*$/, "").slice(0, 80)} ${status} in ${Date.now() - config.__perfStart}ms`,
    );
  };
  axios.interceptors.response.use(
    (response) => {
      logTiming(response.config, response.status);
      return response;
    },
    (error) => {
      logTiming(error?.config, error?.response?.status ?? "ERR");
      return Promise.reject(error);
    },
  );
}

// Matches the User-Agent the WebView sandbox sends, so providers that cache
// WAF cookies keyed on UA see a consistent client across both engines.
export const COMMON_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
};

const KV_PREFIX = "k45:";

export const kvStore = {
  async get<T = unknown>(key: string): Promise<T | undefined> {
    const raw = await AsyncStorage.getItem(KV_PREFIX + key);
    if (raw == null) return undefined;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return raw as unknown as T;
    }
  },
  async set(key: string, value: unknown): Promise<void> {
    await AsyncStorage.setItem(KV_PREFIX + key, JSON.stringify(value));
  },
  async delete(key: string): Promise<boolean> {
    await AsyncStorage.removeItem(KV_PREFIX + key);
    return true;
  },
  async keys(): Promise<string[]> {
    const all = await AsyncStorage.getAllKeys();
    return all
      .filter((key) => key.startsWith(KV_PREFIX))
      .map((key) => key.slice(KV_PREFIX.length));
  },
  async clear(): Promise<void> {
    const scoped = (await kvStore.keys()).map((key) => KV_PREFIX + key);
    if (scoped.length > 0) await AsyncStorage.multiRemove(scoped);
  },
};

// Vega declares `Aes: null`, which makes primewire's signed search URL throw;
// the real digest is what actually unlocks it.
const Aes = {
  sha1: (value: string) =>
    digestStringAsync(CryptoDigestAlgorithm.SHA1, String(value), {
      encoding: CryptoEncoding.HEX,
    }),
};

export type ProviderRuntimeContext = {
  axios: typeof axios;
  cheerio: typeof cheerio;
  commonHeaders: Record<string, string>;
  kvStore: typeof kvStore;
  openWebView: typeof solveWaf;
  Aes: typeof Aes;
};

/**
 * Parsing provider HTML is the main JS-thread cost of local providers: a
 * 100-145 KB listing page took 200-550 ms with cheerio's default parser
 * (parse5) in the release build, blocking the UI while home rows loaded.
 * htmlparser2 parses them about 3x faster, so listing calls (home rows,
 * search, catalog) use it whenever a provider calls load() without options of
 * its own. Detail/episode/stream pages keep parse5: on badly nested markup the
 * two parsers build different trees, and gokuHD's getMeta (which walks up to
 * the enclosing <p>/<div> to find each server's heading) returned different
 * titles with htmlparser2. Listing results were identical for every provider.
 * tests/provider-html-parser.compare.cjs replays recorded pages through every
 * local provider with both parsers and requires identical results.
 */
const FAST_PARSE_OPTIONS = {
  xml: { xmlMode: false, decodeEntities: true },
} as const;

const useParse5 = () =>
  (globalThis as { __K45_CHEERIO_PARSE5__?: boolean }).__K45_CHEERIO_PARSE5__ ===
  true;

const makeCheerio = (fast: boolean): typeof cheerio => ({
  ...cheerio,
  load: ((content: any, options?: any, isDocument?: boolean) => {
    const started = PERF_LOGS ? Date.now() : 0;
    const result = (cheerio.load as any)(
      content,
      fast && options === undefined && !useParse5() ? FAST_PARSE_OPTIONS : options,
      isDocument,
    );
    if (PERF_LOGS) {
      const ms = Date.now() - started;
      if (ms > 50) {
        console.log(
          `[perf] cheerio.load ${String(content?.length ?? "?")} chars in ${ms}ms`,
        );
      }
    }
    return result;
  }) as typeof cheerio.load,
}) as typeof cheerio;

const providerCheerio = makeCheerio(false);
const listingCheerio = makeCheerio(true);
const LISTING_METHODS = new Set(["catalog", "getPosts", "getSearchPosts"]);

export const providerContext: ProviderRuntimeContext = {
  axios,
  cheerio: providerCheerio,
  commonHeaders: COMMON_HEADERS,
  kvStore,
  openWebView: solveWaf,
  Aes,
};

const listingContext: ProviderRuntimeContext = {
  ...providerContext,
  cheerio: listingCheerio,
};

/** The context a provider method runs with (see the parser note above). */
export const providerContextFor = (method: string): ProviderRuntimeContext =>
  LISTING_METHODS.has(method) ? listingContext : providerContext;
