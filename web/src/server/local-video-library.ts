import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { open, readFile, readdir, realpath, rename, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, relative, resolve } from "node:path";
import { Readable } from "node:stream";
import type { LocalVideo, LocalVideoInfo } from "../lib/local-video-types";
import { byteRange, insideRoot, LocalVideoError, videoMetadata } from "./local-video-utils";
import { mediaTool } from "./local-video-tools";

const videos = new Set([".mp4", ".mkv", ".webm", ".m4v", ".mov", ".avi", ".ts", ".m2ts"]);
const subtitles = new Set([".srt", ".vtt", ".ass", ".ssa"]);
const configFile = () => resolve(/* turbopackIgnore: true */ process.env.K45_LOCAL_CONFIG_FILE || ".local-videos.json");
type Config = { root: string; key: string };

export async function localConfig(): Promise<Config | undefined> {
  try {
    const config = JSON.parse(await readFile(/* turbopackIgnore: true */ configFile(), "utf8"));
    if (typeof config.root !== "string" || typeof config.key !== "string" || config.key.length !== 64) throw new Error("Invalid configuration");
    return config;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
    throw new LocalVideoError("Could not read the saved movie folder. Check the local configuration file.", 500);
  }
}

export async function chooseFolder(input: unknown) {
  if (typeof input !== "string" || !isAbsolute(input) || input.length > 4096 || input.includes("\0") || /^[/\\]{2}/.test(input)) {
    throw new LocalVideoError("Enter an absolute folder path on this computer, such as D:\\Movies.");
  }
  const root = await realpath(input).catch(() => { throw new LocalVideoError("That folder does not exist or cannot be read.", 404); });
  if (!(await stat(root)).isDirectory()) throw new LocalVideoError("Choose a folder, rather than an individual file.");
  await readdir(root);
  const previous = await localConfig();
  const config: Config = { root, key: previous?.root === root ? previous.key : randomBytes(32).toString("hex") };
  const temporary = configFile() + "." + randomBytes(8).toString("hex") + ".tmp";
  await writeFile(temporary, JSON.stringify(config), { mode: 0o600 });
  await rename(temporary, configFile());
  return listFolder();
}

function fileId(config: Config, file: string) {
  const encoded = Buffer.from(relative(config.root, file)).toString("base64url");
  return encoded + "." + createHmac("sha256", config.key).update(encoded).digest("base64url");
}

export async function resolveLocalFile(id: string, allowSubtitle = false) {
  const config = await localConfig();
  if (!config) throw new LocalVideoError("Choose your movie folder in Local Videos first.", 409);
  const [encoded, signature, extra] = id.split(".");
  if (!encoded || !signature || extra || id.length > 12000) throw new LocalVideoError("Invalid local file identifier.", 403);
  const expected = createHmac("sha256", config.key).update(encoded).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new LocalVideoError("The movie folder changed. Refresh Local Videos and open the file again.", 403);
  const path = resolve(config.root, Buffer.from(encoded, "base64url").toString("utf8"));
  if (!insideRoot(config.root, path)) throw new LocalVideoError("This file is outside the movie folder.", 403);
  const file = await realpath(path).catch(() => { throw new LocalVideoError("The file was moved or deleted. Refresh Local Videos.", 404); });
  if (!insideRoot(config.root, file)) throw new LocalVideoError("Links to files outside the movie folder are blocked.", 403);
  const extension = extname(file).toLowerCase();
  if (!videos.has(extension) && !(allowSubtitle && subtitles.has(extension))) throw new LocalVideoError("This file type is not supported.", 415);
  const details = await stat(file);
  if (!details.isFile()) throw new LocalVideoError("The selected entry is not a file.", 404);
  return { file, details, config };
}

