/**
 * Regression test for selectPlaybackStreams (src/lib/streams.ts): playback
 * must not wait on a slow better-ranked server for more than a short grace
 * period once another server has answered "ok".
 *
 *   node tests/stream-selection.regression.test.cjs
 */
const esbuild = require("esbuild");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "k45-streams-"));
const stub = (name, text) => {
  const file = path.join(dir, name);
  fs.writeFileSync(file, text);
  return file;
};
const out = esbuild.buildSync({
  entryPoints: [path.join(ROOT, "src/lib/streams.ts")],
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
  alias: {
    "react-native": stub("rn.js", "module.exports = { Platform: { OS: 'android' } };"),
    "@/services/SandboxManager": stub("sm.js", "module.exports = { DEFAULT_UA: 'test-ua' };"),
  },
});
const mod = { exports: {} };
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, require);
fs.rmSync(dir, { recursive: true, force: true });
const { selectPlaybackStreams } = mod.exports;

const failures = [];
const check = (label, ok, detail) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(label);
};

// Each host answers after its own delay with its own status.
let behaviour = {};
globalThis.fetch = (url, init = {}) =>
  new Promise((resolve, reject) => {
    const host = new URL(url).host;
    const { delay, status } = behaviour[host] || { delay: 10, status: 200 };
    const timer = setTimeout(
      () => resolve(new Response(null, { status, headers: { "content-type": "video/mp4" } })),
      delay,
    );
    init.signal?.addEventListener("abort", () => {
      clearTimeout(timer);
      reject(new Error("aborted"));
    });
  });

const streams = (hosts) =>
  hosts.map((host, i) => ({ server: `S${i}`, link: `https://${host}/video${i}.mp4`, type: "mp4", quality: "1080" }));

(async () => {
  // 1. Slow better-ranked server, fast ok lower-ranked one: start within grace.
  behaviour = {
    "slow.example": { delay: 2500, status: 200 },
    "fast.example": { delay: 100, status: 200 },
  };
  let t = Date.now();
  let sel = await selectPlaybackStreams(streams(["slow.example", "fast.example"]), { budgetMs: 3000, probeTimeoutMs: 2600 });
  let took = Date.now() - t;
  check("does not wait for a slow better-ranked server", took < 1200, `${took}ms`);
  check("starts on the server that answered ok", sel.streams[sel.startIndex].link.includes("fast.example"), sel.streams[sel.startIndex].link);

  // 2. Better-ranked server answers within the grace period: it still wins.
  behaviour = {
    "first.example": { delay: 400, status: 200 },
    "second.example": { delay: 50, status: 200 },
  };
  sel = await selectPlaybackStreams(streams(["first.example", "second.example"]), { budgetMs: 3000, probeTimeoutMs: 2600 });
  check("better-ranked server inside the grace period is preferred", sel.streams[sel.startIndex].link.includes("first.example"), sel.streams[sel.startIndex].link);

  // 3. Fast failure of the top server: the next ok one starts right away.
  behaviour = {
    "dead.example": { delay: 50, status: 404 },
    "good.example": { delay: 120, status: 200 },
  };
  t = Date.now();
  sel = await selectPlaybackStreams(streams(["dead.example", "good.example"]), { budgetMs: 3000, probeTimeoutMs: 2600 });
  took = Date.now() - t;
  check("a failed top server is skipped", sel.streams[sel.startIndex].link.includes("good.example"));
  check("no grace wait when nothing better is pending", took < 500, `${took}ms`);

  if (failures.length) {
    console.log(`\n${failures.length} check(s) failed`);
    process.exit(1);
  }
  console.log("\nAll stream selection checks passed");
  process.exit(0);
})();
