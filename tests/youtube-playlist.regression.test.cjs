/**
 * Regression test for narrowPlaylist (src/YouTube/manifest.ts): YouTube's HLS
 * playlist cut down to one height with its sound.
 *
 *   node tests/youtube-playlist.regression.test.cjs
 */
const esbuild = require("esbuild");
const path = require("path");
const out = esbuild.buildSync({
  entryPoints: [path.join(__dirname, "../src/YouTube/manifest.ts")],
  bundle: true, write: false, format: "cjs", platform: "node",
});
const mod = { exports: {} };
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, require);
const { narrowPlaylist } = mod.exports;

const variant = (w, h, codec, bw, audio = "234", extra = "") =>
  `#EXT-X-STREAM-INF:BANDWIDTH=${bw},CODECS="${codec},mp4a.40.2",RESOLUTION=${w}x${h},FRAME-RATE=30,VIDEO-RANGE=${extra || "SDR"},AUDIO="${audio}"\nhttps://v/${w}x${h}-${codec.slice(0, 4)}-${bw}`;
const master = [
  "#EXTM3U",
  '#EXT-X-MEDIA:URI="https://a/233",TYPE=AUDIO,GROUP-ID="233",NAME="Default",DEFAULT=YES',
  '#EXT-X-MEDIA:URI="https://a/234",TYPE=AUDIO,GROUP-ID="234",NAME="Default",DEFAULT=YES',
  variant(426, 240, "avc1.4D4015", 300000, "233"),
  variant(854, 480, "avc1.4D401F", 1300000),
  variant(854, 480, "vp09.00.30.08", 1000000),
  variant(1280, 720, "avc1.4D4020", 3800000),
  variant(1280, 720, "vp09.00.40.08", 3100000),
  variant(1920, 1080, "avc1.64002A", 7200000),
  variant(1920, 1080, "vp09.00.41.08", 5500000),
  variant(1920, 1080, "vp09.02.41.10", 6500000, "234", "PQ"),
  variant(3840, 2160, "vp09.00.51.08", 27000000),
].join("\n");

let failed = 0;
const check = (label, ok) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed += 1;
};
const url = (text) => text.split("\n").find((l) => l.startsWith("https://"));
const pick = (label) => url(narrowPlaylist(master, label));

check("1080p is VP9, not HDR", pick(1080) === "https://v/1920x1080-vp09-5500000");
check("720p is H.264", pick(720) === "https://v/1280x720-avc1-3800000");
check("480p finds 854x480", pick(480) === "https://v/854x480-avc1-1300000");
check("8K falls to the tallest there is", pick(4320) === "https://v/3840x2160-vp09-27000000");
check("1440p falls to 1080p", pick(1440) === "https://v/1920x1080-vp09-5500000");
check("one variant only", (narrowPlaylist(master, 1080).match(/STREAM-INF/g) || []).length === 1);
check("with its own sound only", /GROUP-ID="234"/.test(narrowPlaylist(master, 1080)) && !/GROUP-ID="233"/.test(narrowPlaylist(master, 1080)));
check("low quality keeps its sound group", /GROUP-ID="233"/.test(narrowPlaylist(master, 240)));
const wide = ["#EXTM3U", variant(1920, 804, "avc1.640028", 4000000), variant(1280, 536, "avc1.4D401F", 2000000)].join("\n");
check("1920x804 counts as 1080p", url(narrowPlaylist(wide, 1080)) === "https://v/1920x804-avc1-4000000");
const tall = ["#EXTM3U", variant(1080, 1920, "avc1.640028", 4000000), variant(720, 1280, "avc1.4D401F", 2000000)].join("\n");
check("a tall 720x1280 counts as 720p", url(narrowPlaylist(tall, 720)) === "https://v/720x1280-avc1-2000000");
check("no pictures gives null", narrowPlaylist("#EXTM3U\n", 1080) === null);
console.log(failed ? `\n${failed} failed` : "\nAll passed");
process.exit(failed ? 1 : 0);
