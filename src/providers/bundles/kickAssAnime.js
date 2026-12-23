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

// ../K45movies-api/providers/kickAssAnime/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres
});
var console, catalog, genres;
var init_catalog = __esm({
  "../K45movies-api/providers/kickAssAnime/catalog.ts"() {
    "use strict";
    console = require_safeConsole().console;
    catalog = [
      { title: "Trending", filter: "/api/show/trending" },
      { title: "Popular", filter: "/api/show/popular" },
      { title: "Recent (Sub)", filter: "/api/show/recent?type=sub" },
      { title: "Recent (Dub)", filter: "/api/show/recent?type=dub" },
      { title: "Recent (Chinese)", filter: "/api/show/recent?type=chinese" },
      { title: "All Anime", filter: "/api/anime" }
    ];
    genres = [
      { title: "Action", filter: "Action" },
      { title: "Adventure", filter: "Adventure" },
      { title: "Comedy", filter: "Comedy" },
      { title: "Drama", filter: "Drama" },
      { title: "Ecchi", filter: "Ecchi" },
      { title: "Fantasy", filter: "Fantasy" },
      { title: "Horror", filter: "Horror" },
      { title: "Mahou Shoujo", filter: "Mahou Shoujo" },
      { title: "Mecha", filter: "Mecha" },
      { title: "Music", filter: "Music" },
      { title: "Mystery", filter: "Mystery" },
      { title: "Psychological", filter: "Psychological" },
      { title: "Romance", filter: "Romance" },
      { title: "Sci-Fi", filter: "Sci-Fi" },
      { title: "Slice of Life", filter: "Slice of Life" },
      { title: "Sports", filter: "Sports" },
      { title: "Supernatural", filter: "Supernatural" },
      { title: "Suspense", filter: "Suspense" },
      { title: "Thriller", filter: "Thriller" }
    ];
  }
});

// ../K45movies-api/providers/kickAssAnime/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});
function formatPoster(poster) {
  if (!poster) return "";
  if (poster.hq) return `${BASE_URL}/image/poster/${poster.hq}.webp`;
  if (poster.sm) return `${BASE_URL}/image/poster/${poster.sm}.webp`;
  if (poster.url) return poster.url.startsWith("http") ? poster.url : `${BASE_URL}/${poster.url}`;
  return "";
}
var console2, BASE_URL, headers, getPosts, getSearchPosts;
var init_posts = __esm({
  "../K45movies-api/providers/kickAssAnime/posts.ts"() {
    "use strict";
    console2 = require_safeConsole().console;
    BASE_URL = "https://kaa.lt";
    headers = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
      Accept: "application/json, text/plain, */*"
    };
    getPosts = function(_0) {
      return __async(this, arguments, function* ({
        filter,
        page = 1,
        providerContext
      }) {
        var _a;
        const { axios } = providerContext;
        let url = `${BASE_URL}${filter}`;
        if (filter.includes("/api/show/trending")) {
          url = `${BASE_URL}/api/show/trending?page=${page}`;
        } else if (filter.includes("/api/show/popular")) {
          url = `${BASE_URL}/api/show/popular?page=${page}`;
        } else if (filter.includes("/api/show/recent")) {
          const typeMatch = filter.match(/type=([a-z]+)/);
          const type = typeMatch ? typeMatch[1] : "all";
          url = `${BASE_URL}/api/show/recent?type=${type}&page=${page}`;
        } else if (filter.startsWith("/api/anime")) {
          url = `${BASE_URL}/api/anime?page=${page}`;
        } else {
          const encoded = btoa(JSON.stringify({ genres: [filter] }));
          url = `${BASE_URL}/api/anime?page=${page}&filters=${encoded}`;
        }
        const res = yield axios.get(url, { headers });
        const list = ((_a = res.data) == null ? void 0 : _a.result) || [];
        return list.map((item) => ({
          title: item.title_en || item.title || "",
          link: `${BASE_URL}/${item.slug}`,
          image: formatPoster(item.poster)
        }));
      });
    };
    getSearchPosts = function(_0) {
      return __async(this, arguments, function* ({
        searchQuery,
        page = 1,
        providerContext
      }) {
        var _a;
        const { axios } = providerContext;
        const res = yield axios.post(
          `${BASE_URL}/api/fsearch`,
          {
            page,
            query: searchQuery
          },
          {
            headers: __spreadProps(__spreadValues({}, headers), {
              "Content-Type": "application/json",
              Referer: `${BASE_URL}/search?q=${encodeURIComponent(searchQuery)}`
            })
          }
        );
        const list = ((_a = res.data) == null ? void 0 : _a.result) || [];
        return list.map((item) => ({
          title: item.title_en || item.title || "",
          link: `${BASE_URL}/${item.slug}`,
          image: formatPoster(item.poster)
        }));
      });
    };
  }
});

