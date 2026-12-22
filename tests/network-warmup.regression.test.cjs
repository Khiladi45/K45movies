/**
 * Regression test for src/lib/networkWarmup.ts: saved provider URLs are handed
 * to bundles at launch, and the hosts a provider used are preconnected later.
 *
 *   node tests/network-warmup.regression.test.cjs
 */
const path = require("path");
const esbuild = require("esbuild");

const ROOT = path.join(__dirname, "..");
const storage = new Map();
const out = esbuild.buildSync({
  entryPoints: [path.join(ROOT, "src/lib/networkWarmup.ts")],
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
  external: ["@react-native-async-storage/async-storage"],
});
const fakeAsyncStorage = {
  getItem: async (k) => (storage.has(k) ? storage.get(k) : null),
  setItem: async (k, v) => void storage.set(k, v),
};
const fetchCalls = [];
let urlsBody = JSON.stringify({ Vega: { url: "https://fresh.example" } });
globalThis.fetch = async (url, init = {}) => {
  fetchCalls.push({ url, method: init.method || "GET" });
  return { ok: true, text: async () => urlsBody };
};
const mod = { exports: {} };
const req = (name) => {
  if (name === "@react-native-async-storage/async-storage") {
    return { __esModule: true, default: fakeAsyncStorage };
  }
  return require(name);
};
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, req);
const w = mod.exports;

const failures = [];
const check = (label, ok, detail) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(label);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  // 1. Saved urls.json is given to bundles before any network answer.
  storage.set("k45-provider-urls-v1", JSON.stringify({ Vega: { url: "https://saved.example" } }));
  storage.set("k45-provider-hosts-v1", JSON.stringify({ vega: { "a.example": 5, "b.example": 2 } }));
  let releaseFetch;
  const gate = new Promise((r) => (releaseFetch = r));
  globalThis.fetch = async (url, init = {}) => {
    fetchCalls.push({ url, method: init.method || "GET" });
    if (url === w.PROVIDER_URLS_ENDPOINT) await gate;
    return { ok: true, text: async () => urlsBody };
  };
  await w.startNetworkWarmup("vega");
  const cache = globalThis.__vegaProviderBaseUrlCache__;
  check("saved URLs seeded into the bundle cache", cache?.data?.Vega?.url === "https://saved.example", JSON.stringify(cache));
  check("seeded cache is not expired", cache.expiresAt > Date.now());
  check("sandbox gets the saved copy at once", JSON.parse(await w.getProviderUrlsText()).Vega.url === "https://saved.example");

  // 2. The active provider's saved hosts were preconnected with HEAD.
  await sleep(10);
  const heads = fetchCalls.filter((c) => c.method === "HEAD").map((c) => c.url);
  check("preconnects the provider's hosts", heads.includes("https://a.example/") && heads.includes("https://b.example/"), heads.join(","));

  // 3. The background refresh replaces the data and saves it.
  releaseFetch();
  await sleep(10);
  check("fresh URLs replace the saved ones", globalThis.__vegaProviderBaseUrlCache__.data.Vega.url === "https://fresh.example");
  check("fresh URLs are saved", JSON.parse(storage.get("k45-provider-urls-v1")).Vega.url === "https://fresh.example");

  // 4. Requests are attributed to the current provider, and a host that just
  // served a request is not preconnected again right away.
  w.setNetworkProvider("castle");
  w.noteProviderRequest("https://api.castle.example/path?x=1");
  w.noteProviderRequest("https://raw.githubusercontent.com/x/urls.json");
  fetchCalls.length = 0;
  w.warmProvider("castle");
  await sleep(10);
  check("recently used host is not preconnected again", fetchCalls.length === 0, JSON.stringify(fetchCalls));
  await sleep(3100);
  const savedHosts = JSON.parse(storage.get("k45-provider-hosts-v1") || "{}");
  check("hosts are saved per provider", savedHosts.castle?.["api.castle.example"] === 1, JSON.stringify(savedHosts));
  check("GitHub config host is not recorded", !savedHosts.castle?.["raw.githubusercontent.com"]);

  // 5. Waiting for warm-up never blocks once loaded.
  const t = Date.now();
  await w.waitForNetworkWarmup();
  check("waitForNetworkWarmup is immediate after load", Date.now() - t < 50);

  if (failures.length) {
    console.log(`\n${failures.length} check(s) failed`);
    process.exit(1);
  }
  console.log("\nAll network warm-up checks passed");
})();
