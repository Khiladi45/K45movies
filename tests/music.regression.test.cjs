/**
 * Regression test for Dragon Music (src/Music): reading YouTube Music's
 * answers, the queue, timed lyrics, and the engine's way to the next song.
 *
 *   node tests/music.regression.test.cjs
 */
const esbuild = require("esbuild");
const path = require("path");
const root = path.join(__dirname, "..");

const bundle = (file, stubs = {}) => {
  const out = esbuild.buildSync({
    entryPoints: [path.join(root, file)],
    bundle: true, write: false, format: "cjs", platform: "node",
    external: Object.keys(stubs),
  });
  const mod = { exports: {} };
  new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, (id) => stubs[id] ?? require(id));
  return mod.exports;
};

let failed = 0;
const check = (label, ok) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed += 1;
};
const run = (text, id, page) => ({
  text,
  ...(id ? { navigationEndpoint: { browseEndpoint: { browseId: id, browseEndpointContextSupportedConfigs: { browseEndpointContextMusicConfig: { pageType: page } } } } } : {}),
});
const column = (...runs) => ({ musicResponsiveListItemFlexColumnRenderer: { text: { runs } } });

// ---- parser ----
const p = bundle("src/Music/parse.ts");
const row = {
  playlistItemData: { videoId: "vid00000001" },
  thumbnail: { x: { thumbnails: [{ url: "small" }, { url: "https://yt3.googleusercontent.com/a=w120-h120-l90-rj" }] } },
  flexColumns: [column(run("Hukum")), column(run("Anirudh", "UC1", "MUSIC_PAGE_TYPE_ARTIST"), run(" & "), run("Super Subu", "UC2"), run(" • "), run("Jailer", "MPRE1", "MUSIC_PAGE_TYPE_ALBUM"), run(" • "), run("3:28"))],
};
const song = p.parseRow(row).song;
check("a row becomes a song", song.id === "vid00000001" && song.title === "Hukum");
check("both artists are read", song.artists.map((a) => a.name).join() === "Anirudh,Super Subu");
check("album and length are read", song.album.id === "MPRE1" && song.duration === "3:28");
check("the largest cover is used", song.image.includes("w120"));
check("covers are asked for in the drawn size", p.artwork(song.image, 544).includes("=w544-h544-l90"));
check("other pictures are left alone", p.artwork("https://i.ytimg.com/vi/x/hq.jpg", 544) === "https://i.ytimg.com/vi/x/hq.jpg");
check("a song that can't be played is left out", p.parseRow({ ...row, musicItemRendererDisplayPolicy: "MUSIC_ITEM_RENDERER_DISPLAY_POLICY_GREY_OUT" }) === null);
check("an artist without a page is still named", p.readByline([run("Song"), run(" • "), run("Small Band"), run(" • "), run("2M plays"), run(" • "), run("2:10")]).artists[0].name === "Small Band");
const artist = p.parseRow({ flexColumns: [column(run("A. R. Rahman")), column(run("Artist"))], navigationEndpoint: run("", "UC9", "MUSIC_PAGE_TYPE_ARTIST").navigationEndpoint });
check("an artist row becomes a card", artist.type === "card" && artist.card.kind === "artist");
check("a broken answer gives an empty page", p.parseShelves({}).length === 0 && p.parseShelves(null).length === 0);
check("rows are one shelf", p.parseShelves({ contents: [{ musicShelfRenderer: { title: { runs: [run("Songs")] }, contents: [{ musicResponsiveListItemRenderer: row }] } }] })[0].look === "songs");

// ---- queue ----
const q = bundle("src/Music/queue.ts");
const s = (id) => ({ id, title: id, artists: [], image: "" });
const list = ["a", "b", "c", "d"].map(s);
const ids = (x) => x.songs.map((y) => y.id).join("");
const at = (index, songs = list) => ({ songs, index, original: [] });
check("the next song follows", q.nextIndex(at(0), "off", true) === 1);
check("the last song ends the queue", q.nextIndex(at(3), "off", true) === -1);
check("repeat all starts over", q.nextIndex(at(3), "all", true) === 0);
check("repeat one stays, but Next moves on", q.nextIndex(at(1), "one", true) === 1 && q.nextIndex(at(1), "one", false) === 2);
const mixed = q.shuffleQueue(at(2), () => 0.3);
check("shuffle keeps the current song and all others", mixed.songs[0].id === "c" && mixed.index === 0 && [...ids(mixed)].sort().join("") === "abcd");
const back = q.unshuffleQueue(mixed);
check("shuffle off restores the order", ids(back) === "abcd" && back.index === 2);
check("play next moves a queued song", ids(q.insertNext(at(2), [s("a")])) === "bcad" && q.insertNext(at(2), [s("a")]).index === 1);
check("a song is not queued twice", ids(q.append(at(0), [s("b"), s("e"), s("e")])) === "abcde");
check("removing before the current song keeps it current", q.removeAt(at(2), 0).index === 1);
check("the current song can't be removed", ids(q.removeAt(at(2), 2)) === "abcd");
check("lists take turns without doubles", q.weave([[s("a"), s("b")], [s("c"), s("a"), s("d")]], new Set(["b"])).map((x) => x.id).join("") === "acd");
check("clock text becomes seconds", q.seconds("1:02:03") === 3723 && q.seconds(undefined) === 0);

