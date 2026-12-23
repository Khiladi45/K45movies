/**
 * Regression test for the Home and Shorts feeds of the YouTube layout
 * (src/YouTube/recommend.ts): a refresh or a new start shows other videos, a
 * feed never repeats itself, and watched Shorts do not come back.
 *
 *   node tests/youtube-feed.regression.test.cjs
 */
const esbuild = require("esbuild");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "k45-feed-"));
const disk = new Map();
global.__disk = disk;
const calls = [];
global.__calls = calls;

const write = (name, text) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, text);
  return file;
};
const stubs = {
  "react-native-mmkv": write(
    "mmkv.js",
    `exports.createMMKV = () => ({
      getString: (k) => global.__disk.get(k),
      set: (k, v) => global.__disk.set(k, v),
      remove: (k) => global.__disk.delete(k),
    });`,
  ),
};
const api = write(
  "api.js",
  `const make = (prefix, n, short) => Array.from({ length: n }, (_, i) => ({
     id: prefix + "-" + i, title: prefix + i, link: "l", image: "", channelName: prefix,
     views: "", publishedTime: "", duration: "", aspectRatio: 1, isShort: !!short, isLive: false }));
   const wait = (ms, v) => new Promise((r) => setTimeout(() => r(v), ms));
   exports.fetchRelated = (id) => { global.__calls.push("related " + id); return wait(5, make("rel-" + id, 20)); };
   exports.fetchVideos = (q, page) => { global.__calls.push(q); return wait(20, make(q + "#" + page, 20)); };
   exports.fetchShorts = (q) => wait(5, make(q, 20, true));
   exports.fetchShortsAfter = (f) => wait(5, { items: make("chain-" + (f.token || f.videoId), 8, true), token: (f.token || "t") + "+" });`,
);
const build = () => esbuild.build({
  stdin: {
    contents: `export * from "./src/YouTube/recommend"; export { useYtHistoryStore } from "./src/YouTube/history";`,
    resolveDir: ROOT,
  },
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
  alias: stubs,
  plugins: [
    { name: "api", setup: (b) => b.onResolve({ filter: /^\.\/api$/ }, () => ({ path: api })) },
  ],
});
let out;
/** A new start of the app: fresh memory, same storage. */
const start = () => {
  const mod = { exports: {} };
  new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, require);
  return mod.exports;
};

let failed = 0;
const check = (label, ok) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed += 1;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ids = (list) => list.map((v) => v.id);
const overlap = (a, b) => a.filter((id) => b.includes(id)).length;
const tab = { key: "home", label: "Home", personal: true, topics: ["a", "b", "c", "d", "e", "f"] };
const watched = (id, extra) => ({
  id, title: id, link: "l", image: "", channelName: "ch " + id, views: "", publishedTime: "",
  duration: "", aspectRatio: 1, isShort: false, isLive: false, ...extra,
});

(async () => {
  out = await build();
  let app = start();
  const first = ids(await app.loadHomePage(tab, 1, 0));
  check("a new user gets videos", first.length >= 8);

  app.useYtHistoryStore.getState().record(watched("seen1"), 90, 100);
  const second = ids(await app.loadHomePage(tab, 2, 0));
  check("suggestions follow the watch history", calls.includes("related seen1"));
  check("a refresh shows other videos", overlap(first, second) === 0);
  await sleep(1100);

  app = start();
  const third = ids(await app.loadHomePage(tab, 3, 0));
  await sleep(1100);
  app = start();
  const fourth = ids(await app.loadHomePage(tab, 4, 0));
  check("a restart shows other videos first", overlap(second.slice(0, 8), third.slice(0, 8)) === 0);
  check("and so does the next", overlap(third.slice(0, 8), fourth.slice(0, 8)) === 0);

  const long = [...fourth];
  for (let page = 1; page <= 14; page++) long.push(...ids(await app.loadHomePage(tab, 4, page)));
  check("the feed goes on", long.length > 150);
  check("without repeating a video", new Set(long).size === long.length);

  const a = await app.loadShorts({ page: 0 });
  a.items.forEach((v) => app.markShortWatched(v.id));
  const b = await app.loadShorts({ page: 0, seed: a.next.seed });
  check("Shorts load", a.items.length > 3 && b.items.length > 3);
  check("watched Shorts do not come back", overlap(ids(a.items), ids(b.items)) === 0);
  app.saveShortsReserve(b.items);
  const c = await start().loadShorts({ page: 0 });
  check("the next start opens on kept, unwatched Shorts", c.items[0].id === b.items[0].id);

  fs.rmSync(dir, { recursive: true, force: true });
  console.log(failed ? `\n${failed} failed` : "\nAll passed");
  process.exit(failed ? 1 : 0);
})();
