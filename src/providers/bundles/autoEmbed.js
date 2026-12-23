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

// ../K45movies-api/providers/autoEmbed/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres
});
var console, catalog, genres;
var init_catalog = __esm({
  "../K45movies-api/providers/autoEmbed/catalog.ts"() {
    "use strict";
    console = require_safeConsole().console;
    catalog = [
      {
        title: "Popular Movies",
        filter: "/top/catalog/movie/top.json"
      },
      {
        title: "Popular TV Shows",
        filter: "/top/catalog/series/top.json"
      },
      {
        title: "Featured Movies",
        filter: "/imdbRating/catalog/movie/imdbRating.json"
      },
      {
        title: "Featured TV Shows",
        filter: "/imdbRating/catalog/series/imdbRating.json"
      }
    ];
    genres = [];
  }
});

// ../K45movies-api/providers/autoEmbed/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});
var console2, getPosts, getSearchPosts;
var init_posts = __esm({
  "../K45movies-api/providers/autoEmbed/posts.ts"() {
    "use strict";
    console2 = require_safeConsole().console;
    getPosts = function(_0) {
      return __async(this, arguments, function* ({
        filter,
        signal,
        providerContext
      }) {
        try {
          const catalog2 = [];
          const url = "https://cinemeta-catalogs.strem.io" + filter;
          console2.log("allGetPostUrl", url);
          const res = yield providerContext.axios.get(url, {
            headers: providerContext.commonHeaders,
            signal
          });
          const data = res.data;
          data == null ? void 0 : data.metas.map((result) => {
            const title = result == null ? void 0 : result.name;
            const id = (result == null ? void 0 : result.imdb_id) || (result == null ? void 0 : result.id);
            const type = result == null ? void 0 : result.type;
            const image = result == null ? void 0 : result.poster;
            const rating = (result == null ? void 0 : result.imdbRating) || (result == null ? void 0 : result.rating);
            const tag = rating ? `${rating}\u2605` : void 0;
            if (id) {
              catalog2.push({
                title,
                link: `https://v3-cinemeta.strem.io/meta/${type}/${id}.json`,
                image,
                tag
              });
            }
          });
          console2.log("catalog", catalog2.length);
          return catalog2;
        } catch (err) {
          console2.error("AutoEmbed error ", err);
          return [];
        }
      });
    };
    getSearchPosts = function(_0) {
      return __async(this, arguments, function* ({
        searchQuery,
        page,
        // providerValue,
        signal,
        providerContext
      }) {
        try {
          if (page > 1) {
            return [];
          }
          const catalog2 = [];
          const url1 = `https://v3-cinemeta.strem.io/catalog/series/top/search=${encodeURI(
            searchQuery
          )}.json`;
          const url2 = `https://v3-cinemeta.strem.io/catalog/movie/top/search=${encodeURI(
            searchQuery
          )}.json`;
          const res = yield providerContext.axios.get(url1, {
            headers: providerContext.commonHeaders,
            signal
          });
          const data = res.data;
          data == null ? void 0 : data.metas.map((result) => {
            const title = result.name || "";
            const id = (result == null ? void 0 : result.imdb_id) || (result == null ? void 0 : result.id);
            const image = result == null ? void 0 : result.poster;
            const type = result == null ? void 0 : result.type;
            const rating = (result == null ? void 0 : result.imdbRating) || (result == null ? void 0 : result.rating);
            const tag = rating ? `${rating}\u2605` : void 0;
            if (id) {
              catalog2.push({
                title,
                link: `https://v3-cinemeta.strem.io/meta/${type}/${id}.json`,
                image,
                tag
              });
            }
          });
          const res2 = yield providerContext.axios.get(url2, {
            headers: providerContext.commonHeaders,
            signal
          });
          const data2 = res2.data;
          data2 == null ? void 0 : data2.metas.map((result) => {
            const title = (result == null ? void 0 : result.name) || "";
            const id = (result == null ? void 0 : result.imdb_id) || (result == null ? void 0 : result.id);
            const image = result == null ? void 0 : result.poster;
            const type = result == null ? void 0 : result.type;
            const rating = (result == null ? void 0 : result.imdbRating) || (result == null ? void 0 : result.rating);
            const tag = rating ? `${rating}\u2605` : void 0;
            if (id) {
              catalog2.push({
                title,
                link: `https://v3-cinemeta.strem.io/meta/${type}/${id}.json`,
                image,
                tag
              });
            }
          });
          return catalog2;
        } catch (err) {
          console2.error("AutoEmbed error ", err);
          return [];
        }
      });
    };
  }
});

