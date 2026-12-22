import AsyncStorage from "@react-native-async-storage/async-storage";

/**
 * Network warm-up for providers.
 *
 * On a high-latency connection a provider's first request to each site pays
 * DNS + TCP + TLS before a single byte of the page arrives (1-2 s per new
 * host, measured on the emulator and from the PC). Two things are done about
 * it here:
 *
 * 1. urls.json (every provider's base URL) is kept on disk and handed to
 *    providers at once on the next launch; a fresh copy is fetched in the
 *    background. Before, each launch waited ~1-4 s for it before the first
 *    provider request could even start.
 * 2. The hosts each provider actually talks to are remembered, and when that
 *    provider becomes active their connections are opened ahead of time, so
 *    its first real request reuses a ready connection.
 */

export const PROVIDER_URLS_ENDPOINT =
  "https://raw.githubusercontent.com/Khiladi45/K45movies-api/main/urls.json";

const URLS_KEY = "k45-provider-urls-v1";
const HOSTS_KEY = "k45-provider-hosts-v1";
const BASE_URL_CACHE_TTL_MS = 60 * 60 * 1000;
// A provider's play chain often crosses 5-6 sites (e.g. Vega: nexdrive ->
// fastdl -> vegadrive -> vcloud -> filebee), each a new connection.
const MAX_HOSTS_PER_PROVIDER = 10;
const PRECONNECT_HOSTS = 8;
const PRECONNECT_TIMEOUT_MS = 8000;
// Provider/CDN servers close idle connections after about a minute (seen on
// the emulator: a connection opened 3 min earlier had to be made again), so
// a warm-up older than this is not worth trusting.
const PRECONNECT_COOLDOWN_MS = 45 * 1000;

type BaseUrlCache = { data?: Record<string, any>; expiresAt: number };

let urlsText: string | null = null;
let urlsRefresh: Promise<string | null> | null = null;

/** Hands provider bundles (which share globalThis on the JS thread) the URLs. */
const seedBundleCache = (text: string) => {
  try {
    const data = JSON.parse(text);
    if (!data || typeof data !== "object") return;
    const state = globalThis as typeof globalThis & {
      __vegaProviderBaseUrlCache__?: BaseUrlCache;
    };
    const cache = (state.__vegaProviderBaseUrlCache__ ??= { expiresAt: 0 });
    cache.data = data;
    cache.expiresAt = Date.now() + BASE_URL_CACHE_TTL_MS;
  } catch {
    // A corrupt copy is simply not used; providers fetch it themselves.
  }
};

const refreshProviderUrls = (): Promise<string | null> => {
  if (!urlsRefresh) {
    urlsRefresh = (async () => {
      try {
        const response = await fetch(PROVIDER_URLS_ENDPOINT, {
          credentials: "omit",
        });
        if (!response.ok) return urlsText;
        const text = await response.text();
        JSON.parse(text);
        urlsText = text;
        seedBundleCache(text);
        AsyncStorage.setItem(URLS_KEY, text).catch(() => {});
        return text;
      } catch {
        return urlsText;
      }
    })().finally(() => {
      urlsRefresh = null;
    });
  }
  return urlsRefresh;
};

/**
 * The urls.json body for the WebView sandbox's HTTP proxy: the saved copy at
 * once (refreshed in the background), or a real fetch when none is saved yet.
 */
export const getProviderUrlsText = async (): Promise<string | null> => {
  if (urlsText) {
    refreshProviderUrls();
    return urlsText;
  }
  return refreshProviderUrls();
};

// ---------------------------------------------------------------------------
// Hosts per provider

let hostsByProvider: Record<string, Record<string, number>> = {};
let hostsLoaded = false;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let currentProvider: string | null = null;
const lastPreconnect = new Map<string, number>();

/** Set by executeProvider so requests can be attributed to their provider. */
export const setNetworkProvider = (providerId: string) => {
  currentProvider = providerId;
};

const hostOf = (url: string): string | null => {
  const match = /^https?:\/\/([^/?#:]+)/i.exec(url);
  return match ? match[1].toLowerCase() : null;
};

const scheduleHostsSave = () => {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    AsyncStorage.setItem(HOSTS_KEY, JSON.stringify(hostsByProvider)).catch(
      () => {},
    );
  }, 3000);
};

