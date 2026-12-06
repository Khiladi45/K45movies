import { execFileSync } from "node:child_process";
import { test } from "node:test";

test("local library, range playback, subtitles, compatibility segments and access boundaries", () => {
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  execFileSync(process.execPath, ["--conditions=react-server", "--import", "tsx", "--test", "scripts/provider-smoke/local-video-server.mts"], {
    env, stdio: ["ignore", "pipe", "inherit"], timeout: 120000,
  });
});
