import assert from "node:assert/strict";
import { test } from "node:test";
import { assertLocalRequest, byteRange, insideRoot, videoMetadata, vodPlaylist } from "../src/server/local-video-utils";

test("local videos accept loopback same-origin requests and reject cross-site access", () => {
  assert.doesNotThrow(() => assertLocalRequest(new Request("http://127.0.0.1:3200/api/local", { headers: { origin: "http://127.0.0.1:3200" } })));
  assert.doesNotThrow(() => assertLocalRequest(new Request("http://localhost:3200/api/local", { method: "POST", headers: { host: "127.0.0.1:3200", origin: "http://127.0.0.1:3200" } })));
  assert.throws(() => assertLocalRequest(new Request("http://localhost:3200/api/local", { headers: { host: "evil.example" } })));
  assert.throws(() => assertLocalRequest(new Request("https://example.com/api/local")));
  assert.throws(() => assertLocalRequest(new Request("http://127.0.0.1/api/local", { headers: { origin: "https://example.com" } })));
  assert.throws(() => assertLocalRequest(new Request("http://localhost/api/local", { headers: { "sec-fetch-site": "cross-site" } })));
  assert.throws(() => assertLocalRequest(new Request("http://localhost/api/local", { method: "POST" })));
});

test("local byte ranges support seeks, suffixes and HEAD sizes without reading a movie", () => {
  assert.deepEqual(byteRange("bytes=50-99", 1000), { start: 50, end: 99 });
  assert.deepEqual(byteRange("bytes=-50", 1000), { start: 950, end: 999 });
  assert.deepEqual(byteRange("bytes=990-", 1000), { start: 990, end: 999 });
  assert.deepEqual(byteRange(null, 1000), { start: 0, end: 999 });
  for (const invalid of ["bytes=1000-", "bytes=9-2", "bytes=0-1,4-5", "bytes=-0"]) assert.throws(() => byteRange(invalid, 1000));
});

test("real paths must stay inside the chosen folder", () => {
  assert.equal(insideRoot("/movies", "/movies/Film.mkv"), true);
  assert.equal(insideRoot("/movies", "/movies-other/Film.mkv"), false);
  assert.equal(insideRoot("/movies", "/secret.mkv"), false);
});

test("metadata retains audio languages and distinguishes text from image subtitles", () => {
  const meta = videoMetadata({ format: { duration: "19.5" }, streams: [
    { index: 0, codec_type: "video", codec_name: "h264", width: 1920, height: 1080 },
    { index: 1, codec_type: "audio", codec_name: "aac", tags: { language: "eng" }, disposition: { default: 1 } },
    { index: 2, codec_type: "audio", codec_name: "eac3", tags: { language: "tam", title: "Tamil" } },
    { index: 3, codec_type: "subtitle", codec_name: "subrip", tags: { language: "eng" } },
    { index: 4, codec_type: "subtitle", codec_name: "hdmv_pgs_subtitle" },
  ] });
  assert.equal(meta.duration, 19.5);
  assert.equal(meta.audio[0].default, true);
  assert.match(meta.audio[1].label, /Tamil/);
  assert.equal(meta.subtitles[0].supported, true);
  assert.equal(meta.subtitles[1].supported, false);
});

test("VOD playlists expose the complete seekable timeline including the final partial segment", () => {
  const manifest = vodPlaylist(13, (index) => `/segment/${index}`);
  assert.match(manifest, /#EXT-X-PLAYLIST-TYPE:VOD/);
  assert.match(manifest, /#EXTINF:1\.000,\n\/segment\/2/);
  assert.match(manifest, /#EXT-X-ENDLIST/);
});
