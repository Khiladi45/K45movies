/**
 * Regression test for src/lib/providerScheduler.ts: user-facing provider calls
 * (getStream/getMeta/...) must never wait behind background home-row loads.
 *
 *   node tests/provider-scheduler.regression.test.cjs
 */
const path = require("path");
const esbuild = require("esbuild");

const ROOT = path.join(__dirname, "..");
const out = esbuild.buildSync({
  entryPoints: [path.join(ROOT, "src/lib/providerScheduler.ts")],
  bundle: true,
  write: false,
  format: "cjs",
  platform: "node",
});
const mod = { exports: {} };
new Function("module", "exports", out.outputFiles[0].text)(mod, mod.exports);
const { scheduleProviderCall, priorityOf } = mod.exports;

const failures = [];
const check = (label, ok, detail) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}${!ok && detail ? ` — ${detail}` : ""}`);
  if (!ok) failures.push(label);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  check("home rows are background", priorityOf("getPosts") === "background" && priorityOf("catalog") === "background");
  check("play/details/search are user calls",
    ["getStream", "getMeta", "getEpisodes", "getSearchPosts"].every((m) => priorityOf(m) === "user"));

  // 1. At most 3 background calls run at once, in request order.
  const events = [];
  let running = 0;
  let peak = 0;
  const bg = (id, ms) =>
    scheduleProviderCall("getPosts", async () => {
      running++;
      peak = Math.max(peak, running);
      events.push(`start ${id}`);
      await sleep(ms);
      running--;
      return id;
    });
  const rows = [1, 2, 3, 4, 5, 6].map((id) => bg(id, 40));
  await sleep(5);
  check("background concurrency is capped at 3", peak === 3, `peak ${peak}`);

  // 2. A user call starts at once even with rows queued, and blocks new rows.
  let streamStartedAt = null;
  const t0 = Date.now();
  const stream = scheduleProviderCall("getStream", async () => {
    streamStartedAt = Date.now() - t0;
    events.push("start stream");
    await sleep(60);
    return "stream";
  });
  check("user call starts immediately", streamStartedAt !== null && streamStartedAt < 5, `started at ${streamStartedAt}`);
  await stream;
  const afterStream = events.indexOf("start stream");
  const rowStartsBeforeStreamEnd = events.slice(afterStream + 1, events.indexOf("start 4"));
  check("no new background row starts while the user call runs", !rowStartsBeforeStreamEnd.some((e) => e.startsWith("start ")),
    JSON.stringify(events));
  const results = await Promise.all(rows);
  check("all rows still complete", results.join(",") === "1,2,3,4,5,6", results.join(","));
  const rowOrder = events.filter((e) => /^start \d$/.test(e)).map((e) => e.slice(6)).join(",");
  check("rows start in request order", rowOrder === "1,2,3,4,5,6", rowOrder);

  // 3. A queued row whose request is cancelled never runs.
  const blockers = [1, 2, 3].map((id) => bg(`b${id}`, 30));
  const controller = new AbortController();
  let ranCancelled = false;
  const cancelled = scheduleProviderCall("getPosts", async () => { ranCancelled = true; }, controller.signal);
  controller.abort();
  let rejected = false;
  try { await cancelled; } catch { rejected = true; }
  await Promise.all(blockers);
  await sleep(10);
  check("cancelled queued row is rejected", rejected);
  check("cancelled queued row never runs", !ranCancelled);

  console.log(`RESULT: ${failures.length ? `FAIL — ${failures.length} check(s)` : "PASS"}`);
  process.exit(failures.length ? 1 : 0);
})();
