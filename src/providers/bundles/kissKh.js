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

// ../K45movies-api/providers/kissKh/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres
});
var console, catalog, genres;
var init_catalog = __esm({
  "../K45movies-api/providers/kissKh/catalog.ts"() {
    "use strict";
    console = require_safeConsole().console;
    catalog = [
      {
        title: "Latest",
        filter: "/api/DramaList/List?type=0&sub=0&country=0&status=0&order=2"
      },
      {
        title: "Hollywood",
        filter: "/api/DramaList/List?type=4&sub=0&country=0&status=0&order=2"
      },
      {
        title: "Anime",
        filter: "/api/DramaList/List?type=3&sub=0&country=0&status=0&order=2"
      },
      {
        title: "K Drama",
        filter: "/api/DramaList/List?type=0&sub=0&country=0&status=0&order=2"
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

// ../K45movies-api/providers/kissKh/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});
var console3, getPosts, getSearchPosts;
var init_posts = __esm({
  "../K45movies-api/providers/kissKh/posts.ts"() {
    "use strict";
    init_getBaseUrl();
    console3 = require_safeConsole().console;
    getPosts = function(_0) {
      return __async(this, arguments, function* ({
        filter,
        signal,
        providerContext
      }) {
        var _a;
        const { axios } = providerContext;
        const baseUrl = yield getBaseUrl("kissKh");
        const url = `${baseUrl + filter}&type=0`;
        try {
          const res = yield axios.get(url, { signal });
          const data = (_a = res.data) == null ? void 0 : _a.data;
          const catalog2 = [];
          data == null ? void 0 : data.map((element) => {
            var _a2;
            const title = element.title;
            const link = baseUrl + `/api/DramaList/Drama/${element == null ? void 0 : element.id}?isq=false`;
            const image = element.thumbnail;
            const tag = ((_a2 = element == null ? void 0 : element.label) == null ? void 0 : _a2.trim()) || ((element == null ? void 0 : element.episodesCount) ? `${element.episodesCount} Ep` : void 0);
            if (title && link && image) {
              catalog2.push(__spreadValues({
                title,
                link,
                image,
                aspectRatio: 16 / 9
              }, tag ? { tag } : {}));
            }
          });
          return catalog2;
        } catch (err) {
          console3.error("kiss error ", err);
          return [];
        }
      });
    };
    getSearchPosts = function(_0) {
      return __async(this, arguments, function* ({
        searchQuery,
        signal,
        providerContext
      }) {
        const { axios } = providerContext;
        const baseUrl = yield getBaseUrl("kissKh");
        const url = `${baseUrl}/api/DramaList/Search?q=${searchQuery}&type=0`;
        try {
          const res = yield axios.get(url, { signal });
          const data = res.data;
          const catalog2 = [];
          data == null ? void 0 : data.map((element) => {
            var _a;
            const title = element.title;
            const link = baseUrl + `/api/DramaList/Drama/${element == null ? void 0 : element.id}?isq=false`;
            const image = element.thumbnail;
            const tag = ((_a = element == null ? void 0 : element.label) == null ? void 0 : _a.trim()) || ((element == null ? void 0 : element.episodesCount) ? `${element.episodesCount} Ep` : void 0);
            if (title && link && image) {
              catalog2.push(__spreadValues({
                title,
                link,
                image,
                aspectRatio: 16 / 9
              }, tag ? { tag } : {}));
            }
          });
          return catalog2;
        } catch (err) {
          console3.error("kiss error ", err);
          return [];
        }
      });
    };
  }
});

// ../K45movies-api/providers/kissKh/meta.ts
var meta_exports = {};
__export(meta_exports, {
  getMeta: () => getMeta
});
var console4, getMeta;
var init_meta = __esm({
  "../K45movies-api/providers/kissKh/meta.ts"() {
    "use strict";
    console4 = require_safeConsole().console;
    getMeta = function(_0) {
      return __async(this, arguments, function* ({
        link,
        providerContext
      }) {
        var _a;
        try {
          const { axios } = providerContext;
          const res = yield axios.get(link);
          const data = res.data;
          const isMovie = !data.episodesCount || data.episodesCount <= 1;
          const mediaType = isMovie ? "movie" : "series";
          const meta = {
            title: data.title,
            synopsis: data.description,
            image: data.thumbnail,
            tags: [(_a = data == null ? void 0 : data.releaseDate) == null ? void 0 : _a.split("-")[0], data == null ? void 0 : data.status, data == null ? void 0 : data.type],
            imdbId: "",
            type: mediaType
          };
          const linkList = [];
          const subLinks = [];
          const episodes = Array.isArray(data == null ? void 0 : data.episodes) ? data.episodes.slice().reverse() : [];
          episodes.forEach((episode) => {
            var _a2;
            const title = isMovie ? "Full Movie" : "Episode " + (episode == null ? void 0 : episode.number);
            const link2 = (_a2 = episode == null ? void 0 : episode.id) == null ? void 0 : _a2.toString();
            if (link2 && title) {
              subLinks.push({
                title,
                link: link2,
                type: mediaType
              });
            }
          });
          linkList.push({
            title: isMovie ? "Movie" : meta.title,
            directLinks: subLinks
          });
          return __spreadProps(__spreadValues({}, meta), {
            linkList
          });
        } catch (err) {
          console4.error("kisskh getMeta error:", err);
          return {
            title: "",
            synopsis: "",
            image: "",
            imdbId: "",
            type: "movie",
            linkList: []
          };
        }
      });
    };
  }
});

// ../K45movies-api/providers/kissKh/keyGenerator.ts
function getKisskhConfig(axios, baseUrl = "https://kisskh.is") {
  return __async(this, null, function* () {
    const now = Date.now();
    if (now - configFetchedAt < CONFIG_CACHE_TTL) {
      return cachedConfig;
    }
    try {
      const htmlRes = yield axios.get(baseUrl, { timeout: 4e3 });
      const html = typeof htmlRes.data === "string" ? htmlRes.data : "";
      const runtimeMatch = html.match(/src=["'](runtime\.[a-f0-9]+\.js)["']/i);
      if (!runtimeMatch) return DEFAULT_CONFIG;
      const runtimeRes = yield axios.get(`${baseUrl}/${runtimeMatch[1]}`, {
        timeout: 4e3
      });
      const runtimeJs = typeof runtimeRes.data === "string" ? runtimeRes.data : "";
      const chunk502Match = runtimeJs.match(/502\s*:\s*["']([a-f0-9]+)["']/);
      if (!chunk502Match) return DEFAULT_CONFIG;
      const chunkUrl = `${baseUrl}/502.${chunk502Match[1]}.js`;
      const chunkRes = yield axios.get(chunkUrl, { timeout: 4e3 });
      const chunkJs = typeof chunkRes.data === "string" ? chunkRes.data : "";
      const viMatch = chunkJs.match(/viGuid\s*=\s*["']([^"']+)["']/);
      const subMatch = chunkJs.match(/subGuid\s*=\s*["']([^"']+)["']/);
      const appVerMatch = chunkJs.match(/appVer\s*=\s*["']([^"']+)["']/);
      const platMatch = chunkJs.match(/platformVer\s*=\s*([0-9]+)/);
      cachedConfig = {
        viGuid: viMatch ? viMatch[1] : DEFAULT_CONFIG.viGuid,
        subGuid: subMatch ? subMatch[1] : DEFAULT_CONFIG.subGuid,
        appVer: appVerMatch ? appVerMatch[1] : DEFAULT_CONFIG.appVer,
        platformVer: platMatch ? parseInt(platMatch[1], 10) : DEFAULT_CONFIG.platformVer,
        appName: DEFAULT_CONFIG.appName
      };
      configFetchedAt = now;
      return cachedConfig;
    } catch (e) {
      return DEFAULT_CONFIG;
    }
  });
}
function toWords(str) {
  const len = str.length;
  const words = [];
  for (let i = 0; i < len; i++) {
    words[i >>> 2] |= (255 & str.charCodeAt(i)) << 24 - i % 4 * 8;
  }
  return [words, len];
}
function wordsToHex(words, sigBytes) {
  const res = [];
  for (let i = 0; i < sigBytes; i++) {
    const byte = words[i >>> 2] >>> 24 - i % 4 * 8 & 255;
    res.push(byte.toString(16).padStart(2, "0"));
  }
  return res.join("");
}
function substr48(s) {
  return (s || "").substring(0, 48);
}
function stringHash(s) {
  let hash = 0;
  for (let i = 0; i < s.length; i++) {
    hash = (hash << 5) - hash + s.charCodeAt(i);
  }
  return hash;
}
function pkcs7Pad(s) {
  const pad = 16 - s.length % 16;
  for (let i = 0; i < pad; ++i) {
    s += String.fromCharCode(pad);
  }
  return s;
}
function encryptBlock(words, offset) {
  const [rk, t0, t1, t2, t3, sbox] = tables;
  let iv;
  if (offset === 0) {
    iv = [22039283, 1457920463, 776125350, -1941999367];
  } else {
    iv = words.slice(offset - 4, offset);
  }
  for (let i = 0; i < 4; i++) {
    words[offset + i] ^= iv[i];
  }
  let s0 = words[offset] ^ rk[0];
  let s1 = words[offset + 1] ^ rk[1];
  let s2 = words[offset + 2] ^ rk[2];
  let s3 = words[offset + 3] ^ rk[3];
  let keyIdx = 4;
  for (let round = 1; round < 10; round++) {
    const a0 = t0[s0 >>> 24] ^ t1[s1 >>> 16 & 255] ^ t2[s2 >>> 8 & 255] ^ t3[s3 & 255] ^ rk[keyIdx++];
    const a1 = t0[s1 >>> 24] ^ t1[s2 >>> 16 & 255] ^ t2[s3 >>> 8 & 255] ^ t3[s0 & 255] ^ rk[keyIdx++];
    const a2 = t0[s2 >>> 24] ^ t1[s3 >>> 16 & 255] ^ t2[s0 >>> 8 & 255] ^ t3[s1 & 255] ^ rk[keyIdx++];
    const a3 = t0[s3 >>> 24] ^ t1[s0 >>> 16 & 255] ^ t2[s1 >>> 8 & 255] ^ t3[s2 & 255] ^ rk[keyIdx++];
    s0 = a0;
    s1 = a1;
    s2 = a2;
    s3 = a3;
  }
  const o0 = (sbox[s0 >>> 24] << 24 | sbox[s1 >>> 16 & 255] << 16 | sbox[s2 >>> 8 & 255] << 8 | sbox[s3 & 255]) ^ rk[keyIdx++];
  const o1 = (sbox[s1 >>> 24] << 24 | sbox[s2 >>> 16 & 255] << 16 | sbox[s3 >>> 8 & 255] << 8 | sbox[s0 & 255]) ^ rk[keyIdx++];
  const o2 = (sbox[s2 >>> 24] << 24 | sbox[s3 >>> 16 & 255] << 16 | sbox[s0 >>> 8 & 255] << 8 | sbox[s1 & 255]) ^ rk[keyIdx++];
  const o3 = (sbox[s3 >>> 24] << 24 | sbox[s0 >>> 16 & 255] << 16 | sbox[s1 >>> 8 & 255] << 8 | sbox[s2 & 255]) ^ rk[keyIdx++];
  words[offset] = o0;
  words[offset + 1] = o1;
  words[offset + 2] = o2;
  words[offset + 3] = o3;
}
function generateKisskhKey(episodeId, guid, appVer = DEFAULT_CONFIG.appVer, platformVer = DEFAULT_CONFIG.platformVer, appName = DEFAULT_CONFIG.appName) {
  const parts = [
    "",
    episodeId,
    null,
    "mg3c3b04ba",
    appVer,
    guid,
    platformVer,
    substr48(appName),
    substr48(appName.toLowerCase()),
    substr48(appName),
    appName,
    appName,
    appName,
    "00",
    ""
  ];
  const initialJoin = parts.join("|");
  const hash = stringHash(initialJoin);
  parts.splice(1, 0, hash);
  const paddedStr = pkcs7Pad(parts.join("|"));
  const [words, sigBytes] = toWords(paddedStr);
  for (let offset = 0; offset < words.length; offset += 4) {
    encryptBlock(words, offset);
  }
  return wordsToHex(words, sigBytes).toUpperCase();
}
var console5, DEFAULT_CONFIG, cachedConfig, configFetchedAt, CONFIG_CACHE_TTL, roundKeys, tables;
var init_keyGenerator = __esm({
  "../K45movies-api/providers/kissKh/keyGenerator.ts"() {
    "use strict";
    console5 = require_safeConsole().console;
    DEFAULT_CONFIG = {
      viGuid: "62f176f3bb1b5b8e70e39932ad34a0c7",
      subGuid: "VgV52sWhwvBSf8BsM3BRY9weWiiCbtGp",
      appVer: "2.8.10",
      platformVer: 4830201,
      appName: "kisskh"
    };
    cachedConfig = __spreadValues({}, DEFAULT_CONFIG);
    configFetchedAt = 0;
    CONFIG_CACHE_TTL = 3600 * 1e3;
    roundKeys = [
      1332468387,
      -1641050960,
      2136896045,
      -1629555948,
      1399201960,
      -850809832,
      -1307058635,
      751381793,
      -1933648423,
      1106735553,
      -203378700,
      -550927659,
      766369351,
      1817882502,
      -1615200142,
      1083409063,
      -104955314,
      -1780208184,
      173944250,
      1254993693,
      1422337688,
      -1054667952,
      -880990486,
      -2119136777,
      -1822404972,
      1380140484,
      -1723964626,
      412019417,
      -890799303,
      -1734066435,
      26893779,
      420787978,
      -1337058067,
      686432784,
      695238595,
      811911369,
      -391724567,
      -1068702727,
      -381903814,
      -648522509,
      -1266234148,
      1959407397,
      -1644776673,
      1152313324
    ];
    tables = [roundKeys];
    (function initTables() {
      const sbox = [];
      const t0 = [];
      const t1 = [];
      const t2 = [];
      const t3 = [];
      const d = [];
      for (let i = 0; i < 256; i++) {
        d[i] = i < 128 ? i << 1 : i << 1 ^ 283;
      }
      let x = 0;
      let xi = 0;
      for (let i = 0; i < 256; i++) {
        let sx = xi ^ xi << 1 ^ xi << 2 ^ xi << 3 ^ xi << 4;
        sx = sx >>> 8 ^ 255 & sx ^ 99;
        sbox[x] = sx;
        const d_x = d[x];
        const d_d_x = d[d[d_x]];
        const m = 257 * d[sx] ^ 16843008 * sx;
        t0[x] = m << 24 | m >>> 8;
        t1[x] = m << 16 | m >>> 16;
        t2[x] = m << 8 | m >>> 24;
        t3[x] = m;
        if (x) {
          x = d_x ^ d[d[d[d_d_x ^ d_x]]];
          xi ^= d[d[xi]];
        } else {
          x = xi = 1;
        }
      }
      tables.push(t0, t1, t2, t3, sbox);
    })();
  }
});

// ../K45movies-api/providers/kissKh/stream.ts
var stream_exports = {};
__export(stream_exports, {
  getStream: () => getStream
});
var console6, getStream;
var init_stream = __esm({
  "../K45movies-api/providers/kissKh/stream.ts"() {
    "use strict";
    init_getBaseUrl();
    init_keyGenerator();
    console6 = require_safeConsole().console;
    getStream = function(_0) {
      return __async(this, arguments, function* ({
        link,
        type,
        signal,
        providerContext,
        isDownload
      }) {
        var _a;
        try {
          const { axios, commonHeaders } = providerContext;
          const streamLinks = [];
          const subtitles = [];
          let baseUrl = "https://kisskh.is";
          try {
            const resolved = yield getBaseUrl("kissKh");
            if (resolved) {
              baseUrl = resolved.replace(/\/+$/, "");
            }
          } catch (e) {
          }
          let episodeId = link.trim();
          if (episodeId.includes("ep=")) {
            const match = episodeId.match(/[?&]ep=([0-9]+)/);
            if (match) episodeId = match[1];
          } else if (episodeId.includes("/Episode/")) {
            const match = episodeId.match(/\/Episode\/([0-9]+)/);
            if (match) episodeId = match[1];
          }
          const config = yield getKisskhConfig(axios, baseUrl);
          const streamKey = generateKisskhKey(
            episodeId,
            config.viGuid,
            config.appVer,
            config.platformVer,
            config.appName
          );
          const subKey = generateKisskhKey(
            episodeId,
            config.subGuid,
            config.appVer,
            config.platformVer,
            config.appName
          );
          const headers = __spreadProps(__spreadValues({}, commonHeaders || {}), {
            Accept: "application/json, text/plain, */*",
            Referer: `${baseUrl}/`,
            Origin: baseUrl,
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
          });
          try {
            const subUrl = `${baseUrl}/api/Sub/${episodeId}?kkey=${subKey}`;
            const subRes = yield axios.get(subUrl, {
              headers,
              signal,
              timeout: 8e3
            });
            const subData = Array.isArray(subRes.data) ? subRes.data : [];
            for (const sub of subData) {
              if (sub == null ? void 0 : sub.src) {
                subtitles.push({
                  title: sub.label || "Subtitle",
                  language: sub.land || sub.label || "en",
                  type: sub.src.includes(".vtt") ? "text/vtt" : "application/x-subrip",
                  uri: sub.src
                });
              }
            }
          } catch (e) {
          }
          const streamUrl = `${baseUrl}/api/DramaList/Episode/${episodeId}.png?err=false&ts=null&time=null&kkey=${streamKey}`;
          const res = yield axios.get(streamUrl, {
            headers,
            responseType: "json",
            signal,
            timeout: 1e4
          });
          let resData = res.data;
          if (typeof resData === "string") {
            try {
              resData = JSON.parse(resData);
            } catch (e) {
            }
          }
          if (resData == null ? void 0 : resData.Video) {
            const videoUrl = resData.Video;
            const isM3u8 = videoUrl.includes(".m3u8") || resData.Type === 1;
            const qualityMatch = videoUrl.match(/\b(360|480|720|1080|2160)p?\b/i);
            const quality = qualityMatch ? qualityMatch[1] : videoUrl.includes(".mp4") ? "1080" : "auto";
            let variantsFound = false;
            if (isM3u8) {
              try {
                const playlistRes = yield axios.get(videoUrl, {
                  headers: {
                    Referer: `${baseUrl}/`,
                    Origin: baseUrl
                  },
                  signal,
                  timeout: 5e3
                });
                const playlistText = typeof playlistRes.data === "string" ? playlistRes.data : "";
                if (playlistText.includes("#EXT-X-STREAM-INF:")) {
                  const lines = playlistText.split("\n");
                  for (let i = 0; i < lines.length; i++) {
                    if (lines[i].startsWith("#EXT-X-STREAM-INF:")) {
                      const resMatch = lines[i].match(/RESOLUTION=\d+x(\d+)/i);
                      const varQuality = resMatch ? resMatch[1] : "auto";
                      const nextLine = (_a = lines[i + 1]) == null ? void 0 : _a.trim();
                      if (nextLine && !nextLine.startsWith("#")) {
                        let varUrl = nextLine;
                        if (!varUrl.startsWith("http")) {
                          try {
                            varUrl = new URL(nextLine, videoUrl).href;
                          } catch (e) {
                            const base = videoUrl.substring(
                              0,
                              videoUrl.lastIndexOf("/") + 1
                            );
                            varUrl = base + nextLine;
                          }
                        }
                        streamLinks.push({
                          server: `KissKH (${varQuality}p)`,
                          link: varUrl,
                          type: "m3u8",
                          quality: varQuality,
                          subtitles,
                          headers: {
                            Referer: `${baseUrl}/`,
                            Origin: baseUrl
                          }
                        });
                        variantsFound = true;
                      }
                    }
                  }
                }
              } catch (e) {
              }
            }
            if (!variantsFound) {
              streamLinks.push({
                server: "KissKH",
                link: videoUrl,
                type: isM3u8 ? "m3u8" : "mp4",
                quality,
                subtitles,
                headers: {
                  Referer: `${baseUrl}/`,
                  Origin: baseUrl
                }
              });
            }
          }
          if (resData == null ? void 0 : resData.Video_tmp) {
            const videoUrl = resData.Video_tmp;
            streamLinks.push({
              server: "KissKH (Backup)",
              link: videoUrl,
              type: videoUrl.includes(".m3u8") ? "m3u8" : "mp4",
              quality: "auto",
              subtitles,
              headers: {
                Referer: `${baseUrl}/`,
                Origin: baseUrl
              }
            });
          }
          if (isDownload) {
            streamLinks.sort((a, b) => {
              if (a.type === "mp4" && b.type !== "mp4") return -1;
              if (a.type !== "mp4" && b.type === "mp4") return 1;
              return 0;
            });
          }
          return streamLinks;
        } catch (err) {
          console6.error("kisskh getStream error:", err);
          return [];
        }
      });
    };
  }
});

// ../K45movies-api/providers/kissKh/kissKh.entry.js
Object.assign(exports, (init_catalog(), __toCommonJS(catalog_exports)));
Object.assign(exports, (init_posts(), __toCommonJS(posts_exports)));
Object.assign(exports, (init_meta(), __toCommonJS(meta_exports)));
Object.assign(exports, (init_stream(), __toCommonJS(stream_exports)));
