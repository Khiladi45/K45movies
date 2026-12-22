/**
 * Regression test for prepareDownloadStreams (src/lib/mux.ts): video-only
 * files must carry an audio companion (or be dropped), audio-only files are
 * never offered on their own, and video-only HLS variants are dropped.
 *
 *   node tests/download-streams.regression.test.cjs
 */
const esbuild = require("esbuild");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "k45-dlstreams-"));
const stub = (name, text) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, text);
  return file;
};
const rnStub = (withMux) =>
  stub(
    `rn-${withMux}.js`,
    `module.exports = { Platform: { OS: 'android' }, NativeModules: ${
      withMux ? "{ K45Mux: { mux: async () => 1 } }" : "{}"
    } };`,
  );
const load = (withMux) => {
  const entry = stub(
    `entry-${withMux}.ts`,
    `export { prepareDownloadStreams } from ${JSON.stringify(path.join(ROOT, "src/lib/mux.ts"))};
     export { normalizeStreams } from ${JSON.stringify(path.join(ROOT, "src/lib/streams.ts"))};`,
  );
  const out = esbuild.buildSync({
    entryPoints: [entry],
    bundle: true,
    write: false,
    format: "cjs",
    platform: "node",
    alias: {
      "react-native": rnStub(withMux),
      "@/services/SandboxManager": stub("sm.js", "module.exports = { DEFAULT_UA: 'ua' };"),
    },
  });
  const mod = { exports: {} };
  new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, require);
  return mod.exports;
};

const failures = [];
const check = (label, ok, detail) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(label);
};

// The shape the YouTube provider returns.
const youtube = [
  { server: "YouTube HLS (Auto)", link: "https://yt/master.m3u8", type: "m3u8", quality: "auto" },
  { server: "YouTube HLS 1080p", link: "https://yt/1080.m3u8", type: "m3u8", quality: "1080", tag: "HLS variant \u2022 Video only" },
  { server: "YouTube (360p MP4)", link: "https://yt/360.mp4", type: "mp4", quality: "360", tag: "Audio + Video" },
  { server: "YouTube 1080p avc1 (video)", link: "https://yt/v1080avc.mp4", type: "mp4", quality: "1080", kind: "video", codec: "avc1" },
  { server: "YouTube 1080p av01 (video)", link: "https://yt/v1080av1.mp4", type: "mp4", quality: "1080", kind: "video", codec: "av01" },
  { server: "YouTube audio 50k (opus)", link: "https://yt/a50.m4a", type: "mp4", quality: "audio", kind: "audio", codec: "opus", bitrate: 50 },
  { server: "YouTube audio 128k (mp4a)", link: "https://yt/a128.m4a", type: "mp4", quality: "audio", kind: "audio", codec: "mp4a", bitrate: 128 },
  { server: "YouTube audio 48k (mp4a)", link: "https://yt/a48.m4a", type: "mp4", quality: "audio", kind: "audio", codec: "mp4a", bitrate: 48 },
];

{
  const { prepareDownloadStreams, normalizeStreams } = load(true);
  const out = prepareDownloadStreams(normalizeStreams(youtube));
  const links = out.map((s) => s.link);
  check("audio-only files are not offered", !links.some((l) => l.endsWith(".m4a")), links.join(", "));
  check("video-only HLS variant is dropped", !links.includes("https://yt/1080.m3u8"));
  check("master HLS and muxed MP4 stay", links.includes("https://yt/master.m3u8") && links.includes("https://yt/360.mp4"));
  const avc = out.find((s) => s.link === "https://yt/v1080avc.mp4");
  check("avc1 video-only gets the best AAC audio", avc?.companionAudio?.link === "https://yt/a128.m4a", JSON.stringify(avc?.companionAudio));
  check("av01 video-only is dropped (no MP4 mux on most devices)", !links.includes("https://yt/v1080av1.mp4"));
  const plain = out.find((s) => s.link === "https://yt/360.mp4");
  check("muxed MP4 has no companion", !plain?.companionAudio);
}

{
  const { prepareDownloadStreams, normalizeStreams } = load(false);
  const links = prepareDownloadStreams(normalizeStreams(youtube)).map((s) => s.link);
  check("without the native muxer, video-only files are dropped", !links.some((l) => l.includes("/v1080")), links.join(", "));
}

{
  const { prepareDownloadStreams, normalizeStreams } = load(true);
  const onlyVideo = youtube.filter((s) => s.kind === "video");
  const out = prepareDownloadStreams(normalizeStreams(onlyVideo));
  check("video-only with no audio anywhere is dropped", out.length === 0, String(out.length));
}

fs.rmSync(dir, { recursive: true, force: true });
if (failures.length) {
  console.log(`\n${failures.length} failed`);
  process.exit(1);
}
console.log("\nall passed");