export async function listFolder() {
  const config = await localConfig();
  if (!config) return { folder: "", files: [] as LocalVideo[], truncated: false };
  const files: LocalVideo[] = [];
  let visited = 0;
  let truncated = false;
  async function walk(folder: string, depth: number) {
    if (depth > 8 || visited >= 10000 || files.length >= 3000) { truncated = true; return; }
    const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (++visited > 10000 || files.length >= 3000) { truncated = true; break; }
      if (entry.isSymbolicLink() || entry.name.startsWith(".")) continue;
      const file = join(folder, entry.name);
      if (entry.isDirectory()) await walk(file, depth + 1);
      else if (entry.isFile() && videos.has(extname(entry.name).toLowerCase())) {
        const info = await stat(file).catch(() => undefined);
        if (info) files.push({ id: fileId(config!, file), name: entry.name, folder: relative(config!.root, folder), size: info.size, modified: info.mtimeMs });
      }
    }
  }
  await walk(config.root, 0);
  files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  return { folder: config.root, files, truncated };
}

const inspected = new Map<string, LocalVideoInfo>();
export async function inspectVideo(id: string, signal: AbortSignal): Promise<LocalVideoInfo> {
  const { file, details, config } = await resolveLocalFile(id);
  const key = `${id}:${details.size}:${details.mtimeMs}`;
  const saved = inspected.get(key);
  if (saved) return saved;
  const raw = await mediaTool("probe", ["-v", "error", "-protocol_whitelist", "file,pipe", "-show_format", "-show_streams", "-of", "json", file], signal, 4 * 1024 * 1024, 20000);
  const metadata = videoMetadata(JSON.parse(raw.toString("utf8")));
  const defaultAudio = (metadata.audio.find((track) => track.default) ?? metadata.audio[0])?.index ?? -1;
  const extension = extname(file).toLowerCase();
  const direct = ([".mp4", ".m4v", ".mov"].includes(extension) && metadata.videoCodec === "h264" && metadata.audio.every((track) => track.codec === "aac" || track.codec === "mp3")) ||
    (extension === ".webm" && ["vp8", "vp9", "av1"].includes(metadata.videoCodec) && metadata.audio.every((track) => ["opus", "vorbis"].includes(track.codec)));
  const stem = basename(file, extname(file)).toLowerCase();
  const externalSubtitles = (await readdir(dirname(file))).filter((name) => {
    const withoutExtension = basename(name, extname(name)).toLowerCase();
    return subtitles.has(extname(name).toLowerCase()) && (withoutExtension === stem || withoutExtension.startsWith(stem + "."));
  }).slice(0, 40).map((name) => ({ id: fileId(config, join(dirname(file), name)), label: name }));
  const result: LocalVideoInfo = { ...metadata, id, name: basename(file), folder: relative(config.root, dirname(file)), size: details.size, modified: details.mtimeMs,
    direct, defaultAudio, externalSubtitles };
  if (inspected.size >= 100) inspected.delete(inspected.keys().next().value!);
  inspected.set(key, result);
  return result;
}

export async function directVideo(id: string, request: Request) {
  const { file, details } = await resolveLocalFile(id);
  let range;
  try { range = byteRange(request.headers.get("range"), details.size); }
  catch { return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${details.size}` } }); }
  const { start, end } = range;
  const partial = request.headers.has("range");
  const extension = extname(file).toLowerCase();
  const headers = new Headers({ "Content-Type": extension === ".webm" ? "video/webm" : "video/mp4", "Accept-Ranges": "bytes",
    "Content-Length": String(Math.max(0, end - start + 1)), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" });
  if (partial) headers.set("Content-Range", `bytes ${start}-${end}/${details.size}`);
  if (request.method === "HEAD" || details.size === 0) return new Response(null, { status: partial ? 206 : 200, headers });
  const handle = await open(file, "r");
  const stream = handle.createReadStream({ start, end, autoClose: true, highWaterMark: 256 * 1024 });
  const abort = () => stream.destroy();
  if (request.signal.aborted) abort();
  else request.signal.addEventListener("abort", abort, { once: true });
  stream.once("close", () => request.signal.removeEventListener("abort", abort));
  return new Response(Readable.toWeb(stream) as ReadableStream<Uint8Array>, { status: partial ? 206 : 200, headers });
}