// ../K45movies-api/providers/kickAssAnime/meta.ts
var meta_exports = {};
__export(meta_exports, {
  getMeta: () => getMeta
});
function formatPoster2(poster) {
  if (!poster) return "";
  if (poster.hq) return `${BASE_URL2}/image/poster/${poster.hq}.webp`;
  if (poster.sm) return `${BASE_URL2}/image/poster/${poster.sm}.webp`;
  if (poster.url) return poster.url.startsWith("http") ? poster.url : `${BASE_URL2}/${poster.url}`;
  return "";
}
function formatThumbnail(thumbnail) {
  if (!thumbnail) return void 0;
  if (thumbnail.hq) return `${BASE_URL2}/image/thumbnail/${thumbnail.hq}.webp`;
  if (thumbnail.sm) return `${BASE_URL2}/image/thumbnail/${thumbnail.sm}.webp`;
  if (thumbnail.url) return thumbnail.url.startsWith("http") ? thumbnail.url : `${BASE_URL2}/${thumbnail.url}`;
  return void 0;
}
function getLangLabel(lang) {
  if (lang === "ja-JP") return "Sub";
  if (lang === "en-US") return "Dub";
  if (lang === "es-419" || lang === "es-ES") return "Spanish";
  if (lang === "ko-KR") return "Korean";
  if (lang === "zh-CN") return "Chinese";
  return lang;
}
var console3, BASE_URL2, headers2, getMeta;
var init_meta = __esm({
  "../K45movies-api/providers/kickAssAnime/meta.ts"() {
    "use strict";
    console3 = require_safeConsole().console;
    BASE_URL2 = "https://kaa.lt";
    headers2 = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
      Accept: "application/json, text/plain, */*"
    };
    getMeta = function(_0) {
      return __async(this, arguments, function* ({
        link,
        providerContext
      }) {
        var _a, _b, _c, _d;
        const { axios } = providerContext;
        const slug = link.replace(/^https?:\/\/[^/]+\//, "").replace(/^\//, "").split("/")[0];
        const detailRes = yield axios.get(`${BASE_URL2}/api/show/${slug}`, { headers: headers2 });
        const data = detailRes.data || {};
        const title = data.title_en || data.title || slug;
        const synopsis = data.synopsis || "";
        const image = formatPoster2(data.poster);
        const type = data.type === "movie" ? "movie" : "series";
        let languages = ["ja-JP"];
        try {
          const langRes = yield axios.get(`${BASE_URL2}/api/show/${slug}/language`, { headers: headers2 });
          if (Array.isArray((_a = langRes.data) == null ? void 0 : _a.result) && langRes.data.result.length > 0) {
            languages = langRes.data.result;
          }
        } catch (e) {
        }
        const linkList = [];
        for (const lang of languages) {
          try {
            const epRes = yield axios.get(`${BASE_URL2}/api/show/${slug}/episodes?page=1&lang=${lang}`, {
              headers: headers2
            });
            let episodes = ((_b = epRes.data) == null ? void 0 : _b.result) || [];
            const pages = ((_c = epRes.data) == null ? void 0 : _c.pages) || [];
            if (pages.length > 1) {
              const remainingPages = yield Promise.all(
                pages.slice(1).map(
                  (_, idx) => axios.get(`${BASE_URL2}/api/show/${slug}/episodes?page=${idx + 2}&lang=${lang}`, { headers: headers2 }).then((r) => {
                    var _a2;
                    return ((_a2 = r.data) == null ? void 0 : _a2.result) || [];
                  }).catch(() => [])
                )
              );
              episodes = episodes.concat(remainingPages.flat());
            }
            if (episodes.length > 0) {
              if (lang !== "ja-JP") {
                try {
                  const firstEp = episodes[0];
                  const checkRes = yield axios.get(
                    `${BASE_URL2}/api/show/${slug}/episode/ep-${firstEp.episode_string}-${firstEp.slug}`,
                    { headers: headers2 }
                  );
                  if (!((_d = checkRes.data) == null ? void 0 : _d.servers) || checkRes.data.servers.length === 0) {
                    continue;
                  }
                } catch (e) {
                }
              }
              const directLinks = episodes.map((ep) => {
                const epTitle = `Episode ${ep.episode_string}${ep.title ? ` - ${ep.title}` : ""}`;
                return {
                  title: epTitle,
                  link: JSON.stringify({
                    slug,
                    epSlug: ep.slug,
                    epNum: ep.episode_string,
                    lang
                  }),
                  type,
                  image: formatThumbnail(ep.thumbnail)
                };
              });
              const langLabel = getLangLabel(lang);
              linkList.push({
                title: languages.length > 1 ? `Episodes (${langLabel})` : "Episodes",
                directLinks
              });
            }
          } catch (e) {
          }
        }
        return {
          title,
          synopsis,
          image,
          imdbId: "",
          type,
          linkList,
          webUrl: `${BASE_URL2}/${slug}`
        };
      });
    };
  }
});

