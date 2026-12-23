/**
 * Regression test for the DASH manifests the YouTube player starts from
 * (src/YouTube/manifest.ts): the wanted height or the next lower one, one
 * codec per manifest, and well-formed XML.
 *
 *   node tests/youtube-manifest.regression.test.cjs
 */
const esbuild = require("esbuild");
const path = require("path");

const out = esbuild.buildSync({
  entryPoints: [path.join(__dirname, "..", "src/YouTube/manifest.ts")],
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
});
const mod = { exports: {} };
new Function("module", "exports", out.outputFiles[0].text)(mod, mod.exports);
const { buildManifest, codecOrder, dashLabels, nearestLabel } = mod.exports;

let failed = 0;
const check = (label, ok) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed += 1;
};

const video = (itag, codecs, label, bitrate) => ({
  itag, mime: codecs.startsWith("avc1") ? "video/mp4" : "video/webm", codecs, bitrate,
  width: Math.round((label * 16) / 9), height: label, fps: 30, label,
  init: [0, 700], index: [701, 1500], duration: 212.09,
  url: `https://example.test/v?itag=${itag}&a=1&b=2`,
});
const audio = (itag, mime, codecs, bitrate) => ({
  itag, mime, codecs, bitrate, sampleRate: 44100, channels: 2,
  init: [0, 600], index: [601, 900], duration: 212.1, url: `https://example.test/a?itag=${itag}&c=3`,
});
const parts = [
  video(137, "avc1.640028", 1080, 4e6),
  video(136, "avc1.4d401f", 720, 2e6),
  video(313, "vp9", 2160, 16e6),
  video(248, "vp9", 1080, 2.6e6),
  video(337, "vp09.02.51.10.01.09.16.09.00", 4320, 40e6),
  audio(140, "audio/mp4", "mp4a.40.2", 130000),
  audio(251, "audio/webm", "opus", 160000),
];

check("HDR-only heights are not offered", dashLabels(parts).join() === "2160,1080,720");
check("the wanted height is used when it exists", nearestLabel([720, 2160, 1080], 1080) === 1080);
check("otherwise the next lower one", nearestLabel([720, 2160, 1080], 1440) === 1080);
check("otherwise the lowest there is", nearestLabel([720, 1080], 360) === 720);
check("no heights means adaptive", nearestLabel([], 1080) === 0);

const pinned = buildManifest(parts, codecOrder(1080)[0], 1080);
check("a fixed height holds exactly one video", (pinned.match(/<Representation id="(?!140)/g) || []).length === 1);
check("1080p prefers VP9", pinned.includes('id="248"'));
check("720p prefers H.264", buildManifest(parts, codecOrder(720)[0], 720).includes('id="136"'));
check("AAC sound is used", pinned.includes('id="140"') && !pinned.includes('id="251"'));
check("links are escaped", pinned.includes("&amp;a=1") && !/&(?!amp;)/.test(pinned));
check("byte ranges are written", pinned.includes('indexRange="701-1500"') && pinned.includes('range="0-700"'));
check("the longest track sets the length", pinned.includes('mediaPresentationDuration="PT212.100S"'));
const auto = buildManifest(parts, "avc1", 0);
check("adaptive holds every height of one codec", auto.includes('id="137"') && auto.includes('id="136"') && !auto.includes('id="248"'));
check("a missing codec gives nothing", buildManifest(parts, "av01", 1080) === null);
check("no sound gives nothing", buildManifest(parts.slice(0, 3), "avc1", 1080) === null);

console.log(failed ? `\n${failed} failed` : "\nAll passed");
process.exit(failed ? 1 : 0);
