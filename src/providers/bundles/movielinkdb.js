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

// ../K45movies-api/providers/movielinkdb/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog
});
var console, catalog;
var init_catalog = __esm({
  "../K45movies-api/providers/movielinkdb/catalog.ts"() {
    "use strict";
    console = require_safeConsole().console;
    catalog = [
      { title: "Recently Updated", filter: "" },
      { title: "Movies", filter: "type/movies" },
      { title: "Series", filter: "type/series" },
      { title: "Indonesian", filter: "language/indonesian" },
      { title: "Bangla", filter: "language/bangla" }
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

// ../K45movies-api/providers/movielinkdb/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});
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
      const baseUrl = ((yield getBaseUrl("movielinkbd").catch(() => "")) || (yield getBaseUrl("movielinkdb").catch(() => "")) || "https://ex5wfv.movielinkbd.li").replace(/\/+$/, "");
      let url;
      if (query && query.trim()) {
        url = `${baseUrl}/search?q=${encodeURIComponent(query)}${page > 1 ? `&paged=${page}` : ""}`;
      } else if (filter) {
        url = filter.startsWith("/") ? `${baseUrl}${filter.replace(/\/$/, "")}${page > 1 ? `/page/${page}` : ""}` : `${baseUrl}/${filter}${page > 1 ? `/page/${page}` : ""}`;
      } else {
        url = `${baseUrl}${page > 1 ? `/page/${page}` : ""}`;
      }
      const { axios, cheerio } = providerContext;
      const res = yield axios.get(url, { headers: defaultHeaders, signal });
      const $ = cheerio.load(res.data || "");
      const seen = /* @__PURE__ */ new Set();
      const catalog2 = [];
      const MAX_POSTS = page === 1 ? 20 : 100;
      $(".movie-card, .ml-card").each((_, el) => {
        var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j;
        if (catalog2.length >= MAX_POSTS) return false;
        const card = $(el);
        let rawLink = ((_a = card.find("a.title[href]").first().attr("href")) == null ? void 0 : _a.trim()) || ((_b = card.find("a.ml-poster[href]").first().attr("href")) == null ? void 0 : _b.trim()) || ((_c = card.find("a.ml-ct[href]").first().attr("href")) == null ? void 0 : _c.trim()) || ((_d = card.find('a[data-mlbd-click-ad="movie-card"][href]').first().attr("href")) == null ? void 0 : _d.trim()) || ((_e = card.find("a[href]").first().attr("href")) == null ? void 0 : _e.trim());
        if (!rawLink) return;
        let fullLink;
        try {
          fullLink = new URL(rawLink, baseUrl).href;
        } catch (e) {
          fullLink = rawLink.startsWith("http") ? rawLink : `${baseUrl}${rawLink.startsWith("/") ? "" : "/"}${rawLink}`;
        }
        if (seen.has(fullLink)) return;
        const title = card.find(".title").first().text().trim() || card.find(".ml-ct").first().text().trim() || ((_f = card.find("a.ml-poster").attr("title")) == null ? void 0 : _f.trim()) || ((_g = card.find("img").attr("alt")) == null ? void 0 : _g.trim()) || ((_h = card.find("a[title]").attr("title")) == null ? void 0 : _h.trim()) || "Untitled";
        const image = ((_i = card.find("img").attr("data-src")) == null ? void 0 : _i.trim()) || ((_j = card.find("img").attr("src")) == null ? void 0 : _j.trim()) || "";
        seen.add(fullLink);
        catalog2.push({ title, link: fullLink, image });
      });
      return catalog2;
    } catch (err) {
      console3.error(
        "Movielinkdb fetchPosts error:",
        err instanceof Error ? err.message : String(err)
      );
      return [];
    }
  });
}
var console3, defaultHeaders;
var init_posts = __esm({
  "../K45movies-api/providers/movielinkdb/posts.ts"() {
    "use strict";
    init_getBaseUrl();
    console3 = require_safeConsole().console;
    defaultHeaders = {
      Referer: "https://www.google.com",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/115.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9",
      Pragma: "no-cache",
      "Cache-Control": "no-cache"
    };
  }
});

