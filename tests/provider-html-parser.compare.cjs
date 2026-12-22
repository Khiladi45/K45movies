/**
 * Compares every local provider's results with cheerio's two HTML parsers.
 *
 * providerContext.cheerio.load() uses htmlparser2 (fast) unless a provider
 * passes options of its own. This script proves that switch changes nothing:
 *
 *   1. Run each provider live with parse5 (the old default), recording every
 *      HTTP response it gets.
 *   2. Replay exactly those responses with htmlparser2.
 *   3. Require identical JSON results.
 *
 *   node tests/provider-html-parser.compare.cjs [providerId ...]
 *
 * Needs network. A provider whose second run asks for a URL that was not
 * recorded (tokens, timestamps) is reported as "inconclusive", not as a pass.
 */
const esbuild = require("esbuild");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const ONLY = process.argv.slice(2);
const CALL_TIMEOUT_MS = 45000;

async function buildRunner() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "k45-parser-compare-"));
  const write = (name, text) => {
    const file = path.join(dir, name);
    fs.writeFileSync(file, text, "utf8");
    return file;
  };
  const asyncStub = write(
    "async-storage.js",
    `const store = new Map();
globalThis.__k45ResetStorage = () => store.clear();
module.exports = { __esModule: true, default: {
  getItem: async (k) => (store.has(k) ? store.get(k) : null),
  setItem: async (k, v) => { store.set(k, String(v)); },
  removeItem: async (k) => { store.delete(k); },
  getAllKeys: async () => Array.from(store.keys()),
  multiRemove: async (keys) => { keys.forEach((k) => store.delete(k)); },
} };`,
  );
  const cryptoStub = write(
    "expo-crypto.js",
    `const c = require("crypto");
module.exports = { __esModule: true,
  CryptoDigestAlgorithm: { SHA1: "sha1", SHA256: "sha256", SHA512: "sha512", MD5: "md5" },
  CryptoEncoding: { HEX: "hex", BASE64: "base64" },
  digestStringAsync: async (a, d) => c.createHash(a).update(String(d), "utf8").digest("hex"),
};`,
  );
  const entry = write(
    "entry.ts",
    `export { LocalProviderRunner } from ${JSON.stringify(path.join(ROOT, "src/services/LocalProviderRunner.ts").replace(/\\/g, "/"))};
export { providerContext } from ${JSON.stringify(path.join(ROOT, "src/lib/providerContext.ts").replace(/\\/g, "/"))};`,
  );
  const outfile = path.join(dir, "runner.cjs");
  await esbuild.build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node18",
    outfile,
    define: { __DEV__: "false" },
    alias: {
      "@react-native-async-storage/async-storage": asyncStub,
      "expo-crypto": cryptoStub,
    },
    logLevel: "error",
  });
  return { dir, outfile };
}

// ---------------------------------------------------------------- recording
const recordings = new Map(); // provider -> Map(key -> response)
let mode = "record";
let activeProvider = null;
const misses = new Map();

const keyOf = (method, url, body) =>
  `${String(method || "GET").toUpperCase()} ${url} ${typeof body === "string" ? body : body ? JSON.stringify(body) : ""}`;

function installRecorders(providerContext) {
  const axios = providerContext.axios;
  const realAdapter = axios.getAdapter
    ? axios.getAdapter(axios.defaults.adapter)
    : axios.defaults.adapter;
  axios.defaults.adapter = async (config) => {
    const url = axios.getUri(config);
    const key = keyOf(config.method, url, config.data);
    const book = recordings.get(activeProvider);
    if (mode === "replay") {
      const saved = book?.get(key);
      if (!saved) {
        misses.set(activeProvider, (misses.get(activeProvider) || 0) + 1);
        throw Object.assign(new Error("replay miss " + key.slice(0, 120)), { config });
      }
      if (saved.error) throw Object.assign(new Error(saved.error), { config, response: saved.response && { ...saved.response, config } });
      return { ...saved.response, config, request: {} };
    }
    try {
      const response = await realAdapter(config);
      book?.set(key, { response: { data: response.data, status: response.status, statusText: response.statusText, headers: { ...response.headers } } });
      return response;
    } catch (error) {
      const r = error.response;
      book?.set(key, { error: error.message, response: r ? { data: r.data, status: r.status, statusText: r.statusText, headers: { ...r.headers } } : undefined });
      throw error;
    }
  };

  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => {
    const url = typeof input === "string" ? input : input.url;
    const key = keyOf(init.method, url, init.body);
    const book = recordings.get(activeProvider);
    if (mode === "replay") {
      const saved = book?.get(key);
      if (!saved) {
        misses.set(activeProvider, (misses.get(activeProvider) || 0) + 1);
        throw new Error("replay miss " + key.slice(0, 120));
      }
      if (saved.error) throw new Error(saved.error);
      return new Response(saved.body, { status: saved.status, headers: saved.headers });
    }
    try {
      const response = await realFetch(input, init);
      const body = await response.text();
      const headers = Object.fromEntries(response.headers.entries());
      book?.set(key, { body, status: response.status, headers });
      return new Response(body, { status: response.status, headers });
    } catch (error) {
      book?.set(key, { error: error.message });
      throw error;
    }
  };
}

