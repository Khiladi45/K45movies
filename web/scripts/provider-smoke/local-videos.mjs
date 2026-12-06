import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

const [output, dependencies, chrome] = process.argv.slice(2);
if (!output || !dependencies) throw Error("Pass OUTPUT.json PLAYWRIGHT_ROOT [CHROME_EXE].");
const site = process.env.K45_SMOKE_SITE_URL || "http://127.0.0.1:3217";
const localRequire = createRequire(new URL("../../package.json", import.meta.url));
const requireAudit = createRequire(join(dependencies, "package.json"));
const { chromium } = requireAudit("playwright");
const AxeBuilder = requireAudit("@axe-core/playwright").default;
const ffmpeg = localRequire("ffmpeg-static");
const work = await mkdtemp(join(tmpdir(), "k45-local-browser-"));
const root = join(work, "movies");
const results = [];
let browser;
let original;
try {
  await mkdir(dirname(output), { recursive: true });
  original = await (await fetch(site + "/api/local-videos")).json();
  await mkdir(root);
  await writeFile(join(root, "Movie.en.srt"), "1\n00:00:00,000 --> 00:00:35,000\nEmbedded subtitle verification\n");
  execFileSync(ffmpeg, ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=1920x1080:rate=24", "-f", "lavfi", "-i", "sine=frequency=440",
    "-f", "lavfi", "-i", "sine=frequency=660", "-i", join(root, "Movie.en.srt"), "-t", "36", "-map", "0:v", "-map", "1:a", "-map", "2:a", "-map", "3:s",
    "-c:v", "libx264", "-preset", "ultrafast", "-threads", "2", "-pix_fmt", "yuv420p", "-c:a", "aac", "-c:a:1", "eac3", "-c:s", "srt",
    "-metadata:s:a:0", "language=eng", "-metadata:s:a:1", "language=tam", "-metadata:s:s:0", "language=eng", join(root, "Movie.mkv")], { timeout: 120000 });
  execFileSync(ffmpeg, ["-v", "error", "-i", join(root, "Movie.mkv"), "-map", "0:v", "-map", "0:a:0", "-c", "copy", "-movflags", "+faststart", join(root, "Direct.mp4")]);
  execFileSync(ffmpeg, ["-v", "error", "-f", "lavfi", "-i", "testsrc2=size=320x180:rate=24", "-t", "8", "-c:v", "libx265", "-x265-params", "pools=1:frame-threads=1:log-level=error", join(root, "HEVC.mkv")]);
  browser = await chromium.launch({ executablePath: chrome, args: ["--autoplay-policy=no-user-gesture-required"] });
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 960 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.addInitScript(() => localStorage.setItem("k45-web-library", JSON.stringify({ version: 0,
      state: { installed: [], activeProvider: null, providersInitialized: true } })));
    await page.goto(site + "/local");
    await page.getByLabel("Movie folder").fill(root);
    await page.getByRole("button", { name: "Open folder", exact: true }).click();
    await page.getByRole("button", { name: /Direct\.mp4/ }).waitFor();
    const violations = (await new AxeBuilder({ page }).analyze()).violations.map((entry) => entry.id);
    assert.deepEqual(violations, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    const video = page.locator(".browser-player video");
    const playing = async (time = 0.2) => { try { await page.waitForFunction((time) => {
      const video = document.querySelector(".browser-player video");
      return video && video.videoWidth > 0 && video.currentTime >= time && !video.paused && !video.seeking && video.readyState >= 2;
    }, time, { timeout: 60000 }); } catch (error) {
      console.error(await page.locator("main").innerText());
      console.error(await page.locator(".browser-player").innerText().catch(() => "No player"));
      throw error;
    } };
    const close = () => page.getByRole("button", { name: "Close player", exact: true }).click();
    let start = performance.now();
    await page.getByRole("button", { name: /Direct\.mp4/ }).click();
    await playing();
    const directStartupMs = Math.round(performance.now() - start);
    assert.match(await video.evaluate((element) => element.currentSrc), /op=media/);
    start = performance.now();
    await video.evaluate((element) => { element.currentTime = 18; });
    await playing(18);
    const directSeekMs = Math.round(performance.now() - start);
    await page.waitForTimeout(4000);
    const directFrames = await video.evaluate((element) => {
      const quality = element.getVideoPlaybackQuality();
      return { total: quality.totalVideoFrames, dropped: quality.droppedVideoFrames };
    });
    await close();
    await page.getByRole("button", { name: /Direct\.mp4/ }).click();
    await playing(21.5);
    await close();
    start = performance.now();
    await page.getByRole("button", { name: /Movie\.mkv/ }).click();
    await playing();
    const mkvStartupMs = Math.round(performance.now() - start);
    await video.evaluate((element) => { element.pause(); element.dispatchEvent(new Event("error")); });
    await page.locator(".browser-player").getByRole("alert").waitFor();
    await page.getByRole("button", { name: "Refresh sources", exact: true }).click();
    await playing();
    await page.getByRole("button", { name: "Audio tracks", exact: true }).click();
    const audio = page.getByRole("list", { name: "Available audio tracks" });
    assert.equal(await audio.getByRole("button").count(), 2);
    await video.evaluate((element) => { element.currentTime = 18; });
    await playing(18);
    const audioResponse = page.waitForResponse((response) => response.url().includes("op=compatible") && response.url().includes("audio=2") && response.ok());
    start = performance.now();
    await audio.getByRole("button", { name: /tam.*EAC3/ }).click();
    await audioResponse;
    await playing(17.8);
    const audioSwitchMs = Math.round(performance.now() - start);
    assert.ok(audioSwitchMs < 10000, `Audio switching took ${audioSwitchMs} ms instead of resuming at the seek position.`);
    assert.equal(await audio.getByRole("button", { name: /tam.*EAC3/ }).getAttribute("aria-pressed"), "true");
    await page.getByRole("button", { name: "Captions", exact: true }).click();
    const subtitleResponse = page.waitForResponse((response) => response.url().includes("op=subtitle"));
    await page.getByRole("list", { name: "Subtitle track" }).getByRole("button", { name: /eng.*SUBRIP/ }).click();
    const subtitle = await subtitleResponse;
    assert.equal(subtitle.status(), 200, await subtitle.text());
    try { await page.waitForFunction(() => document.querySelector(".player-caption span")?.textContent?.trim() === "Embedded subtitle verification", null, { timeout: 5000 }); }
    catch (error) {
      console.error("Subtitle response", await subtitle.text());
      console.error("Video", await video.evaluate((element) => ({ time: element.currentTime, paused: element.paused, duration: element.duration })));
      console.error(await page.locator(".browser-player").innerText());
      throw error;
    }
    await page.getByLabel("Open SRT or VTT subtitles").setInputFiles({ name: "External.srt", mimeType: "text/plain", buffer: Buffer.from("1\n00:00:00,000 --> 00:00:35,000\nExternal subtitle verification\n") });
    await page.waitForFunction(() => document.querySelector(".player-caption span")?.textContent?.trim() === "External subtitle verification");
    await page.waitForTimeout(4000);
    const mkv1080Frames = await video.evaluate((element) => {
      const quality = element.getVideoPlaybackQuality();
      return { total: quality.totalVideoFrames, dropped: quality.droppedVideoFrames };
    });
    await page.getByRole("button", { name: "Quality", exact: true }).click();
    await page.getByRole("button", { name: "720p", exact: true }).click();
    await playing(17.8);
    assert.equal(await video.evaluate((element) => element.videoHeight), 720);
    await page.getByRole("button", { name: "Close panel" }).click();
    start = performance.now();
    await video.evaluate((element) => { element.currentTime = 30; });
    await playing(30);
    const mkvSeekMs = Math.round(performance.now() - start);
    await page.waitForTimeout(2000);
    const frames = await video.evaluate((element) => {
      const quality = element.getVideoPlaybackQuality();
      return { total: quality.totalVideoFrames, dropped: quality.droppedVideoFrames };
    });
    assert.ok(frames.total > 0);
    const playerViolations = (await new AxeBuilder({ page }).include(".browser-player").analyze()).violations.map((entry) => entry.id);
    assert.deepEqual(playerViolations, []);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    await page.getByRole("button", { name: "Quality", exact: true }).click();
    await page.screenshot({ path: join(dirname(output), `local-player-${width}.png`) });
    await close();
    await page.getByRole("button", { name: /HEVC\.mkv/ }).click();
    await playing();
    assert.equal(await video.evaluate((element) => element.videoWidth), 320);
    await close();
    assert.deepEqual(errors, []);
    results.push({ width, directStartupMs, directSeekMs, directFrames, mkvStartupMs, audioSwitchMs, mkvSeekMs, mkv1080Frames, mkv720Frames: frames, libraryAxe: violations, playerAxe: playerViolations,
      embeddedSubtitles: true, externalSubtitles: true, eac3AudioSwitch: true, hevcCompatibility: true, resolutionSwitch: true, resume: true, retryAfterFailure: true });
    console.log(results.at(-1));
    await context.close();
  }
  await writeFile(output, JSON.stringify({ browser: browser.version(), fixture: "36-second synthetic 1080p H.264 + AAC/E-AC-3 MKV, MP4 remux, and 8-second HEVC MKV", results }, null, 2) + "\n");
} finally {
  await browser?.close();
  if (original?.folder) await fetch(site + "/api/local-videos?op=folder", { method: "POST", headers: { origin: site, "Content-Type": "application/json" }, body: JSON.stringify({ folder: original.folder }) });
  await rm(work, { recursive: true, force: true });
}