// ../K45movies-api/providers/movielinkdb/meta.ts
var meta_exports = {};
__export(meta_exports, {
  getMeta: () => getMeta
});
function base64ToBinary(b64) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = b64.replace(/=+$/, "").replace(/[^A-Za-z0-9+/]/g, "");
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const idx = chars.indexOf(clean[i]);
    if (idx < 0) continue;
    buffer = buffer << 6 | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode(buffer >> bits & 255);
    }
  }
  return out;
}
function decodeDownloadLink(encoded, seedHex, rounds) {
  try {
    let x = parseInt(seedHex, 16) >>> 0 || 0;
    const r = Math.max(0, rounds | 0);
    for (let i = 0; i < r; i++) {
      x = Math.imul(x, 1103515245) + 12345 >>> 0;
    }
    const raw = base64ToBinary(encoded);
    let out = "";
    for (let j = 0; j < raw.length; j++) {
      x = Math.imul(x, 1103515245) + 12345 >>> 0;
      const key = x >>> 16 & 255;
      out += String.fromCharCode(raw.charCodeAt(j) ^ key);
    }
    return out;
  } catch (e) {
    return "";
  }
}
function resolveUrl(href, baseUrl) {
  if (!href) return "";
  if (/^https?:\/\//i.test(href)) return href;
  if (href.startsWith("//")) return "https:" + href;
  try {
    return new URL(href, baseUrl).href;
  } catch (e) {
    return `${baseUrl}${href.startsWith("/") ? "" : "/"}${href}`;
  }
}
function parseDownloadAnchor(anchor, baseUrl) {
  const plainHref = (anchor.attr("href") || "").trim();
  const dataDl = (anchor.attr("data-dl") || "").trim();
  const dataDs = (anchor.attr("data-ds") || "0").trim();
  const dataDr = parseInt(anchor.attr("data-dr") || "0", 10) || 0;
  let directUrl = "";
  if (dataDl) {
    const decoded = decodeDownloadLink(dataDl, dataDs, dataDr);
    if (decoded) directUrl = resolveUrl(decoded, baseUrl);
  } else if (plainHref && plainHref !== "#") {
    directUrl = resolveUrl(plainHref, baseUrl);
  }
  if (!directUrl) return null;
  const buttonText = anchor.find(".btn-text").text().trim();
  const qualityMatch = buttonText.match(/(\d+p)/i);
  const sizeMatch = buttonText.match(/•\s*([\d.]+)\s*(GB|MB)/i);
  const quality = qualityMatch ? qualityMatch[1].toLowerCase() : "";
  const size = sizeMatch ? `${sizeMatch[1]} ${sizeMatch[2]}` : "";
  return { url: directUrl, quality, size };
}
var console4, headers, getMeta;
var init_meta = __esm({
  "../K45movies-api/providers/movielinkdb/meta.ts"() {
    "use strict";
    console4 = require_safeConsole().console;
    headers = {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
      "Cache-Control": "no-store",
      "Accept-Language": "en-US,en;q=0.9",
      DNT: "1",
      "sec-ch-ua": '"Not_A Brand";v="8", "Chromium";v="120", "Microsoft Edge";v="120"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
      "Sec-Fetch-User": "?1",
      Cookie: "xla=s4t; _ga=GA1.1.1081149560.1756378968; _ga_BLZGKYN5PF=GS2.1.s1756378968$o1$g1$t1756378984$j44$l0$h0",
      "Upgrade-Insecure-Requests": "1",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"
    };
    getMeta = function(_0) {
      return __async(this, arguments, function* ({
        link,
        providerContext
      }) {
        var _a, _b, _c;
        const { axios, cheerio } = providerContext;
        const url = link;
        let baseUrl = "";
        try {
          baseUrl = new URL(url).origin;
        } catch (e) {
          baseUrl = "";
        }
        const emptyResult = {
          title: "",
          synopsis: "",
          image: "",
          imdbId: "",
          type: "movie",
          linkList: []
        };
        try {
          const response = yield axios.get(url, {
            headers: __spreadProps(__spreadValues({}, headers), { Referer: baseUrl })
          });
          const $ = cheerio.load(response.data);
          const result = {
            title: "",
            synopsis: "",
            image: "",
            imdbId: "",
            type: "movie",
            linkList: []
          };
          if (/\/series\//i.test(url)) result.type = "series";
          else if (/\/drama\//i.test(url)) result.type = "drama";
          else if (/\/anime\//i.test(url)) result.type = "anime";
          else result.type = "movie";
          const rawTitle = $(".movie-info-view h1").first().text().trim() || $("h1").first().text().trim() || ((_a = $("meta[property='og:title']").attr("content")) == null ? void 0 : _a.trim()) || "";
          result.title = rawTitle.replace(/\s*\(\d{4}\)[\s\S]*$/, "").trim() || "Unknown Title";
          let image = ((_b = $(".image-container-view img").first().attr("src")) == null ? void 0 : _b.trim()) || ((_c = $("meta[property='og:image']").attr("content")) == null ? void 0 : _c.trim()) || "";
          if (image.includes("no-thumbnail") || image.includes("placeholder"))
            image = "";
          result.image = image;
          const storyline = $(".story-text").first().text().trim();
          if (storyline) result.synopsis = storyline;
          result.imdbId = "";
          const links = [];
          const movieTitle = result.title;
          const hasEpisodeGrid = $("#mlbdEpisodeDownloadGrid .ep-card").length > 0;
          const isSeries = result.type === "series" || result.type === "drama" || result.type === "anime";
          if (!isSeries || !hasEpisodeGrid) {
            $(".mlbd-download-button-wrap").each((_, element) => {
              const anchor = $(element).find("a").first();
              if (!anchor.length) return;
              const parsed = parseDownloadAnchor(anchor, baseUrl);
              if (!parsed) return;
              const qualityLabel = parsed.quality || "download";
              const linkTitle = `${qualityLabel}${parsed.size ? ` [${parsed.size}]` : ""}`;
              links.push({
                title: linkTitle,
                quality: parsed.quality,
                episodesLink: "",
                directLinks: [
                  {
                    title: linkTitle,
                    link: parsed.url,
                    type: result.type === "movie" ? "movie" : "series"
                  }
                ]
              });
            });
            result.linkList = links;
            return result;
          }
          const qualityGroups = {};
          const bundleGroups = {};
          $(".mlbd-download-button-wrap").each((_, element) => {
            const anchor = $(element).find("a").first();
            if (!anchor.length) return;
            const parsed = parseDownloadAnchor(anchor, baseUrl);
            if (!parsed) return;
            const q = parsed.quality || "download";
            if (!bundleGroups[q]) {
              bundleGroups[q] = { url: parsed.url, size: parsed.size };
            }
          });
          let sortIndex = 0;
          $("#mlbdEpisodeDownloadGrid .ep-card").each((_, element) => {
            const $card = $(element);
            let epTitle = $card.find(".mlbd-episode-title").first().text().trim();
            if (!epTitle) {
              const epAttr = String($card.attr("data-episode-number") || "").trim();
              epTitle = epAttr ? `Episode ${epAttr}` : "Episode";
            }
            const seasonNum = String($card.attr("data-season-number") || "").trim();
            const epNumRaw = String($card.attr("data-episode-number") || "").trim();
            const epNum = epNumRaw ? parseInt(epNumRaw, 10) || 999 : 999;
            $card.find("a.mlbd-episode-download-btn, a[data-dl]").each(
              (__, a) => {
                const parsed = parseDownloadAnchor($(a), baseUrl);
                if (!parsed) return;
                const quality = parsed.quality || "download";
                if (!qualityGroups[quality]) qualityGroups[quality] = [];
                const episodeLabel = seasonNum ? `S${seasonNum} \u2022 ${epTitle}${parsed.size ? ` \u2022 ${parsed.size}` : ""}` : `${epTitle}${parsed.size ? ` \u2022 ${parsed.size}` : ""}`;
                qualityGroups[quality].push({
                  episodeLabel,
                  url: parsed.url,
                  seasonNum,
                  epNum,
                  sortOrder: sortIndex++
                });
              }
            );
          });
          const qualitySortKey = (q) => {
            const m = q.match(/(\d+)/);
            return m ? parseInt(m[1], 10) : 9999;
          };
          const sortedQualities = Object.keys(qualityGroups).sort(
            (a, b) => qualitySortKey(a) - qualitySortKey(b)
          );
          for (const quality of sortedQualities) {
            const items = qualityGroups[quality];
            items.sort((a, b) => {
              if (a.seasonNum !== b.seasonNum)
                return Number(a.seasonNum || 0) - Number(b.seasonNum || 0);
              if (a.epNum !== b.epNum) return a.epNum - b.epNum;
              return a.sortOrder - b.sortOrder;
            });
            const directLinks = items.map((it) => ({
              title: it.episodeLabel,
              link: it.url,
              type: result.type === "movie" ? "movie" : "series"
            }));
            const bundle = bundleGroups[quality];
            if (bundle) {
              directLinks.unshift({
                title: `Complete Series${bundle.size ? ` \u2022 ${bundle.size}` : ""}`,
                link: bundle.url,
                type: result.type === "movie" ? "movie" : "series"
              });
            }
            links.push({
              title: quality,
              quality,
              episodesLink: "",
              directLinks
            });
          }
          if (sortedQualities.length === 0) {
            Object.keys(bundleGroups).sort((a, b) => qualitySortKey(a) - qualitySortKey(b)).forEach((q) => {
              const b = bundleGroups[q];
              links.push({
                title: q,
                quality: q,
                episodesLink: "",
                directLinks: [
                  {
                    title: `Complete Series${b.size ? ` \u2022 ${b.size}` : ""}`,
                    link: b.url,
                    type: result.type === "movie" ? "movie" : "series"
                  }
                ]
              });
            });
          }
          result.linkList = links;
          return result;
        } catch (err) {
          console4.log("getMeta error:", err);
          return emptyResult;
        }
      });
    };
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
      console6.warn("gofile: failed to fetch/execute wt.obf.js:", (err == null ? void 0 : err.message) || err);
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
var console6, GOFILE_API, GOFILE_LANGUAGE, GOFILE_USER_AGENT, cachedAccountToken, cachedGenerateWT, cachedWTTime;
var init_gofile = __esm({
  "../K45movies-api/providers/extractors/gofile.ts"() {
    "use strict";
    init_providerErrors();
    console6 = require_safeConsole().console;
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
      console7.log("hubcloudExtractor: resolveGofileLink error:", error);
      return null;
    }
  });
}
function hubcloudExtractor(link, signal, axios, cheerio, headers4, providerContext, isDownload, providerValue) {
  return __async(this, null, function* () {
    var _a, _b, _c, _d, _e, _f, _g;
    try {
      if (!headers4["Cookie"]) {
        headers4["Cookie"] = "ext_name=ojplmecpdpgccookcobabopnaifgidhf; xla=s4t; cf_clearance=woQrFGXtLfmEMBEiGUsVHrUBMT8s3cmguIzmMjmvpkg-1770053679-1.2.1.1-xBrQdciOJsweUF6F2T_OtH6jmyanN_TduQ0yslc_XqjU6RcHSxI7.YOKv6ry7oYo64868HYoULnVyww536H2eVI3R2e4wKzsky6abjPdfQPxqpUaXjxfJ02o6jl3_Vkwr4uiaU7Wy596Vdst3y78HXvVmKdIohhtPvp.vZ9_L7wvWdce0GRixjh_6JiqWmWMws46hwEt3hboaS1e1e4EoWCvj5b0M_jVwvSxBOAW5emFzvT3QrnRh4nyYmKDERnY";
      }
      console7.log("hubcloudExtractor", link);
      const baseUrl = link.split("/").slice(0, 3).join("/");
      const streamLinks = [];
      const openWebView = providerContext == null ? void 0 : providerContext.openWebView;
      let vLinkRes;
      try {
        vLinkRes = yield axios(`${link}`, { headers: headers4, signal });
      } catch (error) {
        if (((_a = error.response) == null ? void 0 : _a.status) === 403) {
          if (openWebView) {
            console7.log(
              `hubcloudExtractor: WAF detected (403) for ${link}, using solver...`
            );
            const cleanHeaders = __spreadProps(__spreadValues({}, headers4), { Referer: baseUrl });
            const wafResult = yield openWebView(baseUrl, {
              title: "Solve the captcha below and click done",
              description: "Required to bypass anti-bot protection.",
              headers: cleanHeaders,
              waitForCookie: "cf_clearance",
              force: true
            });
            if (wafResult.userAgent) headers4["User-Agent"] = wafResult.userAgent;
            headers4["Cookie"] = (headers4["Cookie"] ? headers4["Cookie"] + "; " : "") + wafResult.cookies;
            vLinkRes = yield axios(`${link}`, { headers: headers4, signal });
          } else {
            console7.log(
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
      console7.log("vcloudLink", vcloudLink);
      if (vcloudLink == null ? void 0 : vcloudLink.startsWith("/")) {
        vcloudLink = `${baseUrl}${vcloudLink}`;
        console7.log("New vcloudLink", vcloudLink);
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
          const vcloudRes = yield axios.get(vcloudLink, { headers: headers4, signal });
          vcloudText = vcloudRes.data;
        } catch (error) {
          if (((_b = error.response) == null ? void 0 : _b.status) === 403 && openWebView) {
            console7.log(
              `hubcloudExtractor: WAF detected (403) for ${vcloudLink}, using solver...`
            );
            const vcloudBaseUrl = vcloudLink.split("/").slice(0, 3).join("/");
            const cleanHeaders2 = __spreadProps(__spreadValues({}, headers4), { Referer: vcloudBaseUrl });
            const wafResult = yield openWebView(vcloudBaseUrl, {
              title: "Solve the captcha below and click done",
              description: "Required to bypass anti-bot protection.",
              headers: cleanHeaders2,
              waitForCookie: "cf_clearance",
              force: true
            });
            if (wafResult.userAgent) headers4["User-Agent"] = wafResult.userAgent;
            headers4["Cookie"] = (headers4["Cookie"] ? headers4["Cookie"] + "; " : "") + wafResult.cookies;
            const retryRes = yield axios.get(vcloudLink, { headers: headers4, signal });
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
            console7.log("Pixeldrain link found:", link2);
            if (!(link2 == null ? void 0 : link2.includes("api"))) {
              const redirectedPixelDrainUrl = getRedirectedPixelDrainUrl(
                vLinkText,
                vcloudText
              );
              if (redirectedPixelDrainUrl) {
                console7.log(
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
                    headers: headers4,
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
                    headers: headers4,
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
                      headers: headers4,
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
              console7.log("hubcloudExtractor error in hubcloud link: ", error);
            }
            break;
          case (link2 == null ? void 0 : link2.includes("gofile.io")):
            try {
              const gfStream = yield resolveGofileLink(link2, axios, providerContext);
              if (gfStream && !streamLinks.some((s) => s.link === gfStream.link)) {
                streamLinks.push(gfStream);
              }
            } catch (error) {
              console7.log("hubcloudExtractor error in gofile link: ", error);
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
      console7.log("streamLinks", streamLinks);
      return streamLinks;
    } catch (error) {
      throwProviderError("HubCloud", `extract ${link}`, error);
    }
  });
}
var console7, hubcloudDecode, extractUrlFromScript, getPixelDrainUrl, getRedirectedPixelDrainUrl;
var init_hubcloud = __esm({
  "../K45movies-api/providers/extractors/hubcloud.ts"() {
    "use strict";
    init_providerErrors();
    init_gofile();
    console7 = require_safeConsole().console;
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

// ../K45movies-api/providers/movielinkdb/stream.ts
var stream_exports = {};
__export(stream_exports, {
  getStream: () => getStream
});
function isHttpUrl(s) {
  return /^https?:\/\//i.test(s);
}
function resolveRelative(href, base) {
  if (!href) return "";
  if (isHttpUrl(href)) return href;
  if (href.startsWith("//")) return "https:" + href;
  try {
    return new URL(href, base).href;
  } catch (e) {
    try {
      const origin = new URL(base).origin;
      return `${origin}${href.startsWith("/") ? "" : "/"}${href}`;
    } catch (e2) {
      return href;
    }
  }
}
function ensureAbsolute(link) {
  if (isHttpUrl(link)) return link;
  return link;
}
function fetchPage(url, providerContext, signal) {
  return __async(this, null, function* () {
    var _a;
    const { axios, cheerio } = providerContext;
    console8.log(`[getStream] Fetching page: ${url}`);
    const res = yield axios.get(url, {
      headers: __spreadProps(__spreadValues({}, headers2), { Referer: url }),
      signal
    });
    console8.log(
      `[getStream] Received status ${res.status}, length ${((_a = res.data) == null ? void 0 : _a.length) || 0}`
    );
    return cheerio.load(res.data || "");
  });
}
function extractFsl(link, signal, providerContext) {
  return __async(this, null, function* () {
    var _a;
    const { cheerio } = providerContext;
    try {
      const $ = yield fetchPage(link, providerContext, signal);
      let href = (_a = $("a.fsl-download").attr("href")) == null ? void 0 : _a.trim();
      if (!href) {
        $("a[href*='fsldownload']").each((_, el) => {
          var _a2;
          const h = (_a2 = $(el).attr("href")) == null ? void 0 : _a2.trim();
          if (h) {
            href = h;
            return false;
          }
        });
      }
      if (!href) {
        $("a[data-host='fsl']").each((_, el) => {
          var _a2;
          const h = (_a2 = $(el).attr("href")) == null ? void 0 : _a2.trim();
          if (h && h !== "#") {
            href = h;
            return false;
          }
        });
      }
      if (!href) {
        console8.warn(`[getStream] FSL: no download link found on ${link}`);
        return null;
      }
      const full = resolveRelative(href, link);
      console8.log(`[getStream] FSL direct link: ${full}`);
      return { server: "fsl", link: full, type: "mp4" };
    } catch (e) {
      console8.warn(`[getStream] FSL extraction failed: ${e.message}`);
      return null;
    }
  });
}
function extractGp(link, signal, providerContext) {
  return __async(this, null, function* () {
    var _a, _b, _c, _d;
    const { cheerio } = providerContext;
    try {
      const $ = yield fetchPage(link, providerContext, signal);
      let href = ((_a = $("a.dlh-cta.green[href*='googleusercontent']").attr("href")) == null ? void 0 : _a.trim()) || ((_b = $("a.dlh-cta[href*='googleusercontent']").attr("href")) == null ? void 0 : _b.trim()) || ((_c = $("a.dlh-cta").attr("href")) == null ? void 0 : _c.trim());
      if (!href) href = (_d = $("a.gpx-btn").attr("href")) == null ? void 0 : _d.trim();
      if (!href) {
        $("a[href*='googleusercontent']").each((_, el) => {
          var _a2;
          const h = (_a2 = $(el).attr("href")) == null ? void 0 : _a2.trim();
          if (h) {
            href = h;
            return false;
          }
        });
      }
      if (!href) {
        $("a[data-host='gphotos']").each((_, el) => {
          var _a2;
          const h = (_a2 = $(el).attr("href")) == null ? void 0 : _a2.trim();
          if (h && h !== "#") {
            href = h;
            return false;
          }
        });
      }
      if (!href) {
        console8.warn(`[getStream] GP: no download link found on ${link}`);
        return null;
      }
      const full = resolveRelative(href, link);
      console8.log(`[getStream] GP direct link: ${full}`);
      return { server: "gp", link: full, type: "mp4" };
    } catch (e) {
      console8.warn(`[getStream] GP extraction failed: ${e.message}`);
      return null;
    }
  });
}
function extractGeneric(link, signal, providerContext, server) {
  return __async(this, null, function* () {
    const { cheerio } = providerContext;
    try {
      const $ = yield fetchPage(link, providerContext, signal);
      const href = $("a[href*='.mkv']").first().attr("href") || $("a[href*='.mp4']").first().attr("href") || $("a[href*='download']").first().attr("href") || $("a.btn-primary").first().attr("href") || $("a.dlh-cta").first().attr("href") || $("a.fsl-download").first().attr("href");
      if (!href) {
        console8.warn(`[getStream] ${server}: no download link found on ${link}`);
        return null;
      }
      const full = resolveRelative(href, link);
      console8.log(`[getStream] ${server} direct link: ${full}`);
      return { server, link: full, type: "mp4" };
    } catch (e) {
      console8.warn(
        `[getStream] ${server} extraction failed: ${e.message}`
      );
      return null;
    }
  });
}
function getStream(_0) {
  return __async(this, arguments, function* ({
    link,
    type,
    signal,
    providerContext
  }) {
    const { axios, cheerio } = providerContext;
    const streamLinks = [];
    if (!link) {
      console8.warn("[getStream] Empty link provided");
      return [];
    }
    const absoluteLink = ensureAbsolute(link);
    if (!isHttpUrl(absoluteLink)) {
      console8.warn(`[getStream] Link is not an absolute URL: ${link}`);
      return [];
    }
    console8.log(`[getStream] Starting extraction for: ${absoluteLink}`);
    try {
      const $ = yield fetchPage(absoluteLink, providerContext, signal);
      const isFslPage = $("a.fsl-download").length > 0 || $("a[href*='fsldownload.com']").length > 0;
      if (isFslPage) {
        console8.log("[getStream] Detected FSL page directly");
        const s = yield extractFsl(absoluteLink, signal, providerContext);
        if (s) streamLinks.push(s);
        if (streamLinks.length > 0) return streamLinks;
      }
      const isGpPage = $("a.dlh-cta[href*='googleusercontent']").length > 0 || $("a.gpx-btn").length > 0 || $("a[href*='video-downloads.googleusercontent.com']").length > 0;
      if (isGpPage) {
        console8.log("[getStream] Detected GP page directly");
        const s = yield extractGp(absoluteLink, signal, providerContext);
        if (s) streamLinks.push(s);
        if (streamLinks.length > 0) return streamLinks;
      }
      const candidates = [];
      const seen = /* @__PURE__ */ new Set();
      const selector = [
        ".gdl-action-wrap a",
        ".mlbd-download-button-wrap a",
        "a.dlh-arow",
        "a.dlh-cta",
        "a[data-host]"
      ].join(", ");
      $(selector).each((_, el) => {
        var _a;
        const anchor = $(el);
        const rawHref = (_a = anchor.attr("href")) == null ? void 0 : _a.trim();
        if (!rawHref || rawHref === "#") return;
        const host = (anchor.attr("data-host") || "").toLowerCase();
        const key = `${host}|${rawHref}`;
        if (seen.has(key)) return;
        seen.add(key);
        candidates.push({ href: rawHref, host });
      });
      console8.log(`[getStream] Found ${candidates.length} candidate link(s)`);
      for (const { href: rawHref, host } of candidates) {
        const fullHref = resolveRelative(rawHref, absoluteLink);
        console8.log(`[getStream] Candidate: host="${host}", href="${fullHref}"`);
        if (host === "fsl" || host === "fsl-promo" || fullHref.includes("fsldownload")) {
          console8.log(`[getStream] -> Routing to FSL extractor`);
          const s2 = yield extractFsl(fullHref, signal, providerContext);
          if (s2) streamLinks.push(s2);
          continue;
        }
        if (host === "gphotos" || host === "gphotos-promo" || host.startsWith("gphotos") || fullHref.includes("googleusercontent") || fullHref.includes("?gp=1")) {
          console8.log(`[getStream] -> Routing to GP extractor`);
          const s2 = yield extractGp(fullHref, signal, providerContext);
          if (s2) streamLinks.push(s2);
          continue;
        }
        if (host === "instantcloud" || fullHref.includes("instantcloud.org")) {
          console8.log(`[getStream] -> Routing to InstantCloud extractor`);
          const s2 = yield extractGeneric(
            fullHref,
            signal,
            providerContext,
            "instantcloud"
          );
          if (s2) streamLinks.push(s2);
          continue;
        }
        if (fullHref.includes("hubcloud")) {
          console8.log(`[getStream] -> Routing to HubCloud extractor`);
          const hubStreams = yield hubcloudExtractor(
            fullHref,
            signal,
            axios,
            cheerio,
            headers2
          );
          if (Array.isArray(hubStreams)) {
            streamLinks.push(...hubStreams);
          } else if (hubStreams) {
            streamLinks.push({
              server: "hubcloud",
              link: hubStreams,
              type: "mp4"
            });
          }
          continue;
        }
        console8.log(`[getStream] -> Unknown host, trying generic extractor`);
        const s = yield extractGeneric(
          fullHref,
          signal,
          providerContext,
          host || "unknown"
        );
        if (s) streamLinks.push(s);
      }
      if (streamLinks.length === 0) {
        console8.log(
          "[getStream] No links found via action wraps, trying CSRF flow"
        );
        const csrfInput = $("input[name^='_csrf']");
        const csrfName = csrfInput.attr("name");
        const csrfValue = csrfInput.val();
        if (csrfName && csrfValue) {
          console8.log("[getStream] CSRF token found, attempting unlock");
          const formData = new URLSearchParams();
          formData.append(csrfName, csrfValue);
          const unlockRes = yield axios.post(absoluteLink, formData, {
            headers: __spreadProps(__spreadValues({}, headers2), {
              "Content-Type": "application/x-www-form-urlencoded"
            }),
            signal
          });
          const unlockedHTML = unlockRes.data || "";
          const $$ = cheerio.load(unlockedHTML);
          let hubcloudLink = "";
          const match = unlockedHTML.match(
            /https?:\/\/hubcloud\.(fit|foo)\/video\/[a-zA-Z0-9_]+/i
          );
          if (match) hubcloudLink = match[0];
          if (!hubcloudLink) {
            $$("a[href*='hubcloud']").each((_, el) => {
              const h = $$(el).attr("href");
              if (h) {
                hubcloudLink = h;
                return false;
              }
            });
          }
          if (hubcloudLink) {
            console8.log(
              `[getStream] HubCloud link found after unlock: ${hubcloudLink}`
            );
            const hubStreams = yield hubcloudExtractor(
              hubcloudLink,
              signal,
              axios,
              cheerio,
              headers2
            );
            if (Array.isArray(hubStreams)) {
              streamLinks.push(...hubStreams);
            } else if (hubStreams) {
              streamLinks.push({
                server: "hubcloud",
                link: hubStreams,
                type: "mp4"
              });
            }
          }
        } else {
          console8.log("[getStream] No CSRF token found");
        }
      }
      console8.log(
        `[getStream] Extraction complete. Found ${streamLinks.length} stream(s).`
      );
      return streamLinks;
    } catch (err) {
      console8.error(`[getStream] Fatal error: ${err.message}`);
      return [];
    }
  });
}
var console8, headers2;
var init_stream = __esm({
  "../K45movies-api/providers/movielinkdb/stream.ts"() {
    "use strict";
    init_hubcloud();
    console8 = require_safeConsole().console;
    headers2 = {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
      "Cache-Control": "no-store",
      "Accept-Language": "en-US,en;q=0.9",
      DNT: "1",
      "sec-ch-ua": '"Not_A Brand";v="8", "Chromium";v="120", "Microsoft Edge";v="120"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
      "Sec-Fetch-User": "?1",
      Cookie: "xla=s4t; _ga=GA1.1.1081149560.1756378968; _ga_BLZGKYN5PF=GS2.1.s1756378968$o1$g1$t1756378984$j44$l0$h0",
      "Upgrade-Insecure-Requests": "1",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"
    };
  }
});

// ../K45movies-api/providers/movielinkdb/episodes.ts
var episodes_exports = {};
__export(episodes_exports, {
  getEpisodes: () => getEpisodes
});
function base64ToBinary2(b64) {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = b64.replace(/=+$/, "").replace(/[^A-Za-z0-9+/]/g, "");
  let out = "";
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < clean.length; i++) {
    const idx = chars.indexOf(clean[i]);
    if (idx < 0) continue;
    buffer = buffer << 6 | idx;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out += String.fromCharCode(buffer >> bits & 255);
    }
  }
  return out;
}
function decodeDownloadLink2(encoded, seedHex, rounds) {
  try {
    let x = parseInt(seedHex, 16) >>> 0 || 0;
    const r = Math.max(0, rounds | 0);
    for (let i = 0; i < r; i++) {
      x = Math.imul(x, 1103515245) + 12345 >>> 0;
    }
    const raw = base64ToBinary2(encoded);
    let out = "";
    for (let j = 0; j < raw.length; j++) {
      x = Math.imul(x, 1103515245) + 12345 >>> 0;
      const key = x >>> 16 & 255;
      out += String.fromCharCode(raw.charCodeAt(j) ^ key);
    }
    return out;
  } catch (e) {
    return "";
  }
}
function resolveUrl2(href, baseUrl) {
  if (!href) return "";
  if (/^https?:\/\//i.test(href)) return href;
  if (href.startsWith("//")) return "https:" + href;
  try {
    return new URL(href, baseUrl).href;
  } catch (e) {
    return `${baseUrl}${href.startsWith("/") ? "" : "/"}${href}`;
  }
}
var console9, headers3, getEpisodes;
var init_episodes = __esm({
  "../K45movies-api/providers/movielinkdb/episodes.ts"() {
    "use strict";
    console9 = require_safeConsole().console;
    headers3 = {
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8,application/signed-exchange;v=b3;q=0.7",
      "Cache-Control": "no-store",
      "Accept-Language": "en-US,en;q=0.9",
      DNT: "1",
      "sec-ch-ua": '"Not_A Brand";v="8", "Chromium";v="120", "Microsoft Edge";v="120"',
      "sec-ch-ua-mobile": "?0",
      "sec-ch-ua-platform": '"Windows"',
      "Sec-Fetch-Dest": "document",
      "Sec-Fetch-Mode": "navigate",
      "Sec-Fetch-Site": "none",
      "Sec-Fetch-User": "?1",
      Cookie: "xla=s4t; _ga=GA1.1.1081149560.1756378968; _ga_BLZGKYN5PF=GS2.1.s1756378968$o1$g1$t1756378984$j44$l0$h0",
      "Upgrade-Insecure-Requests": "1",
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0"
    };
    getEpisodes = function(_0) {
      return __async(this, arguments, function* ({
        url,
        providerContext
      }) {
        const { axios, cheerio } = providerContext;
        console9.log("[getEpisodes] Fetching:", url);
        let baseUrl = "";
        try {
          baseUrl = new URL(url).origin;
        } catch (e) {
          baseUrl = "";
        }
        try {
          const res = yield axios.get(url, {
            headers: __spreadProps(__spreadValues({}, headers3), { Referer: baseUrl })
          });
          const $ = cheerio.load(res.data || "");
          let pageType = "series";
          if (/\/anime\//i.test(url)) pageType = "anime";
          else if (/\/drama\//i.test(url)) pageType = "drama";
          else if (/\/series\//i.test(url)) pageType = "series";
          const collected = [];
          $("#mlbdEpisodeDownloadGrid .ep-card").each((_, element) => {
            const $card = $(element);
            let epTitle = $card.find(".mlbd-episode-title").first().text().trim();
            if (!epTitle) {
              const epAttr = String($card.attr("data-episode-number") || "").trim();
              epTitle = epAttr ? `Episode ${epAttr}` : "Episode";
            }
            const seasonNum = String($card.attr("data-season-number") || "").trim();
            const epNumRaw = String($card.attr("data-episode-number") || "").trim();
            const epNum = epNumRaw ? parseInt(epNumRaw, 10) || 999 : 999;
            $card.find("a.mlbd-episode-download-btn, a[data-dl]").each(
              (__, a) => {
                const $a = $(a);
                const dataDl = ($a.attr("data-dl") || "").trim();
                const dataDs = ($a.attr("data-ds") || "0").trim();
                const dataDr = parseInt($a.attr("data-dr") || "0", 10) || 0;
                if (!dataDl) return;
                const decoded = decodeDownloadLink2(dataDl, dataDs, dataDr);
                if (!decoded) return;
                const directUrl = resolveUrl2(decoded, baseUrl);
                const buttonText = $a.find(".btn-text").text().trim();
                const qualityMatch = buttonText.match(/(\d+p)/i);
                const sizeMatch = buttonText.match(/•\s*([\d.]+)\s*(GB|MB)/i);
                const quality = qualityMatch ? qualityMatch[1].toLowerCase() : "";
                const size = sizeMatch ? `${sizeMatch[1]} ${sizeMatch[2]}` : "";
                collected.push({
                  title: epTitle,
                  link: directUrl,
                  seasonNum,
                  epNum,
                  quality,
                  size,
                  sortOrder: collected.length
                });
              }
            );
          });
          const qualitySortKey = (q) => {
            const m = q.match(/(\d+)/);
            return m ? parseInt(m[1], 10) : 9999;
          };
          collected.sort((a, b) => {
            if (a.seasonNum !== b.seasonNum)
              return Number(a.seasonNum || 0) - Number(b.seasonNum || 0);
            if (a.epNum !== b.epNum) return a.epNum - b.epNum;
            const qa = qualitySortKey(a.quality);
            const qb = qualitySortKey(b.quality);
            if (qa !== qb) return qa - qb;
            return a.sortOrder - b.sortOrder;
          });
          const episodes = collected.map((ep) => {
            const prefix = ep.seasonNum ? `S${ep.seasonNum} \u2022 ${ep.title}` : ep.title;
            const title = `${prefix}${ep.quality ? ` \u2022 ${ep.quality}` : ""}${ep.size ? ` [${ep.size}]` : ""}`;
            return { title, link: ep.link };
          });
          const bundleEntries = [];
          $(".mlbd-download-button-wrap").each((_, element) => {
            const anchor = $(element).find("a").first();
            if (!anchor.length) return;
            const dataDl = (anchor.attr("data-dl") || "").trim();
            const dataDs = (anchor.attr("data-ds") || "0").trim();
            const dataDr = parseInt(anchor.attr("data-dr") || "0", 10) || 0;
            const plainHref = (anchor.attr("href") || "").trim();
            let directUrl = "";
            if (dataDl) {
              const decoded = decodeDownloadLink2(dataDl, dataDs, dataDr);
              if (decoded) directUrl = resolveUrl2(decoded, baseUrl);
            } else if (plainHref && plainHref !== "#") {
              directUrl = resolveUrl2(plainHref, baseUrl);
            }
            if (!directUrl) return;
            const buttonText = anchor.find(".btn-text").text().trim();
            const qualityMatch = buttonText.match(/(\d+p)/i);
            const sizeMatch = buttonText.match(/•\s*([\d.]+)\s*(GB|MB)/i);
            const quality = qualityMatch ? qualityMatch[1].toLowerCase() : "";
            const size = sizeMatch ? `${sizeMatch[1]} ${sizeMatch[2]}` : "";
            const title = `Complete Series${quality ? ` \u2022 ${quality}` : ""}${size ? ` [${size}]` : ""}`;
            bundleEntries.push({ title, link: directUrl });
          });
          const allEpisodes = [...bundleEntries, ...episodes];
          console9.log(
            `[getEpisodes] Found ${allEpisodes.length} entr${allEpisodes.length === 1 ? "y" : "ies"} (type=${pageType})`
          );
          return allEpisodes;
        } catch (err) {
          console9.error("[getEpisodes] Error:", (err == null ? void 0 : err.message) || err);
          return [];
        }
      });
    };
  }
});

// ../K45movies-api/providers/movielinkdb/movielinkdb.entry.js
Object.assign(exports, (init_catalog(), __toCommonJS(catalog_exports)));
Object.assign(exports, (init_posts(), __toCommonJS(posts_exports)));
Object.assign(exports, (init_meta(), __toCommonJS(meta_exports)));
Object.assign(exports, (init_stream(), __toCommonJS(stream_exports)));
Object.assign(exports, (init_episodes(), __toCommonJS(episodes_exports)));