/** Called for every HTTP request a provider makes. Cheap: a map update. */
export const noteProviderRequest = (url: string) => {
  const provider = currentProvider;
  const host = hostOf(url);
  if (!provider || !host || host === "raw.githubusercontent.com") return;
  // A request means its connection is warm now; no need to preconnect soon.
  lastPreconnect.set(host, Date.now());
  const hosts = (hostsByProvider[provider] ??= {});
  const isNew = hosts[host] == null;
  hosts[host] = (hosts[host] || 0) + 1;
  if (isNew) {
    const ranked = Object.entries(hosts).sort((a, b) => b[1] - a[1]);
    if (ranked.length > MAX_HOSTS_PER_PROVIDER) {
      hostsByProvider[provider] = Object.fromEntries(
        ranked.slice(0, MAX_HOSTS_PER_PROVIDER),
      );
    }
    scheduleHostsSave();
  } else if (hosts[host] % 20 === 0) {
    scheduleHostsSave();
  }
};

const preconnectHost = (host: string) => {
  const now = Date.now();
  const last = lastPreconnect.get(host) || 0;
  if (now - last < PRECONNECT_COOLDOWN_MS) return;
  lastPreconnect.set(host, now);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PRECONNECT_TIMEOUT_MS);
  // Any answer will do: the point is the DNS lookup, TCP and TLS handshake,
  // after which OkHttp keeps the connection in its pool for the real request.
  fetch(`https://${host}/`, {
    method: "HEAD",
    credentials: "omit",
    signal: controller.signal,
  })
    .catch(() => {})
    .finally(() => clearTimeout(timer));
};

/** Opens connections to the hosts this provider used last time. */
export const warmProvider = (providerId: string) => {
  if (!providerId) return;
  const run = () => {
    const hosts = Object.entries(hostsByProvider[providerId] || {})
      .sort((a, b) => b[1] - a[1])
      .slice(0, PRECONNECT_HOSTS)
      .map(([host]) => host);
    hosts.forEach(preconnectHost);
  };
  if (hostsLoaded) run();
  else loadHosts.then(run);
};

let loadHosts: Promise<void> = Promise.resolve();

/** Called once at app start, before the first provider call. */
export const startNetworkWarmup = (activeProvider?: string) => {
  loadHosts = (async () => {
    try {
      const [savedUrls, savedHosts] = await Promise.all([
        AsyncStorage.getItem(URLS_KEY),
        AsyncStorage.getItem(HOSTS_KEY),
      ]);
      if (savedUrls && !urlsText) {
        urlsText = savedUrls;
        seedBundleCache(savedUrls);
      }
      if (savedHosts) {
        const parsed = JSON.parse(savedHosts);
        if (parsed && typeof parsed === "object") {
          // Requests recorded before the file loaded are kept.
          for (const [provider, hosts] of Object.entries(parsed)) {
            hostsByProvider[provider] = {
              ...(hosts as Record<string, number>),
              ...(hostsByProvider[provider] || {}),
            };
          }
        }
      }
    } catch {
      // Nothing saved yet.
    } finally {
      hostsLoaded = true;
    }
  })();
  refreshProviderUrls();
  if (activeProvider) warmProvider(activeProvider);
  return loadHosts;
};

/**
 * Resolves once the saved URLs/hosts are loaded (normally a few ms after
 * launch). Never holds a provider call back for more than 400 ms.
 */
export const waitForNetworkWarmup = (): Promise<void> =>
  hostsLoaded
    ? Promise.resolve()
    : Promise.race([
        loadHosts,
        new Promise<void>((resolve) => setTimeout(resolve, 400)),
      ]);

/** For tests. */
export const __resetNetworkWarmupForTests = () => {
  urlsText = null;
  urlsRefresh = null;
  hostsByProvider = {};
  hostsLoaded = false;
  currentProvider = null;
  lastPreconnect.clear();
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  loadHosts = Promise.resolve();
};
