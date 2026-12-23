var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};

// src/providers/shims/safeConsole.js
var require_safeConsole = __commonJS({
  "src/providers/shims/safeConsole.js"(exports2, module2) {
    "use strict";
    var real = globalThis.console || {};
    var URL_RE = /\bhttps?:\/\/[^\s"'<>`]+/gi;
    var HEADER_RE = /\b(authorization|proxy-authorization|cookie|set-cookie)\s*[:=]\s*[^\n\r]+/gi;
    var BEARER_RE = /\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi;
    var SECRET_RE = /((?:^|[?&;\s])(?:x-amz-[a-z-]+|sig|signature|expires?|expiry|credential|token|api[-_]?key|key|auth|password|passwd|secret|session(?:id)?|sp|se|sv|st|skoid|sktid)=)[^\s&"'<>]*/gi;
    var SECRET_KEY_RE = /^(authorization|proxy-authorization|cookie|set-cookie|x-amz-[a-z-]+|sig|signature|expires?|expiry|credential|tokens?|access[_-]?token|refresh[_-]?token|api[_-]?key|key|auth|password|passwd|secret|session(?:id)?|signed[_-]?url|url)$/i;
    var MAX_STRING = 2e3;
    var MAX_DEPTH = 4;
    var MAX_ITEMS = 50;
    function scrubUrl(url) {
      const match = /^(https?):\/\/(?:[^/?#@\s]*@)?([^/?#\s]+)/i.exec(url);
      return match ? match[1].toLowerCase() + "://" + match[2] + "/\u2026" : "[url]";
    }
    function sanitizeString(value) {
      let out = value.replace(URL_RE, scrubUrl).replace(HEADER_RE, "$1: [redacted]").replace(BEARER_RE, "$1 [redacted]").replace(SECRET_RE, "$1[redacted]");
      if (out.length > MAX_STRING) {
        out = out.slice(0, MAX_STRING) + `\u2026 (${value.length} chars)`;
      }
      return out;
    }
    function sanitizeValue(value, depth, seen) {
      if (value == null) return value;
      const type = typeof value;
      if (type === "string") return sanitizeString(value);
      if (type === "number" || type === "boolean" || type === "bigint") return value;
      if (type === "function") return "[function]";
      if (type === "symbol") return String(value);
      if (depth >= MAX_DEPTH) return Array.isArray(value) ? "[Array]" : "[Object]";
      if (seen.has(value)) return "[circular]";
      seen.add(value);
      if (value instanceof Error) {
        return {
          name: value.name,
          message: sanitizeString(String(value.message || "")),
          stack: sanitizeString(String(value.stack || ""))
        };
      }
      if (Array.isArray(value)) {
        const out2 = value.slice(0, MAX_ITEMS).map((item) => sanitizeValue(item, depth + 1, seen));
        if (value.length > MAX_ITEMS) out2.push(`\u2026 (${value.length - MAX_ITEMS} more)`);
        return out2;
      }
      const out = {};
      const keys = Object.keys(value).slice(0, MAX_ITEMS);
      for (const key of keys) {
        out[key] = SECRET_KEY_RE.test(key) ? "[redacted]" : sanitizeValue(value[key], depth + 1, seen);
      }
      return out;
    }
    function sanitize(args) {
      const seen = typeof WeakSet === "function" ? /* @__PURE__ */ new WeakSet() : null;
      return Array.prototype.map.call(
        args,
        (arg) => seen ? sanitizeValue(arg, 0, seen) : sanitizeString(String(arg))
      );
    }
    var QUIET_LEVELS = /* @__PURE__ */ new Set(["log", "info", "debug"]);
    var safeConsole = Object.create(real);
    for (const method of ["log", "info", "warn", "error", "debug"]) {
      const target = typeof real[method] === "function" ? real[method] : real.log;
      const quiet = QUIET_LEVELS.has(method);
      safeConsole[method] = function(...args) {
        if (quiet && !globalThis.__K45_PROVIDER_LOGS__) return;
        try {
          if (typeof target === "function") target.apply(real, sanitize(args));
        } catch (e) {
        }
      };
    }
    module2.exports = { console: safeConsole };
  }
});

// ../K45movies-api/providers/play4u/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres
});
var console, catalog, genres;
var init_catalog = __esm({
  "../K45movies-api/providers/play4u/catalog.ts"() {
    "use strict";
    console = require_safeConsole().console;
    catalog = [
      { title: "Latest", filter: "?cat=latest" },
      { title: "Movies", filter: "?type=movie" },
      { title: "Series", filter: "?type=series" }
    ];
    genres = [];
  }
});

// ../K45movies-api/providers/getBaseUrl.ts
function getCache() {
  var _a;
  const state = typeof providerGlobal !== "undefined" && providerGlobal ? providerGlobal : globalThis;
  (_a = state.__vegaProviderBaseUrlCache__) != null ? _a : state.__vegaProviderBaseUrlCache__ = { expiresAt: 0 };
  return state.__vegaProviderBaseUrlCache__;
}
function fetchProviderUrls() {
  return __async(this, null, function* () {
    const cache = getCache();
    if (cache.data && Date.now() < cache.expiresAt) {
      return cache.data;
    }
    if (cache.request) {
      return cache.request;
    }
    const request = fetch(urlsEndpoint).then((response) => __async(null, null, function* () {
      if (!response.ok) {
        throw new Error(`URL configuration request failed: ${response.status}`);
      }
      const data = yield response.json();
      console2.log("Fetched provider URL configuration");
      cache.data = data;
      cache.expiresAt = Date.now() + cacheTtl;
      return data;
    })).catch((error) => {
      if (cache.data) {
        console2.warn("Using stale provider URL configuration", error);
        return cache.data;
      }
      throw error;
    }).finally(() => {
      cache.request = void 0;
    });
    Object.defineProperty(cache, "request", {
      configurable: true,
      enumerable: false,
      value: request,
      writable: true
    });
    return request;
  });
}
var console2, urlsEndpoint, cacheTtl, getBaseUrl;
var init_getBaseUrl = __esm({
  "../K45movies-api/providers/getBaseUrl.ts"() {
    "use strict";
    console2 = require_safeConsole().console;
    urlsEndpoint = "https://raw.githubusercontent.com/Khiladi45/K45movies-api/main/urls.json";
    cacheTtl = 60 * 60 * 1e3;
    getBaseUrl = (providerValue) => __async(null, null, function* () {
      var _a, _b;
      try {
        const providerUrls = yield fetchProviderUrls();
        return (_b = (_a = providerUrls[providerValue]) == null ? void 0 : _a.url) != null ? _b : "";
      } catch (error) {
        console2.error(`Error fetching baseUrl: ${providerValue}`, error);
        throw error;
      }
    });
  }
});

// ../K45movies-api/providers/play4u/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});
function getPosts(_0) {
  return __async(this, arguments, function* ({ filter = "", page = 1, signal, providerContext }) {
    const root = yield base();
    const suffix = filter || "?cat=latest";
    const url = `${root}/${suffix.replace(/^\//, "")}${page > 1 ? `${suffix.includes("?") ? "&" : "?"}page=${page}` : ""}`;
    return parse(url, root, signal, providerContext);
  });
}
function getSearchPosts(_0) {
  return __async(this, arguments, function* ({ searchQuery, page = 1, signal, providerContext }) {
    const root = yield base();
    return parse(`${root}/?q=${encodeURIComponent(searchQuery)}&page=${page}`, root, signal, providerContext);
  });
}
function parse(url, root, signal, ctx) {
  return __async(this, null, function* () {
    const res = yield ctx.axios.get(url, { signal, headers: __spreadProps(__spreadValues({}, ctx.commonHeaders), { Referer: `${root}/` }) });
    const $ = ctx.cheerio.load(res.data || "");
    const out = [];
    $("article.poster-card").each((_, el) => {
      var _a;
      const card = $(el);
      const a = card.find("a.poster-link[href]").first();
      const href = a.attr("href");
      const title = card.attr("data-title") || a.attr("aria-label") || card.find("img").attr("alt") || "";
      const image = card.find("img").first().attr("src") || card.find("img").first().attr("data-src") || "";
      if (href && title) out.push({ title: title.trim(), link: new URL(href, root).href, image, tag: (_a = card.attr("data-quality")) == null ? void 0 : _a.toUpperCase() });
    });
    return out;
  });
}
var console3, base;
var init_posts = __esm({
  "../K45movies-api/providers/play4u/posts.ts"() {
    "use strict";
    init_getBaseUrl();
    console3 = require_safeConsole().console;
    base = () => __async(null, null, function* () {
      return (yield getBaseUrl("play4u").catch(() => "")) || "https://play4u.org";
    });
  }
});

// ../K45movies-api/providers/play4u/meta.ts
var meta_exports = {};
__export(meta_exports, {
  getMeta: () => getMeta
});
function getMeta(_0) {
  return __async(this, arguments, function* ({ link, providerContext }) {
    var _a;
    const root = (yield getBaseUrl("play4u").catch(() => "")) || "https://play4u.org";
    const url = new URL(link, `${root}/`).href;
    const res = yield providerContext.axios.get(url, { headers: __spreadProps(__spreadValues({}, providerContext.commonHeaders), { Referer: `${root}/` }) });
    const $ = providerContext.cheerio.load(res.data || "");
    const title = $("h1").first().text().trim() || $("meta[property='og:title']").attr("content") || "Play4u";
    const image = $("meta[property='og:image']").attr("content") || $("article img").first().attr("src") || "";
    const synopsis = $("meta[name='description']").attr("content") || $(".synopsis,.overview,.description").first().text().trim() || "";
    const isSeries = /\/series\//i.test(url);
    const video = $("a[href*='/video/']").first().attr("href") || $("video source").first().attr("src") || $("iframe").first().attr("src") || "";
    const links = isSeries ? [{ title: "Season 1", episodesLink: url }] : video ? [{ title: "Play4u", quality: "HD", directLinks: [{ title: "Watch", link: new URL(video, url).href, type: "movie" }] }] : [{ title: "Play4u", directLinks: [{ title: "Watch", link: url, type: "movie" }] }];
    return { title, image, poster: image, synopsis, imdbId: ((_a = url.match(/tt\d+/)) == null ? void 0 : _a[0]) || "", type: isSeries ? "series" : "movie", linkList: links, webUrl: url };
  });
}
var console4;
var init_meta = __esm({
  "../K45movies-api/providers/play4u/meta.ts"() {
    "use strict";
    init_getBaseUrl();
    console4 = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/play4u/stream.ts
var stream_exports = {};
__export(stream_exports, {
  getStream: () => getStream
});
function getStream(_0) {
  return __async(this, arguments, function* ({ link, signal, providerContext }) {
    const res = yield providerContext.axios.get(link, { signal, headers: __spreadProps(__spreadValues({}, providerContext.commonHeaders), { Referer: link }) });
    const $ = providerContext.cheerio.load(res.data || "");
    const out = [];
    $("video source, video[src], source[src]").each((_, el) => {
      const src = $(el).attr("src");
      if (src) out.push({ server: "Play4u", link: new URL(src, link).href, type: /\.m3u8/i.test(src) ? "m3u8" : "mp4" });
    });
    $("iframe[src]").each((_, el) => {
      const src = $(el).attr("src");
      if (src) out.push({ server: "Play4u Embed", link: new URL(src, link).href, type: "iframe" });
    });
    if (out.length === 0 && /\/video\//i.test(link)) out.push({ server: "Play4u Embed", link, type: "iframe" });
    return out;
  });
}
var console5;
var init_stream = __esm({
  "../K45movies-api/providers/play4u/stream.ts"() {
    "use strict";
    console5 = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/play4u/episodes.ts
var episodes_exports = {};
__export(episodes_exports, {
  getEpisodes: () => getEpisodes
});
function getEpisodes(_0) {
  return __async(this, arguments, function* ({ url, providerContext }) {
    const res = yield providerContext.axios.get(url);
    const $ = providerContext.cheerio.load(res.data || "");
    const out = [];
    $("a[href*='/series/'][href*='/ep-'], a[href*='/video/'], a.episode[href]").each((_, el) => {
      const href = $(el).attr("href");
      if (href) out.push({ title: $(el).text().trim() || `Episode ${out.length + 1}`, link: new URL(href, url).href });
    });
    return out;
  });
}
var console6;
var init_episodes = __esm({
  "../K45movies-api/providers/play4u/episodes.ts"() {
    "use strict";
    console6 = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/play4u/play4u.entry.js
Object.assign(exports, (init_catalog(), __toCommonJS(catalog_exports)));
Object.assign(exports, (init_posts(), __toCommonJS(posts_exports)));
Object.assign(exports, (init_meta(), __toCommonJS(meta_exports)));
Object.assign(exports, (init_stream(), __toCommonJS(stream_exports)));
Object.assign(exports, (init_episodes(), __toCommonJS(episodes_exports)));
