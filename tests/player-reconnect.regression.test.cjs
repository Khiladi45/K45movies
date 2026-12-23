/**
 * Regression test for src/player/reconnect.ts: a film survives repeated short
 * dropouts on the same server, at the same position.
 *
 *   node tests/player-reconnect.regression.test.cjs
 */
const esbuild = require("esbuild");
const path = require("path");
const out = esbuild.buildSync({
  entryPoints: [path.join(__dirname, "../src/player/reconnect.ts")],
  bundle: true, write: false, format: "cjs", platform: "node",
});
const mod = { exports: {} };
new Function("module", "exports", "require", out.outputFiles[0].text)(mod, mod.exports, require);
const { createReconnect, whenOnline, RECONNECT_DELAYS, HEALTHY_MS } = mod.exports;

let failed = 0;
const check = (label, ok) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failed += 1;
};
let now = 1000;
const play = (r, from, seconds) => {
  let news = 0;
  for (let i = 0; i <= seconds; i++, now += 1000) if (r.progress(from + i, now)) news += 1;
  return news;
};

(async () => {
  let r = createReconnect();
  check("a server that never played is not retried", r.next() === null);
  play(r, 2, 5);
  check("nor one that played a few seconds", r.next() === null);

  r = createReconnect();
  check("healthy playback is reported once", play(r, 2, 1800) === 1);
  check("a dropout after 30 minutes is retried", r.next() === RECONNECT_DELAYS[0]);
  check("at the same position", r.position() === 1802);
  r.progress(0, now);
  check("the reload's 0 does not lose it", r.position() === 1802);
  play(r, 1802, HEALTHY_MS / 1000 + 1);
  let all = true;
  for (let i = 0; i < 20; i++) {
    all = all && r.next() === RECONNECT_DELAYS[0];
    play(r, 2000 + i * 100, HEALTHY_MS / 1000 + 1);
  }
  check("so are twenty more", all);
  const tries = [];
  for (let d = r.next(); d !== null; d = r.next()) tries.push(d);
  check("a server that stays dead is given up", tries.join() === RECONNECT_DELAYS.join());
  r.reset();
  check("another server starts from scratch", r.next() === null && r.position() === 0);

  let asked = 0;
  check("waits for the internet", await whenOnline(async () => ++asked > 3, () => false, 5000, 5));
  check("gives up after the limit", !(await whenOnline(async () => false, () => false, 30, 5)));
  check("stops with the player", !(await whenOnline(async () => false, () => true, 5000, 5)));
  console.log(failed ? `\n${failed} failed` : "\nAll passed");
  process.exit(failed ? 1 : 0);
})();
