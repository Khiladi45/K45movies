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

// ../K45movies-api/providers/kmMovies/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog
});
var console, catalog;
var init_catalog = __esm({
  "../K45movies-api/providers/kmMovies/catalog.ts"() {
    "use strict";
    console = require_safeConsole().console;
    catalog = [
      { title: "Latest", filter: "" },
      { title: "Bollywood", filter: "category/movies/" },
      { title: "Dual", filter: "category/dual-audio/" },
      { title: "Series", filter: "category/tv-series/" },
      { title: "Tamil", filter: "category/tamil/" },
      { title: "Telugu", filter: "category/telugu/" }
    ];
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

// ../K45movies-api/providers/providerErrors.ts
function getErrorMessage(error) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch (e) {
    return String(error);
  }
}
function throwProviderError(provider, operation, error) {
  var _a, _b;
  const response = error == null ? void 0 : error.response;
  const status = response == null ? void 0 : response.status;
  const statusText = response == null ? void 0 : response.statusText;
  const url = ((_a = response == null ? void 0 : response.config) == null ? void 0 : _a.url) || ((_b = error == null ? void 0 : error.config) == null ? void 0 : _b.url);
  const details = [
    status ? `HTTP ${status}${statusText ? ` ${statusText}` : ""}` : "",
    url ? `URL ${url}` : "",
    getErrorMessage(error)
  ].filter(Boolean);
  throw new Error(`${provider} ${operation} failed: ${details.join(" | ")}`);
}
var console3;
var init_providerErrors = __esm({
  "../K45movies-api/providers/providerErrors.ts"() {
    "use strict";
    console3 = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/kmMovies/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});
function getWithWAF(url, axios, openWebView, headers3) {
  return __async(this, null, function* () {
    var _a;
    const baseUrl = url.split("/").slice(0, 3).join("/");
    try {
      return yield axios.get(url, { headers: __spreadProps(__spreadValues({}, headers3), { Referer: baseUrl }) });
    } catch (error) {
      if (((_a = error.response) == null ? void 0 : _a.status) === 403 && openWebView) {
        console4.log(`WAF detected (403) for ${url}, using solver...`);
        const wafResult = yield openWebView(baseUrl, {
          title: "Solve the captcha below and click done",
          description: "Required to bypass anti-bot protection.",
          headers: __spreadProps(__spreadValues({}, headers3), { Referer: baseUrl }),
          waitForCookie: "cf_clearance"
        });
        return yield axios.get(url, {
          headers: __spreadProps(__spreadValues({}, headers3), { Referer: baseUrl, Cookie: wafResult.cookie })
        });
      }
      throw error;
    }
  });
}
function getPosts(_0) {
  return __async(this, arguments, function* ({
    filter,
    page = 1,
    signal,
    providerContext
  }) {
    return fetchPosts({ filter, page, query: "", signal, providerContext });
  });
}
function getSearchPosts(_0) {
  return __async(this, arguments, function* ({
    searchQuery,
    page = 1,
    signal,
    providerContext
  }) {
    return fetchPosts({
      filter: "",
      page,
      query: searchQuery,
      signal,
      providerContext
    });
  });
}
function fetchPosts(_0) {
  return __async(this, arguments, function* ({
    filter,
    query,
    page = 1,
    signal,
    providerContext
  }) {
    try {
      const baseUrl = yield getBaseUrl("kmmovies");
      console4.log("KM Movies baseUrl:", baseUrl);
      let url;
      if (query && query.trim()) {
        url = `${baseUrl}/?s=${encodeURIComponent(query)}${page > 1 ? `&paged=${page}` : ""}`;
      } else if (filter) {
        url = filter.startsWith("/") ? `${baseUrl}${filter.replace(/\/$/, "")}${page > 1 ? `/page/${page}` : ""}` : `${baseUrl}/${filter}${page > 1 ? `/page/${page}` : ""}`;
      } else {
        url = `${baseUrl}${page > 1 ? `/page/${page}` : ""}`;
      }
      const { axios, cheerio, openWebView } = providerContext;
      const res = yield getWithWAF(url, axios, openWebView, defaultHeaders);
      const $ = cheerio.load(res.data || "");
      const resolveUrl = (href) => (href == null ? void 0 : href.startsWith("http")) ? href : `${baseUrl}${href.startsWith("/") ? "" : "/"}${href}`;
      const seen = /* @__PURE__ */ new Set();
      const catalog2 = [];
      const POST_SELECTORS = [
        ".pstr_box",
        "article",
        ".result-item",
        ".post",
        ".item",
        ".thumbnail",
        ".latest-movies",
        ".movie-item"
      ].join(",");
      $(POST_SELECTORS).each((_, el) => {
        var _a;
        const card = $(el);
        let link = card.find("a[href]").first().attr("href") || "";
        if (!link) return;
        const postUrl = new URL(link, `${baseUrl}/`);
        link = `${postUrl.pathname}${postUrl.search}${postUrl.hash}`;
        if (seen.has(link)) return;
        let title = card.find(".movie-title").first().text().trim() || ((_a = card.find("a[title]").first().attr("title")) == null ? void 0 : _a.trim()) || card.text().trim();
        title = title.replace(/\[.*?\]/g, "").replace(/\(.+?\)/g, "").replace(/\s{2,}/g, " ").trim();
        if (!title) return;
        const img = card.find("img").first().attr("src") || card.find("img").first().attr("data-src") || card.find("img").first().attr("data-original") || "";
        const image = img ? resolveUrl(img) : "";
        seen.add(link);
        catalog2.push({ title, link, image });
      });
      return catalog2.slice(0, 100);
    } catch (err) {
      throwProviderError(
        "KMMovies",
        query && query.trim() ? "search posts" : "posts",
        err
      );
    }
  });
}
var console4, defaultHeaders;
var init_posts = __esm({
  "../K45movies-api/providers/kmMovies/posts.ts"() {
    "use strict";
    init_getBaseUrl();
    init_providerErrors();
    console4 = require_safeConsole().console;
    defaultHeaders = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36 Edg/149.0.0.0",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      Pragma: "no-cache",
      "Cache-Control": "no-cache"
    };
  }
});

// ../K45movies-api/providers/getCinemetaMeta.ts
function isCinemetaPromise(value) {
  return typeof value.then === "function";
}
function getCache2() {
  const state = typeof providerGlobal !== "undefined" && providerGlobal ? providerGlobal : globalThis;
  if (!state.__vegaCinemetaCache__ || typeof state.__vegaCinemetaCache__ !== "object") {
    state.__vegaCinemetaCache__ = /* @__PURE__ */ Object.create(null);
  }
  return state.__vegaCinemetaCache__;
}
function resolveTmdbToImdb(tmdbId, type, providerContext) {
  return __async(this, null, function* () {
    var _a;
    try {
      const tmdbType = type === "series" ? "tv" : "movie";
      const res = yield providerContext.axios.get(
        `https://api.themoviedb.org/3/${tmdbType}/${tmdbId}/external_ids?api_key=cfe422613b250f702980a3bbf9e90716`,
        { timeout: 5e3 }
      );
      const imdb = (_a = res.data) == null ? void 0 : _a.imdb_id;
      if (typeof imdb === "string" && /^tt\d+$/.test(imdb)) {
        return imdb;
      }
    } catch (e) {
    }
    return null;
  });
}
function getCinemetaMeta(id, type, providerContext) {
  return __async(this, null, function* () {
    var _a;
    if (!id || typeof id !== "string") {
      return null;
    }
    let cleanImdbId = (_a = id.match(/tt\d+/)) == null ? void 0 : _a[0];
    if (!cleanImdbId) {
      const tmdbMatch = id.match(/(?:themoviedb\.org\/(?:movie|tv)\/|tmdb:?)(\d+)/i) || id.match(/^(\d+)$/);
      if (tmdbMatch) {
        cleanImdbId = (yield resolveTmdbToImdb(tmdbMatch[1], type, providerContext)) || void 0;
      }
    }
    if (!cleanImdbId) {
      return null;
    }
    const cache = getCache2();
    const cached = cache[cleanImdbId];
    if (cached) {
      if (isCinemetaPromise(cached)) {
        return cached;
      }
      if (cached.name && cached.imdb_id === cleanImdbId) {
        return cached;
      }
      delete cache[cleanImdbId];
    }
    const mediaType = type === "series" ? "series" : "movie";
    const url = `${CINEMETA_BASE_URL}/${mediaType}/${cleanImdbId}.json`;
    const request = providerContext.axios.get(url, { timeout: 8e3 }).then((response) => {
      var _a2;
      const meta = (_a2 = response.data) == null ? void 0 : _a2.meta;
      if (!(meta == null ? void 0 : meta.name) || meta.imdb_id !== cleanImdbId) {
        delete cache[cleanImdbId];
        return null;
      }
      cache[cleanImdbId] = meta;
      return meta;
    }).catch(() => {
      delete cache[cleanImdbId];
      return null;
    });
    cache[cleanImdbId] = request;
    return request;
  });
}
function applyCinemetaMeta(info, meta) {
  var _a;
  if (!meta) return info;
  return __spreadProps(__spreadValues({}, info), {
    title: meta.name || info.title,
    image: meta.background || meta.poster || info.image,
    poster: meta.poster || info.poster,
    logo: meta.logo || void 0,
    synopsis: meta.description || info.synopsis,
    imdbId: meta.imdb_id || info.imdbId || "",
    tmdbId: ((_a = meta.moviedb_id) == null ? void 0 : _a.toString()) || info.tmdbId || void 0,
    type: meta.type || info.type,
    tags: meta.genres || meta.genre || void 0,
    cast: meta.cast || void 0,
    rating: meta.imdbRating || void 0
  });
}
function getCinemetaSeason(value) {
  if (/\bseason\s*:?\s*\d{1,2}\s*[-–&/]\s*(?:season\s*:?\s*)?\d{1,2}\b/i.test(
    value
  )) {
    return void 0;
  }
  const matches = [
    ...value.matchAll(/\bseason\s*:?\s*(\d{1,2})\b/gi),
    ...value.matchAll(/\bs(\d{1,2})(?=\s*e\d|\b)/gi)
  ].map((match) => Number(match[1]));
  const seasons = [...new Set(matches.filter((season) => season > 0))];
  return seasons.length === 1 ? seasons[0] : void 0;
}
function addCinemetaContext(url, imdbId, season) {
  const parsedUrl = new URL(url);
  parsedUrl.hash = `${CONTEXT_KEY}=${encodeURIComponent(
    JSON.stringify({ imdbId, season })
  )}`;
  return parsedUrl.href;
}
function readCinemetaContext(url) {
  const parsedUrl = new URL(url);
  const encoded = new URLSearchParams(parsedUrl.hash.slice(1)).get(CONTEXT_KEY);
  parsedUrl.hash = "";
  if (!encoded) return { requestUrl: parsedUrl.href };
  try {
    const context = JSON.parse(decodeURIComponent(encoded));
    if (/^tt\d+$/.test(context.imdbId) && Number.isInteger(context.season)) {
      return {
        requestUrl: parsedUrl.href,
        imdbId: context.imdbId,
        season: context.season
      };
    }
  } catch (e) {
    return { requestUrl: parsedUrl.href };
  }
  return { requestUrl: parsedUrl.href };
}
function getEpisodeNumber(title, season) {
  if (/\b(?:e\d+|episodes?\s*:?\s*\d+)\s*(?:[-–,&/]|\band\b)\s*(?:e|episodes?\s*:?\s*)?\d+/i.test(
    title
  )) {
    return void 0;
  }
  const explicitSeasons = [
    ...title.matchAll(/\bseason\s*:?\s*(\d{1,2})\b/gi),
    ...title.matchAll(/\bs(\d{1,2})\s*e\d{1,3}\b/gi)
  ].map((match) => Number(match[1]));
  if (explicitSeasons.some((value) => value !== season)) return void 0;
  const matches = [
    ...title.matchAll(/\bs\d{1,2}\s*e(\d{1,3})\b/gi),
    ...title.matchAll(/\bepisodes?\s*:?\s*(\d{1,3})\b/gi),
    ...title.matchAll(/\bep\s*\.?:?\s*(\d{1,3})\b/gi),
    ...title.matchAll(/\be(\d{1,3})\b/gi),
    ...title.matchAll(/^\s*(\d{1,3})\s*[.:-]\s*/gi)
  ].map((match) => Number(match[1]));
  const episodes = [...new Set(matches.filter((episode) => episode > 0))];
  return episodes.length === 1 ? episodes[0] : void 0;
}
function enrichCinemetaEpisodes(episodes, videos, season) {
  var _a;
  if (!videos || !Array.isArray(videos) || videos.length === 0 || !season) {
    return episodes;
  }
  const videosByEpisode = /* @__PURE__ */ new Map();
  let hasDuplicateVideo = false;
  for (const video of videos) {
    const episode = (_a = video.episode) != null ? _a : video.number;
    if (video.season !== season || !episode) continue;
    if (videosByEpisode.has(episode)) {
      hasDuplicateVideo = true;
      continue;
    }
    videosByEpisode.set(episode, video);
  }
  const matched = episodes.map((episode) => {
    const episodeNumber = getEpisodeNumber(episode.title, season);
    const video = episodeNumber ? videosByEpisode.get(episodeNumber) : void 0;
    const description = (video == null ? void 0 : video.description) || (video == null ? void 0 : video.overview);
    return { episode, episodeNumber, video, description };
  });
  const numbers = matched.map(({ episodeNumber }) => episodeNumber);
  const allMatched = episodes.length > 0 && !hasDuplicateVideo && matched.every(({ video }) => Boolean(video)) && new Set(numbers).size === numbers.length;
  if (!allMatched) return episodes;
  return matched.map(({ episode, video, description }) => __spreadProps(__spreadValues({}, episode), {
    description: description || episode.description,
    image: (video == null ? void 0 : video.thumbnail) || episode.image
  }));
}
var console5, CINEMETA_BASE_URL, CONTEXT_KEY;
var init_getCinemetaMeta = __esm({
  "../K45movies-api/providers/getCinemetaMeta.ts"() {
    "use strict";
    console5 = require_safeConsole().console;
    CINEMETA_BASE_URL = "https://v3-cinemeta.strem.io/meta";
    CONTEXT_KEY = "cinemetaMeta";
  }
});

// ../K45movies-api/providers/kmMovies/meta.ts
var meta_exports = {};
__export(meta_exports, {
  getMeta: () => getMeta
});
function getWithWAF2(url, axios, openWebView, headers3) {
  return __async(this, null, function* () {
    var _a;
    const baseUrl = url.split("/").slice(0, 3).join("/");
    try {
      return yield axios.get(url, { headers: __spreadProps(__spreadValues({}, headers3), { Referer: baseUrl }) });
    } catch (error) {
      if (((_a = error.response) == null ? void 0 : _a.status) === 403 && openWebView) {
        console6.log(`WAF detected (403) for ${url}, using solver...`);
        const wafResult = yield openWebView(baseUrl, {
          title: "Solve the captcha below and click done",
          description: "Required to bypass anti-bot protection.",
          headers: __spreadProps(__spreadValues({}, headers3), { Referer: baseUrl }),
          waitForCookie: "cf_clearance"
        });
        return yield axios.get(url, {
          headers: __spreadProps(__spreadValues({}, headers3), { Referer: baseUrl, Cookie: wafResult.cookies })
        });
      }
      throw error;
    }
  });
}
function resolvePostUrl(link, baseUrl) {
  const currentBaseUrl = new URL(baseUrl);
  const postUrl = new URL(link, `${baseUrl}/`);
  if (postUrl.hostname.includes("kmmovies")) {
    return new URL(`${postUrl.pathname}${postUrl.search}`, currentBaseUrl).href;
  }
  return postUrl.href;
}
function getQuality(title) {
  const match = title.match(/\b(480|720|1080|2160)p\b/i);
  return match ? `${match[1]}p` : "AUTO";
}
function getVersionTitle(anchor, $) {
  if ($(anchor).hasClass("webdl")) return "WebDL Version";
  if ($(anchor).hasClass("encoded")) return "Encoded Version";
  return "";
}
function extractImdbId($, html) {
  var _a, _b;
  const imdbUrl = $("a[href*='imdb.com/title/tt']").first().attr("href") || "";
  return ((_a = imdbUrl.match(/tt\d+/i)) == null ? void 0 : _a[0]) || ((_b = html.match(/tt\d{7,}/i)) == null ? void 0 : _b[0]) || "";
}
function extractLinkList($, pageUrl) {
  const links = [];
  const seen = /* @__PURE__ */ new Set();
  $(".type-content[data-type]").each((_, container) => {
    const group = $(container).attr("data-type") || "";
    if (group.startsWith("zip-")) return;
    const isEpisodeGroup = group.startsWith("episodes-");
    const groupTitle = group.startsWith("combined-") ? "Combined" : "Episode Wise";
    $(container).find("a.dl-btn[href]").each((__, anchor) => {
      var _a;
      const href = (_a = $(anchor).attr("href")) == null ? void 0 : _a.trim();
      const label = $(anchor).text().replace(/\s+/g, " ").trim();
      if (!href || !label) return;
      const versionTitle = getVersionTitle(anchor, $);
      const title = [versionTitle, groupTitle, label].filter(Boolean).join(" - ");
      const resolvedUrl = new URL(href, pageUrl).href;
      const key = `${versionTitle}:${group}:${resolvedUrl}`;
      if (seen.has(key)) return;
      seen.add(key);
      const link = {
        title,
        quality: getQuality(label)
      };
      if (isEpisodeGroup) {
        link.episodesLink = resolvedUrl;
      } else {
        link.directLinks = [
          {
            title,
            link: resolvedUrl,
            type: "series"
          }
        ];
      }
      links.push(link);
    });
  });
  if (links.length > 0) return links;
  $("a.dl-btn[href]").each((_, anchor) => {
    var _a;
    const group = $(anchor).closest(".type-content[data-type]").attr("data-type");
    if (group == null ? void 0 : group.startsWith("zip-")) return;
    const href = (_a = $(anchor).attr("href")) == null ? void 0 : _a.trim();
    const label = $(anchor).text().replace(/\s+/g, " ").trim();
    if (!href || !label) return;
    const versionTitle = getVersionTitle(anchor, $);
    const title = versionTitle ? `${versionTitle} - ${label}` : `Download ${label}`;
    const resolvedUrl = new URL(href, pageUrl).href;
    const key = `${versionTitle}:${resolvedUrl}`;
    if (seen.has(key)) return;
    seen.add(key);
    links.push({
      title,
      quality: getQuality(label),
      directLinks: [
        {
          title,
          link: resolvedUrl,
          type: "movie"
        }
      ]
    });
  });
  return links;
}
var console6, kmmHeaders, getMeta;
var init_meta = __esm({
  "../K45movies-api/providers/kmMovies/meta.ts"() {
    "use strict";
    init_getBaseUrl();
    init_providerErrors();
    init_getCinemetaMeta();
    console6 = require_safeConsole().console;
    kmmHeaders = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      Pragma: "no-cache",
      "Cache-Control": "no-cache"
    };
    getMeta = function(_0) {
      return __async(this, arguments, function* ({
        link,
        providerContext
      }) {
        var _a, _b, _c, _d, _e, _f;
        try {
          const { axios, cheerio, openWebView, commonHeaders } = providerContext;
          const reqHeaders = __spreadValues(__spreadValues({}, kmmHeaders), commonHeaders || {});
          const baseUrl = yield getBaseUrl("kmmovies");
          const pageUrl = resolvePostUrl(link, baseUrl);
          const res = yield getWithWAF2(pageUrl, axios, openWebView, reqHeaders);
          const html = String(res.data || "");
          const $ = cheerio.load(html);
          const overview = $("#movie-overview");
          const title = overview.find(".hero-title").first().text().trim() || $("h1").first().text().trim() || ((_a = $("meta[property='og:title']").attr("content")) == null ? void 0 : _a.trim()) || $("title").text().trim() || "Unknown";
          const backdropStyle = overview.find(".hero-backdrop").first().attr("style");
          const backdropPath = (_b = backdropStyle == null ? void 0 : backdropStyle.match(
            /background-image:\s*url\(["']?([^"')]+)["']?\)/i
          )) == null ? void 0 : _b[1];
          const imagePath = backdropPath || overview.find("img.hero-poster").first().attr("src") || overview.find("img.hero-poster").first().attr("data-src") || $("meta[property='og:image']").attr("content") || $("meta[name='twitter:image']").attr("content") || "";
          const image = imagePath ? new URL(imagePath, pageUrl).href : "";
          const synopsis = overview.find(".hero-description").first().text().replace(/\s+/g, " ").trim() || ((_c = $("meta[property='og:description']").attr("content")) == null ? void 0 : _c.trim()) || ((_d = $("meta[name='description']").attr("content")) == null ? void 0 : _d.trim()) || "";
          const ratingValue = (_e = overview.find(".meta-pill.rating-star").first().text().match(/[0-9]+(?:\.[0-9]+)?/)) == null ? void 0 : _e[0];
          const rating = ratingValue ? `${ratingValue}/10` : "";
          const imdbId = extractImdbId($, html);
          const tags = [
            ...new Set(
              $("a[href*='/genre/']").map((_, element) => {
                const href = $(element).attr("href") || "";
                const path = new URL(href, pageUrl).pathname;
                return path !== "/genre/" ? $(element).text().replace(/\s+/g, " ").trim() : "";
              }).get().filter(Boolean)
            )
          ];
          const cast = $("a[href*='/actor/']").map((_, element) => $(element).text().replace(/\s+/g, " ").trim()).get().filter(Boolean);
          const linkList = extractLinkList($, pageUrl);
          const type = $(".type-content[data-type^='episodes-']").length > 0 || /\bS\d{1,2}\b/i.test(title) ? "series" : "movie";
          const quickDownload = yield (_f = providerContext.kvStore) == null ? void 0 : _f.get("kmMovies_quickDownload");
          const websiteInfo = {
            title,
            synopsis,
            image,
            imdbId: imdbId || "",
            type,
            quickDownload: quickDownload != null ? quickDownload : true,
            tags,
            cast,
            rating,
            linkList,
            webUrl: pageUrl
          };
          if (!imdbId) return websiteInfo;
          try {
            const cinemeta = yield getCinemetaMeta(imdbId, type, providerContext);
            if (cinemeta) {
              if (type === "series" && cinemeta.type === "series") {
                websiteInfo.linkList = websiteInfo.linkList.map((item) => {
                  if (!item.episodesLink) return item;
                  const season = getCinemetaSeason(item.title) || getCinemetaSeason(title);
                  if (!season) return item;
                  return __spreadProps(__spreadValues({}, item), {
                    episodesLink: addCinemetaContext(item.episodesLink, imdbId, season)
                  });
                });
              }
              return applyCinemetaMeta(websiteInfo, cinemeta);
            }
          } catch (e) {
            console6.warn("KMMovies: Cinemeta lookup failed", e);
          }
          return websiteInfo;
        } catch (err) {
          throwProviderError("KMMovies", "metadata", err);
        }
      });
    };
  }
});

// ../K45movies-api/providers/extractors/gofile.ts
function getOrFetchGenerateWT(axios) {
  return __async(this, null, function* () {
    const now = Date.now();
    if (cachedGenerateWT && now - cachedWTTime < 3 * 60 * 60 * 1e3) {
      return cachedGenerateWT;
    }
    try {
      const res = yield axios.get("https://gofile.io/js/wt.obf.js", {
        headers: {
          "User-Agent": GOFILE_USER_AGENT,
          Referer: "https://gofile.io/"
        }
      });
      const code = res.data;
      const runner = new Function(
        "navigator",
        "window",
        "document",
        "location",
        `${code}
return generateWT;`
      );
      const fakeNav = {
        userAgent: GOFILE_USER_AGENT,
        language: GOFILE_LANGUAGE
      };
      const fakeWin = {
        navigator: fakeNav,
        location: {
          href: "https://gofile.io/",
          protocol: "https:",
          host: "gofile.io"
        }
      };
      const generateWT = runner(fakeNav, fakeWin, {}, fakeWin.location);
      if (typeof generateWT === "function") {
        cachedGenerateWT = generateWT;
        cachedWTTime = now;
        return generateWT;
      }
    } catch (err) {
      console7.warn("gofile: failed to fetch/execute wt.obf.js:", (err == null ? void 0 : err.message) || err);
    }
    return (accountToken) => accountToken;
  });
}
function getOrFetchToken(axios, providerContext) {
  return __async(this, null, function* () {
    var _a, _b;
    if (cachedAccountToken) return cachedAccountToken;
    const kvStore = providerContext == null ? void 0 : providerContext.kvStore;
    try {
      const saved = yield kvStore == null ? void 0 : kvStore.get("gofile_account_token");
      if (saved && typeof saved === "string") {
        cachedAccountToken = saved;
        return saved;
      }
    } catch (e) {
    }
    const accountResponse = yield axios.post(
      `${GOFILE_API}/accounts`,
      {},
      {
        headers: {
          "User-Agent": GOFILE_USER_AGENT,
          Origin: "https://gofile.io",
          Referer: "https://gofile.io/"
        }
      }
    );
    const token = (_b = (_a = accountResponse.data) == null ? void 0 : _a.data) == null ? void 0 : _b.token;
    if (!token) throw new Error("Gofile did not return an account token");
    cachedAccountToken = token;
    try {
      yield kvStore == null ? void 0 : kvStore.set("gofile_account_token", token);
    } catch (e) {
    }
    return token;
  });
}
function findFirstFile(content) {
  var _a;
  if ((content == null ? void 0 : content.type) === "file" && (content == null ? void 0 : content.link)) return content;
  for (const child of Object.values((_a = content == null ? void 0 : content.children) != null ? _a : {})) {
    const file = findFirstFile(child);
    if (file) return file;
  }
  return void 0;
}
function gofileExtractor(id, axios, providerContext) {
  return __async(this, null, function* () {
    var _a, _b, _c, _d, _e, _f, _g;
    try {
      const token = yield getOrFetchToken(axios, providerContext);
      const generateWT = yield getOrFetchGenerateWT(axios);
      const websiteToken = generateWT(token);
      const response = yield axios.get(`${GOFILE_API}/contents/${id}`, {
        params: {
          contentFilter: "",
          page: 1,
          pageSize: 1e3,
          sortField: "name",
          sortDirection: 1
        },
        headers: {
          Accept: "*/*",
          "Accept-Language": `${GOFILE_LANGUAGE},en;q=0.9`,
          Authorization: `Bearer ${token}`,
          Origin: "https://gofile.io",
          Referer: "https://gofile.io/",
          "User-Agent": GOFILE_USER_AGENT,
          "X-BL": GOFILE_LANGUAGE,
          "X-Website-Token": websiteToken
        }
      });
      if (((_a = response.data) == null ? void 0 : _a.status) !== "ok") {
        if (((_b = response.data) == null ? void 0 : _b.status) === "error-auth" || response.status === 401) {
          cachedAccountToken = null;
          try {
            yield (_c = providerContext == null ? void 0 : providerContext.kvStore) == null ? void 0 : _c.delete("gofile_account_token");
          } catch (e) {
          }
        }
        throw new Error(
          `Gofile API returned ${(_e = (_d = response.data) == null ? void 0 : _d.status) != null ? _e : "invalid data"}`
        );
      }
      const file = findFirstFile(response.data.data);
      if (!(file == null ? void 0 : file.link)) throw new Error("No downloadable file found in Gofile response");
      return { link: file.link, token };
    } catch (error) {
      if (((_f = error == null ? void 0 : error.response) == null ? void 0 : _f.status) === 401) {
        cachedAccountToken = null;
        try {
          yield (_g = providerContext == null ? void 0 : providerContext.kvStore) == null ? void 0 : _g.delete("gofile_account_token");
        } catch (e) {
        }
      }
      throwProviderError("Gofile", `extract ${id}`, error);
    }
  });
}
var console7, GOFILE_API, GOFILE_LANGUAGE, GOFILE_USER_AGENT, cachedAccountToken, cachedGenerateWT, cachedWTTime;
var init_gofile = __esm({
  "../K45movies-api/providers/extractors/gofile.ts"() {
    "use strict";
    init_providerErrors();
    console7 = require_safeConsole().console;
    GOFILE_API = "https://api.gofile.io";
    GOFILE_LANGUAGE = "en-US";
    GOFILE_USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    cachedAccountToken = null;
    cachedGenerateWT = null;
    cachedWTTime = 0;
  }
});

// ../K45movies-api/providers/extractors/hubcloud.ts
function resolveGofileLink(gofileLink, axios, providerContext) {
  return __async(this, null, function* () {
    try {
      const gofileUrl = new URL(gofileLink);
      const id = gofileUrl.pathname.split("/").filter(Boolean).pop();
      if (!id) return null;
      const gfResult = yield gofileExtractor(id, axios, providerContext);
      if (!(gfResult == null ? void 0 : gfResult.link) || !(gfResult == null ? void 0 : gfResult.token)) return null;
      return {
        server: "Gofile",
        link: gfResult.link,
        type: "mkv",
        headers: {
          Referer: "https://gofile.io/",
          Cookie: `accountToken=${gfResult.token}`
        }
      };
    } catch (error) {
      console8.log("hubcloudExtractor: resolveGofileLink error:", error);
      return null;
    }
  });
}
function hubcloudExtractor(link, signal, axios, cheerio, headers3, providerContext, isDownload, providerValue) {
  return __async(this, null, function* () {
    var _a, _b, _c, _d, _e, _f, _g;
    try {
      if (!headers3["Cookie"]) {
        headers3["Cookie"] = "ext_name=ojplmecpdpgccookcobabopnaifgidhf; xla=s4t; cf_clearance=woQrFGXtLfmEMBEiGUsVHrUBMT8s3cmguIzmMjmvpkg-1770053679-1.2.1.1-xBrQdciOJsweUF6F2T_OtH6jmyanN_TduQ0yslc_XqjU6RcHSxI7.YOKv6ry7oYo64868HYoULnVyww536H2eVI3R2e4wKzsky6abjPdfQPxqpUaXjxfJ02o6jl3_Vkwr4uiaU7Wy596Vdst3y78HXvVmKdIohhtPvp.vZ9_L7wvWdce0GRixjh_6JiqWmWMws46hwEt3hboaS1e1e4EoWCvj5b0M_jVwvSxBOAW5emFzvT3QrnRh4nyYmKDERnY";
      }
      console8.log("hubcloudExtractor", link);
      const baseUrl = link.split("/").slice(0, 3).join("/");
      const streamLinks = [];
      const openWebView = providerContext == null ? void 0 : providerContext.openWebView;
      let vLinkRes;
      try {
        vLinkRes = yield axios(`${link}`, { headers: headers3, signal });
      } catch (error) {
        if (((_a = error.response) == null ? void 0 : _a.status) === 403) {
          if (openWebView) {
            console8.log(
              `hubcloudExtractor: WAF detected (403) for ${link}, using solver...`
            );
            const cleanHeaders = __spreadProps(__spreadValues({}, headers3), { Referer: baseUrl });
            const wafResult = yield openWebView(baseUrl, {
              title: "Solve the captcha below and click done",
              description: "Required to bypass anti-bot protection.",
              headers: cleanHeaders,
              waitForCookie: "cf_clearance",
              force: true
            });
            if (wafResult.userAgent) headers3["User-Agent"] = wafResult.userAgent;
            headers3["Cookie"] = (headers3["Cookie"] ? headers3["Cookie"] + "; " : "") + wafResult.cookies;
            vLinkRes = yield axios(`${link}`, { headers: headers3, signal });
          } else {
            console8.log(
              `hubcloudExtractor: 403 Forbidden for ${link}, but openWebView solver is not available!`
            );
            throw error;
          }
        } else {
          throw error;
        }
      }
      const vLinkText = vLinkRes.data;
      const $vLink = cheerio.load(vLinkText);
      const vLinkGofileBtns = $vLink("a[href*='gofile.io']");
      for (const el of vLinkGofileBtns) {
        const gfHref = $vLink(el).attr("href");
        if (gfHref) {
          const gfStream = yield resolveGofileLink(gfHref, axios, providerContext);
          if (gfStream && !streamLinks.some((s) => s.link === gfStream.link)) {
            streamLinks.push(gfStream);
          }
        }
      }
      let vcloudLink = extractUrlFromScript(vLinkText) || $vLink(".fa-file-download.fa-lg").parent().attr("href") || link;
      console8.log("vcloudLink", vcloudLink);
      if (vcloudLink == null ? void 0 : vcloudLink.startsWith("/")) {
        vcloudLink = `${baseUrl}${vcloudLink}`;
        console8.log("New vcloudLink", vcloudLink);
      }
      if (vcloudLink == null ? void 0 : vcloudLink.includes("gofile.io")) {
        const gfStream = yield resolveGofileLink(vcloudLink, axios, providerContext);
        if (gfStream && !streamLinks.some((s) => s.link === gfStream.link)) {
          streamLinks.push(gfStream);
        }
      }
      let vcloudText = "";
      if (vcloudLink && !vcloudLink.includes("gofile.io") && vcloudLink !== link) {
        try {
          const vcloudRes = yield axios.get(vcloudLink, { headers: headers3, signal });
          vcloudText = vcloudRes.data;
        } catch (error) {
          if (((_b = error.response) == null ? void 0 : _b.status) === 403 && openWebView) {
            console8.log(
              `hubcloudExtractor: WAF detected (403) for ${vcloudLink}, using solver...`
            );
            const vcloudBaseUrl = vcloudLink.split("/").slice(0, 3).join("/");
            const cleanHeaders2 = __spreadProps(__spreadValues({}, headers3), { Referer: vcloudBaseUrl });
            const wafResult = yield openWebView(vcloudBaseUrl, {
              title: "Solve the captcha below and click done",
              description: "Required to bypass anti-bot protection.",
              headers: cleanHeaders2,
              waitForCookie: "cf_clearance",
              force: true
            });
            if (wafResult.userAgent) headers3["User-Agent"] = wafResult.userAgent;
            headers3["Cookie"] = (headers3["Cookie"] ? headers3["Cookie"] + "; " : "") + wafResult.cookies;
            const retryRes = yield axios.get(vcloudLink, { headers: headers3, signal });
            vcloudText = retryRes.data;
          } else {
            throw error;
          }
        }
      }
      const $ = cheerio.load(vcloudText);
      const linkClass = $(".btn-success.btn-lg.h6,.btn-danger,.btn-secondary");
      for (const element of linkClass) {
        const itm = $(element);
        let link2 = itm.attr("href") || "";
        switch (true) {
          case (link2 == null ? void 0 : link2.includes("pixeld")):
            console8.log("Pixeldrain link found:", link2);
            if (!(link2 == null ? void 0 : link2.includes("api"))) {
              const redirectedPixelDrainUrl = getRedirectedPixelDrainUrl(
                vLinkText,
                vcloudText
              );
              if (redirectedPixelDrainUrl) {
                console8.log(
                  "Special case for token negn6f",
                  redirectedPixelDrainUrl
                );
                link2 = redirectedPixelDrainUrl;
              }
              const token = (_c = link2.split("/").pop()) == null ? void 0 : _c.split("?")[0];
              const baseUrl2 = link2.split("/").slice(0, -2).join("/");
              link2 = `${baseUrl2}/api/file/${token}?download`;
            }
            streamLinks.push({ server: "Pixeldrain", link: link2, type: "mkv" });
            break;
          case ((link2 == null ? void 0 : link2.includes(".dev")) && !(link2 == null ? void 0 : link2.includes("/?id="))):
            streamLinks.push({ server: "CF Worker", link: link2, type: "mkv" });
            break;
          case ((link2 == null ? void 0 : link2.includes("hubcloud")) || (link2 == null ? void 0 : link2.includes("/?id="))):
            try {
              let newLink = link2;
              try {
                if (typeof fetch !== "undefined") {
                  const fRes = yield fetch(link2, {
                    headers: headers3,
                    signal,
                    redirect: "follow"
                  });
                  if (fRes.url && fRes.url.includes("googleusercontent")) {
                    newLink = fRes.url.split("?link=")[1] || fRes.url;
                  } else if (fRes.url && fRes.url !== link2) {
                    newLink = fRes.url;
                  }
                }
              } catch (e) {
              }
              if (!newLink.includes("googleusercontent")) {
                try {
                  const res1 = yield axios.get(newLink, {
                    headers: headers3,
                    signal,
                    maxRedirects: 0,
                    validateStatus: (s) => s >= 200 && s < 400
                  });
                  if ((_d = res1.headers) == null ? void 0 : _d["location"]) {
                    newLink = res1.headers["location"];
                  }
                  if (newLink.includes("googleusercontent")) {
                    newLink = newLink.split("?link=")[1] || newLink;
                  } else if (newLink.includes("http")) {
                    const res2 = yield axios.get(newLink, {
                      headers: headers3,
                      signal,
                      maxRedirects: 0,
                      validateStatus: (s) => s >= 200 && s < 400
                    });
                    if ((_e = res2.headers) == null ? void 0 : _e["location"]) {
                      const loc2 = res2.headers["location"];
                      newLink = loc2.includes("?link=") ? loc2.split("?link=")[1] : loc2;
                    }
                  }
                } catch (e) {
                }
              }
              if (newLink.includes("?link=")) {
                newLink = newLink.split("?link=")[1] || newLink;
              }
              streamLinks.push({
                server: "GDrive (download only)",
                link: newLink,
                type: "mkv"
              });
            } catch (error) {
              console8.log("hubcloudExtractor error in hubcloud link: ", error);
            }
            break;
          case (link2 == null ? void 0 : link2.includes("gofile.io")):
            try {
              const gfStream = yield resolveGofileLink(link2, axios, providerContext);
              if (gfStream && !streamLinks.some((s) => s.link === gfStream.link)) {
                streamLinks.push(gfStream);
              }
            } catch (error) {
              console8.log("hubcloudExtractor error in gofile link: ", error);
            }
            break;
          case (link2 == null ? void 0 : link2.includes("cloudflarestorage")):
            streamLinks.push({ server: "CF Storage", link: link2, type: "mkv" });
            break;
          case ((link2 == null ? void 0 : link2.includes("fastdl")) || (link2 == null ? void 0 : link2.includes("fsl."))):
            streamLinks.push({ server: "FastDl", link: link2, type: "mkv" });
            break;
          case (link2.includes("hubcdn") && !link2.includes("/?id=")):
            streamLinks.push({
              server: "HubCdn",
              link: link2,
              type: "mkv"
            });
            break;
          default:
            if ((link2 == null ? void 0 : link2.includes(".mkv")) || (link2 == null ? void 0 : link2.includes("?token="))) {
              const serverName = "CF Worker";
              streamLinks.push({ server: serverName, link: link2, type: "mkv" });
            }
            break;
        }
      }
      let preferredServer = "auto";
      try {
        const specificKey = providerValue ? `${providerValue}_preferredDownloadServer` : "";
        preferredServer = ((specificKey ? yield (_f = providerContext == null ? void 0 : providerContext.kvStore) == null ? void 0 : _f.get(specificKey) : void 0) || (yield (_g = providerContext == null ? void 0 : providerContext.kvStore) == null ? void 0 : _g.get("preferredDownloadServer")) || "auto").toLowerCase().trim();
      } catch (e) {
      }
      const getPriority = (serverName = "") => {
        const s = serverName.toLowerCase();
        if (isDownload && preferredServer !== "auto" && preferredServer !== "" && s.includes(preferredServer)) {
          return 0;
        }
        if (isDownload) {
          if (s.includes("cf storage") || s.includes("storage") || s.includes("resumable")) return 1;
          if (s.includes("gdrive") || s.includes("google") || s.includes("instant")) return 2;
          if (s.includes("pixeldrain")) return 3;
          if (s.includes("gofile")) return 4;
          if (s.includes("fastdl") || s.includes("fsl")) return 5;
          if (s.includes("hubcdn")) return 6;
          if (s.includes("cf worker") || s.includes("worker") || s.includes("fast cloud")) return 8;
          return 10;
        } else {
          if (s.includes("cf storage") || s.includes("storage")) return 1;
          if (s.includes("cf worker") || s.includes("worker") || s.includes("fast cloud")) return 2;
          if (s.includes("gofile")) return 3;
          if (s.includes("pixeldrain")) return 4;
          if (s.includes("fastdl") || s.includes("fsl")) return 5;
          if (s.includes("hubcdn")) return 6;
          if (s.includes("gdrive") || s.includes("google")) return 7;
          return 10;
        }
      };
      streamLinks.sort((a, b) => getPriority(a.server) - getPriority(b.server));
      console8.log("streamLinks", streamLinks);
      return streamLinks;
    } catch (error) {
      throwProviderError("HubCloud", `extract ${link}`, error);
    }
  });
}
var console8, hubcloudDecode, extractUrlFromScript, getPixelDrainUrl, getRedirectedPixelDrainUrl;
var init_hubcloud = __esm({
  "../K45movies-api/providers/extractors/hubcloud.ts"() {
    "use strict";
    init_providerErrors();
    init_gofile();
    console8 = require_safeConsole().console;
    hubcloudDecode = function(value) {
      if (value === void 0) {
        return "";
      }
      return atob(value.toString());
    };
    extractUrlFromScript = (html) => {
      var _a, _b, _c;
      const doubleAtobMatch = html.match(
        /(?:var|let|const)\s+\w+\s*=\s*atob\(atob\(['"]([^'"]+)['"]\)\)/
      );
      if (doubleAtobMatch == null ? void 0 : doubleAtobMatch[1]) {
        return atob(atob(doubleAtobMatch[1]));
      }
      const plainMatch = html.match(/var\s+url\s*=\s*['"]([^'"]+)['"]/);
      return hubcloudDecode((_c = (_b = (_a = plainMatch == null ? void 0 : plainMatch[1]) == null ? void 0 : _a.split("r=")) == null ? void 0 : _b[1]) != null ? _c : "") || (plainMatch == null ? void 0 : plainMatch[1]) || "";
    };
    getPixelDrainUrl = (html) => {
      const match = html.match(/var\s+pxl\s*=\s*['"]([^'"]+)['"];?/i);
      return (match == null ? void 0 : match[1]) || "";
    };
    getRedirectedPixelDrainUrl = (...htmlSources) => {
      for (const html of htmlSources) {
        if (!html) {
          continue;
        }
        const redirectedUrl = getPixelDrainUrl(html);
        if (redirectedUrl) {
          return redirectedUrl;
        }
      }
      return "";
    };
  }
});

// ../K45movies-api/providers/kmMovies/stream.ts
var stream_exports = {};
__export(stream_exports, {
  getStream: () => getStream
});
function getMagicLinksPage(url, requestHeaders) {
  return __async(this, null, function* () {
    const initialResponse = yield fetch(url, {
      headers: requestHeaders,
      credentials: "include",
      cache: "no-store",
      redirect: "manual"
    });
    const location = initialResponse.headers.get("location");
    const setCookie = initialResponse.headers.get("set-cookie");
    if (!location || !setCookie) {
      if (!initialResponse.ok) {
        throw new Error(
          `HTTP ${initialResponse.status} ${initialResponse.statusText} | URL ${url}`
        );
      }
      return { data: yield initialResponse.text() };
    }
    const cookie = setCookie.split(";", 1)[0];
    const destination = new URL(location, url).href;
    const response = yield fetch(destination, {
      headers: __spreadProps(__spreadValues({}, requestHeaders), {
        Cookie: cookie,
        Referer: url
      }),
      credentials: "include",
      cache: "no-store",
      redirect: "follow"
    });
    if (!response.ok) {
      throw new Error(
        `HTTP ${response.status} ${response.statusText} | URL ${destination}`
      );
    }
    return { data: yield response.text() };
  });
}
function getWithWAF3(url, axios, openWebView) {
  return __async(this, null, function* () {
    var _a;
    const baseUrl = url.split("/").slice(0, 3).join("/");
    const requestHeaders = __spreadProps(__spreadValues({}, headers), { Referer: baseUrl });
    try {
      if (new URL(url).hostname.includes("magiclinks")) {
        return yield getMagicLinksPage(url, requestHeaders);
      }
      return yield axios.get(url, {
        headers: requestHeaders,
        responseType: "text"
      });
    } catch (error) {
      if (((_a = error.response) == null ? void 0 : _a.status) === 403 && openWebView) {
        console9.log(`WAF detected (403) for ${url}, using solver...`);
        const wafResult = yield openWebView(baseUrl, {
          title: "Solve the captcha below and click done",
          description: "Required to bypass anti-bot protection.",
          headers: __spreadProps(__spreadValues({}, headers), { Referer: baseUrl }),
          waitForCookie: "cf_clearance"
        });
        return yield axios.get(url, {
          headers: __spreadProps(__spreadValues({}, headers), {
            Referer: baseUrl,
            Cookie: wafResult.cookies || wafResult.cookie
          }),
          responseType: "text"
        });
      }
      throw error;
    }
  });
}
function extractDownloadLinks($) {
  const links = [];
  const seen = /* @__PURE__ */ new Set();
  $("a[href]").each((_, element) => {
    var _a;
    const href = (_a = $(element).attr("href")) == null ? void 0 : _a.trim();
    if (!href || seen.has(href)) return;
    const name = $(element).text().replace(/\s+/g, " ").trim().toUpperCase();
    for (const [server, matches] of Object.entries(SERVER_PATTERNS)) {
      if (matches(name, href)) {
        seen.add(href);
        links.push({ server, link: href });
        return;
      }
    }
  });
  return links;
}
function captureRedirect(url, axios, requestHeaders) {
  return __async(this, null, function* () {
    var _a;
    const response = yield axios.get(url, {
      headers: requestHeaders,
      maxRedirects: 0,
      validateStatus: (status) => status >= 200 && status < 400
    });
    return ((_a = response.headers) == null ? void 0 : _a.location) ? new URL(response.headers.location, url).href : "";
  });
}
function resolveZipZap(link, axios, cheerio, commonHeaders) {
  return __async(this, null, function* () {
    try {
      const downloadUrl = new URL(link);
      const requestHeaders = __spreadProps(__spreadValues(__spreadValues({}, headers), commonHeaders), {
        Referer: downloadUrl.origin
      });
      const pageResponse = yield axios.get(downloadUrl.href, {
        headers: requestHeaders
      });
      const $ = cheerio.load(pageResponse.data);
      const r2Href = $("a[href*='dl=r2']").first().attr("href");
      if (!r2Href) return null;
      const r2Url = new URL(r2Href, downloadUrl);
      const rawUrl = yield captureRedirect(r2Url.href, axios, __spreadProps(__spreadValues({}, requestHeaders), {
        Referer: downloadUrl.href
      }));
      return rawUrl ? { server: "ZIP-ZAP", link: rawUrl, type: "mkv" } : null;
    } catch (err) {
      console9.log("resolveZipZap error:", (err == null ? void 0 : err.message) || err);
      return null;
    }
  });
}
function resolveBuzzheavier(link, axios, cheerio, commonHeaders) {
  return __async(this, null, function* () {
    var _a, _b;
    try {
      const origin = new URL(link).origin;
      const requestHeaders = __spreadProps(__spreadValues(__spreadValues({}, browserHeaders), commonHeaders), {
        Referer: origin
      });
      const pageResponse = yield axios.get(link, { headers: requestHeaders });
      const $ = cheerio.load(pageResponse.data);
      const downloadPath = $("a.download-btn").attr("hx-get");
      if (!downloadPath) return null;
      const downloadUrl = new URL(downloadPath, origin).href;
      const setCookie = (_a = pageResponse.headers) == null ? void 0 : _a["set-cookie"];
      const cookie = (Array.isArray(setCookie) ? setCookie : [setCookie]).filter(Boolean).map((value) => value.split(";", 1)[0]).join("; ");
      const downloadResponse = yield axios.head(downloadUrl, {
        headers: __spreadValues(__spreadProps(__spreadValues({}, requestHeaders), {
          Referer: link,
          "HX-Request": "true",
          "HX-Current-URL": link
        }), cookie ? { Cookie: cookie } : {}),
        validateStatus: (status) => status >= 200 && status < 300
      });
      const redirectUrl = (_b = downloadResponse.headers) == null ? void 0 : _b["hx-redirect"];
      if (!redirectUrl) return null;
      return {
        server: "BUZZHEAVIER",
        link: new URL(redirectUrl, origin).href,
        type: "mkv",
        headers: {
          Referer: link,
          "User-Agent": requestHeaders["User-Agent"]
        }
      };
    } catch (err) {
      console9.log("resolveBuzzheavier error:", (err == null ? void 0 : err.message) || err);
      return null;
    }
  });
}
function resolveSkyDrop(link, axios, providerContext) {
  return __async(this, null, function* () {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k, _l, _m, _n, _o, _p, _q, _r, _s;
    try {
      const skyDropUrl = new URL(link);
      const origin = skyDropUrl.origin;
      const id = skyDropUrl.searchParams.get("id");
      if (!id) return null;
      const reqHeaders = __spreadProps(__spreadValues({}, headers), {
        Referer: link,
        Origin: origin,
        "X-Requested-With": "XMLHttpRequest"
      });
      const getRes = yield axios.get(link, { headers: reqHeaders });
      let setCookie = ((_a = getRes.headers) == null ? void 0 : _a["set-cookie"]) || ((_b = getRes.headers) == null ? void 0 : _b["Set-Cookie"]) || ((_c = getRes.headers) == null ? void 0 : _c["x-set-cookie"]) || ((_d = getRes.headers) == null ? void 0 : _d["X-Set-Cookie"]) || (typeof ((_e = getRes.headers) == null ? void 0 : _e.get) === "function" ? getRes.headers.get("x-set-cookie") || getRes.headers.get("set-cookie") : "");
      if (!setCookie && (providerContext == null ? void 0 : providerContext.openWebView)) {
        try {
          const waf = yield providerContext.openWebView(link, {
            headers: reqHeaders,
            waitForCookie: "skydrop_download"
          });
          if (waf == null ? void 0 : waf.cookies) {
            setCookie = waf.cookies;
          }
        } catch (e) {
        }
      }
      if (setCookie) {
        const cookieHeader = (Array.isArray(setCookie) ? setCookie : [setCookie]).map((c) => c.split(";")[0]).join("; ");
        reqHeaders["Cookie"] = cookieHeader;
      }
      const resolveRes = yield axios.post(
        `${origin}/resolve/`,
        {},
        { headers: reqHeaders }
      );
      if (((_f = resolveRes.data) == null ? void 0 : _f.success) && ((_g = resolveRes.data) == null ? void 0 : _g.ready_url)) {
        const readyUrl = new URL(resolveRes.data.ready_url, origin).href;
        const readyRes = yield axios.get(readyUrl, {
          headers: __spreadProps(__spreadValues({}, reqHeaders), {
            Referer: link
          })
        });
        const extraCookieRaw = ((_h = readyRes.headers) == null ? void 0 : _h["set-cookie"]) || ((_i = readyRes.headers) == null ? void 0 : _i["Set-Cookie"]) || (typeof ((_j = readyRes.headers) == null ? void 0 : _j.get) === "function" ? readyRes.headers.get("set-cookie") : "");
        if (extraCookieRaw) {
          const extraCookie = (Array.isArray(extraCookieRaw) ? extraCookieRaw : [extraCookieRaw]).map((c) => c.split(";")[0]).join("; ");
          reqHeaders["Cookie"] = (reqHeaders["Cookie"] ? reqHeaders["Cookie"] + "; " : "") + extraCookie;
        }
        let finalLocation = "";
        try {
          const fetchRes = yield axios.post(
            `${origin}/fetch/`,
            {},
            {
              headers: __spreadProps(__spreadValues({}, reqHeaders), {
                Referer: readyUrl
              }),
              maxRedirects: 0,
              validateStatus: (status) => status >= 200 && status < 400
            }
          );
          const loc = ((_k = fetchRes.headers) == null ? void 0 : _k.location) || ((_l = fetchRes.headers) == null ? void 0 : _l["location"]) || (typeof ((_m = fetchRes.headers) == null ? void 0 : _m.get) === "function" ? fetchRes.headers.get("location") : "") || ((_n = fetchRes.request) == null ? void 0 : _n.responseURL) || "";
          if (loc && (loc.includes("http") || loc.startsWith("/"))) {
            finalLocation = new URL(loc, origin).href;
          }
        } catch (err) {
          const loc = ((_p = (_o = err.response) == null ? void 0 : _o.headers) == null ? void 0 : _p.location) || ((_r = (_q = err.response) == null ? void 0 : _q.headers) == null ? void 0 : _r["location"]) || ((_s = err.request) == null ? void 0 : _s.responseURL);
          if (loc && (loc.includes("http") || loc.startsWith("/"))) {
            finalLocation = new URL(loc, origin).href;
          }
        }
        if (!finalLocation && typeof fetch !== "undefined") {
          const controller = new AbortController();
          try {
            const fRes = yield fetch(`${origin}/fetch/`, {
              method: "POST",
              headers: __spreadProps(__spreadValues({}, reqHeaders), {
                Referer: readyUrl
              }),
              signal: controller.signal
            });
            if (fRes.url && fRes.url.includes("googleusercontent")) {
              finalLocation = fRes.url;
            } else if (fRes.headers.get("location")) {
              finalLocation = fRes.headers.get("location") || "";
            }
          } catch (e) {
          } finally {
            controller.abort();
          }
        }
        if (finalLocation && finalLocation.includes("googleusercontent")) {
          return {
            server: "G-Drive (download only)",
            link: finalLocation,
            type: "mkv"
          };
        }
        return {
          server: finalLocation ? "G-Drive (download only)" : "SkyDrop (download only)",
          link: finalLocation || `${origin}/fetch/`,
          type: "mkv",
          headers: __spreadProps(__spreadValues({
            Referer: readyUrl
          }, reqHeaders["Cookie"] ? { Cookie: reqHeaders["Cookie"] } : {}), {
            "User-Agent": headers["User-Agent"]
          })
        };
      }
    } catch (err) {
      console9.log("resolveSkyDrop error:", (err == null ? void 0 : err.message) || err);
    }
    return null;
  });
}
function resolveGofile(link, axios, providerContext) {
  return __async(this, null, function* () {
    try {
      if (!link.includes("gofile.io")) return null;
      const gofileUrl = new URL(link);
      const id = gofileUrl.pathname.split("/").filter(Boolean).pop();
      if (!id || id.endsWith(".php") || id.endsWith(".html")) return null;
      const result = yield gofileExtractor(id, axios, providerContext);
      if (!(result == null ? void 0 : result.link) || !(result == null ? void 0 : result.token)) return null;
      return {
        server: "Gofile",
        link: result.link,
        type: "mkv",
        headers: {
          Referer: "https://gofile.io/",
          Cookie: `accountToken=${result.token}`
        }
      };
    } catch (err) {
      console9.log("resolveGofile error:", (err == null ? void 0 : err.message) || err);
      return null;
    }
  });
}
function resolveHubcloud(link, signal, axios, cheerio, commonHeaders, providerContext, isDownload) {
  return __async(this, null, function* () {
    try {
      const streams = yield hubcloudExtractor(
        link,
        signal,
        axios,
        cheerio,
        __spreadValues(__spreadProps(__spreadValues({}, headers), {
          Referer: link
        }), commonHeaders),
        providerContext
      );
      if (!(streams == null ? void 0 : streams.length)) return null;
      if (isDownload) {
        streams.sort((a, b) => {
          const aIsDownload = a.server.toLowerCase().includes("download");
          const bIsDownload = b.server.toLowerCase().includes("download");
          if (aIsDownload && !bIsDownload) return -1;
          if (!aIsDownload && bIsDownload) return 1;
          return 0;
        });
      }
      return streams[0];
    } catch (err) {
      console9.log("resolveHubcloud error:", (err == null ? void 0 : err.message) || err);
      return null;
    }
  });
}
function getStream(_0) {
  return __async(this, arguments, function* ({
    link,
    type,
    signal,
    providerContext,
    isDownload
  }) {
    const { axios, cheerio, openWebView, commonHeaders } = providerContext;
    try {
      const resolvers = {
        "ZIP-ZAP": (l) => resolveZipZap(l, axios, cheerio, commonHeaders || {}),
        BUZZHEAVIER: (l) => resolveBuzzheavier(l, axios, cheerio, commonHeaders || {}),
        SKYDROP: (l) => resolveSkyDrop(l, axios, providerContext),
        GOFILE: (l) => resolveGofile(l, axios, providerContext),
        HUBCLOUD: (l) => resolveHubcloud(
          l,
          signal,
          axios,
          cheerio,
          commonHeaders || {},
          providerContext,
          isDownload
        )
      };
      for (const [server, matches] of Object.entries(SERVER_PATTERNS)) {
        if (matches("", link)) {
          try {
            const stream = yield resolvers[server](link);
            if (stream) return [stream];
          } catch (err) {
            console9.log(`Direct ${server} check failed:`, (err == null ? void 0 : err.message) || err);
          }
        }
      }
      const res = yield getWithWAF3(link, axios, openWebView);
      const $ = cheerio.load(res.data);
      const downloadLinks = extractDownloadLinks($);
      const streams = [];
      const seen = /* @__PURE__ */ new Set();
      const resolverFailures = [];
      const serverOrder = isDownload ? ["SKYDROP", "ZIP-ZAP", "BUZZHEAVIER", "GOFILE", "HUBCLOUD"] : ["ZIP-ZAP", "BUZZHEAVIER", "GOFILE", "HUBCLOUD", "SKYDROP"];
      for (const server of serverOrder) {
        for (const { link: dlLink } of downloadLinks.filter(
          (d) => d.server === server
        )) {
          try {
            const stream = yield resolvers[server](dlLink);
            if (stream && !seen.has(stream.link)) {
              seen.add(stream.link);
              streams.push(stream);
              break;
            }
          } catch (error) {
            console9.log(`${server} failed:`, (error == null ? void 0 : error.message) || error);
            resolverFailures.push(`${server}: ${(error == null ? void 0 : error.message) || String(error)}`);
          }
        }
      }
      if (downloadLinks.length > 0 && streams.length === 0 && resolverFailures.length > 0) {
        throw new Error(
          `All stream resolvers failed: ${resolverFailures.join("; ")}`
        );
      }
      return streams;
    } catch (error) {
      throwProviderError("KMMovies", "stream", error);
    }
  });
}
var console9, headers, browserHeaders, SERVER_PATTERNS;
var init_stream = __esm({
  "../K45movies-api/providers/kmMovies/stream.ts"() {
    "use strict";
    init_gofile();
    init_hubcloud();
    init_providerErrors();
    console9 = require_safeConsole().console;
    headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      Pragma: "no-cache",
      "Cache-Control": "no-cache"
    };
    browserHeaders = __spreadProps(__spreadValues({}, headers), {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
      "Accept-Language": "en-US,en;q=0.9,en-IN;q=0.8",
      DNT: "1",
      Priority: "u=0, i",
      "Sec-CH-UA": '"Not;A=Brand";v="8", "Chromium";v="131", "Microsoft Edge";v="131"',
      "Sec-CH-UA-Mobile": "?0",
      "Sec-CH-UA-Platform": '"Windows"',
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
      "Sec-Fetch-User": "?1",
      "Upgrade-Insecure-Requests": "1"
    });
    SERVER_PATTERNS = {
      "ZIP-ZAP": (name, href) => name.includes("ZIP-ZAP") || href.includes("kmphotos.cv/download"),
      BUZZHEAVIER: (name, href) => name.includes("BUZZHEAVIER") || name.includes("BUZZHIEVER") || href.includes("bzzhr.co"),
      SKYDROP: (name, href) => name.includes("SKYDROP") || href.includes("skydrop.sbs/"),
      GOFILE: (name, href) => href.includes("gofile.io/") || name.includes("GOFILE") && !href.includes(".php"),
      HUBCLOUD: (name, href) => name.includes("HUBCLOUD") || href.includes("hubcloud.")
    };
  }
});

