#!/usr/bin/env node
/**
 * Writes the in-app update file for a new APK.
 *
 *   node scripts/publish-update.js <apk> <apkUrl> [--notes "line 1|line 2"] [--min <versionCode>]
 *
 * Reads versionCode / versionName from the APK itself (Android SDK aapt), so
 * the file always matches what users will install, then writes
 * ../K45movies-api/app/update.json. Commit and push that repo afterwards;
 * the app checks it at launch. See docs/app-updates.md.
 */
const fs = require("fs");
const os = require("os");
const path = require("path");
const { execFileSync } = require("child_process");

const args = process.argv.slice(2);
const flag = (name) => {
  const i = args.indexOf(name);
  if (i === -1) return undefined;
  const value = args[i + 1];
  args.splice(i, 2);
  return value;
};
const notes = flag("--notes");
const min = flag("--min");
const [apkPath, apkUrl] = args;

if (!apkPath || !apkUrl) {
  console.error('Usage: node scripts/publish-update.js <apk> <apkUrl> [--notes "a|b"] [--min <versionCode>]');
  process.exit(1);
}
if (!/^https:\/\//.test(apkUrl)) {
  console.error("apkUrl must be an https:// link users can download.");
  process.exit(1);
}

const sdk =
  process.env.ANDROID_HOME ||
  process.env.ANDROID_SDK_ROOT ||
  path.join(os.homedir(), "AppData", "Local", "Android", "Sdk");
const buildTools = path.join(sdk, "build-tools");
const versions = fs.existsSync(buildTools) ? fs.readdirSync(buildTools).sort() : [];
const exe = process.platform === "win32" ? "aapt2.exe" : "aapt2";
const aapt = versions.map((v) => path.join(buildTools, v, exe)).reverse().find(fs.existsSync);
if (!aapt) {
  console.error(`aapt2 not found under ${buildTools}. Set ANDROID_HOME.`);
  process.exit(1);
}

const badging = execFileSync(aapt, ["dump", "badging", apkPath], { encoding: "utf8" });
const pkg = badging.match(/package: name='([^']+)' versionCode='(\d+)' versionName='([^']*)'/);
if (!pkg) {
  console.error("Could not read the APK's version.");
  process.exit(1);
}
if (pkg[1] !== "com.k45movies.app") {
  console.error(`This APK is ${pkg[1]}, not com.k45movies.app.`);
  process.exit(1);
}

const update = {
  versionCode: Number(pkg[2]),
  versionName: pkg[3],
  apkUrl,
  sizeBytes: fs.statSync(apkPath).size,
  notes: notes ? notes.split("|").map((n) => n.trim()).filter(Boolean) : [],
  ...(min ? { minSupportedVersionCode: Number(min) } : {}),
  publishedAt: new Date().toISOString(),
};

const out = path.resolve(__dirname, "..", "..", "K45movies-api", "app", "update.json");
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, JSON.stringify(update, null, 2) + "\n");
console.log(`Wrote ${out}`);
console.log(update);
