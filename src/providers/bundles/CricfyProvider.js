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

// ../K45movies-api/providers/liveM3u.ts
function parseM3u(text) {
  var _a, _b, _c, _d;
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const out = [];
  let meta = "";
  for (const line of lines) {
    if (line.startsWith("#EXTINF")) meta = line;
    else if (!line.startsWith("#") && /^https?:\/\//i.test(line)) {
      const title = ((_b = (_a = meta.match(/,(.*)$/)) == null ? void 0 : _a[1]) == null ? void 0 : _b.trim()) || new URL(line).hostname;
      const group = ((_c = meta.match(/group-title=["']([^"']+)/i)) == null ? void 0 : _c[1]) || "Live TV";
      const logo = ((_d = meta.match(/tvg-logo=["']([^"']+)/i)) == null ? void 0 : _d[1]) || "";
      out.push({ title, link: line, image: logo, tag: group, aspectRatio: 16 / 9, isLive: true });
      meta = "";
    }
  }
  return out;
}
function load(source2, ctx, signal) {
  return __async(this, null, function* () {
    const candidates = [source2.url, ...source2.fallback || []];
    for (const candidate of candidates) {
      try {
        const response = yield ctx.axios.get(candidate, { signal, timeout: 15e3, headers: ctx.commonHeaders });
        const body = String(response.data || "");
        const resolved = /^https?:\/\/[^\s]+$/i.test(body.trim()) ? body.trim() : candidate;
        const playlist = resolved === candidate ? body : String((yield ctx.axios.get(resolved, { signal, timeout: 15e3, headers: ctx.commonHeaders })).data || "");
        const posts = parseM3u(playlist);
        if (posts.length) return posts;
      } catch (e) {
      }
    }
    return [];
  });
}
function makeCatalog(source2) {
  return [{ title: "Live Channels", filter: "live" }];
}
function makePosts(source2) {
  return (_0) => __async(null, [_0], function* ({ signal, providerContext }) {
    return (yield load(source2, providerContext, signal)).slice(0, 500).map((post) => __spreadProps(__spreadValues({}, post), { link: JSON.stringify({ title: post.title, link: post.link, image: post.image }) }));
  });
}
function makeSearch(source2) {
  return (_0) => __async(null, [_0], function* ({ searchQuery, signal, providerContext }) {
    const query = searchQuery.toLowerCase();
    return (yield load(source2, providerContext, signal)).filter((post) => post.title.toLowerCase().includes(query)).slice(0, 100).map((post) => __spreadProps(__spreadValues({}, post), { link: JSON.stringify({ title: post.title, link: post.link, image: post.image }) }));
  });
}
function getMeta(_0) {
  return __async(this, arguments, function* ({ link, providerContext }) {
    const item = JSON.parse(link);
    return { title: item.title, image: item.image || "", synopsis: "Live channel", imdbId: "", type: "live", linkList: [{ title: "Live", directLinks: [{ title: "Watch", link: item.link, type: "movie" }] }] };
  });
}
function getStream(_0) {
  return __async(this, arguments, function* ({ link }) {
    const item = (() => {
      try {
        return JSON.parse(link);
      } catch (e) {
        return { title: "Live", link };
      }
    })();
    return item.link ? [{ server: item.title || "Live", link: item.link, type: /\.mpd($|\?)/i.test(item.link) ? "mpd" : /\.m3u8($|\?)/i.test(item.link) ? "m3u8" : "mp4", headers: { Referer: new URL(item.link).origin + "/" } }] : [];
  });
}
function getEpisodes() {
  return __async(this, null, function* () {
    return [];
  });
}
var console;
var init_liveM3u = __esm({
  "../K45movies-api/providers/liveM3u.ts"() {
    "use strict";
    console = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/CricfyProvider/catalog.ts
var catalog_exports = {};
__export(catalog_exports, {
  catalog: () => catalog,
  genres: () => genres
});
var console2, catalog, genres;
var init_catalog = __esm({
  "../K45movies-api/providers/CricfyProvider/catalog.ts"() {
    "use strict";
    init_liveM3u();
    console2 = require_safeConsole().console;
    catalog = makeCatalog({ name: "Cricfy", url: "https://playlist-storage.pages.dev/PLAYLIST/freelivesports.m3u", fallback: ["https://raw.githubusercontent.com/FunctionError/PiratesTv/refs/heads/main/combined_playlist.m3u"] });
    genres = [];
  }
});

// ../K45movies-api/providers/CricfyProvider/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});
var console3, source, getPosts, getSearchPosts;
var init_posts = __esm({
  "../K45movies-api/providers/CricfyProvider/posts.ts"() {
    "use strict";
    init_liveM3u();
    console3 = require_safeConsole().console;
    source = { name: "Cricfy", url: "https://playlist-storage.pages.dev/PLAYLIST/freelivesports.m3u", fallback: ["https://raw.githubusercontent.com/FunctionError/PiratesTv/refs/heads/main/combined_playlist.m3u"] };
    getPosts = makePosts(source);
    getSearchPosts = makeSearch(source);
  }
});

// ../K45movies-api/providers/CricfyProvider/meta.ts
var meta_exports = {};
__export(meta_exports, {
  getMeta: () => getMeta
});
var console4;
var init_meta = __esm({
  "../K45movies-api/providers/CricfyProvider/meta.ts"() {
    "use strict";
    init_liveM3u();
    console4 = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/CricfyProvider/stream.ts
var stream_exports = {};
__export(stream_exports, {
  getStream: () => getStream
});
var console5;
var init_stream = __esm({
  "../K45movies-api/providers/CricfyProvider/stream.ts"() {
    "use strict";
    init_liveM3u();
    console5 = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/CricfyProvider/episodes.ts
var episodes_exports = {};
__export(episodes_exports, {
  getEpisodes: () => getEpisodes
});
var console6;
var init_episodes = __esm({
  "../K45movies-api/providers/CricfyProvider/episodes.ts"() {
    "use strict";
    init_liveM3u();
    console6 = require_safeConsole().console;
  }
});

// ../K45movies-api/providers/CricfyProvider/CricfyProvider.entry.js
Object.assign(exports, (init_catalog(), __toCommonJS(catalog_exports)));
Object.assign(exports, (init_posts(), __toCommonJS(posts_exports)));
Object.assign(exports, (init_meta(), __toCommonJS(meta_exports)));
Object.assign(exports, (init_stream(), __toCommonJS(stream_exports)));
Object.assign(exports, (init_episodes(), __toCommonJS(episodes_exports)));
