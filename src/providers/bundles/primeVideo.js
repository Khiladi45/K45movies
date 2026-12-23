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

// ../K45movies-api/providers/netMirrorCommon.ts
var console, MOBILE_UA, UNLOCK_UA, APP_PACKAGE, SEC_CH_UA, DEFAULT_NET_MIRROR_BASE_URL, TIMEOUT, TOKEN_TTL, TOKEN_REFRESH_AFTER, TRAY_TTL, getNetMirrorBaseUrl, getNetMirrorMobileHeaders, getNetMirrorHlsHeaders, adClickUrl, prefixToOtt, resolveUrl, usableSessionToken, unlockLocks, readSetCookies, extractToken, SESSION_KEY, POLL_MS, unlockNetMirrorMobileSession, unlockSharedSession, getNetMirrorCookie, ensureNetMirrorSession, invalidateNetMirrorSession, getPosterUrl, getEpisodePosterUrl, engineCookies, pathFor, netMirrorSearch, homeTrayCache, titleCache, SAVED_TITLES_KEY, SAVED_TITLES_MAX, savedTitles, savedTitlesLoad, savedTitleKey, loadSavedTitles, persistSavedTitles, homeScopeKey, studioSpotlights, parseHtmlTrays, SAVED_HOME_PREFIX, SAVED_HOME_MAX_AGE, homeRefreshes, refreshHomeTrays, getCachedHomeTrays, fetchHomeTrays, netMirrorGetPosts, netMirrorGetMeta, netMirrorGetEpisodes, subtitlesFromTracks, looksAbusive, fetchPlaylist, netMirrorGetStream;
var init_netMirrorCommon = __esm({
  "../K45movies-api/providers/netMirrorCommon.ts"() {
    "use strict";
    console = require_safeConsole().console;
    MOBILE_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 5 Build/TQ3A.230901.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/149.0.7827.91 Safari/537.36 /OS.Gatu v3.0";
    UNLOCK_UA = "Mozilla/5.0 (Linux; Android 12; RMX2117 Build/SP1A.210812.016; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/147.0.7727.55 Mobile Safari/537.36 /OS.Gatu v3.0";
    APP_PACKAGE = "app.netmirror.netmirrornew";
    SEC_CH_UA = '"Android WebView";v="149", "Chromium";v="149", "Not)A;Brand";v="24"';
    DEFAULT_NET_MIRROR_BASE_URL = "https://net89.cc";
    TIMEOUT = 8e3;
    TOKEN_TTL = 12 * 60 * 60 * 1e3;
    TOKEN_REFRESH_AFTER = 10 * 60 * 60 * 1e3;
    TRAY_TTL = 15 * 60 * 1e3;
    getNetMirrorBaseUrl = (providerContext) => __async(null, null, function* () {
      var _a;
      try {
        const override = yield (_a = providerContext == null ? void 0 : providerContext.kvStore) == null ? void 0 : _a.get("baseUrlOverride");
        const baseUrl = override == null ? void 0 : override.trim().replace(/\/+$/, "");
        if (baseUrl && /^https?:\/\//i.test(baseUrl) && !/^https?:\/\/net52\.cc$/i.test(baseUrl)) {
          return baseUrl;
        }
      } catch (e) {
      }
      return DEFAULT_NET_MIRROR_BASE_URL;
    });
    getNetMirrorMobileHeaders = (baseUrl, cookieStr) => {
      const headers = {
        "User-Agent": MOBILE_UA,
        Referer: `${baseUrl}/mobile/home?app=1`,
        Accept: "*/*",
        "Accept-Language": "en-IN,en-US;q=0.9,en;q=0.8",
        "X-Requested-With": APP_PACKAGE,
        "sec-ch-ua": SEC_CH_UA,
        "sec-ch-ua-mobile": "?0",
        "sec-ch-ua-platform": '"Android"',
        "Sec-Fetch-Dest": "empty",
        "Sec-Fetch-Mode": "cors",
        "Sec-Fetch-Site": "same-origin"
      };
      if (cookieStr) headers["Cookie"] = cookieStr;
      return headers;
    };
    getNetMirrorHlsHeaders = (baseUrl) => ({
      "User-Agent": MOBILE_UA,
      Referer: `${baseUrl}/`,
      Cookie: "hd=on"
    });
    adClickUrl = (html, hostDomain, addhash) => {
      var _a;
      const jsVar = (name) => {
        var _a2;
        return (_a2 = html.match(new RegExp(`var\\s+${name}\\s*=\\s*["']([^"']+)["']`))) == null ? void 0 : _a2[1];
      };
      const sub = jsVar("Vsite2") || "userver";
      const query = jsVar("Qury") || "ffr455";
      let site = `https://${sub}.${hostDomain}/`;
      const msite = (_a = html.match(/var\s+Msite\s*=\s*([^;]+);/)) == null ? void 0 : _a[1];
      if (msite) {
        const literal = msite.replace(/\s*\+?\s*Vsite2\s*\+?\s*/, sub).replace(/["']/g, "").trim();
        if (/^https?:\/\//.test(literal)) site = literal.replace(/\/*$/, "/");
      }
      return `${site}?${query}=${encodeURIComponent(addhash)}&a=y&t=${Math.random()}`;
    };
    prefixToOtt = (prefix) => prefix === "pv" ? "pv" : prefix === "hs" ? "hs" : "nf";
    resolveUrl = (value, base) => {
      var _a;
      if (!value) return "";
      if (/^https?:\/\//i.test(value)) return value;
      if (value.startsWith("//")) return `https:${value}`;
      try {
        if (value.startsWith("/")) {
          const origin = ((_a = base.match(/^https?:\/\/[^/]+/)) == null ? void 0 : _a[0]) || base;
          return origin + value;
        }
        const dir = base.replace(/[?#].*$/, "").replace(/\/[^/]*$/, "/");
        return dir + value.replace(/^\.\//, "");
      } catch (e) {
        return value;
      }
    };
    usableSessionToken = (value) => {
      if (typeof value !== "string" || !value.trim()) return void 0;
      let token = value.trim();
      try {
        token = decodeURIComponent(token);
      } catch (e) {
      }
      if (token.includes("::99")) return void 0;
      const timestamp = token.split("::")[2];
      if (timestamp && /^\d{10}$/.test(timestamp) && Date.now() / 1e3 - Number(timestamp) >= 43200) return void 0;
      return token;
    };
    unlockLocks = /* @__PURE__ */ new Map();
    readSetCookies = (res) => {
      var _a, _b;
      const raw = ((_a = res == null ? void 0 : res.headers) == null ? void 0 : _a["set-cookie"]) || ((_b = res == null ? void 0 : res.headers) == null ? void 0 : _b["x-set-cookie"]) || [];
      return (Array.isArray(raw) ? raw : [raw]).filter(Boolean).map((c) => String(c));
    };
    extractToken = (setCookies) => {
      for (const cookie of setCookies) {
        const match = cookie.match(/t_hash_t=([^;]+)/);
        const token = match ? usableSessionToken(match[1]) : void 0;
        if (token) return token;
      }
      return void 0;
    };
    SESSION_KEY = "t_hash_t_shared";
    POLL_MS = 1200;
    unlockNetMirrorMobileSession = (providerContext, baseUrl, ottCookie = "nf") => __async(null, null, function* () {
      var _a, _b;
      const { axios, kvStore } = providerContext;
      const scopeCookie = `hd=on; ott=${ottCookie}`;
      try {
        const homeRes = yield axios.get(`${baseUrl}/mobile/home?app=1`, {
          withCredentials: false,
          headers: {
            "User-Agent": UNLOCK_UA,
            "X-Requested-With": APP_PACKAGE,
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            Cookie: scopeCookie
          },
          timeout: TIMEOUT
        });
        const cookiesArr = readSetCookies(homeRes);
        const initialCookie = cookiesArr.map((c) => c.split(";")[0]).filter(Boolean).join("; ");
        const alreadyValid = extractToken(cookiesArr);
        if (alreadyValid) {
          try {
            yield kvStore == null ? void 0 : kvStore.set(SESSION_KEY, { token: alreadyValid, ts: Date.now(), baseUrl });
          } catch (e) {
          }
          return alreadyValid;
        }
        const html = typeof homeRes.data === "string" ? homeRes.data : "";
        const addhash = (_a = html.match(/data-addhash=["']([^"']+)["']/)) == null ? void 0 : _a[1];
        if (!addhash) return void 0;
        const hostDomain = baseUrl.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
        yield axios.get(adClickUrl(html, hostDomain, addhash), {
          headers: {
            "User-Agent": UNLOCK_UA,
            "X-Requested-With": APP_PACKAGE,
            Referer: `${baseUrl}/mobile/home?app=1`,
            Cookie: [initialCookie, scopeCookie].filter(Boolean).join("; "),
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
          },
          maxRedirects: 0,
          withCredentials: false,
          validateStatus: () => true,
          timeout: 8e3
        }).catch(() => {
        });
        const pollCookie = [
          "ext_name=ojplmecpdpgccookcobabopnaifgidhf",
          `addhash=${encodeURIComponent(addhash)}`,
          scopeCookie,
          initialCookie
        ].filter(Boolean).join("; ");
        const start = Date.now();
        while (Date.now() - start < 48e3) {
          yield new Promise((r) => setTimeout(r, POLL_MS));
          try {
            const vRes = yield axios.post(
              `${baseUrl}/mobile/verify2.php`,
              `verify=${encodeURIComponent(addhash)}`,
              {
                headers: {
                  "User-Agent": UNLOCK_UA,
                  "X-Requested-With": "XMLHttpRequest",
                  "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
                  Referer: `${baseUrl}/mobile/home`,
                  Origin: baseUrl,
                  Cookie: pollCookie
                },
                validateStatus: () => true,
                withCredentials: false,
                timeout: 8e3
              }
            );
            const token = extractToken(readSetCookies(vRes));
            if (token) {
              if (kvStore) {
                yield kvStore.set(SESSION_KEY, { token, ts: Date.now(), baseUrl });
              }
              return token;
            }
            if (((_b = vRes.data) == null ? void 0 : _b.statusup) === "All Done") {
              const reloadRes = yield axios.get(`${baseUrl}/mobile/home?app=1`, {
                headers: {
                  "User-Agent": UNLOCK_UA,
                  "X-Requested-With": APP_PACKAGE,
                  Cookie: pollCookie
                },
                timeout: TIMEOUT,
                withCredentials: false
              }).catch(() => null);
              const reloadToken = reloadRes ? extractToken(readSetCookies(reloadRes)) : void 0;
              if (reloadToken && kvStore) {
                yield kvStore.set(SESSION_KEY, { token: reloadToken, ts: Date.now(), baseUrl });
              }
              return reloadToken;
            }
          } catch (e) {
          }
        }
      } catch (err) {
        console.log("Mobile ad verification notice:", (err == null ? void 0 : err.message) || err);
      }
      return void 0;
    });
    unlockSharedSession = (providerContext, baseUrl) => {
      const key = baseUrl;
      let promise = unlockLocks.get(key);
      if (!promise) {
        promise = unlockNetMirrorMobileSession(providerContext, baseUrl, "nf").finally(() => {
          unlockLocks.delete(key);
        });
        unlockLocks.set(key, promise);
      }
      return promise;
    };
    getNetMirrorCookie = (providerContext, ott, unlockIfMissing = true, options) => __async(null, null, function* () {
      const { kvStore } = providerContext;
      const baseUrl = yield getNetMirrorBaseUrl(providerContext);
      const ottCookie = (options == null ? void 0 : options.ottCookie) || prefixToOtt(ott);
      let token;
      try {
        const manual = usableSessionToken(yield kvStore == null ? void 0 : kvStore.get("t_hash_t"));
        const cached = yield kvStore == null ? void 0 : kvStore.get(SESSION_KEY);
        if (manual) {
          token = manual;
        } else if ((cached == null ? void 0 : cached.baseUrl) === baseUrl && Date.now() - cached.ts < TOKEN_TTL) {
          token = usableSessionToken(cached.token);
          if (token && unlockIfMissing && Date.now() - cached.ts > TOKEN_REFRESH_AFTER) {
            unlockSharedSession(providerContext, baseUrl).catch(() => {
            });
          }
        }
      } catch (e) {
      }
      if (!token && unlockIfMissing) {
        token = yield unlockSharedSession(providerContext, baseUrl);
      }
      const parts = [
        token ? `t_hash_t=${token}` : "",
        "hd=on",
        `ott=${ottCookie}`,
        (options == null ? void 0 : options.studioCookie) ? `studio=${options.studioCookie}` : ""
      ].filter(Boolean);
      return parts.join("; ");
    });
    ensureNetMirrorSession = (providerContext) => __async(null, null, function* () {
      const { kvStore } = providerContext;
      const baseUrl = yield getNetMirrorBaseUrl(providerContext);
      try {
        if (usableSessionToken(yield kvStore == null ? void 0 : kvStore.get("t_hash_t"))) return true;
        const cached = yield kvStore == null ? void 0 : kvStore.get(SESSION_KEY);
        if ((cached == null ? void 0 : cached.baseUrl) === baseUrl && usableSessionToken(cached.token) && Date.now() - cached.ts < TOKEN_REFRESH_AFTER) {
          return true;
        }
      } catch (e) {
      }
      return Boolean(yield unlockSharedSession(providerContext, baseUrl));
    });
    invalidateNetMirrorSession = (providerContext, ottCookie) => __async(null, null, function* () {
      try {
        yield providerContext.kvStore.delete(SESSION_KEY);
      } catch (e) {
      }
    });
    getPosterUrl = (id, prefix) => {
      if (prefix === "pv") {
        return id.length > 10 ? `https://imgcdn.kim/pv/v/350/${id}.jpg` : `https://imgcdn.kim/pv/v/${id}.jpg`;
      }
      if (prefix === "hs") return `https://imgcdn.kim/hs/v/166/${id}.jpg`;
      return `https://imgcdn.kim/poster/v/${id}.jpg`;
    };
    getEpisodePosterUrl = (id, prefix) => {
      if (prefix === "pv") return `https://imgcdn.kim/pvepimg/${id}.jpg`;
      if (prefix === "hs") return `https://imgcdn.kim/hsepimg/${id}.jpg`;
      return `https://imgcdn.kim/epimg/150/${id}.jpg`;
    };
    engineCookies = (args, unlockIfMissing = true) => getNetMirrorCookie(args.providerContext, args.prefix, unlockIfMissing, args.studio);
    pathFor = (prefix) => prefix ? `${prefix}/` : "";
    netMirrorSearch = (_0) => __async(null, [_0], function* ({
      searchQuery,
      page,
      prefix,
      signal,
      providerContext,
      studio
    }) {
      var _a;
      try {
        if (page > 1) return [];
        const { axios } = providerContext;
        const baseUrl = yield getNetMirrorBaseUrl(providerContext);
        const query = searchQuery == null ? void 0 : searchQuery.trim();
        if (!query) return [];
        const cookies = yield engineCookies({ providerContext, prefix, studio });
        const t = Math.round(Date.now() / 1e3);
        const url = `${baseUrl}/mobile/${pathFor(prefix)}search.php?s=${encodeURIComponent(query)}&t=${t}`;
        const res = yield axios.get(url, {
          signal,
          headers: getNetMirrorMobileHeaders(baseUrl, cookies),
          timeout: TIMEOUT
        });
        const results = ((_a = res.data) == null ? void 0 : _a.searchResult) || [];
        return results.filter((item) => item == null ? void 0 : item.id).map((item) => {
          const id = String(item.id);
          const title = (item == null ? void 0 : item.t) || `ID: ${id}`;
          return {
            title,
            link: `${id}|${prefix}|${encodeURIComponent(title)}`,
            image: getPosterUrl(id, prefix),
            tag: (item == null ? void 0 : item.y) || ((item == null ? void 0 : item.r) && item.r !== "Series" ? item.r : void 0),
            aspectRatio: prefix === "pv" ? 16 / 9 : void 0
          };
        });
      } catch (err) {
        console.error(`netMirrorSearch error [${prefix}]:`, err);
        return [];
      }
    });
    homeTrayCache = /* @__PURE__ */ new Map();
    titleCache = /* @__PURE__ */ new Map();
    SAVED_TITLES_KEY = "nm_titles_v1";
    SAVED_TITLES_MAX = 4e3;
    savedTitles = null;
    savedTitlesLoad = null;
    savedTitleKey = (prefix, id) => `${prefix || "nf"}:${id}`;
    loadSavedTitles = (providerContext) => {
      if (savedTitles) return Promise.resolve(savedTitles);
      if (!savedTitlesLoad) {
        savedTitlesLoad = (() => __async(null, null, function* () {
          var _a;
          let entries = [];
          try {
            const raw = yield (_a = providerContext.kvStore) == null ? void 0 : _a.get(SAVED_TITLES_KEY);
            if (raw && typeof raw === "object") entries = Object.entries(raw);
          } catch (e) {
          }
          savedTitles = new Map(entries);
          return savedTitles;
        }))();
      }
      return savedTitlesLoad;
    };
    persistSavedTitles = (providerContext) => __async(null, null, function* () {
      var _a;
      if (!savedTitles) return;
      while (savedTitles.size > SAVED_TITLES_MAX) {
        const oldest = savedTitles.keys().next().value;
        if (oldest === void 0) break;
        savedTitles.delete(oldest);
      }
      try {
        yield (_a = providerContext.kvStore) == null ? void 0 : _a.set(SAVED_TITLES_KEY, Object.fromEntries(savedTitles));
      } catch (e) {
      }
    });
    homeScopeKey = (baseUrl, prefix, studio) => `${baseUrl}:${(studio == null ? void 0 : studio.ottCookie) || prefixToOtt(prefix)}:${(studio == null ? void 0 : studio.studioCookie) || ""}`;
    studioSpotlights = {
      disney: "pv",
      pixar: "pixar",
      starwars: "starwars",
      marvel: "marvel"
    };
    parseHtmlTrays = (html, cheerio) => {
      var _a, _b, _c, _d, _e, _f;
      const trays = [];
      if (!html || typeof html !== "string") return trays;
      if (cheerio && typeof cheerio.load === "function") {
        try {
          const $ = cheerio.load(html);
          $(".tray-container").each((_i, el) => {
            const title = $(el).find("h2").first().text().trim();
            const items = [];
            $(el).find("article").each((_j, art) => {
              const a = $(art).find("a[data-post]").first();
              const id = a.attr("data-post") || $(art).attr("data-post");
              const img = $(art).find("img").attr("data-src") || $(art).find("img").attr("src");
              const alt = $(art).find("img").attr("alt") || "";
              if (id) items.push({ id, image: img || "", alt });
            });
            if (title && items.length > 0) trays.push({ title, items });
          });
          $("#top10, .top10").each((_i, el) => {
            const title = $(el).find("span").first().text().trim() || "Top 10 Today";
            const items = [];
            $(el).find(".top10-post, article").each((_j, art) => {
              const a = $(art).find("a[data-post]").first();
              const id = a.attr("data-post") || $(art).attr("data-post");
              const poster = $(art).find("img").last();
              const img = poster.attr("data-src") || poster.attr("src");
              if (id) items.push({ id, image: img || "", alt: "" });
            });
            if (title && items.length > 0 && !trays.some((t) => t.title.toLowerCase() === title.toLowerCase())) {
              trays.push({ title, items });
            }
          });
          if (trays.length > 0) return trays;
        } catch (e) {
        }
      }
      const sections = html.split(/class="[^"]*tray-container[^"]*"/);
      for (let i = 1; i < sections.length; i++) {
        const sec = sections[i];
        const title = ((_b = (_a = sec.match(/<h2[^>]*>([^<]+)<\/h2>/)) == null ? void 0 : _a[1]) == null ? void 0 : _b.trim()) || "";
        const items = [];
        for (const art of sec.match(/<article[\s\S]*?<\/article>/g) || []) {
          const id = (_c = art.match(/data-post="([^"]+)"/)) == null ? void 0 : _c[1];
          const img = ((_d = art.match(/data-src="([^"]+)"/)) == null ? void 0 : _d[1]) || ((_e = art.match(/src="([^"]+)"/)) == null ? void 0 : _e[1]) || "";
          const alt = ((_f = art.match(/alt="([^"]*)"/)) == null ? void 0 : _f[1]) || "";
          if (id) items.push({ id, image: img, alt });
        }
        if (title && items.length > 0 && !trays.some((t) => t.title.toLowerCase() === title.toLowerCase())) {
          trays.push({ title, items });
        }
      }
      return trays;
    };
    SAVED_HOME_PREFIX = "nm_home_v1:";
    SAVED_HOME_MAX_AGE = 7 * 24 * 60 * 60 * 1e3;
    homeRefreshes = /* @__PURE__ */ new Map();
    refreshHomeTrays = (providerContext, prefix, studio, baseUrl, cacheKey, signal) => {
      let promise = homeRefreshes.get(cacheKey);
      if (!promise) {
        promise = fetchHomeTrays(providerContext, prefix, studio, baseUrl, cacheKey, signal).then((trays) => __async(null, null, function* () {
          var _a;
          try {
            yield (_a = providerContext.kvStore) == null ? void 0 : _a.set(SAVED_HOME_PREFIX + cacheKey, {
              trays,
              timestamp: Date.now()
            });
          } catch (e) {
          }
          return trays;
        })).finally(() => homeRefreshes.delete(cacheKey));
        homeRefreshes.set(cacheKey, promise);
      }
      return promise;
    };
    getCachedHomeTrays = (providerContext, prefix, studio, signal) => __async(null, null, function* () {
      var _a;
      const baseUrl = yield getNetMirrorBaseUrl(providerContext);
      const cacheKey = homeScopeKey(baseUrl, prefix, studio);
      let cached = homeTrayCache.get(cacheKey);
      if (!cached) {
        try {
          const saved = yield (_a = providerContext.kvStore) == null ? void 0 : _a.get(
            SAVED_HOME_PREFIX + cacheKey
          );
          if (saved && Array.isArray(saved.trays) && saved.trays.length && Date.now() - saved.timestamp < SAVED_HOME_MAX_AGE) {
            cached = saved;
            homeTrayCache.set(cacheKey, saved);
          }
        } catch (e) {
        }
      }
      if (cached) {
        if (Date.now() - cached.timestamp >= TRAY_TTL) {
          refreshHomeTrays(providerContext, prefix, studio, baseUrl, cacheKey).catch(() => {
          });
        }
        return cached.trays;
      }
      return refreshHomeTrays(providerContext, prefix, studio, baseUrl, cacheKey, signal);
    });
    fetchHomeTrays = (providerContext, prefix, studio, baseUrl, cacheKey, signal) => __async(null, null, function* () {
      var _a;
      const ottCookie = (studio == null ? void 0 : studio.ottCookie) || prefixToOtt(prefix);
      const { axios, cheerio } = providerContext;
      const url = `${baseUrl}/mobile/home?app=1`;
      const fetchHome = () => __async(null, null, function* () {
        const cookies = yield getNetMirrorCookie(providerContext, prefix, true, studio);
        if (signal == null ? void 0 : signal.aborted) throw new Error("Catalog request canceled");
        if (!/(?:^|; )t_hash_t=[^;]+/.test(cookies)) {
          throw new Error("Could not start a catalog session. Try again.");
        }
        const res = yield axios.get(url, {
          signal,
          withCredentials: false,
          headers: __spreadProps(__spreadValues({}, getNetMirrorMobileHeaders(baseUrl, cookies)), {
            "Cache-Control": "no-cache",
            Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
            "Accept-Language": "en-IN,en-US;q=0.9,en;q=0.8",
            "X-Requested-With": "XMLHttpRequest",
            Referer: `${baseUrl}/mobile/home?app=1`
          }),
          timeout: 1e4
        });
        return typeof res.data === "string" ? res.data : "";
      });
      {
        let html = yield fetchHome();
        if (html.includes("data-addhash") && !parseHtmlTrays(html, cheerio).length) {
          yield invalidateNetMirrorSession(providerContext, ottCookie);
          html = yield fetchHome();
        }
        const spotlight = (_a = html.match(/\/mobile\/img\/(pv|pixar|starwars|marvel)-bg\.jpg\b/i)) == null ? void 0 : _a[1];
        const expectedSpotlight = (studio == null ? void 0 : studio.studioCookie) && studioSpotlights[studio.studioCookie];
        if (expectedSpotlight && spotlight !== expectedSpotlight || ottCookie === "hs" && spotlight) {
          throw new Error("The catalog response did not match this studio. Try again.");
        }
        const posterScope = prefix || "nf";
        const trays = parseHtmlTrays(html, cheerio).flatMap(({ title, items }) => {
          const scopedItems = items.filter(
            ({ image }) => image.startsWith(`https://imgcdn.kim/${posterScope}/`) || image.startsWith(`//imgcdn.kim/${posterScope}/`)
          );
          return scopedItems.length ? [{ title, items: scopedItems }] : [];
        });
        if (!trays.length) {
          throw new Error("The catalog response did not match this provider. Try again.");
        }
        homeTrayCache.set(cacheKey, { trays, timestamp: Date.now() });
        return trays;
      }
    });
    netMirrorGetPosts = (_0) => __async(null, [_0], function* ({
      filter,
      page,
      prefix,
      signal,
      providerContext,
      studio
    }) {
      try {
        if (page > 1) return [];
        const { axios } = providerContext;
        const baseUrl = yield getNetMirrorBaseUrl(providerContext);
        const prefixPath = pathFor(prefix);
        const t = Math.round(Date.now() / 1e3);
        const cleanFilter = (filter || "").trim().toLowerCase();
        const trays = yield getCachedHomeTrays(providerContext, prefix, studio, signal);
        const matchedTray = trays.find((tray) => tray.title.toLowerCase() === cleanFilter);
        if (!matchedTray) return [];
        const cookies = yield engineCookies({ providerContext, prefix, studio }, false);
        const saved = yield loadSavedTitles(providerContext);
        let learned = 0;
        const posts = yield Promise.all(matchedTray.items.map((_02) => __async(null, [_02], function* ({ id, alt, image }) {
          const titleKey = `${homeScopeKey(baseUrl, prefix, studio)}:${id}`;
          const persistKey = savedTitleKey(prefix, id);
          let title = titleCache.get(titleKey) || saved.get(persistKey) || (alt == null ? void 0 : alt.trim());
          if (!title) {
            try {
              const { data } = yield axios.get(
                `${baseUrl}/mobile/${prefixPath}post.php?id=${encodeURIComponent(id)}&t=${t}`,
                { signal, withCredentials: false, headers: getNetMirrorMobileHeaders(baseUrl, cookies), timeout: 6e3 }
              );
              title = typeof (data == null ? void 0 : data.title) === "string" ? data.title.trim() : "";
              if (title) {
                saved.set(persistKey, title);
                learned++;
              }
            } catch (e) {
            }
          }
          if (title) titleCache.set(titleKey, title);
          if (!title) return null;
          return {
            title,
            link: `${id}|${prefix}|${encodeURIComponent(title)}`,
            image: resolveUrl(image, baseUrl),
            aspectRatio: prefix === "pv" ? 16 / 9 : void 0
          };
        })));
        if (learned > 0) yield persistSavedTitles(providerContext);
        return posts.filter((post) => post !== null);
      } catch (err) {
        console.error(`netMirrorGetPosts error [${prefix}]:`, err);
        return [];
      }
    });
    netMirrorGetMeta = (_0) => __async(null, [_0], function* ({
      link,
      prefix: defaultPrefix,
      providerContext,
      studio
    }) {
      const { axios } = providerContext;
      const baseUrl = yield getNetMirrorBaseUrl(providerContext);
      let id = "";
      let prefix = defaultPrefix;
      let titleFromLink = "";
      if (link.includes("|")) {
        const parts = link.split("|");
        id = parts[0];
        prefix = parts[1] || defaultPrefix;
        if (parts[2]) {
          try {
            titleFromLink = decodeURIComponent(parts[2]);
          } catch (e) {
            titleFromLink = parts[2];
          }
        }
      } else if (link.includes("id=")) {
        id = link.split("id=")[1].split("&")[0];
        if (link.includes("title=")) {
          titleFromLink = decodeURIComponent(link.split("title=")[1].split("&")[0]);
        }
      } else {
        id = link;
      }
      const cookies = yield engineCookies({ providerContext, prefix, studio });
      const prefixPath = pathFor(prefix);
      const t = Math.round(Date.now() / 1e3);
      let title = titleFromLink;
      let synopsis = "";
      const image = getPosterUrl(id, prefix);
      const poster = prefix === "pv" ? `https://imgcdn.kim/pv/v/350/${id}.jpg` : void 0;
      let cast = [];
      const tags = [];
      let imdbId = "";
      let type = "movie";
      const linkList = [];
      try {
        const res = yield axios.get(
          `${baseUrl}/mobile/${prefixPath}post.php?id=${id}&t=${t}`,
          { headers: getNetMirrorMobileHeaders(baseUrl, cookies), timeout: TIMEOUT }
        );
        const data = res.data;
        if (data) {
          title = data.title || title;
          synopsis = data.desc || "";
          if (data.year) tags.push(String(data.year));
          if (typeof data.genre === "string") {
            data.genre.split(",").forEach((g) => {
              const trimmed = g.trim();
              if (trimmed) tags.push(trimmed);
            });
          }
          if (typeof data.match === "string" && data.match.includes("IMDb")) tags.push(data.match);
          if (typeof data.cast === "string") {
            cast = data.cast.split(",").map((c) => c.trim()).filter(Boolean);
          }
          const hasActualEpisodes = Array.isArray(data.episodes) && data.episodes.some((ep) => ep == null ? void 0 : ep.id);
          if (Array.isArray(data.season) && data.season.length > 0) {
            type = "series";
            data.season.forEach((s) => {
              const sNum = String(s.s || s.name || "1").replace(/[^0-9]/g, "") || "1";
              linkList.push({
                title: `Season ${s.s || s.name || "1"}`,
                episodesLink: `${s.id}|${id}|${prefix}|${encodeURIComponent(title)}|${sNum}`
              });
            });
          } else if (hasActualEpisodes) {
            type = "series";
            linkList.push({
              title: "Season 1",
              episodesLink: `${id}|${id}|${prefix}|${encodeURIComponent(title)}|1`
            });
          }
        }
      } catch (err) {
        console.error(`netMirrorGetMeta post.php error [${prefix}]:`, err);
      }
      if (linkList.length === 0) {
        linkList.push({
          title: title || "Movie",
          directLinks: [
            {
              title: title || "Movie",
              link: `${id}|${prefix}|${encodeURIComponent(title)}`,
              type: "movie"
            }
          ]
        });
      }
      return {
        title: title || "Unknown Title",
        synopsis: synopsis || "",
        image,
        poster,
        imdbId,
        type,
        cast: cast.length > 0 ? cast : void 0,
        tags: tags.length > 0 ? tags : void 0,
        linkList
      };
    });
    netMirrorGetEpisodes = (_0) => __async(null, [_0], function* ({
      seasonId,
      prefix: defaultPrefix,
      signal,
      providerContext,
      studio
    }) {
      const { axios } = providerContext;
      const baseUrl = yield getNetMirrorBaseUrl(providerContext);
      const t = Math.round(Date.now() / 1e3);
      let sid = seasonId;
      let seriesId = seasonId;
      let prefix = defaultPrefix;
      let seriesTitle = "";
      let seasonNumber = 1;
      if (seasonId.includes("|")) {
        const parts = seasonId.split("|");
        sid = parts[0];
        seriesId = parts[1] || sid;
        prefix = parts[2] || defaultPrefix;
        if (parts[3]) {
          try {
            seriesTitle = decodeURIComponent(parts[3]);
          } catch (e) {
            seriesTitle = parts[3];
          }
        }
        if (parts[4]) seasonNumber = parseInt(parts[4], 10) || 1;
      }
      const cookies = yield engineCookies({ providerContext, prefix, studio });
      const prefixPath = pathFor(prefix);
      const episodeList = [];
      let page = 1;
      let hasMorePages = true;
      while (hasMorePages && page <= 20) {
        try {
          const res = yield axios.get(
            `${baseUrl}/mobile/${prefixPath}episodes.php?s=${sid}&series=${seriesId}&t=${t}&page=${page}`,
            { signal, headers: getNetMirrorMobileHeaders(baseUrl, cookies), timeout: TIMEOUT }
          );
          const data = res.data;
          const episodes = Array.isArray(data == null ? void 0 : data.episodes) ? data.episodes : [];
          if (episodes.length === 0) break;
          episodes.forEach((episode) => {
            if (!(episode == null ? void 0 : episode.id)) return;
            const epNum = String((episode == null ? void 0 : episode.ep) || "").replace(/[^0-9]/g, "").trim() || `${episodeList.length + 1}`;
            const sNum = String((episode == null ? void 0 : episode.s) || "").replace(/[^0-9]/g, "").trim() || `${seasonNumber}`;
            const epTitle = (episode == null ? void 0 : episode.t) ? `Episode ${epNum}: ${episode.t}` : `Episode ${epNum}`;
            episodeList.push({
              title: epTitle,
              link: `${episode.id}|${prefix}|${encodeURIComponent(seriesTitle)}|${sNum}|${epNum}`,
              description: (episode == null ? void 0 : episode.ep_desc) || void 0,
              image: getEpisodePosterUrl(episode.id, prefix)
            });
          });
          if ((data == null ? void 0 : data.nextPageShow) && data.nextPageShow > 0) page++;
          else hasMorePages = false;
        } catch (err) {
          console.error(`netMirrorGetEpisodes error [${prefix}]:`, err);
          break;
        }
      }
      if (episodeList.length === 0 && sid) {
        episodeList.push({
          title: "Episode 1",
          link: `${sid}|${prefix}|${encodeURIComponent(seriesTitle)}|${seasonNumber}|1`,
          image: getEpisodePosterUrl(sid, prefix)
        });
      }
      return episodeList;
    });
    subtitlesFromTracks = (tracks) => {
      const subtitles = [];
      for (const track of tracks || []) {
        let uri = (track == null ? void 0 : track.file) || "";
        if (!uri) continue;
        if (uri.startsWith("//")) uri = `https:${uri}`;
        const isVtt = /\.vtt$/i.test(uri);
        subtitles.push({
          title: (track == null ? void 0 : track.label) || "Subtitle",
          language: (track == null ? void 0 : track.label) || "Unknown",
          type: isVtt ? "text/vtt" : "application/x-subrip",
          uri
        });
      }
      return subtitles;
    };
    looksAbusive = (text) => text.includes("220884") || text.includes("Only Valid Users Allowed");
    fetchPlaylist = (axios, baseUrl, prefix, id, title, cookies, signal) => __async(null, null, function* () {
      const tm = Math.round(Date.now() / 1e3);
      const urls = [
        `${baseUrl}/mobile/${pathFor(prefix)}playlist.php?id=${id}&t=${encodeURIComponent(title || "Title")}&tm=${tm}`,
        `${baseUrl}/mobile/playlist.php?id=${id}&t=${encodeURIComponent(title || "Title")}&tm=${tm}`
      ];
      for (const url of urls) {
        try {
          const res = yield axios.get(url, {
            signal,
            headers: getNetMirrorMobileHeaders(baseUrl, cookies),
            timeout: TIMEOUT
          });
          const data = Array.isArray(res.data) ? res.data[0] : res.data;
          if (data && Array.isArray(data.sources) && data.sources.length > 0) return data;
        } catch (e) {
        }
      }
      return null;
    });
    netMirrorGetStream = (_0) => __async(null, [_0], function* ({
      id: rawId,
      type,
      prefix: defaultPrefix,
      signal,
      providerContext,
      studio
    }) {
      const { axios } = providerContext;
      const baseUrl = yield getNetMirrorBaseUrl(providerContext);
      let id = rawId;
      let prefix = defaultPrefix;
      let title = "";
      if (rawId.includes("|")) {
        const parts = rawId.split("|");
        id = parts[0];
        prefix = parts[1] || defaultPrefix;
        if (parts[2]) {
          try {
            title = decodeURIComponent(parts[2]);
          } catch (e) {
            title = parts[2];
          }
        }
      }
      const ottCookie = (studio == null ? void 0 : studio.ottCookie) || prefixToOtt(prefix);
      const serverName = prefix === "pv" ? "Prime Video" : prefix === "hs" ? "Disney+/Hotstar" : "Netflix";
      const streamLinks = [];
      if (!title) {
        const cachedTitle = titleCache.get(`${homeScopeKey(baseUrl, prefix, studio)}:${id}`);
        if (cachedTitle) title = cachedTitle;
      }
      const buildStreams = (cookies) => __async(null, null, function* () {
        var _a;
        const playlist = yield fetchPlaylist(axios, baseUrl, prefix, id, title, cookies, signal);
        if (!playlist) return [];
        const subtitles = subtitlesFromTracks(playlist.tracks);
        const headers = getNetMirrorHlsHeaders(baseUrl);
        const streams = [];
        const seen = /* @__PURE__ */ new Set();
        const push = (link, quality, server) => {
          if (!link || looksAbusive(link) || seen.has(link)) return;
          seen.add(link);
          streams.push({
            server,
            link,
            type: "m3u8",
            quality,
            subtitles: subtitles.length > 0 ? subtitles : void 0,
            headers
          });
        };
        for (const source of playlist.sources) {
          const rawFile = source == null ? void 0 : source.file;
          if (!rawFile) continue;
          if (/[?&]in=unknown\b/i.test(rawFile)) continue;
          const sourceUrl = resolveUrl(rawFile, baseUrl);
          const quality = ((_a = rawFile.match(/[?&]q=(\d{3,4})p/)) == null ? void 0 : _a[1]) || (/full\s*hd|1080/i.test((source == null ? void 0 : source.label) || "") ? "1080" : /mid|720/i.test((source == null ? void 0 : source.label) || "") ? "720" : /low|480/i.test((source == null ? void 0 : source.label) || "") ? "480" : "1080");
          const label = String((source == null ? void 0 : source.label) || "Auto").trim() || "Auto";
          push(sourceUrl, quality, `${serverName} ${label}`);
        }
        return streams;
      });
      try {
        let cookies = yield getNetMirrorCookie(providerContext, prefix, true, studio);
        let streams = yield buildStreams(cookies);
        if (streams.length === 0) {
          yield invalidateNetMirrorSession(providerContext, ottCookie);
          cookies = yield getNetMirrorCookie(providerContext, prefix, true, studio);
          streams = yield buildStreams(cookies);
        }
        streamLinks.push(...streams);
      } catch (err) {
        console.log(`NetMirror playlist flow failed for ${id}:`, err);
      }
      streamLinks.sort((a, b) => {
        const qA = parseInt(a.quality || "0", 10);
        const qB = parseInt(b.quality || "0", 10);
        return qB - qA;
      });
      return streamLinks;
    });
  }
});

// ../K45movies-api/providers/cncStudios.ts
var console2, STUDIOS, studioOf, studioOptions, clearSessionsIfRequested, makeCatalog, makeWarmup, makeGetPosts, makeGetSearchPosts, makeGetMeta, makeGetEpisodes, makeGetStream;
var init_cncStudios = __esm({
  "../K45movies-api/providers/cncStudios.ts"() {
    "use strict";
    init_netMirrorCommon();
    console2 = require_safeConsole().console;
    STUDIOS = {
      netflix: { key: "netflix", label: "Netflix", prefix: "", ott: "nf", cornerTag: "NF" },
      primeVideo: { key: "primeVideo", label: "Prime Video", prefix: "pv", ott: "pv", cornerTag: "PV" },
      hotstar: { key: "hotstar", label: "Hotstar", prefix: "hs", ott: "hs", cornerTag: "HS" },
      disneyPlus: { key: "disneyPlus", label: "Disney+", prefix: "hs", ott: "dp", studioCookie: "disney", cornerTag: "D+" },
      pixar: { key: "pixar", label: "Pixar", prefix: "hs", ott: "dp", studioCookie: "pixar", cornerTag: "PX" },
      starWars: { key: "starWars", label: "Star Wars", prefix: "hs", ott: "dp", studioCookie: "starwars", cornerTag: "SW" },
      marvel: { key: "marvel", label: "Marvel", prefix: "hs", ott: "dp", studioCookie: "marvel", cornerTag: "MV" }
    };
    studioOf = (key) => STUDIOS[key];
    studioOptions = (studio) => ({
      ottCookie: studio.ott,
      studioCookie: studio.studioCookie
    });
    clearSessionsIfRequested = (providerContext) => __async(null, null, function* () {
      try {
        const { kvStore } = providerContext;
        if (!(yield kvStore.get("clearCache"))) return;
        for (const key of yield kvStore.keys()) {
          if (key.startsWith("t_hash_t_")) yield kvStore.delete(key);
        }
        yield kvStore.set("clearCache", false);
      } catch (e) {
      }
    });
    makeCatalog = (key) => (..._0) => __async(null, [..._0], function* ({
      providerContext,
      signal
    } = {}) {
      if (!providerContext) return [];
      yield clearSessionsIfRequested(providerContext);
      const studio = studioOf(key);
      const trays = yield getCachedHomeTrays(
        providerContext,
        studio.prefix,
        studioOptions(studio),
        signal
      );
      const seen = /* @__PURE__ */ new Set();
      const catalog2 = [];
      for (const tray of trays) {
        const title = tray.title.trim();
        const dedupeKey = title.toLowerCase();
        if (!title || seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        catalog2.push({ title, filter: title });
      }
      return catalog2;
    });
    makeWarmup = (key) => (..._0) => __async(null, [..._0], function* ({ providerContext } = {}) {
      if (!providerContext) return false;
      yield clearSessionsIfRequested(providerContext);
      const ready = yield ensureNetMirrorSession(providerContext);
      if (ready) {
        const studio = studioOf(key);
        yield getCachedHomeTrays(providerContext, studio.prefix, studioOptions(studio)).catch(() => []);
      }
      return ready;
    });
    makeGetPosts = (key) => function(_0) {
      return __async(this, arguments, function* ({
        filter,
        page,
        signal,
        providerContext
      }) {
        const studio = studioOf(key);
        return netMirrorGetPosts({
          filter: (filter || "").trim(),
          page,
          prefix: studio.prefix,
          signal,
          providerContext,
          studio: studioOptions(studio)
        });
      });
    };
    makeGetSearchPosts = (key) => function(_0) {
      return __async(this, arguments, function* ({
        searchQuery,
        page,
        signal,
        providerContext
      }) {
        const studio = studioOf(key);
        return netMirrorSearch({
          searchQuery,
          page,
          prefix: studio.prefix,
          signal,
          providerContext,
          studio: studioOptions(studio)
        });
      });
    };
    makeGetMeta = (key) => function(_0) {
      return __async(this, arguments, function* ({
        link,
        providerContext
      }) {
        const studio = studioOf(key);
        return netMirrorGetMeta({
          link,
          prefix: studio.prefix,
          providerContext,
          studio: studioOptions(studio)
        });
      });
    };
    makeGetEpisodes = (key) => function(_0) {
      return __async(this, arguments, function* ({
        url,
        providerContext
      }) {
        const studio = studioOf(key);
        return netMirrorGetEpisodes({
          seasonId: url,
          prefix: studio.prefix,
          providerContext,
          studio: studioOptions(studio)
        });
      });
    };
    makeGetStream = (key) => (_0) => __async(null, [_0], function* ({
      link,
      type,
      signal,
      providerContext,
      isDownload
    }) {
      const studio = studioOf(key);
      yield clearSessionsIfRequested(providerContext);
      const streams = yield netMirrorGetStream({
        id: link,
        type,
        prefix: studio.prefix,
        signal,
        providerContext,
        isDownload,
        studio: studioOptions(studio)
      });
      return streams.map((stream) => __spreadProps(__spreadValues({}, stream), {
        server: stream.server.replace(/^(Netflix|Prime Video|Disney\+\/Hotstar)\s*/, `${studio.label} `),
        tag: studio.cornerTag
      }));
    });
  }
});

// ../K45movies-api/providers/primeVideo/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres,
  warmup: () => warmup
});
var console3, catalog, genres, warmup;
var init_catalog = __esm({
  "../K45movies-api/providers/primeVideo/catalog.ts"() {
    "use strict";
    init_cncStudios();
    console3 = require_safeConsole().console;
    catalog = makeCatalog("primeVideo");
    genres = [];
    warmup = makeWarmup("primeVideo");
  }
});

// ../K45movies-api/providers/primeVideo/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});
var console4, getPosts, getSearchPosts;
var init_posts = __esm({
  "../K45movies-api/providers/primeVideo/posts.ts"() {
    "use strict";
    init_cncStudios();
    console4 = require_safeConsole().console;
    getPosts = makeGetPosts("primeVideo");
    getSearchPosts = makeGetSearchPosts("primeVideo");
  }
});

// ../K45movies-api/providers/primeVideo/meta.ts
var meta_exports = {};
__export(meta_exports, {
  getMeta: () => getMeta
});
var console5, getMeta;
var init_meta = __esm({
  "../K45movies-api/providers/primeVideo/meta.ts"() {
    "use strict";
    init_cncStudios();
    console5 = require_safeConsole().console;
    getMeta = makeGetMeta("primeVideo");
  }
});

// ../K45movies-api/providers/primeVideo/stream.ts
var stream_exports = {};
__export(stream_exports, {
  getStream: () => getStream
});
var console6, getStream;
var init_stream = __esm({
  "../K45movies-api/providers/primeVideo/stream.ts"() {
    "use strict";
    init_cncStudios();
    console6 = require_safeConsole().console;
    getStream = makeGetStream("primeVideo");
  }
});

// ../K45movies-api/providers/primeVideo/episodes.ts
var episodes_exports = {};
__export(episodes_exports, {
  getEpisodes: () => getEpisodes
});
var console7, getEpisodes;
var init_episodes = __esm({
  "../K45movies-api/providers/primeVideo/episodes.ts"() {
    "use strict";
    init_cncStudios();
    console7 = require_safeConsole().console;
    getEpisodes = makeGetEpisodes("primeVideo");
  }
});

// ../K45movies-api/providers/primeVideo/primeVideo.entry.js
Object.assign(exports, (init_catalog(), __toCommonJS(catalog_exports)));
Object.assign(exports, (init_posts(), __toCommonJS(posts_exports)));
Object.assign(exports, (init_meta(), __toCommonJS(meta_exports)));
Object.assign(exports, (init_stream(), __toCommonJS(stream_exports)));
Object.assign(exports, (init_episodes(), __toCommonJS(episodes_exports)));