// ../K45movies-api/providers/getCinemetaMeta.ts
function isCinemetaPromise(value) {
  return typeof value.then === "function";
}
function getCache() {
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
    const cache = getCache();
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
function formatEpisodeTitle(episode, name) {
  const epNum = Number(episode);
  if (!name || !name.trim()) {
    return `Episode ${episode}`;
  }
  let cleanName = name.trim();
  cleanName = cleanName.replace(/^(?:s\d+\s*e\d+|\d+x\d+)\s*[:.-]\s*/i, "");
  cleanName = cleanName.replace(
    new RegExp(`^episodes?\\s*0*${epNum}\\s*[:.-]\\s*`, "i"),
    ""
  );
  if (new RegExp(`^0*${epNum}\\s*\\.\\s*`, "i").test(cleanName)) {
    return cleanName;
  }
  if (new RegExp(`^0*${epNum}\\s*[:.-]\\s*`, "i").test(cleanName)) {
    return `${epNum}. ${cleanName.replace(new RegExp(`^0*${epNum}\\s*[:.-]\\s*`, "i"), "")}`;
  }
  if (new RegExp(`^episodes?\\s*0*${epNum}$`, "i").test(cleanName)) {
    return `Episode ${epNum}`;
  }
  return `${epNum}. ${cleanName}`;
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
var console3, CINEMETA_BASE_URL;
var init_getCinemetaMeta = __esm({
  "../K45movies-api/providers/getCinemetaMeta.ts"() {
    "use strict";
    console3 = require_safeConsole().console;
    CINEMETA_BASE_URL = "https://v3-cinemeta.strem.io/meta";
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
var console4;
var init_theintrodb = __esm({
  "../K45movies-api/providers/theintrodb.ts"() {
    "use strict";
    init_getCinemetaMeta();
    console4 = require_safeConsole().console;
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
var console5;
var init_providerErrors = __esm({
  "../K45movies-api/providers/providerErrors.ts"() {
    "use strict";
    console5 = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/autoEmbed/meta.ts
var meta_exports = {};
__export(meta_exports, {
  getMeta: () => getMeta
});
function getRequest(link) {
  var _a;
  const imdbId = ((_a = link.match(/tt\d+/)) == null ? void 0 : _a[0]) || "";
  const type = /\bseries\b/i.test(link) ? "series" : "movie";
  if (!imdbId) throw new Error(`Missing IMDb ID in metadata link: ${link}`);
  return { imdbId, type };
}
function createPayload(imdbId, type, meta, video) {
  var _a, _b, _c, _d, _e;
  const videoParts = ((_a = video == null ? void 0 : video.id) == null ? void 0 : _a.split(":")) || [];
  return JSON.stringify({
    title: meta.name || "",
    imdbId,
    season: ((_b = video == null ? void 0 : video.season) == null ? void 0 : _b.toString()) || videoParts[1] || "",
    episode: ((_d = (_c = video == null ? void 0 : video.episode) != null ? _c : video == null ? void 0 : video.number) == null ? void 0 : _d.toString()) || videoParts[2] || "",
    type,
    tmdbId: ((_e = meta.moviedb_id) == null ? void 0 : _e.toString()) || "",
    year: meta.year
  });
}
var console6, getMeta;
var init_meta = __esm({
  "../K45movies-api/providers/autoEmbed/meta.ts"() {
    "use strict";
    init_getCinemetaMeta();
    init_theintrodb();
    init_providerErrors();
    console6 = require_safeConsole().console;
    getMeta = function(_0) {
      return __async(this, arguments, function* ({
        link,
        providerContext
      }) {
        var _a, _b;
        try {
          const { imdbId, type } = getRequest(link);
          const meta = yield getCinemetaMeta(imdbId, type, providerContext);
          if (!meta) {
            return {
              title: imdbId,
              synopsis: "",
              image: "",
              imdbId,
              type,
              linkList: []
            };
          }
          const linkList = [];
          if (type === "series") {
            const seasons = /* @__PURE__ */ new Map();
            const now = Date.now();
            for (const video of meta.videos || []) {
              const episode = (_a = video.episode) != null ? _a : video.number;
              if (!video.season || video.season <= 0 || !episode) continue;
              const releaseStr = video.released || video.firstAired;
              if (releaseStr) {
                const releaseTime = new Date(releaseStr).getTime();
                if (!isNaN(releaseTime) && releaseTime > now) {
                  continue;
                }
              }
              const episodes = seasons.get(video.season) || [];
              episodes.push({
                title: formatEpisodeTitle(episode, video.name),
                link: createPayload(imdbId, "series", meta, video)
              });
              seasons.set(video.season, episodes);
            }
            const skipTimings = yield (_b = providerContext.kvStore) == null ? void 0 : _b.get("autoEmbed_skipTimings");
            for (const season of [...seasons.keys()].sort((a, b) => a - b)) {
              const seasonEpisodes = seasons.get(season) || [];
              if (seasonEpisodes.length === 0) continue;
              let directLinks = enrichCinemetaEpisodes(
                seasonEpisodes,
                meta.videos || [],
                season
              );
              if (skipTimings != null ? skipTimings : true) {
                directLinks = yield enrichEpisodesWithSkipTimings(
                  directLinks,
                  imdbId,
                  season,
                  providerContext
                );
              }
              linkList.push({
                title: `Season ${season}`,
                directLinks
              });
            }
          } else {
            linkList.push({
              title: meta.name || "Movie",
              directLinks: [
                {
                  title: "Movie",
                  type: "movie",
                  link: createPayload(imdbId, "movie", meta)
                }
              ]
            });
          }
          return applyCinemetaMeta(
            {
              title: meta.name || "",
              synopsis: meta.description || "",
              image: meta.background || meta.poster || "",
              poster: meta.poster || "",
              imdbId: imdbId || meta.imdb_id || "",
              type,
              linkList
            },
            meta
          );
        } catch (err) {
          throwProviderError("AutoEmbed", "metadata", err);
        }
      });
    };
  }
});

// ../K45movies-api/providers/extractors/cinejoy.ts
function safeBtoa(str) {
  if (typeof btoa !== "undefined") return btoa(str);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
  let output = "";
  for (let block = 0, charCode, i = 0, map = chars; str.charAt(i | 0) || (map = "=", i % 1); output += map.charAt(63 & block >> 8 - i % 1 * 8)) {
    charCode = str.charCodeAt(i += 3 / 4);
    if (charCode > 255) {
      throw new Error("Invalid character in btoa");
    }
    block = block << 8 | charCode;
  }
  return output;
}
function safeAtob(input) {
  if (typeof atob !== "undefined") return atob(input);
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
  let str = String(input).replace(/=+$/, "");
  let output = "";
  if (str.length % 4 === 1) {
    throw new Error("Invalid atob length");
  }
  for (let bc = 0, bs = 0, buffer, i = 0; buffer = str.charAt(i++); ~buffer && (bs = bc % 4 ? bs * 64 + buffer : buffer, bc++ % 4) ? output += String.fromCharCode(255 & bs >> (-2 * bc & 6)) : 0) {
    buffer = chars.indexOf(buffer);
  }
  return output;
}
function getCinejoyChunkUrl(axios, headers, signal) {
  return __async(this, null, function* () {
    if (cachedChunkUrl) return cachedChunkUrl;
    const defaultUrl = "https://cinejoy.pk/_app/immutable/chunks/DHJgaGwg.js";
    try {
      const res = yield axios.get(defaultUrl, { headers, timeout: 5e3, signal });
      if (typeof res.data === "string" && res.data.includes("WebAssembly") && res.data.includes('+"/g"')) {
        cachedChunkUrl = defaultUrl;
        cachedCode = res.data;
        return defaultUrl;
      }
    } catch (e) {
    }
    try {
      const homeRes = yield axios.get("https://cinejoy.pk", {
        headers,
        timeout: 6e3,
        signal
      });
      const html = typeof homeRes.data === "string" ? homeRes.data : "";
      const appMatch = html.match(
        /_app\/immutable\/entry\/app\.[a-zA-Z0-9_-]+\.js/
      );
      if (appMatch) {
        const appRes = yield axios.get(`https://cinejoy.pk/${appMatch[0]}`, {
          headers,
          timeout: 6e3,
          signal
        });
        const appText = typeof appRes.data === "string" ? appRes.data : "";
        const node25Match = appText.match(/nodes\/25\.[a-zA-Z0-9_-]+\.js/);
        if (node25Match) {
          const node25Res = yield axios.get(
            `https://cinejoy.pk/_app/immutable/${node25Match[0]}`,
            { headers, timeout: 6e3, signal }
          );
          const node25Text = typeof node25Res.data === "string" ? node25Res.data : "";
          const chunkMatches = [
            ...node25Text.matchAll(/chunks\/([a-zA-Z0-9_-]+\.js)/g)
          ].map((m) => m[1]);
          for (const ch of chunkMatches) {
            const chUrl = `https://cinejoy.pk/_app/immutable/chunks/${ch}`;
            const chRes = yield axios.get(chUrl, { headers, timeout: 6e3, signal });
            const chText = typeof chRes.data === "string" ? chRes.data : "";
            if (chText.includes("WebAssembly") && chText.includes('+"/g"')) {
              cachedChunkUrl = chUrl;
              cachedCode = chText;
              return chUrl;
            }
          }
        }
      }
    } catch (e) {
    }
    cachedChunkUrl = defaultUrl;
    return defaultUrl;
  });
}
function extractCinejoyStreams(_0) {
  return __async(this, arguments, function* ({
    tmdbId,
    season,
    episode,
    type,
    providerContext,
    signal
  }) {
    const { axios, commonHeaders } = providerContext;
    const isMovie = type === "movie";
    if (!tmdbId) return [];
    const headers = __spreadValues({
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Origin: "https://cinejoy.pk",
      Referer: `https://cinejoy.pk/watch/${isMovie ? "movie" : "tv"}/${tmdbId}${isMovie ? "" : `/${season || 1}/${episode || 1}`}`
    }, commonHeaders || {});
    try {
      if (!cachedCode) {
        const chunkUrl = yield getCinejoyChunkUrl(axios, headers, signal);
        if (!cachedCode) {
          const chunkRes = yield axios.get(chunkUrl, { headers, timeout: 8e3, signal });
          cachedCode = chunkRes.data;
        }
      }
      const now = Date.now();
      if (now - lastServerFetchTime > 3e5) {
        axios.get("https://api.wing.st/servers", { headers, timeout: 5e3, signal }).then((sRes) => {
          var _a, _b;
          if ((_b = (_a = sRes.data) == null ? void 0 : _a.servers) == null ? void 0 : _b.length) {
            cachedServers = sRes.data.servers.filter(
              (s) => s && s.name !== "Lisbon" && s.status !== "offline"
            );
            lastServerFetchTime = Date.now();
          }
        }).catch(() => {
        });
      }
      const subPromise = (() => __async(null, null, function* () {
        try {
          const subUrl = `https://subs.wing.st/subtitles?tmdb=${tmdbId}${isMovie ? "" : `&season=${season || 1}&episode=${episode || 1}`}`;
          const subRes = yield axios.get(subUrl, { headers, timeout: 5e3, signal });
          if (Array.isArray(subRes.data)) {
            return subRes.data.filter((sub) => sub && sub.url).map((sub) => ({
              title: sub.display || sub.language || "Subtitle",
              language: (sub.language || "en").slice(0, 2).toLowerCase(),
              type: sub.type === "vtt" ? "text/vtt" : "application/x-subrip",
              uri: sub.url
            }));
          }
        } catch (e) {
        }
        return [];
      }))();
      const sandbox = {
        console: { log: () => {
        }, warn: () => {
        }, error: () => {
        } },
        caches: { open: () => __async(null, null, function* () {
          return { match: () => null, put: () => {
          } };
        }) },
        Map,
        Set,
        window: {
          location: {
            origin: "https://cinejoy.pk",
            href: `https://cinejoy.pk/watch/${isMovie ? "movie" : "tv"}/${tmdbId}${isMovie ? "" : `/${season || 1}/${episode || 1}`}`,
            pathname: `/watch/${isMovie ? "movie" : "tv"}/${tmdbId}${isMovie ? "" : `/${season || 1}/${episode || 1}`}`,
            host: "cinejoy.pk",
            hostname: "cinejoy.pk"
          },
          localStorage: { getItem: () => null, setItem: () => {
          } }
        },
        document: {
          referrer: "https://cinejoy.pk/",
          title: "Cinejoy",
          createElement: () => ({}),
          head: { appendChild: () => {
          } },
          body: { appendChild: () => {
          } }
        },
        navigator: { onLine: true },
        URLSearchParams: typeof URLSearchParams !== "undefined" ? URLSearchParams : void 0,
        TextEncoder: typeof TextEncoder !== "undefined" ? TextEncoder : void 0,
        TextDecoder: typeof TextDecoder !== "undefined" ? TextDecoder : void 0,
        crypto: typeof crypto !== "undefined" ? crypto : void 0,
        btoa: safeBtoa,
        atob: safeAtob,
        WebAssembly: typeof WebAssembly !== "undefined" ? WebAssembly : void 0,
        fetch: (u, opts) => __async(null, null, function* () {
          var _a, _b;
          try {
            const fetchRes = yield axios({
              url: u,
              method: (opts == null ? void 0 : opts.method) || "GET",
              headers: __spreadValues(__spreadValues({}, headers), (opts == null ? void 0 : opts.headers) || {}),
              data: opts == null ? void 0 : opts.body,
              responseType: "arraybuffer",
              timeout: 6e3,
              signal
            });
            const rawData = fetchRes.data;
            const uint8 = new Uint8Array(rawData);
            return {
              ok: fetchRes.status >= 200 && fetchRes.status < 300,
              status: fetchRes.status,
              text: () => __async(null, null, function* () {
                try {
                  return new TextDecoder().decode(uint8);
                } catch (e) {
                  return String.fromCharCode.apply(null, Array.from(uint8));
                }
              }),
              json: () => __async(null, null, function* () {
                const str = new TextDecoder().decode(uint8);
                return JSON.parse(str);
              }),
              arrayBuffer: () => __async(null, null, function* () {
                return uint8.buffer;
              }),
              headers: new Map(Object.entries(fetchRes.headers || {}))
            };
          } catch (e) {
            const data = ((_a = e.response) == null ? void 0 : _a.data) ? new Uint8Array(e.response.data) : new Uint8Array(0);
            return {
              ok: false,
              status: ((_b = e.response) == null ? void 0 : _b.status) || 500,
              text: () => __async(null, null, function* () {
                return new TextDecoder().decode(data);
              }),
              json: () => __async(null, null, function* () {
                return data.length ? JSON.parse(new TextDecoder().decode(data)) : {};
              }),
              arrayBuffer: () => __async(null, null, function* () {
                return data.buffer;
              }),
              headers: /* @__PURE__ */ new Map()
            };
          }
        })
      };
      const cleanCode = (cachedCode || "").replace(/import[^;]+;/g, "").replace(/export\s*\{[^}]+\};?/g, "");
      const runner = new Function(
        "sandbox",
        `with(sandbox) {
        const u = new Proxy({}, { get: () => () => ({}) });
        const B = () => ({});
        const nW = () => ({});
        ${cleanCode};
        return {
          resolveMovie: typeof pW !== "undefined" ? pW : (typeof k !== "undefined" ? k : null),
          resolveTv: typeof qW !== "undefined" ? qW : (typeof l !== "undefined" ? l : null),
        };
      }`
      );
      const exportsObj = runner(sandbox);
      const activeServers = (cachedServers || []).filter(
        (s) => s && s.name !== "Lisbon" && s.status !== "offline"
      );
      const streams = [];
      const externalSubtitles = yield subPromise;
      const streamHeaders = {
        Referer: "https://cinejoy.pk/",
        Origin: "https://cinejoy.pk",
        "User-Agent": headers["User-Agent"]
      };
      const tasks = activeServers.map((srv) => __async(null, null, function* () {
        const serverName = srv.name;
        try {
          const serverQuery = (() => __async(null, null, function* () {
            let resData2 = null;
            if (isMovie && exportsObj.resolveMovie) {
              resData2 = yield exportsObj.resolveMovie(serverName, String(tmdbId));
            } else if (!isMovie && exportsObj.resolveTv) {
              resData2 = yield exportsObj.resolveTv(
                serverName,
                String(tmdbId),
                Number(season || 1),
                Number(episode || 1)
              );
            }
            return resData2;
          }))();
          const timeoutPromise = new Promise(
            (_, reject) => setTimeout(() => reject(new Error("Server timeout")), 5e3)
          );
          const resData = yield Promise.race([serverQuery, timeoutPromise]);
          if ((resData == null ? void 0 : resData.stream) && Array.isArray(resData.stream)) {
            for (const item of resData.stream) {
              const rawSubs = [
                ...(item.captions || []).map((c) => ({
                  title: c.id || c.language || "Subtitle",
                  uri: c.url,
                  type: c.url && c.url.endsWith(".vtt") ? "text/vtt" : "application/x-subrip",
                  language: (c.language || c.id || "en").slice(0, 2).toLowerCase()
                })),
                ...externalSubtitles
              ];
              const seenSubs = /* @__PURE__ */ new Set();
              const subtitles = [];
              for (const s of rawSubs) {
                if (s && s.uri && !seenSubs.has(s.uri)) {
                  seenSubs.add(s.uri);
                  subtitles.push(s);
                }
              }
              if (item.type === "hls" && item.playlist) {
                if (serverName === "Lisbon" || item.playlist.includes("cheaptruckrepairs")) {
                  continue;
                }
                streams.push({
                  server: `Cinejoy - ${serverName}${srv["4k"] ? " (4K)" : ""}`,
                  link: item.playlist,
                  type: "m3u8",
                  quality: srv["4k"] ? "2160" : "1080",
                  subtitles: subtitles.length ? subtitles : void 0,
                  headers: streamHeaders
                });
              } else if (item.type === "file" && item.qualities) {
                for (const [qKey, qVal] of Object.entries(item.qualities)) {
                  if (qVal == null ? void 0 : qVal.url) {
                    streams.push({
                      server: `Cinejoy - ${serverName} (${item.id || qKey})`,
                      link: qVal.url,
                      type: qVal.type || "mp4",
                      quality: qKey.includes("1080") ? "1080" : qKey.includes("720") ? "720" : void 0,
                      subtitles: subtitles.length ? subtitles : void 0,
                      headers: streamHeaders
                    });
                  }
                }
              }
            }
          }
        } catch (e) {
        }
      }));
      yield Promise.allSettled(tasks);
      return streams;
    } catch (err) {
      console7.log("extractCinejoyStreams error:", err);
      return [];
    }
  });
}
var console7, cachedCode, cachedChunkUrl, cachedServers, lastServerFetchTime;
var init_cinejoy = __esm({
  "../K45movies-api/providers/extractors/cinejoy.ts"() {
    "use strict";
    console7 = require_safeConsole().console;
    cachedCode = null;
    cachedChunkUrl = null;
    cachedServers = [
      { name: "Nebula" },
      { name: "Solara" },
      { name: "Athens" }
    ];
    lastServerFetchTime = Date.now();
  }
});

// ../K45movies-api/providers/extractors/movy.ts
function rotR(e, a) {
  e >>>= 0;
  if ((a &= 31) === 0) return e >>> 0;
  return (e << a | e >>> 32 - a) >>> 0;
}
function scramble(e) {
  e >>>= 0;
  e ^= e >>> 16;
  e = Math.imul(e, 2246822507) >>> 0;
  e ^= e >>> 13;
  e = Math.imul(e, 3266489909) >>> 0;
  return (e ^= e >>> 16) >>> 0;
}
function decodeBase64ToUint8(str) {
  const clean = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.padEnd(4 * Math.ceil(clean.length / 4), "=");
  if (typeof atob !== "undefined") {
    const bin = atob(pad);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      u8[i] = bin.charCodeAt(i);
    }
    return u8;
  }
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(pad, "base64"));
  }
  return new Uint8Array(0);
}
function decodePayload(ciphertext, seed, mediaId) {
  const rawBytes = decodeBase64ToUint8(ciphertext);
  const tLen = rawBytes.length;
  if (tLen < MAGIC_PREFIX.length) {
    throw new Error("Payload too short");
  }
  const S = new Array(61);
  let seedAcc = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    seedAcc = Math.imul(seedAcc ^ seed.charCodeAt(i), 16777619) >>> 0;
  }
  let n = scramble(
    scramble(seedAcc) ^ scramble(Number(mediaId) >>> 0 ^ 2654435769)
  ) >>> 0;
  for (let e = 0; e < 8; e++) {
    if ((e * (e + 1) & 1) === 0) {
      const a = n % 61;
      n = rotR(n + 2654435769 >>> 0, 7 + (7 & e));
      S[a] = (n ^ scramble(n)) >>> 0;
      n = scramble(n + a >>> 0);
    } else {
      S[e] = D_CONSTANTS[15 & e];
    }
  }
  let acc = scramble(2779096485 ^ n) >>> 0;
  const keyStream = new Uint8Array(tLen);
  let l = 0;
  for (let e = 0; e < tLen; ) {
    const sD = acc % 61;
    const sI = 0 - Number(sD in S);
    const sR = S[sD] >>> 0;
    const sC = Math.imul(2654435769, l + 1) >>> 0;
    let sB = ((acc ^ (sR ^ sC) >>> 0) >>> 0 | acc & (sR ^ sC) & sI) >>> 0;
    sB = (rotR(sB + acc >>> 0, 31 & sD) ^ rotR(acc, 31 & Math.imul(sD, 7))) >>> 0;
    acc = scramble(sB + 2654435769 >>> 0);
    S[sD] = acc >>> 0;
    l++;
    keyStream[e++] = 255 & acc;
    if (e < tLen) keyStream[e++] = acc >>> 8 & 255;
    if (e < tLen) keyStream[e++] = acc >>> 16 & 255;
    if (e < tLen) keyStream[e++] = acc >>> 24 & 255;
  }
  const decrypted = new Uint8Array(tLen);
  for (let e = 0; e < tLen; e++) {
    decrypted[e] = rawBytes[e] ^ keyStream[e];
  }
  for (let e = 0; e < MAGIC_PREFIX.length; e++) {
    if (decrypted[e] !== MAGIC_PREFIX[e]) {
      throw new Error("Invalid decrypted magic");
    }
  }
  const body = decrypted.subarray(MAGIC_PREFIX.length);
  if (typeof TextDecoder !== "undefined") {
    return new TextDecoder("utf-8").decode(body);
  }
  return String.fromCharCode.apply(null, Array.from(body));
}
function extractQuality(q) {
  if (!q) return void 0;
  const str = String(q).toLowerCase();
  if (str.includes("2160") || str.includes("4k")) return "2160";
  if (str.includes("1080")) return "1080";
  if (str.includes("800")) return "1080";
  if (str.includes("720")) return "720";
  if (str.includes("480")) return "480";
  if (str.includes("360")) return "360";
  return void 0;
}
function fetchSeed(axios, headers, mediaId, signal) {
  return __async(this, null, function* () {
    var _a, _b;
    const now = Date.now();
    if (cachedSeed && cachedSeed.mediaId === mediaId && cachedSeed.expiresAt - 5e3 > now) {
      return cachedSeed.seed;
    }
    try {
      const res = yield axios.get(`${MOVY_API_BASE}/seed?mediaId=${mediaId}`, {
        headers,
        timeout: 3e3,
        signal
      });
      const s = (_a = res.data) == null ? void 0 : _a.seed;
      if (s) {
        const ttl = ((_b = res.data) == null ? void 0 : _b.ttlMs) || 3e4;
        cachedSeed = { seed: s, expiresAt: now + ttl, mediaId };
        return s;
      }
    } catch (e) {
    }
    return null;
  });
}
function extractMovyStreams(_0) {
  return __async(this, arguments, function* ({
    tmdbId,
    imdbId,
    title,
    year,
    season,
    episode,
    type,
    providerContext,
    signal
  }) {
    const { axios, commonHeaders } = providerContext;
    const isMovie = type === "movie";
    if (!tmdbId) return [];
    const headers = __spreadValues({
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Origin: ORIGIN,
      Referer: `${ORIGIN}/`
    }, commonHeaders || {});
    const seed = yield fetchSeed(axios, headers, String(tmdbId), signal);
    if (!seed) return [];
    const streamHeaders = {
      Referer: `${ORIGIN}/`,
      Origin: ORIGIN,
      "User-Agent": headers["User-Agent"]
    };
    const queryParams = {
      title: encodeURIComponent(title || ""),
      mediaType: isMovie ? "movie" : "tv",
      year: year || "",
      tmdbId: String(tmdbId),
      enc: "2",
      seed
    };
    if (imdbId) queryParams.imdbId = imdbId;
    if (!isMovie) {
      queryParams.seasonId = season || 1;
      queryParams.episodeId = episode || 1;
    }
    const streams = [];
    const tasks = MOVY_SERVERS.map((server) => __async(null, null, function* () {
      try {
        const res = yield axios.get(`${MOVY_API_BASE}/${server.id}/sources`, {
          headers,
          params: queryParams,
          timeout: 4500,
          signal
        });
        const cipherText = typeof res.data === "string" ? res.data : JSON.stringify(res.data);
        if (!cipherText || cipherText.length < 10) return;
        const rawJson = decodePayload(cipherText, seed, String(tmdbId));
        const parsed = JSON.parse(rawJson);
        const rawSubs = parsed.subtitles || [];
        const subtitles = rawSubs.filter((sub) => sub && (sub.url || sub.file || sub.src)).map((sub) => {
          const u = sub.url || sub.file || sub.src;
          const lang = sub.language || sub.lang || sub.label || sub.name || "en";
          return {
            title: lang,
            language: lang.slice(0, 2).toLowerCase(),
            type: u.endsWith(".srt") ? "application/x-subrip" : "text/vtt",
            uri: u
          };
        });
        if (parsed.playlist) {
          streams.push({
            server: server.displayName,
            link: parsed.playlist,
            type: "m3u8",
            quality: server.mayHave4K ? "2160" : "1080",
            subtitles: subtitles.length ? subtitles : void 0,
            headers: streamHeaders
          });
        }
        if (Array.isArray(parsed.sources)) {
          for (const src of parsed.sources) {
            if (!src || !src.url) continue;
            const isMaster = src.url === parsed.playlist;
            if (isMaster) continue;
            const q = extractQuality(src.quality) || server.quality;
            const isM3u8 = src.url.includes(".m3u8");
            const label = src.quality ? `${server.displayName} (${src.quality})` : server.displayName;
            streams.push({
              server: label,
              link: src.url,
              type: isM3u8 ? "m3u8" : "mp4",
              quality: q,
              subtitles: subtitles.length ? subtitles : void 0,
              headers: streamHeaders
            });
          }
        }
      } catch (e) {
      }
    }));
    yield Promise.allSettled(tasks);
    return streams;
  });
}
var console8, MOVY_API_BASE, ORIGIN, MOVY_SERVERS, D_CONSTANTS, MAGIC_PREFIX, cachedSeed;
var init_movy = __esm({
  "../K45movies-api/providers/extractors/movy.ts"() {
    "use strict";
    console8 = require_safeConsole().console;
    MOVY_API_BASE = "https://api.wecollege.net";
    ORIGIN = "https://www.movy.sx";
    MOVY_SERVERS = [
      { id: "miami", displayName: "Movy - Miami (Multi/4K)", mayHave4K: true },
      { id: "boise", displayName: "Movy - Boise (Multi/4K)", mayHave4K: true },
      { id: "atlanta", displayName: "Movy - Atlanta", quality: "1080" },
      { id: "phoenix", displayName: "Movy - Phoenix", quality: "1080" },
      { id: "austin", displayName: "Movy - Austin" },
      { id: "delhi", displayName: "Movy - Delhi (Hindi)", audio: "Hindi" },
      { id: "dallas", displayName: "Movy - Dallas" },
      { id: "tampa", displayName: "Movy - Tampa" },
      { id: "orlando", displayName: "Movy - Orlando" },
      { id: "vegas", displayName: "Movy - Vegas" },
      { id: "cancun", displayName: "Movy - Cancun" }
    ];
    D_CONSTANTS = [
      1116352408,
      1899447441,
      3049323471,
      3921009573,
      961987163,
      1508970993,
      2453635748,
      2870763221,
      3624381080,
      310598401,
      607225278,
      1426881987,
      1925078388,
      2162078206,
      2614888103,
      3248222580
    ];
    MAGIC_PREFIX = [109, 118, 109, 49];
    cachedSeed = null;
  }
});

// src/providers/shims/nodeCrypto.js
var require_nodeCrypto = __commonJS({
  "src/providers/shims/nodeCrypto.js"(exports2, module2) {
    "use strict";
    module2.exports = {};
  }
});

// ../K45movies-api/providers/extractors/vidstuck.ts
function convertToInt32(bytes) {
  const result = [];
  for (let i = 0; i < bytes.length; i += 4) {
    result.push(
      bytes[i] << 24 | bytes[i + 1] << 16 | bytes[i + 2] << 8 | bytes[i + 3]
    );
  }
  return result;
}
function keySchedule256(keyBytes) {
  const rounds = 14;
  const Kd = [];
  for (let i = 0; i <= rounds; i++) Kd.push([0, 0, 0, 0]);
  const roundKeyCount = (rounds + 1) * 4;
  const KC = 8;
  const tk = convertToInt32(keyBytes);
  for (let i = 0; i < KC; i++) {
    const index = i >> 2;
    Kd[rounds - index][i % 4] = tk[i];
  }
  let rconpointer = 0;
  let t = KC;
  while (t < roundKeyCount) {
    let tt = tk[KC - 1];
    tk[0] ^= AES_S[tt >> 16 & 255] << 24 ^ AES_S[tt >> 8 & 255] << 16 ^ AES_S[tt & 255] << 8 ^ AES_S[tt >> 24 & 255] ^ AES_RCON[rconpointer] << 24;
    rconpointer += 1;
    for (let i2 = 1; i2 < KC / 2; i2++) tk[i2] ^= tk[i2 - 1];
    tt = tk[KC / 2 - 1];
    tk[KC / 2] ^= AES_S[tt & 255] ^ AES_S[tt >> 8 & 255] << 8 ^ AES_S[tt >> 16 & 255] << 16 ^ AES_S[tt >> 24 & 255] << 24;
    for (let i2 = KC / 2 + 1; i2 < KC; i2++) tk[i2] ^= tk[i2 - 1];
    let i = 0;
    while (i < KC && t < roundKeyCount) {
      const r = t >> 2;
      const c = t % 4;
      Kd[rounds - r][c] = tk[i++];
      t++;
    }
  }
  for (let r = 1; r < rounds; r++) {
    for (let c = 0; c < 4; c++) {
      const tt = Kd[r][c];
      Kd[r][c] = AES_U1[tt >> 24 & 255] ^ AES_U2[tt >> 16 & 255] ^ AES_U3[tt >> 8 & 255] ^ AES_U4[tt & 255];
    }
  }
  return Kd;
}
function decryptAesBlock(ciphertext, Kd) {
  const rounds = 14;
  const a = [0, 0, 0, 0];
  let t = convertToInt32(ciphertext);
  for (let i = 0; i < 4; i++) t[i] ^= Kd[0][i];
  for (let r = 1; r < rounds; r++) {
    for (let i = 0; i < 4; i++) {
      a[i] = AES_T5[t[i] >> 24 & 255] ^ AES_T6[t[(i + 3) % 4] >> 16 & 255] ^ AES_T7[t[(i + 2) % 4] >> 8 & 255] ^ AES_T8[t[(i + 1) % 4] & 255] ^ Kd[r][i];
    }
    t = a.slice();
  }
  const result = new Uint8Array(16);
  for (let i = 0; i < 4; i++) {
    const tt = Kd[rounds][i];
    result[4 * i] = (AES_Si[t[i] >> 24 & 255] ^ tt >> 24) & 255;
    result[4 * i + 1] = (AES_Si[t[(i + 3) % 4] >> 16 & 255] ^ tt >> 16) & 255;
    result[4 * i + 2] = (AES_Si[t[(i + 2) % 4] >> 8 & 255] ^ tt >> 8) & 255;
    result[4 * i + 3] = (AES_Si[t[(i + 1) % 4] & 255] ^ tt) & 255;
  }
  return result;
}
function decryptAes256Cbc(ciphertext, key, iv) {
  const Kd = keySchedule256(key);
  const plaintext = new Uint8Array(ciphertext.length);
  const lastBlock = new Uint8Array(iv);
  for (let i = 0; i < ciphertext.length; i += 16) {
    const block = ciphertext.subarray(i, i + 16);
    const dec = decryptAesBlock(block, Kd);
    for (let j = 0; j < 16; j++) {
      plaintext[i + j] = dec[j] ^ lastBlock[j];
    }
    lastBlock.set(block);
  }
  const pad = plaintext[plaintext.length - 1];
  if (pad > 0 && pad <= 16) {
    return plaintext.subarray(0, plaintext.length - pad);
  }
  return plaintext;
}
function md5(bytes) {
  function safeAdd(x, y) {
    const lsw = (x & 65535) + (y & 65535);
    const msw = (x >> 16) + (y >> 16) + (lsw >> 16);
    return msw << 16 | lsw & 65535;
  }
  function bitRol(num, cnt) {
    return num << cnt | num >>> 32 - cnt;
  }
  function cmn(q, a2, b2, x, s, t) {
    return safeAdd(bitRol(safeAdd(safeAdd(a2, q), safeAdd(x, t)), s), b2);
  }
  function ff(a2, b2, c2, d2, x, s, t) {
    return cmn(b2 & c2 | ~b2 & d2, a2, b2, x, s, t);
  }
  function gg(a2, b2, c2, d2, x, s, t) {
    return cmn(b2 & d2 | c2 & ~d2, a2, b2, x, s, t);
  }
  function hh(a2, b2, c2, d2, x, s, t) {
    return cmn(b2 ^ c2 ^ d2, a2, b2, x, s, t);
  }
  function ii(a2, b2, c2, d2, x, s, t) {
    return cmn(c2 ^ (b2 | ~d2), a2, b2, x, s, t);
  }
  const nblk = (bytes.length + 8 >> 6) + 1;
  const blks = new Array(nblk * 16).fill(0);
  for (let i = 0; i < bytes.length; i++) {
    blks[i >> 2] |= bytes[i] << i % 4 * 8;
  }
  blks[bytes.length >> 2] |= 128 << bytes.length % 4 * 8;
  blks[nblk * 16 - 2] = bytes.length * 8;
  let a = 1732584193;
  let b = -271733879;
  let c = -1732584194;
  let d = 271733878;
  for (let i = 0; i < blks.length; i += 16) {
    const olda = a, oldb = b, oldc = c, oldd = d;
    a = ff(a, b, c, d, blks[i], 7, -680876936);
    d = ff(d, a, b, c, blks[i + 1], 12, -389564586);
    c = ff(c, d, a, b, blks[i + 2], 17, 606105819);
    b = ff(b, c, d, a, blks[i + 3], 22, -1044525330);
    a = ff(a, b, c, d, blks[i + 4], 7, -176418897);
    d = ff(d, a, b, c, blks[i + 5], 12, 1200080426);
    c = ff(c, d, a, b, blks[i + 6], 17, -1473231341);
    b = ff(b, c, d, a, blks[i + 7], 22, -45705983);
    a = ff(a, b, c, d, blks[i + 8], 7, 1770035416);
    d = ff(d, a, b, c, blks[i + 9], 12, -1958414417);
    c = ff(c, d, a, b, blks[i + 10], 17, -42063);
    b = ff(b, c, d, a, blks[i + 11], 22, -1990404162);
    a = ff(a, b, c, d, blks[i + 12], 7, 1804603682);
    d = ff(d, a, b, c, blks[i + 13], 12, -40341101);
    c = ff(c, d, a, b, blks[i + 14], 17, -1502002290);
    b = ff(b, c, d, a, blks[i + 15], 22, 1236535329);
    a = gg(a, b, c, d, blks[i + 1], 5, -165796510);
    d = gg(d, a, b, c, blks[i + 6], 9, -1069501632);
    c = gg(c, d, a, b, blks[i + 11], 14, 643717713);
    b = gg(b, c, d, a, blks[i], 20, -373897302);
    a = gg(a, b, c, d, blks[i + 5], 5, -701558691);
    d = gg(d, a, b, c, blks[i + 10], 9, 38016083);
    c = gg(c, d, a, b, blks[i + 15], 14, -660478335);
    b = gg(b, c, d, a, blks[i + 4], 20, -405537848);
    a = gg(a, b, c, d, blks[i + 9], 5, 568446438);
    d = gg(d, a, b, c, blks[i + 14], 9, -1019803690);
    c = gg(c, d, a, b, blks[i + 3], 14, -187363961);
    b = gg(b, c, d, a, blks[i + 8], 20, 1163531501);
    a = gg(a, b, c, d, blks[i + 13], 5, -1444681467);
    d = gg(d, a, b, c, blks[i + 2], 9, -51403784);
    c = gg(c, d, a, b, blks[i + 7], 14, 1735328473);
    b = gg(b, c, d, a, blks[i + 12], 20, -1926607734);
    a = hh(a, b, c, d, blks[i + 5], 4, -378558);
    d = hh(d, a, b, c, blks[i + 8], 11, -2022574463);
    c = hh(c, d, a, b, blks[i + 11], 16, 1839030562);
    b = hh(b, c, d, a, blks[i + 14], 23, -35309556);
    a = hh(a, b, c, d, blks[i + 1], 4, -1530992060);
    d = hh(d, a, b, c, blks[i + 4], 11, 1272893353);
    c = hh(c, d, a, b, blks[i + 7], 16, -155497632);
    b = hh(b, c, d, a, blks[i + 10], 23, -1094730640);
    a = hh(a, b, c, d, blks[i + 13], 4, 681279174);
    d = hh(d, a, b, c, blks[i], 11, -358537222);
    c = hh(c, d, a, b, blks[i + 3], 16, -722521979);
    b = hh(b, c, d, a, blks[i + 6], 23, 76029189);
    a = hh(a, b, c, d, blks[i + 9], 4, -640364487);
    d = hh(d, a, b, c, blks[i + 12], 11, -421815835);
    c = hh(c, d, a, b, blks[i + 15], 16, 530742520);
    b = hh(b, c, d, a, blks[i + 2], 23, -995338651);
    a = ii(a, b, c, d, blks[i], 6, -198630844);
    d = ii(d, a, b, c, blks[i + 7], 10, 1126891415);
    c = ii(c, d, a, b, blks[i + 14], 15, -1416354905);
    b = ii(b, c, d, a, blks[i + 5], 21, -57434055);
    a = ii(a, b, c, d, blks[i + 12], 6, 1700485571);
    d = ii(d, a, b, c, blks[i + 3], 10, -1894986606);
    c = ii(c, d, a, b, blks[i + 10], 15, -1051523);
    b = ii(b, c, d, a, blks[i + 1], 21, -2054922799);
    a = ii(a, b, c, d, blks[i + 8], 6, 1873313359);
    d = ii(d, a, b, c, blks[i + 15], 10, -30611744);
    c = ii(c, d, a, b, blks[i + 6], 15, -1560198380);
    b = ii(b, c, d, a, blks[i + 13], 21, 1309151649);
    a = ii(a, b, c, d, blks[i + 4], 6, -145523070);
    d = ii(d, a, b, c, blks[i + 11], 10, -1120210379);
    c = ii(c, d, a, b, blks[i + 2], 15, 718787259);
    b = ii(b, c, d, a, blks[i + 9], 21, -343485551);
    a = safeAdd(a, olda);
    b = safeAdd(b, oldb);
    c = safeAdd(c, oldc);
    d = safeAdd(d, oldd);
  }
  const out = new Uint8Array(16);
  const words = [a, b, c, d];
  for (let i = 0; i < 4; i++) {
    out[i * 4] = words[i] & 255;
    out[i * 4 + 1] = words[i] >> 8 & 255;
    out[i * 4 + 2] = words[i] >> 16 & 255;
    out[i * 4 + 3] = words[i] >> 24 & 255;
  }
  return out;
}
function decodeBase64ToUint82(str) {
  const clean = str.replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.padEnd(4 * Math.ceil(clean.length / 4), "=");
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(pad, "base64"));
  }
  if (typeof atob !== "undefined") {
    const bin = atob(pad);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }
  return new Uint8Array(0);
}
function opensslDecrypt(b64Ciphertext, passphrase) {
  try {
    if (typeof process !== "undefined" && typeof require === "function") {
      try {
        const nodeCrypto = require_nodeCrypto();
        if (nodeCrypto && typeof nodeCrypto.createDecipheriv === "function") {
          const raw2 = Buffer.from(b64Ciphertext, "base64");
          if (raw2.length >= 16 && raw2.subarray(0, 8).toString("latin1") === "Salted__") {
            const salt2 = raw2.subarray(8, 16);
            const cipher2 = raw2.subarray(16);
            let keyIv = Buffer.alloc(0);
            let d2 = Buffer.alloc(0);
            while (keyIv.length < 48) {
              d2 = nodeCrypto.createHash("md5").update(Buffer.concat([d2, Buffer.from(passphrase, "utf8"), salt2])).digest();
              keyIv = Buffer.concat([keyIv, d2]);
            }
            const k = keyIv.subarray(0, 32);
            const iv = keyIv.subarray(32, 48);
            const decipher = nodeCrypto.createDecipheriv("aes-256-cbc", k, iv);
            const dec = Buffer.concat([decipher.update(cipher2), decipher.final()]).toString("utf8");
            if (dec.startsWith("/") || dec.startsWith("http")) return dec;
          }
        }
      } catch (e) {
      }
    }
    const raw = decodeBase64ToUint82(b64Ciphertext);
    if (raw.length < 16) return "";
    const magic = String.fromCharCode.apply(null, Array.from(raw.subarray(0, 8)));
    if (magic !== "Salted__") return "";
    const salt = raw.subarray(8, 16);
    const cipher = raw.subarray(16);
    const passBytes = new Uint8Array(passphrase.length);
    for (let i = 0; i < passphrase.length; i++) {
      passBytes[i] = passphrase.charCodeAt(i);
    }
    const derived = [];
    let d = new Uint8Array(0);
    while (derived.length < 48) {
      const toHash = new Uint8Array(d.length + passBytes.length + salt.length);
      toHash.set(d, 0);
      toHash.set(passBytes, d.length);
      toHash.set(salt, d.length + passBytes.length);
      d = md5(toHash);
      for (let i = 0; i < d.length && derived.length < 48; i++) {
        derived.push(d[i]);
      }
    }
    const keyBytes = new Uint8Array(derived.slice(0, 32));
    const ivBytes = new Uint8Array(derived.slice(32, 48));
    const decrypted = decryptAes256Cbc(cipher, keyBytes, ivBytes);
    let str = "";
    if (typeof TextDecoder !== "undefined") {
      str = new TextDecoder("utf-8").decode(decrypted);
    } else {
      str = String.fromCharCode.apply(null, Array.from(decrypted));
    }
    return str.startsWith("/") || str.startsWith("http") ? str : "";
  } catch (e) {
    return "";
  }
}
function extractVidstuckStreams(_0) {
  return __async(this, arguments, function* ({
    tmdbId,
    imdbId,
    title,
    year,
    date,
    season,
    episode,
    type,
    providerContext,
    signal
  }) {
    const { axios, commonHeaders } = providerContext;
    const isMovie = type === "movie";
    const mediaType = isMovie ? "movie" : "tv";
    if (!tmdbId) return [];
    const embedUrl = `${BASE_URL}/embed/${mediaType}/${tmdbId}${isMovie ? "" : `/${season || 1}/${episode || 1}`}`;
    const headers = __spreadValues({
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
      Origin: BASE_URL,
      Referer: embedUrl
    }, commonHeaders || {});
    const streamHeaders = {
      Referer: `${BASE_URL}/`,
      Origin: BASE_URL,
      "User-Agent": headers["User-Agent"]
    };
    const API_KEYS = {
      tmdbId: "a7f39c821d604e5b9c1e547b",
      mediaType: "c281b306d28147a35632e816b",
      server: "6b491e7258d392e7561a9384c",
      season: "d8427b59c38a2f957c3613e85b",
      episode: "91c6e4a753d1f785c92346b713d",
      ts: "61d9a5274c8e3b29f38c291e6",
      token: "c492f7a183d601e436c538a716d",
      title: "5e28c9147a306d1e29f3674b392a1",
      year: "b731e6c94f08675f8341c306e",
      date: "e1649321a39e5814b3027",
      imdbId: "f35a8c1943265e871c4933a725f"
    };
    const effectiveDate = date || (year ? `${year}-01-01` : "2020-01-01");
    const subPromise = (() => __async(null, null, function* () {
      var _a;
      try {
        const subTokenRes = yield axios.post(
          `${BASE_URL}/backend/vidstuck`,
          __spreadValues({
            [API_KEYS.tmdbId]: Number(tmdbId),
            [API_KEYS.mediaType]: mediaType,
            [API_KEYS.server]: "subtitle"
          }, !isMovie && {
            [API_KEYS.season]: Number(season || 1),
            [API_KEYS.episode]: Number(episode || 1)
          }),
          { headers, timeout: 4e3, signal }
        );
        const subToken = subTokenRes.data || {};
        if (!subToken.token || !subToken.ts) return [];
        const subParams = new URLSearchParams({
          [API_KEYS.tmdbId]: String(tmdbId),
          [API_KEYS.mediaType]: mediaType,
          [API_KEYS.server]: "subtitle",
          [API_KEYS.ts]: String(subToken.ts),
          [API_KEYS.token]: subToken.token,
          [API_KEYS.date]: effectiveDate
        });
        if (title) subParams.set(API_KEYS.title, title);
        if (year) subParams.set(API_KEYS.year, year);
        if (!isMovie) {
          subParams.set(API_KEYS.season, String(season || 1));
          subParams.set(API_KEYS.episode, String(episode || 1));
        }
        const res = yield axios.get(`${BASE_URL}/backend/subtitle?${subParams.toString()}`, {
          headers,
          timeout: 4e3,
          signal
        });
        const captions = ((_a = res.data) == null ? void 0 : _a.captions) || [];
        return captions.filter((c) => c && c.file).map((c) => ({
          title: c.display || "Subtitle",
          language: (c.display || "en").slice(0, 2).toLowerCase(),
          type: c.file.includes(".vtt") ? "text/vtt" : "application/x-subrip",
          uri: c.file
        }));
      } catch (e) {
        return [];
      }
    }))();
    const streams = [];
    const tasks = VIDSTUCK_SERVERS.map((srv) => __async(null, null, function* () {
      var _a, _b;
      try {
        const postPayload = {
          [API_KEYS.tmdbId]: Number(tmdbId),
          [API_KEYS.mediaType]: mediaType,
          [API_KEYS.server]: srv.id
        };
        if (!isMovie) {
          postPayload[API_KEYS.season] = Number(season || 1);
          postPayload[API_KEYS.episode] = Number(episode || 1);
        }
        const tokenRes = yield axios.post(
          `${BASE_URL}/backend/vidstuck`,
          postPayload,
          { headers, timeout: 4500, signal }
        );
        const { token, ts } = tokenRes.data || {};
        if (!token || !ts) return;
        const getParams = new URLSearchParams({
          [API_KEYS.tmdbId]: String(tmdbId),
          [API_KEYS.server]: srv.id,
          [API_KEYS.mediaType]: mediaType,
          [API_KEYS.ts]: String(ts),
          [API_KEYS.token]: token
        });
        if (title) getParams.set(API_KEYS.title, title);
        if (year) getParams.set(API_KEYS.year, year);
        getParams.set(API_KEYS.date, effectiveDate);
        if (imdbId) getParams.set(API_KEYS.imdbId, imdbId);
        if (!isMovie) {
          getParams.set(API_KEYS.season, String(season || 1));
          getParams.set(API_KEYS.episode, String(episode || 1));
        }
        const srvRes = yield axios.get(
          `${BASE_URL}/backend/servers/${srv.id}?${getParams.toString()}`,
          { headers, timeout: 5e3, signal }
        );
        const links = ((_a = srvRes.data) == null ? void 0 : _a.links) || [];
        if (!Array.isArray(links) || !links.length) return;
        const subtitles = yield subPromise;
        for (const item of links) {
          if (!item || !item.link) continue;
          const decrypted = opensslDecrypt(item.link, AES_KEY);
          if (!decrypted) continue;
          const finalUrl = decrypted.startsWith("http") ? decrypted : `${BASE_URL}${decrypted}`;
          const isDash = item.type === "dash" || finalUrl.includes("database/andromeda");
          const isM3u8 = item.type === "hls" || finalUrl.includes(".m3u8") || finalUrl.includes("atlas") || finalUrl.includes("ursa") || finalUrl.includes("daedalus");
          const hasMultiAudio = Array.isArray((_b = srvRes.data) == null ? void 0 : _b.dubs) && srvRes.data.dubs.length > 1;
          const serverName = hasMultiAudio && !srv.displayName.includes("Multi-Audio") ? `${srv.displayName} (Multi-Audio)` : srv.displayName;
          streams.push({
            server: serverName,
            link: finalUrl,
            type: isDash ? "dash" : isM3u8 ? "m3u8" : "mp4",
            quality: srv.quality || (item.resolution ? String(item.resolution) : "1080"),
            subtitles: subtitles.length ? subtitles : void 0,
            headers: streamHeaders
          });
        }
      } catch (e) {
      }
    }));
    yield Promise.allSettled(tasks);
    return streams;
  });
}
var console9, BASE_URL, AES_KEY, VIDSTUCK_SERVERS, AES_S, AES_Si, AES_RCON, AES_U1, AES_U2, AES_U3, AES_U4, AES_T5, AES_T6, AES_T7, AES_T8;
var init_vidstuck = __esm({
  "../K45movies-api/providers/extractors/vidstuck.ts"() {
    "use strict";
    console9 = require_safeConsole().console;
    BASE_URL = "https://vidstuck.cc";
    AES_KEY = "7f4c9e2a81d63b05c4f7a9e8126d3b50e1a8c7f23d9465ab0c6e9f1d4a7b832c";
    VIDSTUCK_SERVERS = [
      { id: "orion", displayName: "Vidstuck - Orion (Multi-Audio)", quality: "1080" },
      { id: "andromeda", displayName: "Vidstuck - Andromeda (1080p)", quality: "1080" },
      { id: "atlas", displayName: "Vidstuck - Atlas", quality: "1080" },
      { id: "daedalus", displayName: "Vidstuck - Daedalus", quality: "1080" },
      { id: "ursa", displayName: "Vidstuck - Ursa", quality: "1080" }
    ];
    AES_S = [
      99,
      124,
      119,
      123,
      242,
      107,
      111,
      197,
      48,
      1,
      103,
      43,
      254,
      215,
      171,
      118,
      202,
      130,
      201,
      125,
      250,
      89,
      71,
      240,
      173,
      212,
      162,
      175,
      156,
      164,
      114,
      192,
      183,
      253,
      147,
      38,
      54,
      63,
      247,
      204,
      52,
      165,
      229,
      241,
      113,
      216,
      49,
      21,
      4,
      199,
      35,
      195,
      24,
      150,
      5,
      154,
      7,
      18,
      128,
      226,
      235,
      39,
      178,
      117,
      9,
      131,
      44,
      26,
      27,
      110,
      90,
      160,
      82,
      59,
      214,
      179,
      41,
      227,
      47,
      132,
      83,
      209,
      0,
      237,
      32,
      252,
      177,
      91,
      106,
      203,
      190,
      57,
      74,
      76,
      88,
      207,
      208,
      239,
      170,
      251,
      67,
      77,
      51,
      133,
      69,
      249,
      2,
      127,
      80,
      60,
      159,
      168,
      81,
      163,
      64,
      143,
      146,
      157,
      56,
      245,
      188,
      182,
      218,
      33,
      16,
      255,
      243,
      210,
      205,
      12,
      19,
      236,
      95,
      151,
      68,
      23,
      196,
      167,
      126,
      61,
      100,
      93,
      25,
      115,
      96,
      129,
      79,
      220,
      34,
      42,
      144,
      136,
      70,
      238,
      184,
      20,
      222,
      94,
      11,
      219,
      224,
      50,
      58,
      10,
      73,
      6,
      36,
      92,
      194,
      211,
      172,
      98,
      145,
      149,
      228,
      121,
      231,
      200,
      55,
      109,
      141,
      213,
      78,
      169,
      108,
      86,
      244,
      234,
      101,
      122,
      174,
      8,
      186,
      120,
      37,
      46,
      28,
      166,
      180,
      198,
      232,
      221,
      116,
      31,
      75,
      189,
      139,
      138,
      112,
      62,
      181,
      102,
      72,
      3,
      246,
      14,
      97,
      53,
      87,
      185,
      134,
      193,
      29,
      158,
      225,
      248,
      152,
      17,
      105,
      217,
      142,
      148,
      155,
      30,
      135,
      233,
      206,
      85,
      40,
      223,
      140,
      161,
      137,
      13,
      191,
      230,
      66,
      104,
      65,
      153,
      45,
      15,
      176,
      84,
      187,
      22
    ];
    AES_Si = [
      82,
      9,
      106,
      213,
      48,
      54,
      165,
      56,
      191,
      64,
      163,
      158,
      129,
      243,
      215,
      251,
      124,
      227,
      57,
      130,
      155,
      47,
      255,
      135,
      52,
      142,
      67,
      68,
      196,
      222,
      233,
      203,
      84,
      123,
      148,
      50,
      166,
      194,
      35,
      61,
      238,
      76,
      149,
      11,
      66,
      250,
      195,
      78,
      8,
      46,
      161,
      102,
      40,
      217,
      36,
      178,
      118,
      91,
      162,
      73,
      109,
      139,
      209,
      37,
      114,
      248,
      246,
      100,
      134,
      104,
      152,
      22,
      212,
      164,
      92,
      204,
      93,
      101,
      182,
      146,
      108,
      112,
      72,
      80,
      253,
      237,
      185,
      218,
      94,
      21,
      70,
      87,
      167,
      141,
      157,
      132,
      144,
      216,
      171,
      0,
      140,
      188,
      211,
      10,
      247,
      228,
      88,
      5,
      184,
      179,
      69,
      6,
      208,
      44,
      30,
      143,
      202,
      63,
      15,
      2,
      193,
      175,
      189,
      3,
      1,
      19,
      138,
      107,
      58,
      145,
      17,
      65,
      79,
      103,
      220,
      234,
      151,
      242,
      207,
      206,
      240,
      180,
      230,
      115,
      150,
      172,
      116,
      34,
      231,
      173,
      53,
      133,
      226,
      249,
      55,
      232,
      28,
      117,
      223,
      110,
      71,
      241,
      26,
      113,
      29,
      41,
      197,
      137,
      111,
      183,
      98,
      14,
      170,
      24,
      190,
      27,
      252,
      86,
      62,
      75,
      198,
      210,
      121,
      32,
      154,
      219,
      192,
      254,
      120,
      205,
      90,
      244,
      31,
      221,
      168,
      51,
      136,
      7,
      199,
      49,
      177,
      18,
      16,
      89,
      39,
      128,
      236,
      95,
      96,
      81,
      127,
      169,
      25,
      181,
      74,
      13,
      45,
      229,
      122,
      159,
      147,
      201,
      156,
      239,
      160,
      224,
      59,
      77,
      174,
      42,
      245,
      176,
      200,
      235,
      187,
      60,
      131,
      83,
      153,
      97,
      23,
      43,
      4,
      126,
      186,
      119,
      214,
      38,
      225,
      105,
      20,
      99,
      85,
      33,
      12,
      125
    ];
    AES_RCON = [
      1,
      2,
      4,
      8,
      16,
      32,
      64,
      128,
      27,
      54,
      108,
      216,
      171,
      77,
      154,
      47,
      94,
      188,
      99,
      198,
      151,
      53,
      106,
      212,
      179,
      125,
      250,
      239,
      197,
      145
    ];
    AES_U1 = [
      0,
      235474187,
      470948374,
      303765277,
      941896748,
      908933415,
      607530554,
      708780849,
      1883793496,
      2118214995,
      1817866830,
      1649639237,
      1215061108,
      1181045119,
      1417561698,
      1517767529,
      3767586992,
      4003061179,
      4236429990,
      4069246893,
      3635733660,
      3602770327,
      3299278474,
      3400528769,
      2430122216,
      2664543715,
      2362090238,
      2193862645,
      2835123396,
      2801107407,
      3035535058,
      3135740889,
      3678124923,
      3576870512,
      3341394285,
      3374361702,
      3810496343,
      3977675356,
      4279080257,
      4043610186,
      2876494627,
      2776292904,
      3076639029,
      3110650942,
      2472011535,
      2640243204,
      2403728665,
      2169303058,
      1001089995,
      899835584,
      666464733,
      699432150,
      59727847,
      226906860,
      530400753,
      294930682,
      1273168787,
      1172967064,
      1475418501,
      1509430414,
      1942435775,
      2110667444,
      1876241833,
      1641816226,
      2910219766,
      2743034109,
      2976151520,
      3211623147,
      2505202138,
      2606453969,
      2302690252,
      2269728455,
      3711829422,
      3543599269,
      3240894392,
      3475313331,
      3843699074,
      3943906441,
      4178062228,
      4144047775,
      1306967366,
      1139781709,
      1374988112,
      1610459739,
      1975683434,
      2076935265,
      1775276924,
      1742315127,
      1034867998,
      866637845,
      566021896,
      800440835,
      92987698,
      193195065,
      429456164,
      395441711,
      1984812685,
      2017778566,
      1784663195,
      1683407248,
      1315562145,
      1080094634,
      1383856311,
      1551037884,
      101039829,
      135050206,
      437757123,
      337553864,
      1042385657,
      807962610,
      573804783,
      742039012,
      2531067453,
      2564033334,
      2328828971,
      2227573024,
      2935566865,
      2700099354,
      3001755655,
      3168937228,
      3868552805,
      3902563182,
      4203181171,
      4102977912,
      3736164937,
      3501741890,
      3265478751,
      3433712980,
      1106041591,
      1340463100,
      1576976609,
      1408749034,
      2043211483,
      2009195472,
      1708848333,
      1809054150,
      832877231,
      1068351396,
      766945465,
      599762354,
      159417987,
      126454664,
      361929877,
      463180190,
      2709260871,
      2943682380,
      3178106961,
      3009879386,
      2572697195,
      2538681184,
      2236228733,
      2336434550,
      3509871135,
      3745345300,
      3441850377,
      3274667266,
      3910161971,
      3877198648,
      4110568485,
      4211818798,
      2597806476,
      2497604743,
      2261089178,
      2295101073,
      2733856160,
      2902087851,
      3202437046,
      2968011453,
      3936291284,
      3835036895,
      4136440770,
      4169408201,
      3535486456,
      3702665459,
      3467192302,
      3231722213,
      2051518780,
      1951317047,
      1716890410,
      1750902305,
      1113818384,
      1282050075,
      1584504582,
      1350078989,
      168810852,
      67556463,
      371049330,
      404016761,
      841739592,
      1008918595,
      775550814,
      540080725,
      3969562369,
      3801332234,
      4035489047,
      4269907996,
      3569255213,
      3669462566,
      3366754619,
      3332740144,
      2631065433,
      2463879762,
      2160117071,
      2395588676,
      2767645557,
      2868897406,
      3102011747,
      3069049960,
      202008497,
      33778362,
      270040487,
      504459436,
      875451293,
      975658646,
      675039627,
      641025152,
      2084704233,
      1917518562,
      1615861247,
      1851332852,
      1147550661,
      1248802510,
      1484005843,
      1451044056,
      933301370,
      967311729,
      733156972,
      632953703,
      260388950,
      25965917,
      328671808,
      496906059,
      1206477858,
      1239443753,
      1543208500,
      1441952575,
      2144161806,
      1908694277,
      1675577880,
      1842759443,
      3610369226,
      3644379585,
      3408119516,
      3307916247,
      4011190502,
      3776767469,
      4077384432,
      4245618683,
      2809771154,
      2842737049,
      3144396420,
      3043140495,
      2673705150,
      2438237621,
      2203032232,
      2370213795
    ];
    AES_U2 = [
      0,
      185469197,
      370938394,
      487725847,
      741876788,
      657861945,
      975451694,
      824852259,
      1483753576,
      1400783205,
      1315723890,
      1164071807,
      1950903388,
      2135319889,
      1649704518,
      1767536459,
      2967507152,
      3152976349,
      2801566410,
      2918353863,
      2631447780,
      2547432937,
      2328143614,
      2177544179,
      3901806776,
      3818836405,
      4270639778,
      4118987695,
      3299409036,
      3483825537,
      3535072918,
      3652904859,
      2077965243,
      1893020342,
      1841768865,
      1724457132,
      1474502543,
      1559041666,
      1107234197,
      1257309336,
      598438867,
      681933534,
      901210569,
      1052338372,
      261314535,
      77422314,
      428819965,
      310463728,
      3409685355,
      3224740454,
      3710368113,
      3593056380,
      3875770207,
      3960309330,
      4045380933,
      4195456072,
      2471224067,
      2554718734,
      2237133081,
      2388260884,
      3212035895,
      3028143674,
      2842678573,
      2724322336,
      4138563181,
      4255350624,
      3769721975,
      3955191162,
      3667219033,
      3516619604,
      3431546947,
      3347532110,
      2933734917,
      2782082824,
      3099667487,
      3016697106,
      2196052529,
      2313884476,
      2499348523,
      2683765030,
      1179510461,
      1296297904,
      1347548327,
      1533017514,
      1786102409,
      1635502980,
      2087309459,
      2003294622,
      507358933,
      355706840,
      136428751,
      53458370,
      839224033,
      957055980,
      605657339,
      790073846,
      2373340630,
      2256028891,
      2607439820,
      2422494913,
      2706270690,
      2856345839,
      3075636216,
      3160175349,
      3573941694,
      3725069491,
      3273267108,
      3356761769,
      4181598602,
      4063242375,
      4011996048,
      3828103837,
      1033297158,
      915985419,
      730517276,
      545572369,
      296679730,
      446754879,
      129166120,
      213705253,
      1709610350,
      1860738147,
      1945798516,
      2029293177,
      1239331162,
      1120974935,
      1606591296,
      1422699085,
      4148292826,
      4233094615,
      3781033664,
      3931371469,
      3682191598,
      3497509347,
      3446004468,
      3328955385,
      2939266226,
      2755636671,
      3106780840,
      2988687269,
      2198438022,
      2282195339,
      2501218972,
      2652609425,
      1201765386,
      1286567175,
      1371368976,
      1521706781,
      1805211710,
      1620529459,
      2105887268,
      1988838185,
      533804130,
      350174575,
      164439672,
      46346101,
      870912086,
      954669403,
      636813900,
      788204353,
      2358957921,
      2274680428,
      2592523643,
      2441661558,
      2695033685,
      2880240216,
      3065962831,
      3182487618,
      3572145929,
      3756299780,
      3270937875,
      3388507166,
      4174560061,
      4091327024,
      4006521127,
      3854606378,
      1014646705,
      930369212,
      711349675,
      560487590,
      272786309,
      457992840,
      106852767,
      223377554,
      1678381017,
      1862534868,
      1914052035,
      2031621326,
      1211247597,
      1128014560,
      1580087799,
      1428173050,
      32283319,
      182621114,
      401639597,
      486441376,
      768917123,
      651868046,
      1003007129,
      818324884,
      1503449823,
      1385356242,
      1333838021,
      1150208456,
      1973745387,
      2125135846,
      1673061617,
      1756818940,
      2970356327,
      3120694122,
      2802849917,
      2887651696,
      2637442643,
      2520393566,
      2334669897,
      2149987652,
      3917234703,
      3799141122,
      4284502037,
      4100872472,
      3309594171,
      3460984630,
      3545789473,
      3629546796,
      2050466060,
      1899603969,
      1814803222,
      1730525723,
      1443857720,
      1560382517,
      1075025698,
      1260232239,
      575138148,
      692707433,
      878443390,
      1062597235,
      243256656,
      91341917,
      409198410,
      325965383,
      3403100636,
      3252238545,
      3704300486,
      3620022987,
      3874428392,
      3990953189,
      4042459122,
      4227665663,
      2460449204,
      2578018489,
      2226875310,
      2411029155,
      3198115200,
      3046200461,
      2827177882,
      2743944855
    ];
    AES_U3 = [
      0,
      218828297,
      437656594,
      387781147,
      875313188,
      958871085,
      775562294,
      590424639,
      1750626376,
      1699970625,
      1917742170,
      2135253587,
      1551124588,
      1367295589,
      1180849278,
      1265195639,
      3501252752,
      3720081049,
      3399941250,
      3350065803,
      3835484340,
      3919042237,
      4270507174,
      4085369519,
      3102249176,
      3051593425,
      2734591178,
      2952102595,
      2361698556,
      2177869557,
      2530391278,
      2614737639,
      3145456443,
      3060847922,
      2708326185,
      2892417312,
      2404901663,
      2187128086,
      2504130317,
      2555048196,
      3542330227,
      3727205754,
      3375740769,
      3292445032,
      3876557655,
      3926170974,
      4246310725,
      4027744588,
      1808481195,
      1723872674,
      1910319033,
      2094410160,
      1608975247,
      1391201670,
      1173430173,
      1224348052,
      59984867,
      244860394,
      428169201,
      344873464,
      935293895,
      984907214,
      766078933,
      547512796,
      1844882806,
      1627235199,
      2011214180,
      2062270317,
      1507497298,
      1423022939,
      1137477952,
      1321699145,
      95345982,
      145085239,
      532201772,
      313773861,
      830661914,
      1015671571,
      731183368,
      648017665,
      3175501286,
      2957853679,
      2807058932,
      2858115069,
      2305455554,
      2220981195,
      2474404304,
      2658625497,
      3575528878,
      3625268135,
      3473416636,
      3254988725,
      3778151818,
      3963161475,
      4213447064,
      4130281361,
      3599595085,
      3683022916,
      3432737375,
      3247465558,
      3802222185,
      4020912224,
      4172763771,
      4122762354,
      3201631749,
      3017672716,
      2764249623,
      2848461854,
      2331590177,
      2280796200,
      2431590963,
      2648976442,
      104699613,
      188127444,
      472615631,
      287343814,
      840019705,
      1058709744,
      671593195,
      621591778,
      1852171925,
      1668212892,
      1953757831,
      2037970062,
      1514790577,
      1463996600,
      1080017571,
      1297403050,
      3673637356,
      3623636965,
      3235995134,
      3454686199,
      4007360968,
      3822090177,
      4107101658,
      4190530515,
      2997825956,
      3215212461,
      2830708150,
      2779915199,
      2256734592,
      2340947849,
      2627016082,
      2443058075,
      172466556,
      122466165,
      273792366,
      492483431,
      1047239e3,
      861968209,
      612205898,
      695634755,
      1646252340,
      1863638845,
      2013908262,
      1963115311,
      1446242576,
      1530455833,
      1277555970,
      1093597963,
      1636604631,
      1820824798,
      2073724613,
      1989249228,
      1436590835,
      1487645946,
      1337376481,
      1119727848,
      164948639,
      81781910,
      331544205,
      516552836,
      1039717051,
      821288114,
      669961897,
      719700128,
      2973530695,
      3157750862,
      2871682645,
      2787207260,
      2232435299,
      2283490410,
      2667994737,
      2450346104,
      3647212047,
      3564045318,
      3279033885,
      3464042516,
      3980931627,
      3762502690,
      4150144569,
      4199882800,
      3070356634,
      3121275539,
      2904027272,
      2686254721,
      2200818878,
      2384911031,
      2570832044,
      2486224549,
      3747192018,
      3528626907,
      3310321856,
      3359936201,
      3950355702,
      3867060991,
      4049844452,
      4234721005,
      1739656202,
      1790575107,
      2108100632,
      1890328081,
      1402811438,
      1586903591,
      1233856572,
      1149249077,
      266959938,
      48394827,
      369057872,
      418672217,
      1002783846,
      919489135,
      567498868,
      752375421,
      209336225,
      24197544,
      376187827,
      459744698,
      945164165,
      895287692,
      574624663,
      793451934,
      1679968233,
      1764313568,
      2117360635,
      1933530610,
      1343127501,
      1560637892,
      1243112415,
      1192455638,
      3704280881,
      3519142200,
      3336358691,
      3419915562,
      3907448597,
      3857572124,
      4075877127,
      4294704398,
      3029510009,
      3113855344,
      2927934315,
      2744104290,
      2159976285,
      2377486676,
      2594734927,
      2544078150
    ];
    AES_U4 = [
      0,
      151849742,
      303699484,
      454499602,
      607398968,
      758720310,
      908999204,
      1059270954,
      1214797936,
      1097159550,
      1517440620,
      1400849762,
      1817998408,
      1699839814,
      2118541908,
      2001430874,
      2429595872,
      2581445614,
      2194319100,
      2345119218,
      3034881240,
      3186202582,
      2801699524,
      2951971274,
      3635996816,
      3518358430,
      3399679628,
      3283088770,
      4237083816,
      4118925222,
      4002861748,
      3885750714,
      1002142683,
      850817237,
      698445255,
      548169417,
      529487843,
      377642221,
      227885567,
      77089521,
      1943217067,
      2061379749,
      1640576439,
      1757691577,
      1474760595,
      1592394909,
      1174215055,
      1290801793,
      2875968315,
      2724642869,
      3111247143,
      2960971305,
      2405426947,
      2253581325,
      2638606623,
      2487810577,
      3808662347,
      3926825029,
      4044981591,
      4162096729,
      3342319475,
      3459953789,
      3576539503,
      3693126241,
      1986918061,
      2137062819,
      1685577905,
      1836772287,
      1381620373,
      1532285339,
      1078185097,
      1229899655,
      1040559837,
      923313619,
      740276417,
      621982671,
      439452389,
      322734571,
      137073913,
      19308535,
      3871163981,
      4021308739,
      4104605777,
      4255800159,
      3263785589,
      3414450555,
      3499326569,
      3651041127,
      2933202493,
      2815956275,
      3167684641,
      3049390895,
      2330014213,
      2213296395,
      2566595609,
      2448830231,
      1305906550,
      1155237496,
      1607244650,
      1455525988,
      1776460110,
      1626319424,
      2079897426,
      1928707164,
      96392454,
      213114376,
      396673818,
      514443284,
      562755902,
      679998e3,
      865136418,
      983426092,
      3708173718,
      3557504664,
      3474729866,
      3323011204,
      4180808110,
      4030667424,
      3945269170,
      3794078908,
      2507040230,
      2623762152,
      2272556026,
      2390325492,
      2975484382,
      3092726480,
      2738905026,
      2857194700,
      3973773121,
      3856137295,
      4274053469,
      4157467219,
      3371096953,
      3252932727,
      3673476453,
      3556361835,
      2763173681,
      2915017791,
      3064510765,
      3215307299,
      2156299017,
      2307622919,
      2459735317,
      2610011675,
      2081048481,
      1963412655,
      1846563261,
      1729977011,
      1480485785,
      1362321559,
      1243905413,
      1126790795,
      878845905,
      1030690015,
      645401037,
      796197571,
      274084841,
      425408743,
      38544885,
      188821243,
      3613494426,
      3731654548,
      3313212038,
      3430322568,
      4082475170,
      4200115116,
      3780097726,
      3896688048,
      2668221674,
      2516901860,
      2366882550,
      2216610296,
      3141400786,
      2989552604,
      2837966542,
      2687165888,
      1202797690,
      1320957812,
      1437280870,
      1554391400,
      1669664834,
      1787304780,
      1906247262,
      2022837584,
      265905162,
      114585348,
      499347990,
      349075736,
      736970802,
      585122620,
      972512814,
      821712160,
      2595684844,
      2478443234,
      2293045232,
      2174754046,
      3196267988,
      3079546586,
      2895723464,
      2777952454,
      3537852828,
      3687994002,
      3234156416,
      3385345166,
      4142626212,
      4293295786,
      3841024952,
      3992742070,
      174567692,
      57326082,
      410887952,
      292596766,
      777231668,
      660510266,
      1011452712,
      893681702,
      1108339068,
      1258480242,
      1343618912,
      1494807662,
      1715193156,
      1865862730,
      1948373848,
      2100090966,
      2701949495,
      2818666809,
      3004591147,
      3122358053,
      2235061775,
      2352307457,
      2535604243,
      2653899549,
      3915653703,
      3764988233,
      4219352155,
      4067639125,
      3444575871,
      3294430577,
      3746175075,
      3594982253,
      836553431,
      953270745,
      600235211,
      718002117,
      367585007,
      484830689,
      133361907,
      251657213,
      2041877159,
      1891211689,
      1806599355,
      1654886325,
      1568718495,
      1418573201,
      1335535747,
      1184342925
    ];
    AES_T5 = [
      1374988112,
      2118214995,
      437757123,
      975658646,
      1001089995,
      530400753,
      2902087851,
      1273168787,
      540080725,
      2910219766,
      2295101073,
      4110568485,
      1340463100,
      3307916247,
      641025152,
      3043140495,
      3736164937,
      632953703,
      1172967064,
      1576976609,
      3274667266,
      2169303058,
      2370213795,
      1809054150,
      59727847,
      361929877,
      3211623147,
      2505202138,
      3569255213,
      1484005843,
      1239443753,
      2395588676,
      1975683434,
      4102977912,
      2572697195,
      666464733,
      3202437046,
      4035489047,
      3374361702,
      2110667444,
      1675577880,
      3843699074,
      2538681184,
      1649639237,
      2976151520,
      3144396420,
      4269907996,
      4178062228,
      1883793496,
      2403728665,
      2497604743,
      1383856311,
      2876494627,
      1917518562,
      3810496343,
      1716890410,
      3001755655,
      800440835,
      2261089178,
      3543599269,
      807962610,
      599762354,
      33778362,
      3977675356,
      2328828971,
      2809771154,
      4077384432,
      1315562145,
      1708848333,
      101039829,
      3509871135,
      3299278474,
      875451293,
      2733856160,
      92987698,
      2767645557,
      193195065,
      1080094634,
      1584504582,
      3178106961,
      1042385657,
      2531067453,
      3711829422,
      1306967366,
      2438237621,
      1908694277,
      67556463,
      1615861247,
      429456164,
      3602770327,
      2302690252,
      1742315127,
      2968011453,
      126454664,
      3877198648,
      2043211483,
      2709260871,
      2084704233,
      4169408201,
      0,
      159417987,
      841739592,
      504459436,
      1817866830,
      4245618683,
      260388950,
      1034867998,
      908933415,
      168810852,
      1750902305,
      2606453969,
      607530554,
      202008497,
      2472011535,
      3035535058,
      463180190,
      2160117071,
      1641816226,
      1517767529,
      470948374,
      3801332234,
      3231722213,
      1008918595,
      303765277,
      235474187,
      4069246893,
      766945465,
      337553864,
      1475418501,
      2943682380,
      4003061179,
      2743034109,
      4144047775,
      1551037884,
      1147550661,
      1543208500,
      2336434550,
      3408119516,
      3069049960,
      3102011747,
      3610369226,
      1113818384,
      328671808,
      2227573024,
      2236228733,
      3535486456,
      2935566865,
      3341394285,
      496906059,
      3702665459,
      226906860,
      2009195472,
      733156972,
      2842737049,
      294930682,
      1206477858,
      2835123396,
      2700099354,
      1451044056,
      573804783,
      2269728455,
      3644379585,
      2362090238,
      2564033334,
      2801107407,
      2776292904,
      3669462566,
      1068351396,
      742039012,
      1350078989,
      1784663195,
      1417561698,
      4136440770,
      2430122216,
      775550814,
      2193862645,
      2673705150,
      1775276924,
      1876241833,
      3475313331,
      3366754619,
      270040487,
      3902563182,
      3678124923,
      3441850377,
      1851332852,
      3969562369,
      2203032232,
      3868552805,
      2868897406,
      566021896,
      4011190502,
      3135740889,
      1248802510,
      3936291284,
      699432150,
      832877231,
      708780849,
      3332740144,
      899835584,
      1951317047,
      4236429990,
      3767586992,
      866637845,
      4043610186,
      1106041591,
      2144161806,
      395441711,
      1984812685,
      1139781709,
      3433712980,
      3835036895,
      2664543715,
      1282050075,
      3240894392,
      1181045119,
      2640243204,
      25965917,
      4203181171,
      4211818798,
      3009879386,
      2463879762,
      3910161971,
      1842759443,
      2597806476,
      933301370,
      1509430414,
      3943906441,
      3467192302,
      3076639029,
      3776767469,
      2051518780,
      2631065433,
      1441952575,
      404016761,
      1942435775,
      1408749034,
      1610459739,
      3745345300,
      2017778566,
      3400528769,
      3110650942,
      941896748,
      3265478751,
      371049330,
      3168937228,
      675039627,
      4279080257,
      967311729,
      135050206,
      3635733660,
      1683407248,
      2076935265,
      3576870512,
      1215061108,
      3501741890
    ];
    AES_T6 = [
      1347548327,
      1400783205,
      3273267108,
      2520393566,
      3409685355,
      4045380933,
      2880240216,
      2471224067,
      1428173050,
      4138563181,
      2441661558,
      636813900,
      4233094615,
      3620022987,
      2149987652,
      2411029155,
      1239331162,
      1730525723,
      2554718734,
      3781033664,
      46346101,
      310463728,
      2743944855,
      3328955385,
      3875770207,
      2501218972,
      3955191162,
      3667219033,
      768917123,
      3545789473,
      692707433,
      1150208456,
      1786102409,
      2029293177,
      1805211710,
      3710368113,
      3065962831,
      401639597,
      1724457132,
      3028143674,
      409198410,
      2196052529,
      1620529459,
      1164071807,
      3769721975,
      2226875310,
      486441376,
      2499348523,
      1483753576,
      428819965,
      2274680428,
      3075636216,
      598438867,
      3799141122,
      1474502543,
      711349675,
      129166120,
      53458370,
      2592523643,
      2782082824,
      4063242375,
      2988687269,
      3120694122,
      1559041666,
      730517276,
      2460449204,
      4042459122,
      2706270690,
      3446004468,
      3573941694,
      533804130,
      2328143614,
      2637442643,
      2695033685,
      839224033,
      1973745387,
      957055980,
      2856345839,
      106852767,
      1371368976,
      4181598602,
      1033297158,
      2933734917,
      1179510461,
      3046200461,
      91341917,
      1862534868,
      4284502037,
      605657339,
      2547432937,
      3431546947,
      2003294622,
      3182487618,
      2282195339,
      954669403,
      3682191598,
      1201765386,
      3917234703,
      3388507166,
      0,
      2198438022,
      1211247597,
      2887651696,
      1315723890,
      4227665663,
      1443857720,
      507358933,
      657861945,
      1678381017,
      560487590,
      3516619604,
      975451694,
      2970356327,
      261314535,
      3535072918,
      2652609425,
      1333838021,
      2724322336,
      1767536459,
      370938394,
      182621114,
      3854606378,
      1128014560,
      487725847,
      185469197,
      2918353863,
      3106780840,
      3356761769,
      2237133081,
      1286567175,
      3152976349,
      4255350624,
      2683765030,
      3160175349,
      3309594171,
      878443390,
      1988838185,
      3704300486,
      1756818940,
      1673061617,
      3403100636,
      272786309,
      1075025698,
      545572369,
      2105887268,
      4174560061,
      296679730,
      1841768865,
      1260232239,
      4091327024,
      3960309330,
      3497509347,
      1814803222,
      2578018489,
      4195456072,
      575138148,
      3299409036,
      446754879,
      3629546796,
      4011996048,
      3347532110,
      3252238545,
      4270639778,
      915985419,
      3483825537,
      681933534,
      651868046,
      2755636671,
      3828103837,
      223377554,
      2607439820,
      1649704518,
      3270937875,
      3901806776,
      1580087799,
      4118987695,
      3198115200,
      2087309459,
      2842678573,
      3016697106,
      1003007129,
      2802849917,
      1860738147,
      2077965243,
      164439672,
      4100872472,
      32283319,
      2827177882,
      1709610350,
      2125135846,
      136428751,
      3874428392,
      3652904859,
      3460984630,
      3572145929,
      3593056380,
      2939266226,
      824852259,
      818324884,
      3224740454,
      930369212,
      2801566410,
      2967507152,
      355706840,
      1257309336,
      4148292826,
      243256656,
      790073846,
      2373340630,
      1296297904,
      1422699085,
      3756299780,
      3818836405,
      457992840,
      3099667487,
      2135319889,
      77422314,
      1560382517,
      1945798516,
      788204353,
      1521706781,
      1385356242,
      870912086,
      325965383,
      2358957921,
      2050466060,
      2388260884,
      2313884476,
      4006521127,
      901210569,
      3990953189,
      1014646705,
      1503449823,
      1062597235,
      2031621326,
      3212035895,
      3931371469,
      1533017514,
      350174575,
      2256028891,
      2177544179,
      1052338372,
      741876788,
      1606591296,
      1914052035,
      213705253,
      2334669897,
      1107234197,
      1899603969,
      3725069491,
      2631447780,
      2422494913,
      1635502980,
      1893020342,
      1950903388,
      1120974935
    ];
    AES_T7 = [
      2807058932,
      1699970625,
      2764249623,
      1586903591,
      1808481195,
      1173430173,
      1487645946,
      59984867,
      4199882800,
      1844882806,
      1989249228,
      1277555970,
      3623636965,
      3419915562,
      1149249077,
      2744104290,
      1514790577,
      459744698,
      244860394,
      3235995134,
      1963115311,
      4027744588,
      2544078150,
      4190530515,
      1608975247,
      2627016082,
      2062270317,
      1507497298,
      2200818878,
      567498868,
      1764313568,
      3359936201,
      2305455554,
      2037970062,
      1047239e3,
      1910319033,
      1337376481,
      2904027272,
      2892417312,
      984907214,
      1243112415,
      830661914,
      861968209,
      2135253587,
      2011214180,
      2927934315,
      2686254721,
      731183368,
      1750626376,
      4246310725,
      1820824798,
      4172763771,
      3542330227,
      48394827,
      2404901663,
      2871682645,
      671593195,
      3254988725,
      2073724613,
      145085239,
      2280796200,
      2779915199,
      1790575107,
      2187128086,
      472615631,
      3029510009,
      4075877127,
      3802222185,
      4107101658,
      3201631749,
      1646252340,
      4270507174,
      1402811438,
      1436590835,
      3778151818,
      3950355702,
      3963161475,
      4020912224,
      2667994737,
      273792366,
      2331590177,
      104699613,
      95345982,
      3175501286,
      2377486676,
      1560637892,
      3564045318,
      369057872,
      4213447064,
      3919042237,
      1137477952,
      2658625497,
      1119727848,
      2340947849,
      1530455833,
      4007360968,
      172466556,
      266959938,
      516552836,
      0,
      2256734592,
      3980931627,
      1890328081,
      1917742170,
      4294704398,
      945164165,
      3575528878,
      958871085,
      3647212047,
      2787207260,
      1423022939,
      775562294,
      1739656202,
      3876557655,
      2530391278,
      2443058075,
      3310321856,
      547512796,
      1265195639,
      437656594,
      3121275539,
      719700128,
      3762502690,
      387781147,
      218828297,
      3350065803,
      2830708150,
      2848461854,
      428169201,
      122466165,
      3720081049,
      1627235199,
      648017665,
      4122762354,
      1002783846,
      2117360635,
      695634755,
      3336358691,
      4234721005,
      4049844452,
      3704280881,
      2232435299,
      574624663,
      287343814,
      612205898,
      1039717051,
      840019705,
      2708326185,
      793451934,
      821288114,
      1391201670,
      3822090177,
      376187827,
      3113855344,
      1224348052,
      1679968233,
      2361698556,
      1058709744,
      752375421,
      2431590963,
      1321699145,
      3519142200,
      2734591178,
      188127444,
      2177869557,
      3727205754,
      2384911031,
      3215212461,
      2648976442,
      2450346104,
      3432737375,
      1180849278,
      331544205,
      3102249176,
      4150144569,
      2952102595,
      2159976285,
      2474404304,
      766078933,
      313773861,
      2570832044,
      2108100632,
      1668212892,
      3145456443,
      2013908262,
      418672217,
      3070356634,
      2594734927,
      1852171925,
      3867060991,
      3473416636,
      3907448597,
      2614737639,
      919489135,
      164948639,
      2094410160,
      2997825956,
      590424639,
      2486224549,
      1723872674,
      3157750862,
      3399941250,
      3501252752,
      3625268135,
      2555048196,
      3673637356,
      1343127501,
      4130281361,
      3599595085,
      2957853679,
      1297403050,
      81781910,
      3051593425,
      2283490410,
      532201772,
      1367295589,
      3926170974,
      895287692,
      1953757831,
      1093597963,
      492483431,
      3528626907,
      1446242576,
      1192455638,
      1636604631,
      209336225,
      344873464,
      1015671571,
      669961897,
      3375740769,
      3857572124,
      2973530695,
      3747192018,
      1933530610,
      3464042516,
      935293895,
      3454686199,
      2858115069,
      1863638845,
      3683022916,
      4085369519,
      3292445032,
      875313188,
      1080017571,
      3279033885,
      621591778,
      1233856572,
      2504130317,
      24197544,
      3017672716,
      3835484340,
      3247465558,
      2220981195,
      3060847922,
      1551124588,
      1463996600
    ];
    AES_T8 = [
      4104605777,
      1097159550,
      396673818,
      660510266,
      2875968315,
      2638606623,
      4200115116,
      3808662347,
      821712160,
      1986918061,
      3430322568,
      38544885,
      3856137295,
      718002117,
      893681702,
      1654886325,
      2975484382,
      3122358053,
      3926825029,
      4274053469,
      796197571,
      1290801793,
      1184342925,
      3556361835,
      2405426947,
      2459735317,
      1836772287,
      1381620373,
      3196267988,
      1948373848,
      3764988233,
      3385345166,
      3263785589,
      2390325492,
      1480485785,
      3111247143,
      3780097726,
      2293045232,
      548169417,
      3459953789,
      3746175075,
      439452389,
      1362321559,
      1400849762,
      1685577905,
      1806599355,
      2174754046,
      137073913,
      1214797936,
      1174215055,
      3731654548,
      2079897426,
      1943217067,
      1258480242,
      529487843,
      1437280870,
      3945269170,
      3049390895,
      3313212038,
      923313619,
      679998e3,
      3215307299,
      57326082,
      377642221,
      3474729866,
      2041877159,
      133361907,
      1776460110,
      3673476453,
      96392454,
      878845905,
      2801699524,
      777231668,
      4082475170,
      2330014213,
      4142626212,
      2213296395,
      1626319424,
      1906247262,
      1846563261,
      562755902,
      3708173718,
      1040559837,
      3871163981,
      1418573201,
      3294430577,
      114585348,
      1343618912,
      2566595609,
      3186202582,
      1078185097,
      3651041127,
      3896688048,
      2307622919,
      425408743,
      3371096953,
      2081048481,
      1108339068,
      2216610296,
      0,
      2156299017,
      736970802,
      292596766,
      1517440620,
      251657213,
      2235061775,
      2933202493,
      758720310,
      265905162,
      1554391400,
      1532285339,
      908999204,
      174567692,
      1474760595,
      4002861748,
      2610011675,
      3234156416,
      3693126241,
      2001430874,
      303699484,
      2478443234,
      2687165888,
      585122620,
      454499602,
      151849742,
      2345119218,
      3064510765,
      514443284,
      4044981591,
      1963412655,
      2581445614,
      2137062819,
      19308535,
      1928707164,
      1715193156,
      4219352155,
      1126790795,
      600235211,
      3992742070,
      3841024952,
      836553431,
      1669664834,
      2535604243,
      3323011204,
      1243905413,
      3141400786,
      4180808110,
      698445255,
      2653899549,
      2989552604,
      2253581325,
      3252932727,
      3004591147,
      1891211689,
      2487810577,
      3915653703,
      4237083816,
      4030667424,
      2100090966,
      865136418,
      1229899655,
      953270745,
      3399679628,
      3557504664,
      4118925222,
      2061379749,
      3079546586,
      2915017791,
      983426092,
      2022837584,
      1607244650,
      2118541908,
      2366882550,
      3635996816,
      972512814,
      3283088770,
      1568718495,
      3499326569,
      3576539503,
      621982671,
      2895723464,
      410887952,
      2623762152,
      1002142683,
      645401037,
      1494807662,
      2595684844,
      1335535747,
      2507040230,
      4293295786,
      3167684641,
      367585007,
      3885750714,
      1865862730,
      2668221674,
      2960971305,
      2763173681,
      1059270954,
      2777952454,
      2724642869,
      1320957812,
      2194319100,
      2429595872,
      2815956275,
      77089521,
      3973773121,
      3444575871,
      2448830231,
      1305906550,
      4021308739,
      2857194700,
      2516901860,
      3518358430,
      1787304780,
      740276417,
      1699839814,
      1592394909,
      2352307457,
      2272556026,
      188821243,
      1729977011,
      3687994002,
      274084841,
      3594982253,
      3613494426,
      2701949495,
      4162096729,
      322734571,
      2837966542,
      1640576439,
      484830689,
      1202797690,
      3537852828,
      4067639125,
      349075736,
      3342319475,
      4157467219,
      4255800159,
      1030690015,
      1155237496,
      2951971274,
      1757691577,
      607398968,
      2738905026,
      499347990,
      3794078908,
      1011452712,
      227885567,
      2818666809,
      213114376,
      3034881240,
      1455525988,
      3414450555,
      850817237,
      1817998408,
      3092726480
    ];
  }
});

// ../K45movies-api/providers/autoEmbed/stream.ts
var stream_exports = {};
__export(stream_exports, {
  getStream: () => getStream
});
var console10, getStream;
var init_stream = __esm({
  "../K45movies-api/providers/autoEmbed/stream.ts"() {
    "use strict";
    init_theintrodb();
    init_cinejoy();
    init_movy();
    init_vidstuck();
    console10 = require_safeConsole().console;
    getStream = (_0) => __async(null, [_0], function* ({
      link: id,
      type,
      providerContext,
      signal,
      isDownload
    }) {
      var _a, _b, _c, _d, _e, _f, _g, _h, _i;
      try {
        const streams = [];
        const payload = (() => {
          try {
            return JSON.parse(id);
          } catch (e) {
            return { tmdbId: id };
          }
        })();
        let tmdbId = String((_c = (_b = (_a = payload.tmdbId) != null ? _a : payload.id) != null ? _b : payload.tmdId) != null ? _c : "");
        let imdbId = (_d = payload.imdbId) != null ? _d : "";
        const season = payload.season || 1;
        const episode = payload.episode || 1;
        const effectiveType = (_f = (_e = payload.type) != null ? _e : type) != null ? _f : "movie";
        const isMovie = effectiveType === "movie";
        let title = (_g = payload.title) != null ? _g : "";
        let year = (payload.year ? String(payload.year) : "").slice(0, 4);
        let releaseDate = payload.releaseDate || payload.date || "";
        if (!tmdbId && imdbId) {
          try {
            const cinemetaUrl = `https://v3-cinemeta.strem.io/meta/${isMovie ? "movie" : "series"}/${imdbId}.json`;
            const cRes = yield providerContext.axios.get(cinemetaUrl, {
              headers: providerContext.commonHeaders,
              timeout: 5e3,
              signal
            });
            const cMeta = (_h = cRes.data) == null ? void 0 : _h.meta;
            if (cMeta) {
              tmdbId = String(cMeta.moviedb_id || "");
              if (!title) title = cMeta.name || "";
              if (!year) year = String(cMeta.year || "").slice(0, 4);
            }
          } catch (e) {
          }
        }
        if (tmdbId && (!title || !year)) {
          try {
            const detailUrl = `https://db.wecollege.net/3/${isMovie ? "movie" : "tv"}/${tmdbId}?append_to_response=external_ids`;
            const dRes = yield providerContext.axios.get(detailUrl, {
              headers: __spreadValues({
                Referer: `https://www.movy.sx/`,
                Origin: "https://www.movy.sx"
              }, providerContext.commonHeaders),
              timeout: 4e3,
              signal
            });
            const dData = dRes.data;
            if (dData) {
              if (!title) title = dData.title || dData.name || "";
              if (!year) {
                year = (dData.release_date || dData.first_air_date || "").slice(
                  0,
                  4
                );
              }
              if (!imdbId) imdbId = ((_i = dData.external_ids) == null ? void 0 : _i.imdb_id) || "";
              if (!releaseDate) {
                releaseDate = dData.release_date || dData.first_air_date || "";
              }
            }
          } catch (e) {
          }
        }
        if (!tmdbId) {
          return [];
        }
        const skipPromise = (() => __async(null, null, function* () {
          var _a2;
          try {
            const skipTimings = yield (_a2 = providerContext.kvStore) == null ? void 0 : _a2.get("autoEmbed_skipTimings");
            const skipTimingsEnabled = skipTimings != null ? skipTimings : true;
            if (skipTimingsEnabled && !isMovie && (imdbId || tmdbId)) {
              const streamSkip2 = yield fetchTheIntroDbSkipTimings({
                imdbId,
                tmdbId,
                season: Number(season),
                episode: Number(episode),
                providerContext
              });
              if (streamSkip2 == null ? void 0 : streamSkip2.length) return streamSkip2;
            }
          } catch (e) {
          }
          return void 0;
        }))();
        const cinejoyPromise = extractCinejoyStreams({
          tmdbId,
          season: Number(season),
          episode: Number(episode),
          type: effectiveType,
          providerContext,
          signal
        }).catch((err) => {
          console10.log("Cinejoy extraction error in MultiStream:", err);
          return [];
        });
        const movyPromise = extractMovyStreams({
          tmdbId,
          imdbId,
          title,
          year,
          season: Number(season),
          episode: Number(episode),
          type: effectiveType,
          providerContext,
          signal
        }).catch((err) => {
          console10.log("Movy extraction error in MultiStream:", err);
          return [];
        });
        const vidstuckPromise = extractVidstuckStreams({
          tmdbId,
          imdbId,
          title,
          year,
          date: releaseDate,
          season: Number(season),
          episode: Number(episode),
          type: effectiveType,
          providerContext,
          signal
        }).catch((err) => {
          console10.log("Vidstuck extraction error in MultiStream:", err);
          return [];
        });
        const [streamSkip, cjStreams, movyStreams, vsStreams] = yield Promise.all([
          skipPromise,
          cinejoyPromise,
          movyPromise,
          vidstuckPromise
        ]);
        (cjStreams || []).forEach((s) => {
          streams.push(__spreadProps(__spreadValues({}, s), { skip: streamSkip }));
        });
        (vsStreams || []).forEach((s) => {
          streams.push(__spreadProps(__spreadValues({}, s), { skip: streamSkip }));
        });
        (movyStreams || []).forEach((s) => {
          streams.push(__spreadProps(__spreadValues({}, s), { skip: streamSkip }));
        });
        const cleanStreams = streams.filter(
          (s) => !s.server.toLowerCase().includes("lisbon") && !s.link.includes("cheaptruckrepairs")
        );
        cleanStreams.sort((a, b) => {
          const aQual = parseInt(a.quality || "0", 10);
          const bQual = parseInt(b.quality || "0", 10);
          if (isDownload) {
            const aDl = a.type === "mkv" || a.type === "mp4" || a.server.toLowerCase().includes("download");
            const bDl = b.type === "mkv" || b.type === "mp4" || b.server.toLowerCase().includes("download");
            if (aDl && !bDl) return -1;
            if (!aDl && bDl) return 1;
            if (aQual !== bQual) return bQual - aQual;
          } else {
            const aStream = a.type === "m3u8" || a.type === "dash";
            const bStream = b.type === "m3u8" || b.type === "dash";
            if (aStream && !bStream) return -1;
            if (!aStream && bStream) return 1;
            const aTop = a.server.includes("Nebula") || a.server.includes("Andromeda");
            const bTop = b.server.includes("Nebula") || b.server.includes("Andromeda");
            if (aTop && !bTop) return -1;
            if (!aTop && bTop) return 1;
            if (aQual !== bQual) return bQual - aQual;
          }
          return 0;
        });
        console10.log(`MultiStream resolved ${cleanStreams.length} stream(s)`);
        return cleanStreams;
      } catch (err) {
        console10.error("autoEmbed getStream error:", err);
        return [];
      }
    });
  }
});

// ../K45movies-api/providers/autoEmbed/autoEmbed.entry.js
Object.assign(exports, (init_catalog(), __toCommonJS(catalog_exports)));
Object.assign(exports, (init_posts(), __toCommonJS(posts_exports)));
Object.assign(exports, (init_meta(), __toCommonJS(meta_exports)));
Object.assign(exports, (init_stream(), __toCommonJS(stream_exports)));
