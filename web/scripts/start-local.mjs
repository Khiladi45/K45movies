import { spawn } from "node:child_process";
import { existsSync } from "node:fs";

if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const incoming = process.argv.slice(2);
const development = incoming[0] === "--dev";
if (development) incoming.shift();
const forwarded = [];
let requestedPort = process.env.PORT || "3000";
for (let index = 0; index < incoming.length; index++) {
  const argument = incoming[index];
  if (argument === "--hostname" || argument === "-H") {
    const host = incoming[++index];
    if (!["localhost", "127.0.0.1"].includes(host)) throw new Error("Local video playback requires a loopback host. Use 127.0.0.1.");
  } else if (argument.startsWith("--hostname=")) {
    if (!["localhost", "127.0.0.1"].includes(argument.slice(11))) throw new Error("Local video playback requires a loopback host. Use 127.0.0.1.");
  } else if (argument === "--port" || argument === "-p") requestedPort = incoming[++index];
  else if (argument.startsWith("--port=")) requestedPort = argument.slice(7);
  else forwarded.push(argument);
}
const port = Number(requestedPort);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("PORT must be between 1 and 65535.");
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", development ? "dev" : "start", ...forwarded, "--hostname", "127.0.0.1", "--port", String(port)], {
  env: { ...process.env, K45_LOCAL_VIDEOS: "1", K45_DOH: process.env.K45_DOH ?? "1" }, stdio: "inherit",
});
child.on("error", (error) => { console.error(error.message); process.exitCode = 1; });
child.on("exit", (status) => { process.exitCode = status ?? 1; });
