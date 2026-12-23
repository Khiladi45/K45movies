var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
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

// ../K45movies-api/providers/moviezwap/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres
});
var console, catalog, genres;
var init_catalog = __esm({
  "../K45movies-api/providers/moviezwap/catalog.ts"() {
    "use strict";
    console = require_safeConsole().console;
    catalog = [
      {
        title: "Telugu Movies",
        filter: "/category/Telugu-(2026)-Movies.html"
      },
      {
        title: "Tamil Movies",
        filter: "/category/Tamil-(2026)-Movies.html"
      },
      {
        title: "Hollywood Telugu Dubbed",
        filter: "/category/Telugu-Dubbed-Hollywood-Movies-Complete-Set.html"
      },
      {
        title: "Web Series",
        filter: "/category/Telugu-Web-Series.html"
      }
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

// ../K45movies-api/providers/moviezwap/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});
function posts(_0) {
  return __async(this, arguments, function* ({
    url,
    signal,
    cheerio,
    operation
  }) {
    try {
      const res = yield fetch(url, { signal });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText} | URL ${url}`);
      }
      const data = yield res.text();
      const $ = cheerio.load(data);
      const catalog2 = [];
      $('a[href^="/movie/"]').each((i, el) => {
        const title = $(el).text().trim();
        const link = $(el).attr("href");
        const image = "";
        if (title && link) {
          catalog2.push({
            title,
            link,
            image
          });
        }
      });
      return catalog2;
    } catch (err) {
      throwProviderError("MoviezWap", operation, err);
    }
  });
}
var console4, getPosts, getSearchPosts;
var init_posts = __esm({
  "../K45movies-api/providers/moviezwap/posts.ts"() {
    "use strict";
    init_getBaseUrl();
    init_providerErrors();
    console4 = require_safeConsole().console;
    getPosts = function(_0) {
      return __async(this, arguments, function* ({
        filter,
        page,
        signal,
        providerContext
      }) {
        const { cheerio } = providerContext;
        const baseUrl = yield getBaseUrl("moviezwap");
        const url = `${baseUrl}${filter}`;
        return posts({ url, signal, cheerio, operation: "posts" });
      });
    };
    getSearchPosts = function(_0) {
      return __async(this, arguments, function* ({
        searchQuery,
        page,
        signal,
        providerContext
      }) {
        const { cheerio } = providerContext;
        const baseUrl = yield getBaseUrl("moviezwap");
        const url = `${baseUrl}/search.php?q=${encodeURIComponent(searchQuery)}`;
        return posts({ url, signal, cheerio, operation: "search posts" });
      });
    };
  }
});

// ../K45movies-api/providers/moviezwap/meta.ts
var meta_exports = {};
__export(meta_exports, {
  getMeta: () => getMeta
});
var console5, getMeta;
var init_meta = __esm({
  "../K45movies-api/providers/moviezwap/meta.ts"() {
    "use strict";
    init_getBaseUrl();
    init_providerErrors();
    console5 = require_safeConsole().console;
    getMeta = function(_0) {
      return __async(this, arguments, function* ({
        link,
        providerContext
      }) {
        try {
          const { axios, cheerio } = providerContext;
          const baseUrl = yield getBaseUrl("moviezwap");
          const url = new URL(link, `${baseUrl}/`).href;
          const res = yield axios.get(url);
          const data = res.data;
          const $ = cheerio.load(data);
          let image = $('img[width="260"]').attr("src") || "";
          if (image && !image.startsWith("http")) {
            image = baseUrl + image;
          }
          const tags = $("font[color='steelblue']").map((i, el) => $(el).text().trim()).get().slice(0, 2);
          const title = $("title").text().replace(" - MoviezWap", "").trim() || "";
          let synopsis = "";
          let imdbId = "";
          let type = "movie";
          let infoRows = [];
          $("td:contains('Movie Information')").parent().nextAll("tr").each((i, el) => {
            const tds = $(el).find("td");
            if (tds.length === 2) {
              const key = tds.eq(0).text().trim();
              const value = tds.eq(1).text().trim();
              infoRows.push(`${key}: ${value}`);
              if (key.toLowerCase().includes("plot")) synopsis = value;
              if (key.toLowerCase().includes("imdb")) imdbId = value;
            }
          });
          if (!synopsis) {
            synopsis = $("p:contains('plot')").text().trim();
          }
          const links = [];
          $('a[href*="download.php?file="], a[href*="dwload.php?file="]').each(
            (i, el) => {
              var _a;
              const downloadPage = ((_a = $(el).attr("href")) == null ? void 0 : _a.replace("dwload.php", "download.php")) || "";
              const text = $(el).text().trim();
              if (downloadPage && /\d+p/i.test(text)) {
                links.push({
                  title: text,
                  directLinks: [{ title: "Movie", link: baseUrl + downloadPage }]
                });
              }
            }
          );
          $("img[src*='/images/play.png']").each((i, el) => {
            const downloadPage = $(el).siblings("a").attr("href");
            const text = $(el).siblings("a").text().trim();
            console5.log("Found link:\u{1F525}\u{1F525}", text, downloadPage);
            if (downloadPage && text) {
              links.push({
                title: text,
                episodesLink: baseUrl + downloadPage
              });
            }
          });
          return {
            title,
            synopsis,
            image,
            imdbId,
            tags,
            type,
            linkList: links,
            webUrl: url
            //info: infoRows.join("\n"),
          };
        } catch (err) {
          throwProviderError("MoviezWap", "metadata", err);
        }
      });
    };
  }
});

// ../K45movies-api/providers/moviezwap/stream.ts
var stream_exports = {};
__export(stream_exports, {
  getStream: () => getStream
});
function getStream(_0) {
  return __async(this, arguments, function* ({
    link,
    signal,
    providerContext
  }) {
    const { axios, cheerio, commonHeaders: headers } = providerContext;
    const res = yield axios.get(link, { headers, signal });
    const html = res.data;
    const $ = cheerio.load(html);
    const Streams = [];
    let downloadLink = null;
    $('a:contains("Fast Download Server")').each((i, el) => {
      const href = $(el).attr("href");
      if (href && href.toLocaleLowerCase().includes(".mp4")) {
        Streams.push({
          link: href,
          type: "mp4",
          server: "Fast Download",
          headers
        });
      }
    });
    return Streams;
  });
}
var console6;
var init_stream = __esm({
  "../K45movies-api/providers/moviezwap/stream.ts"() {
    "use strict";
    console6 = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/moviezwap/episodes.ts
var episodes_exports = {};
__export(episodes_exports, {
  getEpisodes: () => getEpisodes
});
var console7, getEpisodes;
var init_episodes = __esm({
  "../K45movies-api/providers/moviezwap/episodes.ts"() {
    "use strict";
    init_getBaseUrl();
    init_providerErrors();
    console7 = require_safeConsole().console;
    getEpisodes = function(_0) {
      return __async(this, arguments, function* ({
        url,
        providerContext
      }) {
        const { axios, cheerio } = providerContext;
        try {
          const res = yield axios.get(url);
          const baseUrl = yield getBaseUrl("moviezwap");
          const html = res.data;
          const $ = cheerio.load(html);
          const episodeLinks = [];
          $('a[href*="download.php?file="], a[href*="dwload.php?file="]').each(
            (i, el) => {
              var _a;
              const downloadPage = ((_a = $(el).attr("href")) == null ? void 0 : _a.replace("dwload.php", "download.php")) || "";
              let text = $(el).text().trim();
              if (text.includes("Download page")) {
                text = "Play";
              }
              if (downloadPage && text) {
                episodeLinks.push({
                  title: text,
                  link: baseUrl + downloadPage
                });
              }
            }
          );
          return episodeLinks;
        } catch (err) {
          throwProviderError("MoviezWap", "episodes", err);
        }
      });
    };
  }
});

// ../K45movies-api/providers/moviezwap/moviezwap.entry.js
Object.assign(exports, (init_catalog(), __toCommonJS(catalog_exports)));
Object.assign(exports, (init_posts(), __toCommonJS(posts_exports)));
Object.assign(exports, (init_meta(), __toCommonJS(meta_exports)));
Object.assign(exports, (init_stream(), __toCommonJS(stream_exports)));
Object.assign(exports, (init_episodes(), __toCommonJS(episodes_exports)));