// ../K45movies-api/providers/kickAssAnime/stream.ts
var stream_exports = {};
__export(stream_exports, {
  getStream: () => getStream
});
function fixUrl(rawUrl, baseUrl) {
  let trimmed = rawUrl.trim();
  if (trimmed.startsWith("https://") || trimmed.startsWith("http://")) {
    trimmed = trimmed.replace(/^(https?:)\/\/+/, "$1//");
  } else if (trimmed.startsWith("//")) {
    trimmed = "https:" + trimmed;
  } else if (trimmed.startsWith("/")) {
    try {
      const u = new URL(baseUrl);
      trimmed = `${u.origin}${trimmed}`;
    } catch (e) {
      trimmed = `${BASE_URL3}${trimmed}`;
    }
  }
  return trimmed;
}
var console4, BASE_URL3, defaultHeaders, getStream;
var init_stream = __esm({
  "../K45movies-api/providers/kickAssAnime/stream.ts"() {
    "use strict";
    console4 = require_safeConsole().console;
    BASE_URL3 = "https://kaa.lt";
    defaultHeaders = {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36",
      Accept: "application/json, text/plain, */*"
    };
    getStream = function(_0) {
      return __async(this, arguments, function* ({
        link,
        providerContext
      }) {
        var _a, _b, _c, _d;
        const { axios } = providerContext;
        let epApiUrl = link;
        let epParsed = null;
        if (link.startsWith("{")) {
          try {
            const parsed = JSON.parse(link);
            epParsed = parsed;
            const slug = parsed.slug;
            const epNum = parsed.epNum;
            const epSlug = parsed.epSlug;
            const num = epNum || "1";
            epApiUrl = epSlug ? `${BASE_URL3}/api/show/${slug}/episode/ep-${num}-${epSlug}` : `${BASE_URL3}/api/show/${slug}/episode/ep-${num}`;
          } catch (e) {
          }
        }
        let servers = [];
        try {
          const srvRes = yield axios.get(epApiUrl, { headers: defaultHeaders });
          servers = ((_a = srvRes.data) == null ? void 0 : _a.servers) || [];
          if (servers.length === 0 && (epParsed == null ? void 0 : epParsed.slug) && epParsed.lang && epParsed.lang !== "ja-JP") {
            try {
              const num = epParsed.epNum || "1";
              const jaRes = yield axios.get(
                `${BASE_URL3}/api/show/${epParsed.slug}/episodes?page=1&lang=ja-JP`,
                { headers: defaultHeaders }
              );
              const jaEps = ((_b = jaRes.data) == null ? void 0 : _b.result) || [];
              const matching = jaEps.find(
                (e) => String(e.episode_string) === String(num) || String(e.episode_number) === String(num)
              );
              if (matching == null ? void 0 : matching.slug) {
                const fallbackRes = yield axios.get(
                  `${BASE_URL3}/api/show/${epParsed.slug}/episode/ep-${num}-${matching.slug}`,
                  { headers: defaultHeaders }
                );
                servers = ((_c = fallbackRes.data) == null ? void 0 : _c.servers) || [];
              }
            } catch (e) {
            }
          }
        } catch (e) {
          return [];
        }
        if (servers.length === 0) {
          return [];
        }
        const streams = [];
        for (const srv of servers) {
          if (!srv.src) continue;
          try {
            let src = srv.src;
            if (src.includes("/cat-player/vast")) {
              src = src.replace("/cat-player/vast", "/cat-player/player");
            }
            const playerUrl = fixUrl(src, BASE_URL3);
            const playerRes = yield axios.get(playerUrl, {
              headers: __spreadProps(__spreadValues({}, defaultHeaders), {
                Referer: `${BASE_URL3}/`
              })
            });
            const html = typeof playerRes.data === "string" ? playerRes.data : JSON.stringify(playerRes.data);
            const cleanHtml = html.replace(/&quot;/g, '"');
            const manifestMatch = cleanHtml.match(/manifest":\[\d+,"(?:https?:)?(\/\/[^"]+)"]/);
            const directManifestMatch = manifestMatch || cleanHtml.match(/manifest":\[\d+,"([^"]+)"]/);
            if (directManifestMatch) {
              const rawManifest = directManifestMatch[1].split("\\").join("");
              const manifestUrl = fixUrl(rawManifest, playerUrl);
              let origin = "";
              try {
                origin = new URL(playerUrl).origin;
              } catch (e) {
                origin = BASE_URL3;
              }
              const hlsHeaders = {
                "User-Agent": defaultHeaders["User-Agent"],
                Origin: origin,
                Referer: playerUrl
              };
              const subtitles = [];
              const trackRegex = /"language":\[\d+,"([^"]+)"][^}]+?"name":\[\d+,"([^"]+)"][^}]+?"src":\[\d+,"([^"]+)"]/g;
              let tMatch;
              while ((tMatch = trackRegex.exec(cleanHtml)) !== null) {
                const lang = tMatch[1];
                const subName = tMatch[2];
                const subSrc = tMatch[3].split("\\").join("");
                const subUrl = fixUrl(subSrc, playerUrl);
                const proxyUrl = `https://fetch.1proxy.workers.dev/fetch?url=${encodeURIComponent(
                  subUrl
                )}&headers=${encodeURIComponent(JSON.stringify(hlsHeaders))}`;
                const isSrt = subUrl.toLowerCase().includes(".srt");
                subtitles.push({
                  title: `${subName} (${lang})`,
                  language: lang,
                  type: isSrt ? "application/x-subrip" : "text/vtt",
                  uri: proxyUrl
                });
              }
              if (manifestUrl.includes(".m3u8")) {
                streams.push({
                  server: `${srv.name} (Auto)`,
                  link: manifestUrl,
                  type: "m3u8",
                  quality: "auto",
                  subtitles: subtitles.length > 0 ? subtitles : void 0,
                  headers: hlsHeaders
                });
                try {
                  const m3u8Res = yield axios.get(manifestUrl, { headers: hlsHeaders });
                  const lines = m3u8Res.data.split("\n");
                  const baseUrl = manifestUrl.substring(0, manifestUrl.lastIndexOf("/") + 1);
                  for (let i = 0; i < lines.length; i++) {
                    const line = lines[i].trim();
                    if (line.startsWith("#EXT-X-STREAM-INF")) {
                      const resMatch = line.match(/RESOLUTION=\d+x(\d+)/);
                      const quality = resMatch ? `${resMatch[1]}p` : "unknown";
                      const nextLine = (_d = lines[i + 1]) == null ? void 0 : _d.trim();
                      if (nextLine && !nextLine.startsWith("#")) {
                        const streamUrl = nextLine.startsWith("http") ? nextLine : baseUrl + nextLine;
                        streams.push({
                          server: `${srv.name} (${quality})`,
                          link: streamUrl,
                          type: "m3u8",
                          quality,
                          subtitles: subtitles.length > 0 ? subtitles : void 0,
                          headers: hlsHeaders
                        });
                      }
                    }
                  }
                } catch (e) {
                }
              } else if (manifestUrl.includes(".mpd") || playerUrl.includes("type=dash")) {
                streams.push({
                  server: `${srv.name} (DASH)`,
                  link: manifestUrl,
                  type: "dash",
                  quality: "auto",
                  subtitles: subtitles.length > 0 ? subtitles : void 0,
                  headers: hlsHeaders
                });
              }
              continue;
            }
            const sourcesMatch = cleanHtml.match(/sources:\s*(\[[^\]]+\])/);
            if (sourcesMatch) {
              try {
                const sources = JSON.parse(sourcesMatch[1]);
                for (const s of sources) {
                  if (s.file) {
                    const streamUrl = fixUrl(s.file, playerUrl);
                    streams.push({
                      server: `${srv.name} (${s.label || "default"})`,
                      link: streamUrl,
                      type: streamUrl.includes(".m3u8") ? "m3u8" : "mp4",
                      quality: s.label || "unknown"
                    });
                  }
                }
              } catch (e) {
              }
            }
          } catch (e) {
          }
        }
        return streams;
      });
    };
  }
});

// ../K45movies-api/providers/kickAssAnime/kickAssAnime.entry.js
Object.assign(exports, (init_catalog(), __toCommonJS(catalog_exports)));
Object.assign(exports, (init_posts(), __toCommonJS(posts_exports)));
Object.assign(exports, (init_meta(), __toCommonJS(meta_exports)));
Object.assign(exports, (init_stream(), __toCommonJS(stream_exports)));