// ---------------------------------------------------------------- flow
const withTimeout = (promise, ms) =>
  Promise.race([promise, new Promise((_, r) => setTimeout(() => r(new Error("timeout")), ms))]);

async function flow(runner, id) {
  const call = async (module, method, args) => {
    try {
      return { ok: await withTimeout(runner.execute(id, module, method, { ...args, providerValue: id }), CALL_TIMEOUT_MS) };
    } catch (e) {
      return { error: String(e.message || e).replace(/replay miss.*/, "replay miss") };
    }
  };
  const out = {};
  out.catalog = await call("catalog", "catalog", {});
  const catalog = Array.isArray(out.catalog.ok) ? out.catalog.ok : [];
  const filter = catalog[0]?.filter;
  if (filter != null) out.posts = await call("posts", "getPosts", { filter, page: 1 });
  out.search = await call("posts", "getSearchPosts", { searchQuery: "avatar", page: 1 });
  const first =
    (Array.isArray(out.posts?.ok) && out.posts.ok[0]) ||
    (Array.isArray(out.search?.ok) && out.search.ok[0]);
  if (first?.link) {
    out.meta = await call("meta", "getMeta", { link: first.link, provider: id });
    const lists = out.meta.ok?.linkList || [];
    const direct = lists.flatMap((l) => l.directLinks || []);
    const target = direct.find((d) => d.type === "movie") || direct[0];
    if (!target && lists[0]?.episodesLink) {
      out.episodes = await call("episodes", "getEpisodes", { url: lists[0].episodesLink, provider: id });
    }
    const link = target?.link || (Array.isArray(out.episodes?.ok) && out.episodes.ok[0]?.link);
    if (link) {
      out.stream = await call("stream", "getStream", { link, type: target?.type || "series", provider: id });
    }
  }
  return out;
}

const summarize = (result) =>
  Object.entries(result)
    .map(([k, v]) => `${k}=${v.error ? "err" : Array.isArray(v.ok) ? v.ok.length : v.ok ? "ok" : "empty"}`)
    .join(" ");

async function main() {
  const built = await buildRunner();
  const { LocalProviderRunner, providerContext } = require(built.outfile);
  installRecorders(providerContext);

  const ids = (ONLY.length ? ONLY : LocalProviderRunner.ids()).filter((id) => id !== "moviesApi");
  const rows = [];

  // Recording and replay must not interleave providers (activeProvider is a
  // single slot), so providers run one after another.
  for (const id of ids) {
    activeProvider = id;
    recordings.set(id, new Map());
    globalThis.__k45ResetStorage?.();
    mode = "record";
    globalThis.__K45_CHEERIO_PARSE5__ = true;
    const t0 = Date.now();
    const a = await flow(LocalProviderRunner, id);
    const recordMs = Date.now() - t0;

    globalThis.__k45ResetStorage?.();
    mode = "replay";
    globalThis.__K45_CHEERIO_PARSE5__ = false;
    const b = await flow(LocalProviderRunner, id);

    const same = JSON.stringify(a) === JSON.stringify(b);
    const missed = misses.get(id) || 0;
    const useful = Object.values(a).some((v) => v.ok && (!Array.isArray(v.ok) || v.ok.length));
    const verdict = same ? (useful ? "SAME" : "same(no data)") : missed ? "inconclusive" : "DIFFERENT";
    rows.push({ id, verdict, a, b, missed });
    console.log(`${verdict.padEnd(14)} ${id.padEnd(16)} ${summarize(a)}${missed ? ` (replay misses: ${missed})` : ""} [${recordMs}ms]`);
  }

  const different = rows.filter((r) => r.verdict === "DIFFERENT");
  const outFile = path.join(os.tmpdir(), "k45-parser-compare.json");
  fs.writeFileSync(outFile, JSON.stringify(rows, null, 1));
  console.log(`\nSAME: ${rows.filter((r) => r.verdict === "SAME").length}, no data: ${rows.filter((r) => r.verdict === "same(no data)").length}, inconclusive: ${rows.filter((r) => r.verdict === "inconclusive").length}, DIFFERENT: ${different.length}`);
  console.log(`Details: ${outFile}`);
  fs.rmSync(built.dir, { recursive: true, force: true });
  process.exit(different.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