// ---- lyrics ----
const l = bundle("src/Music/lyrics.ts");
const lines = l.parseLrc("[ar:X]\n[00:10.50]one\n[00:20.00][00:30.00]two\n");
check("timed lyrics are read, repeats included", lines.length === 3 && lines[2].at === 30 && lines[0].text === "one");
check("the sung line is found", l.lineAt(lines, 5) === -1 && l.lineAt(lines, 21) === 1 && l.lineAt(lines, 99) === 2);
check("film notes leave the title", l.plainTitle('Hukum (From "Jailer")') === "Hukum");

// ---- engine ----
const stubs = {
  "expo-network": { getNetworkStateAsync: async () => ({ isConnected: true, isInternetReachable: true }) },
  "@/YouTube/utils": { notify() {} },
  "@/player/reconnect": { whenOnline: async () => true },
  "@/YouTube/prefs": { ytStorage: { saved: {}, setItem(k, v) { this.saved[k] = v; }, getItem(k) { return this.saved[k] ?? null; }, removeItem() {} } },
  "./api": { fetchRadio: async () => [s("r1"), s("r2")] },
  "./sources": { resolveSong: async (x) => { if (x.id === "bad") throw new Error("no"); return [{ uri: `${x.id}:1` }, { uri: `${x.id}:2` }]; } },
  "./store": {
    useMusicLibrary: { getState: () => ({ markPlayed: (x) => played.push(x.id) }) },
    useMusicPrefs: { getState: () => ({ autoplay, history: true }) },
  },
};
const played = [];
let autoplay = false;
const engine = bundle("src/Music/engine.ts", stubs);
const log = [];
engine.attach({ setSource: (x) => log.push(x.uri), seek: (t) => log.push(`seek${t}`), pause: () => log.push("pause"), resume: () => log.push("resume") });
// Only promises, never a timer: that is all there is while the screen is off.
const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); };
const state = () => engine.usePlayer.getState();

(async () => {
  engine.playSongs(list, 0, "List");
  await settle();
  check("a song is handed to the player", log.includes("a:1") && state().playing);
  engine.events.buffer(false); engine.events.load(200); engine.events.progress(21);
  check("it counts as played after 20 seconds", played.join() === "a");
  engine.events.end();
  await settle();
  check("the next song starts without a timer", log.includes("b:1") && state().index === 1 && state().playing);
  engine.events.error();
  check("a failing source falls back to the next", log.at(-2) === "b:2" || log.at(-1) === "b:2");
  engine.setSleep("end"); engine.events.progress(5); engine.events.end();
  check("the sleep timer stops after the song", !state().playing && state().index === 1);
  engine.playSongs(list, 3); await settle(); engine.events.end(); await settle();
  check("the queue ends with the last song", !state().playing && state().index === 3);
  engine.playSongs([s("a"), s("bad"), s("c")], 1); await settle();
  check("a song that can't be played is skipped", state().songs[state().index].id === "c" && state().playing);
  autoplay = true;
  engine.playSongs([s("a")]); await settle();
  check("autoplay adds similar songs", ids(state()) === "ar1r2");
  engine.closePlayer();
  check("closing empties the player", state().songs.length === 0 && state().source === null);

  // ---- timers while the screen is off ----
  const clock = bundle("src/Music/backgroundClock.ts", { "react-native": { AppState: { currentState: "active" } } });
  const real = { set: global.setTimeout, clear: global.clearTimeout };
  // A phone with the screen off: timers are taken but never run.
  global.setTimeout = () => 1;
  global.clearTimeout = () => {};
  const restore = clock.startBackgroundClock(() => true);
  const rang = [];
  setTimeout(() => rang.push("short"), 0);
  setTimeout(() => rang.push("long"), 1000);
  clearTimeout(setTimeout(() => rang.push("cancelled"), 0));
  await settle();
  check("short timers run in the background, cancelled ones don't", rang.join() === "short");
  clock.tick(Date.now() + 500); const early = rang.length;
  clock.tick(Date.now() + 1500);
  check("longer ones wait for their time", early === 1 && rang.join() === "short,long");
  let chain = 0; const again = () => { chain += 1; if (chain < 5000) setTimeout(again, 0); }; again();
  for (let i = 0; i < 20000; i++) await Promise.resolve();
  check("an endless chain can't block the app", chain < 1000);
  restore();
  check("the normal timers come back", global.setTimeout() === 1 && rang.length === 2);
  global.setTimeout = real.set; global.clearTimeout = real.clear;
  console.log(failed ? `\n${failed} failed` : "\nAll passed");
  process.exit(failed ? 1 : 0);
})();