// ../K45movies-api/providers/theintrodb.ts
function getIntroDbCache() {
  const state = typeof providerGlobal !== "undefined" && providerGlobal ? providerGlobal : globalThis;
  if (!state.__vegaTheIntroDbCache__ || typeof state.__vegaTheIntroDbCache__ !== "object") {
    state.__vegaTheIntroDbCache__ = /* @__PURE__ */ Object.create(null);
  }
  return state.__vegaTheIntroDbCache__;
}
function fetchTheIntroDbSkipTimings(_0) {
  return __async(this, arguments, function* ({
    imdbId,
    tmdbId,
    season,
    episode,
    providerContext,
    signal,
    timeout = 4e3
  }) {
    if (!imdbId && !tmdbId) return [];
    if (!season || !episode || season < 1 || episode < 1) return [];
    const cache = getIntroDbCache();
    const cacheKey = `${imdbId || tmdbId}:${season}:${episode}`;
    const cached = cache[cacheKey];
    if (cached) {
      if (typeof cached.then === "function") {
        return cached;
      }
      return cached;
    }
    const params = new URLSearchParams();
    if (imdbId) params.set("imdb_id", imdbId);
    if (tmdbId) params.set("tmdb_id", tmdbId.toString());
    params.set("season", season.toString());
    params.set("episode", episode.toString());
    const fetchPromise = (() => __async(null, null, function* () {
      var _a, _b, _c;
      try {
        const url = `https://api.theintrodb.org/v2/media?${params.toString()}`;
        const res = yield providerContext.axios.get(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
            Accept: "application/json"
          },
          timeout,
          signal
        });
        const data = res.data;
        if (!data || typeof data !== "object") {
          cache[cacheKey] = [];
          return [];
        }
        const skipIntervals = [];
        if (Array.isArray(data.intro)) {
          for (const item of data.intro) {
            const startMs = (_a = item == null ? void 0 : item.start_ms) != null ? _a : 0;
            const endMs = item == null ? void 0 : item.end_ms;
            if (typeof endMs === "number" && endMs > startMs) {
              skipIntervals.push({
                title: "Intro",
                from: Number((startMs / 1e3).toFixed(2)),
                to: Number((endMs / 1e3).toFixed(2))
              });
            }
          }
        }
        if (Array.isArray(data.recap)) {
          for (const item of data.recap) {
            const startMs = (_b = item == null ? void 0 : item.start_ms) != null ? _b : 0;
            const endMs = item == null ? void 0 : item.end_ms;
            if (typeof endMs === "number" && endMs > startMs) {
              skipIntervals.push({
                title: "Recap",
                from: Number((startMs / 1e3).toFixed(2)),
                to: Number((endMs / 1e3).toFixed(2))
              });
            }
          }
        }
        if (Array.isArray(data.credits)) {
          for (const item of data.credits) {
            const startMs = item == null ? void 0 : item.start_ms;
            const endMs = item == null ? void 0 : item.end_ms;
            if (typeof startMs === "number" && typeof endMs === "number" && endMs > startMs) {
              skipIntervals.push({
                title: "Credits",
                from: Number((startMs / 1e3).toFixed(2)),
                to: Number((endMs / 1e3).toFixed(2))
              });
            }
          }
        }
        if (Array.isArray(data.preview)) {
          for (const item of data.preview) {
            const startMs = (_c = item == null ? void 0 : item.start_ms) != null ? _c : 0;
            const endMs = item == null ? void 0 : item.end_ms;
            if (typeof endMs === "number" && endMs > startMs) {
              skipIntervals.push({
                title: "Preview",
                from: Number((startMs / 1e3).toFixed(2)),
                to: Number((endMs / 1e3).toFixed(2))
              });
            }
          }
        }
        cache[cacheKey] = skipIntervals;
        return skipIntervals;
      } catch (e) {
        delete cache[cacheKey];
        return [];
      }
    }))();
    cache[cacheKey] = fetchPromise;
    return fetchPromise;
  });
}
function enrichEpisodesWithSkipTimings(episodes, imdbId, season, providerContext, signal) {
  return __async(this, null, function* () {
    if (!imdbId || !season || season < 1 || !/^tt\d+$/.test(imdbId)) {
      return episodes;
    }
    const promises = episodes.map((ep) => __async(null, null, function* () {
      const episodeNum = getEpisodeNumber(ep.title, season);
      if (!episodeNum || episodeNum < 1) {
        return ep;
      }
      const skipTimings = yield fetchTheIntroDbSkipTimings({
        imdbId,
        season,
        episode: episodeNum,
        providerContext,
        signal
      });
      if (skipTimings && skipTimings.length > 0) {
        return __spreadProps(__spreadValues({}, ep), {
          skip: skipTimings
        });
      }
      return ep;
    }));
    return Promise.all(promises);
  });
}
var console10;
var init_theintrodb = __esm({
  "../K45movies-api/providers/theintrodb.ts"() {
    "use strict";
    init_getCinemetaMeta();
    console10 = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/kmMovies/episodes.ts
var episodes_exports = {};
__export(episodes_exports, {
  getEpisodes: () => getEpisodes
});
var console11, headers2, getEpisodes;
var init_episodes = __esm({
  "../K45movies-api/providers/kmMovies/episodes.ts"() {
    "use strict";
    init_providerErrors();
    init_getCinemetaMeta();
    init_theintrodb();
    console11 = require_safeConsole().console;
    headers2 = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36 Edg/149.0.0.0",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      Pragma: "no-cache",
      "Cache-Control": "no-cache"
    };
    getEpisodes = function(_0) {
      return __async(this, arguments, function* ({
        url,
        providerContext
      }) {
        var _a, _b;
        try {
          const { axios, cheerio } = providerContext;
          const context = readCinemetaContext(url);
          const res = yield axios.get(context.requestUrl, { headers: headers2 });
          const $ = cheerio.load(res.data);
          const episodes = [];
          let epCount = 1;
          $("a.dl-btn").each((_, el) => {
            const href = $(el).attr("href");
            if (href) {
              episodes.push({
                title: `Episode ${epCount}`,
                link: href
              });
              epCount++;
            }
          });
          const quickDownload = yield (_a = providerContext.kvStore) == null ? void 0 : _a.get("kmMovies_quickDownload");
          if (!context.imdbId || !context.season) {
            return episodes.map((e) => __spreadProps(__spreadValues({}, e), {
              quickDownload: quickDownload != null ? quickDownload : true
            }));
          }
          let enriched = episodes;
          try {
            const cinemeta = yield getCinemetaMeta(
              context.imdbId,
              "series",
              providerContext
            );
            if (cinemeta) {
              enriched = enrichCinemetaEpisodes(
                episodes,
                cinemeta.videos || [],
                context.season
              );
            }
          } catch (e) {
            console11.warn("KMMovies: Cinemeta episode lookup failed", e);
          }
          const skipTimings = yield (_b = providerContext.kvStore) == null ? void 0 : _b.get("kmMovies_skipTimings");
          if (skipTimings != null ? skipTimings : true) {
            try {
              enriched = yield enrichEpisodesWithSkipTimings(
                enriched,
                context.imdbId,
                context.season,
                providerContext
              );
            } catch (e) {
              console11.warn("KMMovies: Skip timings lookup failed", e);
            }
          }
          return enriched.map((e) => __spreadProps(__spreadValues({}, e), {
            quickDownload: quickDownload != null ? quickDownload : true
          }));
        } catch (err) {
          throwProviderError("KMMovies", "episodes", err);
        }
      });
    };
  }
});

// ../K45movies-api/providers/kmMovies/kmMovies.entry.js
Object.assign(exports, (init_catalog(), __toCommonJS(catalog_exports)));
Object.assign(exports, (init_posts(), __toCommonJS(posts_exports)));
Object.assign(exports, (init_meta(), __toCommonJS(meta_exports)));
Object.assign(exports, (init_stream(), __toCommonJS(stream_exports)));
Object.assign(exports, (init_episodes(), __toCommonJS(episodes_exports)));
