import { Alert } from "react-native";
import { Directory, File, FileMode, Paths } from "expo-file-system";
import * as Network from "expo-network";
import { providerApi } from "@/lib/providerApi";
import {
  normalizeStreams,
  PlayableStream,
  selectPlaybackStreams,
} from "@/lib/streams";
import { muxFragmentedMp4, type ByteSource } from "@/lib/mp4Mux";
import { DEFAULT_UA } from "@/services/SandboxManager";
import {
  DownloadDirectSource,
  DownloadJob,
  isActiveDownload,
  useDownloadsStore,
} from "@/store/useDownloadsStore";
import { usePreferencesStore } from "@/store/usePreferencesStore";
import { getPreferredLanguage } from "@/store/useLayoutStore";
import { normalizeLangCode } from "@/lib/languages";
import {
  appendFileNative,
  canMux,
  downloadNative,
  hasNativeDownload,
  muxAudioVideo,
  prepareDownloadStreams,
} from "@/lib/mux";

const MAX_CONCURRENT = 2;
const HLS_CONCURRENCY = 6;
const APP_DOWNLOAD_DIR = "k45-downloads";

const queue: string[] = [];
const running = new Set<string>();
const cancelRequested = new Set<string>();
const abortControllers = new Map<string, AbortController>();

export type StartResult = { ok: boolean; error?: string };

const hasHeader = (headers: Record<string, string>, name: string) =>
  Object.keys(headers).some((k) => k.toLowerCase() === name.toLowerCase());

const withUa = (headers?: Record<string, string>): Record<string, string> => {
  const copy: Record<string, string> = {};
  if (headers) {
    for (const [key, value] of Object.entries(headers)) {
      if (value != null) copy[key] = String(value);
    }
  }
  if (!hasHeader(copy, "user-agent")) copy["User-Agent"] = DEFAULT_UA;
  return copy;
};

const shortHash = (value: string) => {
  let hash = 5381;
  for (let i = 0; i < value.length; i++) {
    hash = ((hash << 5) + hash + value.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36).slice(0, 7);
};

// Only characters that are safe both as a file name and inside a file://
// URI: titles such as "Movie [HD] | 2024" used to fail at save time.
const sanitizeFileName = (name: string) =>
  name
    .replace(/[^A-Za-z0-9\u00C0-\uFFFF ._()-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 70) || "video";

const extFromUrl = (url: string): string | null => {
  const clean = url.split(/[?#]/)[0];
  const match = clean.match(/\.([a-zA-Z0-9]{2,5})$/);
  return match ? match[1].toLowerCase() : null;
};

const mimeForExt = (ext: string) => {
  switch (ext) {
    case "mp4":
    case "m4v":
      return "video/mp4";
    case "mkv":
      return "video/x-matroska";
    case "webm":
      return "video/webm";
    case "mov":
      return "video/quicktime";
    case "ts":
      return "video/mp2t";
    default:
      return "video/mp4";
  }
};

const isHls = (url: string, type?: string) =>
  type === "m3u8" || /\.m3u8($|\?)/i.test(url);

const resolveUrl = (base: string, relative: string): string => {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(relative)) return relative;
  try {
    return new URL(relative, base).toString();
  } catch {
    if (relative.startsWith("/")) {
      const match = base.match(/^(https?:\/\/[^/]+)/i);
      if (match) return match[1] + relative;
    }
    const baseDir = base.slice(0, base.lastIndexOf("/") + 1);
    return baseDir + relative;
  }
};

const abortError = () => {
  const error: any = new Error("Download cancelled");
  error.name = "AbortError";
  return error;
};

const assertNotAborted = (signal: AbortSignal) => {
  if (signal.aborted) throw abortError();
};

const delay = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) {
      reject(abortError());
      return;
    }
    const onAbort = () => {
      clearTimeout(timer);
      reject(abortError());
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });

// Keep provider errors in logs without leaking signed URLs or headers.
const safeErrorText = (error: any) =>
  String(error?.message || error || "Unknown error")
    .replace(/https?:\/\/\S+/gi, "<url>")
    .slice(0, 200);

const PROVIDER_STREAM_ATTEMPTS = 3;
const PROVIDER_RETRY_BASE_MS = 2000;

async function resolveProviderStreams(
  job: DownloadJob,
  id: string,
  signal: AbortSignal,
): Promise<any> {
  let lastError: any = null;
  for (let attempt = 1; attempt <= PROVIDER_STREAM_ATTEMPTS; attempt++) {
    try {
      const data = await providerApi.getStream(
        job.providerId,
        job.sourceLink || job.link,
        job.type || "movie",
      );
      assertNotAborted(signal);
      return data;
    } catch (error) {
      if (signal.aborted) throw error;
      lastError = error;
      console.warn(
        `[downloads] provider ${job.providerId || "unknown"} stream lookup failed ` +
          `(${attempt}/${PROVIDER_STREAM_ATTEMPTS}): ${safeErrorText(error)}`,
      );
      if (attempt === PROVIDER_STREAM_ATTEMPTS) break;
      useDownloadsStore.getState().patchJob(id, {
        status: "downloading",
        progress: 0,
      });
      await delay(PROVIDER_RETRY_BASE_MS * attempt, signal);
    }
  }
  throw new Error(
    `Could not reach this realm after ${PROVIDER_STREAM_ATTEMPTS} attempts: ${safeErrorText(
      lastError,
    )}`,
  );
}

const networkAllowsDownload = async (): Promise<StartResult> => {
  const prefs = usePreferencesStore.getState();
  if (!prefs.wifiOnlyDownloads) return { ok: true };
  try {
    const state = await Network.getNetworkStateAsync();
    if (
      state.isConnected !== false &&
      state.type === Network.NetworkStateType.WIFI
    ) {
      return { ok: true };
    }
  } catch {
    // Fall through to the honest error below.
  }
  return {
    ok: false,
    error:
      "Wi-Fi only downloads are enabled. Connect to Wi-Fi (or turn the setting off in Preferences) and try again.",
  };
};

const appDirectory = () => {
  const dir = new Directory(Paths.document, APP_DOWNLOAD_DIR);
  if (!dir.exists) dir.create({ intermediates: true });
  return dir;
};

const customDirectory = (uri?: string) => {
  if (!uri) {
    throw new Error(
      "No download folder is selected. Choose one in Profile → Preferences → Download location.",
    );
  }
  const dir = new Directory(uri);
  let exists = false;
  try {
    exists = dir.exists;
  } catch {
    exists = false;
  }
  if (!exists) {
    throw new Error(
      "The selected download folder is no longer accessible. Choose it again in Preferences.",
    );
  }
  return dir;
};

const isDirectoryReachable = (uri?: string | null): boolean => {
  if (!uri) return false;
  try {
    return new Directory(uri).exists;
  } catch {
    return false;
  }
};

const pickCustomFolder = async (): Promise<StartResult> => {
  try {
    const dir = await Directory.pickDirectoryAsync();
    if (!dir) {
      return { ok: false, error: "Download cancelled — no folder was selected." };
    }
    // Prove we can actually write here before trusting this folder.
    const probe = dir.createFile(
      `k45-write-test-${Date.now()}.txt`,
      "text/plain",
    );
    probe.write("ok");
    if (probe.exists) probe.delete();
    const prefs = usePreferencesStore.getState();
    prefs.setPreference("downloadDirectoryUri", dir.uri);
    prefs.setPreference("downloadLocation", "custom");
    prefs.setPreference("downloadLocationChosen", true);
    return { ok: true };
  } catch (e: any) {
    const cancelled = /cancel/i.test(`${e?.code ?? ""} ${e?.message ?? ""}`);
    return {
      ok: false,
      error: cancelled
        ? "Download cancelled — no folder was selected."
        : e?.message || "Could not use the selected folder.",
    };
  }
};

// The first download must never silently land in internal storage — ask
// where to save. Also re-asks when a previously picked folder was revoked.
const ensureDownloadLocation = async (): Promise<StartResult> => {
  const prefs = usePreferencesStore.getState();
  if (prefs.downloadLocationChosen) {
    if (
      prefs.downloadLocation === "custom" &&
      !isDirectoryReachable(prefs.downloadDirectoryUri)
    ) {
      // Access was revoked (folder deleted or permission withdrawn).
      prefs.setPreference("downloadLocationChosen", false);
    } else {
      return { ok: true };
    }
  }

  return new Promise((resolve) => {
    Alert.alert(
      "Choose download folder",
      "Pick where DragoFlix saves downloaded videos. You can change this anytime in Preferences.",
      [
        {
          text: "Choose folder",
          onPress: () => void pickCustomFolder().then(resolve),
        },
        {
          text: "App storage",
          onPress: () => {
            const current = usePreferencesStore.getState();
            current.setPreference("downloadLocation", "app");
            current.setPreference("downloadLocationChosen", true);
            resolve({ ok: true });
          },
        },
        {
          text: "Cancel",
          style: "cancel",
          onPress: () =>
            resolve({
              ok: false,
              error: "Download cancelled — no download location chosen.",
            }),
        },
      ],
    );
  });
};

const deleteQuietly = (file: File | null | undefined) => {
  if (!file) return;
  try {
    if (file.exists) file.delete();
  } catch {}
};

async function fetchText(
  url: string,
  headers: Record<string, string>,
  signal: AbortSignal,
) {
  const response = await fetch(url, { headers, signal });
  if (!response.ok) {
    throw new Error(`Playlist request failed (${response.status})`);
  }
  return response.text();
}

type HlsVariant = { url: string; bandwidth: number; audioGroup?: string };
type HlsAudioRendition = {
  url: string;
  groupId: string;
  language: string;
  name: string;
  isDefault: boolean;
};

const parseAttributes = (text: string): Record<string, string> => {
  const attrs: Record<string, string> = {};
  const regex = /([A-Z0-9-]+)=("([^"]*)"|[^,]*)/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(text)) !== null) {
    attrs[match[1].toUpperCase()] = match[3] ?? match[2];
  }
  return attrs;
};

function parseVariants(masterText: string, baseUrl: string): HlsVariant[] {
  const lines = masterText.split(/\r?\n/);
  const variants: HlsVariant[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("#EXT-X-STREAM-INF")) continue;
    const attrs = parseAttributes(line.slice(line.indexOf(":") + 1));
    const bandwidth = parseInt(attrs.BANDWIDTH || "0", 10);
    for (let j = i + 1; j < lines.length; j++) {
      const candidate = lines[j].trim();
      if (!candidate || candidate.startsWith("#")) continue;
      variants.push({
        url: resolveUrl(baseUrl, candidate),
        bandwidth,
        audioGroup: attrs.AUDIO || undefined,
      });
      break;
    }
  }
  return variants;
}

function parseAudioRenditions(
  masterText: string,
  baseUrl: string,
): HlsAudioRendition[] {
  const renditions: HlsAudioRendition[] = [];
  for (const raw of masterText.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.startsWith("#EXT-X-MEDIA:")) continue;
    const attrs = parseAttributes(line.slice("#EXT-X-MEDIA:".length));
    if ((attrs.TYPE || "").toUpperCase() !== "AUDIO" || !attrs.URI) continue;
    renditions.push({
      url: resolveUrl(baseUrl, attrs.URI),
      groupId: attrs["GROUP-ID"] || "",
      language: attrs.LANGUAGE || "",
      name: attrs.NAME || "",
      isDefault: (attrs.DEFAULT || "").toUpperCase() === "YES",
    });
  }
  return renditions;
}

/** The preferred audio language when set, else the default, else the first. */
const pickAudioRendition = (
  renditions: HlsAudioRendition[],
  groupId?: string,
): HlsAudioRendition | undefined => {
  const inGroup = groupId
    ? renditions.filter((r) => r.groupId === groupId)
    : renditions;
  const pool = inGroup.length > 0 ? inGroup : renditions;
  const preferred = getPreferredLanguage();
  const byLanguage = preferred
    ? pool.find(
        (r) =>
          normalizeLangCode(r.language) === preferred ||
          normalizeLangCode(r.name.replace(/^\s*\d+\.\s*/, "")) === preferred,
      )
    : undefined;
  return byLanguage || pool.find((r) => r.isDefault) || pool[0];
};

const pickVariant = (
  variants: HlsVariant[],
  quality: "best" | "smallest",
): HlsVariant => {
  const sorted = [...variants].sort((a, b) => a.bandwidth - b.bandwidth);
  return quality === "smallest" ? sorted[0] : sorted[sorted.length - 1];
};

function parseMediaPlaylist(mediaText: string, baseUrl: string) {
  if (!/#EXT-X-ENDLIST/i.test(mediaText) && /#EXTINF/i.test(mediaText)) {
    throw new Error(
      "Live HLS streams cannot be downloaded. Choose a video-on-demand source.",
    );
  }
  if (
    /#EXT-X-(?:SESSION-)?KEY:[^#]*METHOD=(AES-128|SAMPLE-AES)/i.test(
      mediaText,
    )
  ) {
    throw new Error(
      "This stream is encrypted (AES-128/SAMPLE-AES), so it cannot be saved for offline playback.",
    );
  }
  if (/#EXT-X-BYTERANGE/i.test(mediaText)) {
    throw new Error(
      "This stream uses byte-range segments, which are not supported for offline download.",
    );
  }

  const initSegments: string[] = [];
  const mapRegex = /#EXT-X-MAP:([^\r\n]+)/gi;
  let mapMatch: RegExpExecArray | null;
  while ((mapMatch = mapRegex.exec(mediaText)) !== null) {
    const attrs = mapMatch[1];
    if (/BYTERANGE=/i.test(attrs)) {
      throw new Error(
        "This stream uses byte-range initialization segments, which are not supported for offline download.",
      );
    }
    const uri = attrs.match(/URI="([^"]+)"/i)?.[1];
    if (uri) initSegments.push(resolveUrl(baseUrl, uri));
  }
  if (initSegments.length > 1) {
    throw new Error(
      "This stream changes initialization segments mid-playback, which cannot be saved as one file.",
    );
  }

  const segments = mediaText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => resolveUrl(baseUrl, line));

  if (segments.length === 0) {
    throw new Error("This stream's playlist contains no downloadable segments.");
  }
  return { segments, initSegment: initSegments[0] || null };
}

async function downloadToFile(
  url: string,
  headers: Record<string, string>,
  destFile: File,
  jobId: string,
  controller: AbortController,
  onProgress?: (bytesWritten: number, totalBytes: number) => void,
) {
  if (hasNativeDownload()) {
    await downloadNative(url, headers, destFile.uri, controller.signal, onProgress);
    return;
  }
  const task = File.createDownloadTask(url, destFile, {
    headers,
    signal: controller.signal,
    onProgress: ({ bytesWritten, totalBytes }) => {
      onProgress?.(bytesWritten, totalBytes);
    },
  });
  try {
    await task.downloadAsync();
  } finally {
    task.release();
  }
}

type MediaPlaylist = ReturnType<typeof parseMediaPlaylist>;

/**
 * Downloads every segment of one media playlist (in parallel) and appends
 * them, in order, to `output`.
 */
async function downloadSegmentsTo(
  playlist: MediaPlaylist,
  output: File,
  tempDir: Directory,
  tag: string,
  headers: Record<string, string>,
  jobId: string,
  controller: AbortController,
  onSegment: (bytes: number) => void,
) {
  const { signal } = controller;
  const { segments, initSegment } = playlist;
  output.create();
  // Native append when the build has it; otherwise copy through JS.
  let handle: ReturnType<File["open"]> | null = null;
  const append = async (file: File): Promise<number> => {
    const size = file.size || 0;
    if (!handle && (await appendFileNative(file.uri, output.uri))) return size;
    handle = handle ?? output.open(FileMode.Append);
    const bytes = await file.bytes();
    handle.writeBytes(bytes);
    deleteQuietly(file);
    return bytes.byteLength;
  };

  let nextIndex = 0;
  let firstError: any = null;
  let appendChain: Promise<void> = Promise.resolve();

  try {
    if (initSegment) {
      const initFile = new File(tempDir, `${tag}-init`);
      await downloadToFile(initSegment, headers, initFile, jobId, controller);
      assertNotAborted(signal);
      onSegment(await append(initFile));
    }

    // Segments finish out of order; each append waits for the one before it.
    const pending: Promise<File | null>[] = [];
    const worker = async () => {
      while (nextIndex < segments.length) {
        if (firstError) return;
        try {
          assertNotAborted(signal);
        } catch (error) {
          firstError = firstError || error;
          return;
        }
        const index = nextIndex++;
        const segmentFile = new File(tempDir, `${tag}_${index}`);
        const download = downloadToFile(
          segments[index],
          headers,
          segmentFile,
          jobId,
          controller,
        ).then(
          () => segmentFile,
          (error) => {
            firstError = firstError || error;
            return null;
          },
        );
        pending[index] = download;
        appendChain = appendChain.then(async () => {
          const file = await pending[index];
          if (firstError || !file) return;
          onSegment(await append(file));
        });
        await download;
      }
    };

    const workerCount = Math.min(HLS_CONCURRENCY, segments.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    await appendChain;
    if (firstError) throw firstError;
    assertNotAborted(signal);
  } finally {
    try {
      (handle as ReturnType<File["open"]> | null)?.close();
    } catch {}
  }
  if (!output.exists || output.size <= 0) {
    throw new Error("The downloaded stream is empty.");
  }
}

/**
 * YouTube throttles a whole-file request to a crawl (~10 KB/s) but serves
 * 10 MB `range=` pieces at full speed, so its files are fetched in pieces,
 * several at a time, and joined in order. Size comes from the URL's `clen`.
 */
const GOOGLEVIDEO_CHUNK = 10 * 1024 * 1024;

const googleVideoSize = (url: string): number => {
  if (!/^https:\/\/[^/]*googlevideo\.com\//i.test(url)) return 0;
  const clen = url.match(/[?&]clen=(\d+)/)?.[1];
  return clen ? Number(clen) : 0;
};

/**
 * Downloads one file to `dest`, in parallel range pieces when the host needs
 * it. `onBytes` receives (written, total).
 */
async function downloadFileFast(
  url: string,
  headers: Record<string, string>,
  dest: File,
  jobId: string,
  controller: AbortController,
  onBytes?: (written: number, total: number) => void,
) {
  const size = googleVideoSize(url);
  // Pieces are joined with a file handle, which needs a plain file path
  // (not a folder the user picked through Android's document picker).
  // Even a file smaller than one piece needs the range= form: without it
  // YouTube throttles the whole request.
  if (size <= 0 || !dest.uri.startsWith("file:")) {
    await downloadToFile(url, headers, dest, jobId, controller, onBytes);
    return;
  }
  const segments: string[] = [];
  for (let start = 0; start < size; start += GOOGLEVIDEO_CHUNK) {
    const end = Math.min(start + GOOGLEVIDEO_CHUNK, size) - 1;
    segments.push(`${url}&range=${start}-${end}`);
  }
  const pieces = new Directory(Paths.cache, "k45-pieces", shortHash(dest.uri));
  if (pieces.exists) pieces.delete();
  pieces.create({ intermediates: true });
  let written = 0;
  try {
    await downloadSegmentsTo(
      { segments, initSegment: null },
      dest,
      pieces,
      "p",
      headers,
      jobId,
      controller,
      (bytes) => {
        written += bytes;
        onBytes?.(written, size);
      },
    );
  } finally {
    removeDirQuietly(pieces);
  }
  if ((dest.size || 0) !== size) {
    throw new Error("The download is incomplete. Please retry.");
  }
}

const newTempDir = (jobId: string) => {
  const tempDir = new Directory(Paths.cache, "k45-dl", shortHash(jobId));
  if (tempDir.exists) tempDir.delete();
  tempDir.create({ intermediates: true });
  return tempDir;
};

const removeDirQuietly = (dir: Directory | null | undefined) => {
  try {
    if (dir?.exists) dir.delete();
  } catch {}
};

/** Joins separately downloaded video and audio into `<tempDir>/merged.mp4`. */
async function joinTracks(
  video: File,
  audio: File,
  tempDir: Directory,
  jobId: string,
): Promise<File> {
  useDownloadsStore.getState().patchJob(jobId, { status: "saving", progress: 1 });
  const merged = new File(tempDir, "merged.mp4");
  deleteQuietly(merged);
  await muxAudioVideo(video.uri, audio.uri, merged.uri);
  deleteQuietly(video);
  deleteQuietly(audio);
  if (!merged.exists || merged.size <= 0) {
    throw new Error("Joining the video and audio produced an empty file.");
  }
  return merged;
}

async function downloadHls(
  url: string,
  headers: Record<string, string>,
  jobId: string,
  controller: AbortController,
  quality: "best" | "smallest",
): Promise<{ merged: File; tempDir: Directory; ext: "mp4" | "ts" }> {
  const { signal } = controller;

  let playlistUrl = url;
  let playlist = await fetchText(url, headers, signal);
  assertNotAborted(signal);

  let audioRendition: HlsAudioRendition | undefined;
  if (/#EXT-X-STREAM-INF/i.test(playlist)) {
    const variants = parseVariants(playlist, url);
    if (variants.length === 0) {
      throw new Error("This HLS stream has no downloadable variants.");
    }
    const variant = pickVariant(variants, quality);
    // Many sources (NetMirror among them) keep audio in its own playlist;
    // download it too and join the two into one MP4.
    audioRendition = pickAudioRendition(
      parseAudioRenditions(playlist, url),
      variant.audioGroup,
    );
    if (audioRendition && !canMux()) {
      throw new Error(
        "This video keeps its audio separate, and this app version cannot join them. Update the app and try again.",
      );
    }
    playlistUrl = variant.url;
    playlist = await fetchText(playlistUrl, headers, signal);
    assertNotAborted(signal);
  }

  const videoPlaylist = parseMediaPlaylist(playlist, playlistUrl);
  const audioPlaylist = audioRendition
    ? parseMediaPlaylist(
        await fetchText(audioRendition.url, headers, signal),
        audioRendition.url,
      )
    : null;
  assertNotAborted(signal);

  const total =
    videoPlaylist.segments.length + (audioPlaylist?.segments.length ?? 0);
  let done = 0;
  let bytesReceived = 0;
  const onSegment = (bytes: number) => {
    bytesReceived += bytes;
    done += 1;
    useDownloadsStore.getState().patchJob(jobId, {
      status: "merging",
      segmentsDone: Math.min(done, total),
      segmentsTotal: total,
      progress: Math.min(done / total, 1),
      bytesReceived,
    });
  };
  useDownloadsStore.getState().patchJob(jobId, {
    status: "merging",
    segmentsDone: 0,
    segmentsTotal: total,
    progress: 0,
  });

  const tempDir = newTempDir(jobId);
  try {
    const videoExt = videoPlaylist.initSegment ? "mp4" : "ts";
    const videoFile = new File(tempDir, `video.${videoExt}`);
    await downloadSegmentsTo(
      videoPlaylist,
      videoFile,
      tempDir,
      "v",
      headers,
      jobId,
      controller,
      onSegment,
    );

    if (!audioPlaylist) {
      return { merged: videoFile, tempDir, ext: videoExt };
    }

    const audioFile = new File(
      tempDir,
      `audio.${audioPlaylist.initSegment ? "mp4" : "ts"}`,
    );
    await downloadSegmentsTo(
      audioPlaylist,
      audioFile,
      tempDir,
      "a",
      headers,
      jobId,
      controller,
      onSegment,
    );
    assertNotAborted(signal);
    const merged = await joinTracks(videoFile, audioFile, tempDir, jobId);
    return { merged, tempDir, ext: "mp4" };
  } catch (error) {
    removeDirQuietly(tempDir);
    throw error;
  }
}

/**
 * Downloads a video-only file and its audio-only companion (YouTube's 720p+
 * formats) and joins them into one MP4.
 */
async function downloadWithCompanionAudio(
  video: { link: string; headers: Record<string, string> },
  audio: { link: string; headers: Record<string, string> },
  jobId: string,
  controller: AbortController,
): Promise<{ merged: File; tempDir: Directory }> {
  if (!canMux()) {
    throw new Error(
      "This video keeps its audio separate, and this app version cannot join them. Update the app and try again.",
    );
  }
  const tempDir = newTempDir(jobId);
  try {
    const parts = {
      video: { written: 0, total: 0 },
      audio: { written: 0, total: 0 },
    };
    const report = () => {
      const written = parts.video.written + parts.audio.written;
      const total = parts.video.total + parts.audio.total;
      useDownloadsStore.getState().patchJob(jobId, {
        status: "downloading",
        bytesReceived: written,
        bytesTotal: total,
        progress: total > 0 ? Math.min(written / total, 1) : 0,
      });
    };
    const videoFile = new File(
      tempDir,
      `video.${extFromUrl(video.link) || "mp4"}`,
    );
    const audioFile = new File(
      tempDir,
      `audio.${extFromUrl(audio.link) || "m4a"}`,
    );
    await Promise.all([
      downloadFileFast(video.link, video.headers, videoFile, jobId, controller, (w, t) => {
        parts.video = { written: w, total: t };
        report();
      }),
      downloadFileFast(audio.link, audio.headers, audioFile, jobId, controller, (w, t) => {
        parts.audio = { written: w, total: t };
        report();
      }),
    ]);
    assertNotAborted(controller.signal);
    ensureVerified(videoFile, parts.video.total);
    ensureVerified(audioFile, parts.audio.total);
    const merged = await joinTracks(videoFile, audioFile, tempDir, jobId);
    return { merged, tempDir };
  } catch (error) {
    removeDirQuietly(tempDir);
    throw error;
  }
}


const RANGE_CHUNK = 8 * 1024 * 1024;
const RANGE_AHEAD = 3;

/** Downloads `size` bytes of `url` in ranges (googlevideo throttles one big GET). */
async function downloadRanged(
  url: string,
  headers: Record<string, string>,
  size: number,
  dest: File,
  signal: AbortSignal,
  onBytes: (n: number) => void,
) {
  dest.create();
  const handle = dest.open(FileMode.Append);
  const total = Math.ceil(size / RANGE_CHUNK);
  const sep = url.includes("?") ? "&" : "?";
  const pending = new Map<number, Promise<Uint8Array>>();

  const fetchChunk = async (i: number): Promise<Uint8Array> => {
    const start = i * RANGE_CHUNK;
    const end = Math.min(size - 1, start + RANGE_CHUNK - 1);
    let lastError: any;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        assertNotAborted(signal);
        const response = await fetch(`${url}${sep}range=${start}-${end}`, { headers, signal });
        if (!response.ok) throw new Error(`Server returned ${response.status}`);
        const bytes = new Uint8Array(await response.arrayBuffer());
        if (bytes.byteLength !== end - start + 1) throw new Error("Short read");
        return bytes;
      } catch (error) {
        if (signal.aborted) throw error;
        lastError = error;
      }
    }
    throw lastError;
  };

  try {
    for (let i = 0; i < total; i++) {
      for (let j = i; j < Math.min(total, i + RANGE_AHEAD); j++) {
        if (!pending.has(j)) {
          const p = fetchChunk(j);
          p.catch(() => {});
          pending.set(j, p);
        }
      }
      const bytes = await pending.get(i)!;
      pending.delete(i);
      handle.writeBytes(bytes);
      onBytes(bytes.byteLength);
    }
  } finally {
    try {
      handle.close();
    } catch {}
  }
}

const readOnlyMode = () => (FileMode as any).ReadOnly ?? (FileMode as any).Read;

function fileSource(file: File): { source: ByteSource; close: () => void } {
  const handle: any = file.open(readOnlyMode());
  return {
    source: {
      size: file.size || 0,
      read: async (offset, length) => {
        handle.offset = offset;
        return handle.readBytes(length);
      },
    },
    close: () => {
      try {
        handle.close();
      } catch {}
    },
  };
}

/**
 * 1080p-4K YouTube files come as separate video and audio MP4s. Download both
 * (in parallel), then join them into one file without re-encoding.
 */
async function downloadMergedMp4(
  job: DownloadJob,
  jobId: string,
  controller: AbortController,
): Promise<{ merged: File; tempDir: Directory; ext: "mp4" }> {
  const { signal } = controller;
  const direct = job.direct!;
  const audio = direct.audio!;
  const videoSize = direct.size || 0;
  if (!videoSize || !audio.size) {
    throw new Error("The file size of this quality is unknown. Pick another quality.");
  }

  const tempDir = new Directory(Paths.cache, "k45-ymerge", shortHash(jobId));
  if (tempDir.exists) tempDir.delete();
  tempDir.create({ intermediates: true });

  const videoFile = new File(tempDir, "video.mp4");
  const audioFile = new File(tempDir, "audio.mp4");
  const merged = new File(tempDir, "merged.mp4");
  const grand = videoSize + audio.size;
  let received = 0;
  const report = (n: number) => {
    received += n;
    useDownloadsStore.getState().patchJob(jobId, {
      status: "downloading",
      bytesReceived: received,
      bytesTotal: grand,
      progress: (received / grand) * 0.9,
    });
  };

  try {
    await Promise.all([
      downloadRanged(direct.link, withUa(direct.headers), videoSize, videoFile, signal, report),
      downloadRanged(audio.link, withUa(audio.headers), audio.size, audioFile, signal, report),
    ]);
    assertNotAborted(signal);

    useDownloadsStore.getState().patchJob(jobId, { status: "merging", progress: 0.9 });
    merged.create();
    const out = merged.open(FileMode.Append);
    const v = fileSource(videoFile);
    const a = fileSource(audioFile);
    try {
      await muxFragmentedMp4(
        v.source,
        a.source,
        { write: (bytes) => out.writeBytes(bytes) },
        (ratio) =>
          useDownloadsStore.getState().patchJob(jobId, {
            status: "merging",
            progress: 0.9 + ratio * 0.1,
          }),
      );
    } finally {
      v.close();
      a.close();
      try {
        out.close();
      } catch {}
    }
    deleteQuietly(videoFile);
    deleteQuietly(audioFile);
    if (!merged.exists || merged.size <= 0) throw new Error("The joined file is empty.");
    return { merged, tempDir, ext: "mp4" };
  } catch (error) {
    try {
      if (tempDir.exists) tempDir.delete();
    } catch {}
    throw error;
  }
}

async function finalizeHls(
  merged: File,
  tempDir: Directory,
  ext: "mp4" | "ts",
  fileName: string,
  job: DownloadJob,
): Promise<File> {
  if (job.storage === "custom") {
    const dir = customDirectory(job.storageUri);
    const target = new File(tempDir, fileName);
    if (merged.uri !== target.uri) {
      deleteQuietly(target);
      await merged.move(target);
    }
    await target.copy(dir, { overwrite: true });
    deleteQuietly(target);
    const copied = dir
      .list()
      .find((entry): entry is File => entry.name === fileName);
    if (!copied) {
      throw new Error(
        "The file was downloaded but could not be placed in the selected folder.",
      );
    }
    return copied;
  }

  const dir = appDirectory();
  const target = new File(dir, fileName);
  deleteQuietly(target);
  await merged.move(target);
  return target;
}

const ensureVerified = (file: File, expectedBytes?: number) => {
  if (!file.exists) {
    throw new Error("The downloaded file could not be verified.");
  }
  const size = file.size || 0;
  if (size <= 0) {
    throw new Error("The downloaded file is empty.");
  }
  if (expectedBytes && expectedBytes > 0 && size < expectedBytes) {
    throw new Error(
      "The download is incomplete (file size does not match the server). Please retry.",
    );
  }
  return size;
};

type DownloadSource = {
  link: string;
  headers?: Record<string, string>;
  format?: string;
  audio?: { link: string; headers?: Record<string, string>; size?: number };
};

const MAX_SERVER_ATTEMPTS = 4;

/** Asks the provider again for the stream the user picked earlier. */
async function refreshDirectSource(
  job: DownloadJob,
  previous: DownloadDirectSource,
  id: string,
  signal: AbortSignal,
): Promise<DownloadDirectSource> {
  const data = await resolveProviderStreams(job, id, signal);
  const list = prepareDownloadStreams(
    normalizeStreams(Array.isArray(data) ? data : data ? [data] : []),
  );
  const sameKind = list.filter((s) => !!s.companionAudio === !!previous.audio);
  const match =
    list.find((s) => s.server === previous.server && (s.height || 0) === (previous.height || 0)) ||
    sameKind.find((s) => (s.height || 0) === (previous.height || 0)) ||
    list.find((s) => (s.height || 0) === (previous.height || 0));
  if (!match) return previous;
  return {
    link: match.link,
    headers: match.headers,
    format: match.format,
    server: match.server,
    height: match.height || undefined,
    size: Number(match.raw?.size) || undefined,
    audio: match.companionAudio
      ? {
          ...match.companionAudio,
          size: Number(match.companionAudio.size) || undefined,
        }
      : undefined,
  };
}

async function runJob(id: string) {
  const store = useDownloadsStore.getState();
  const job = store.jobs.find((item) => item.id === id);
  let controller: AbortController | null = null;
  let createdFile: File | null = null;
  let hlsTempDir: Directory | null = null;
  const prefs = usePreferencesStore.getState();

  const transfer = async (
    job: DownloadJob,
    chosen: DownloadSource,
    controller: AbortController,
  ) => {
    // Builds without the native muxer join YouTube's split files in JS; with
    // it, the companion-audio path below handles them (and HLS audio too).
    if (job.direct?.audio && !canMux()) {
      const result = await downloadMergedMp4(job, id, controller);
      hlsTempDir = result.tempDir;
      const label = job.direct.height ? `-${job.direct.height}p` : "";
      const fileName = `${sanitizeFileName(job.title)}${label}-${shortHash(job.link)}.mp4`;
      useDownloadsStore.getState().patchJob(id, { status: "saving", progress: 1 });
      const finalFile = await finalizeHls(result.merged, result.tempDir, "mp4", fileName, job);
      createdFile = finalFile;
      assertNotAborted(controller.signal);
      const size = ensureVerified(finalFile);
      useDownloadsStore.getState().patchJob(id, {
        status: "completed",
        progress: 1,
        bytesReceived: size,
        bytesTotal: size,
        fileUri: finalFile.uri,
        completedAt: Date.now(),
        error: undefined,
      });
      return;
    }

    const url = chosen.link;
    if (chosen.format === "dash") {
      throw new Error(
        "DASH/MPD streams are not supported for offline downloads.",
      );
    }

    const headers = withUa(chosen.headers);
    const hls = chosen.format === "hls" || isHls(url);
    const baseName = `${sanitizeFileName(job.title)}-${shortHash(job.link)}`;

    if (chosen.audio?.link) {
      const result = await downloadWithCompanionAudio(
        { link: url, headers },
        { link: chosen.audio.link, headers: withUa(chosen.audio.headers) },
        id,
        controller,
      );
      hlsTempDir = result.tempDir;
      const fileName = `${baseName}.mp4`;
      const finalFile = await finalizeHls(
        result.merged,
        result.tempDir,
        "mp4",
        fileName,
        job,
      );
      createdFile = finalFile;
      assertNotAborted(controller.signal);
      const size = ensureVerified(finalFile);
      useDownloadsStore.getState().patchJob(id, {
        status: "completed",
        progress: 1,
        bytesReceived: size,
        bytesTotal: size,
        fileUri: finalFile.uri,
        completedAt: Date.now(),
        error: undefined,
      });
    } else if (hls) {
      const result = await downloadHls(
        url,
        headers,
        id,
        controller,
        prefs.downloadQuality === "smallest" ? "smallest" : "best",
      );
      hlsTempDir = result.tempDir;
      const fileName = `${baseName}.${result.ext}`;

      useDownloadsStore.getState().patchJob(id, {
        status: "saving",
        progress: 1,
      });
      const finalFile = await finalizeHls(
        result.merged,
        result.tempDir,
        result.ext,
        fileName,
        job,
      );
      createdFile = finalFile;
      assertNotAborted(controller.signal);
      const size = ensureVerified(finalFile);
      useDownloadsStore.getState().patchJob(id, {
        status: "completed",
        progress: 1,
        bytesReceived: size,
        bytesTotal: size,
        fileUri: finalFile.uri,
        completedAt: Date.now(),
        error: undefined,
      });
    } else {
      const ext = extFromUrl(url) || "mp4";
      const fileName = `${baseName}.${ext}`;
      if (job.storage === "custom") {
        const dir = customDirectory(job.storageUri);
        createdFile = dir.createFile(fileName, mimeForExt(ext));
      } else {
        const dir = appDirectory();
        const target = new File(dir, fileName);
        deleteQuietly(target);
        createdFile = target;
      }

      await downloadFileFast(
        url,
        headers,
        createdFile,
        id,
        controller,
        (bytesWritten, totalBytes) => {
          useDownloadsStore.getState().patchJob(id, {
            status: "downloading",
            bytesReceived: bytesWritten,
            bytesTotal: totalBytes > 0 ? totalBytes : 0,
            progress: totalBytes > 0 ? bytesWritten / totalBytes : 0,
          });
        },
      );

      assertNotAborted(controller.signal);

      useDownloadsStore.getState().patchJob(id, {
        status: "saving",
        progress: 1,
      });
      const size = ensureVerified(createdFile);
      useDownloadsStore.getState().patchJob(id, {
        status: "completed",
        progress: 1,
        bytesReceived: size,
        bytesTotal: size,
        fileUri: createdFile.uri,
        completedAt: Date.now(),
        error: undefined,
      });
    }
  };

  try {
    if (!job || job.status !== "queued") return;

    const allowed = await networkAllowsDownload();
    if (!allowed.ok) {
      store.patchJob(id, {
        status: "error",
        error: allowed.error,
      });
      return;
    }

    controller = new AbortController();
    abortControllers.set(id, controller);
    if (cancelRequested.has(id)) controller.abort();
    store.patchJob(id, {
      status: "downloading",
      error: undefined,
      progress: 0,
      bytesReceived: 0,
      bytesTotal: 0,
      segmentsDone: undefined,
      segmentsTotal: undefined,
    });

    const signal = controller.signal;
    assertNotAborted(signal);

    let candidates: DownloadSource[];
    let direct = job.direct;
    if (direct?.link && job.refreshDirect) {
      // Provider links are signed and expire, so a retry asks for a fresh one.
      try {
        direct = await refreshDirectSource(job, direct, id, signal);
        store.patchJob(id, { direct });
      } catch (error) {
        if (signal.aborted) throw error;
      }
      store.patchJob(id, { refreshDirect: undefined });
    }
    if (direct?.link) {
      // The user picked this exact stream in the quality sheet; downloading it
      // directly avoids a second provider round-trip.
      candidates = [direct];
    } else {
      const data = await resolveProviderStreams(job, id, signal);
      const streams: any[] = Array.isArray(data) ? data : data ? [data] : [];
      // Pick a verified candidate instead of blindly using the first URL; this
      // also applies the best/smallest quality preference to separate-quality
      // servers. HLS variants are still selected inside downloadHls.
      const prepared = prepareDownloadStreams(normalizeStreams(streams));
      const selection = await selectPlaybackStreams(prepared.map((s) => ({ ...s.raw, link: s.link, companionAudio: s.companionAudio })), {
        preference:
          prefs.downloadQuality === "smallest" ? "lowest" : "highest",
        signal,
        budgetMs: 7000,
        includeDownloadOnly: true,
      });
      assertNotAborted(signal);
      const first = Math.max(0, selection.startIndex);
      candidates = [
        ...selection.streams.slice(first),
        ...selection.streams.slice(0, first),
      ]
        .slice(0, MAX_SERVER_ATTEMPTS)
        .map((picked) => ({
          link: picked.link,
          headers: picked.headers,
          format: picked.format,
          audio: picked.raw?.companionAudio,
        }));
      if (candidates.length === 0) {
        throw new Error("This realm returned no playable stream.");
      }
    }

    // A dead server should not fail the download while others still work.
    for (let index = 0; index < candidates.length; index++) {
      try {
        await transfer({ ...job, direct }, candidates[index], controller);
        return;
      } catch (error) {
        if (signal.aborted || index === candidates.length - 1) throw error;
        console.warn(
          `[downloads] server ${index + 1}/${candidates.length} failed: ${safeErrorText(error)}`,
        );
        deleteQuietly(createdFile);
        createdFile = null;
        removeDirQuietly(hlsTempDir);
        hlsTempDir = null;
        store.patchJob(id, {
          status: "downloading",
          progress: 0,
          bytesReceived: 0,
          bytesTotal: 0,
          segmentsDone: undefined,
          segmentsTotal: undefined,
        });
      }
    }
  } catch (error: any) {
    const cancelled = controller?.signal.aborted ?? false;
    if (cancelled) {
      const current = useDownloadsStore
        .getState()
        .jobs.find((item) => item.id === id);
      if (current?.status !== "completed") {
        useDownloadsStore.getState().patchJob(id, {
          status: "cancelled",
          error: undefined,
          progress: 0,
          bytesReceived: 0,
          bytesTotal: 0,
          fileUri: undefined,
          completedAt: undefined,
        });
      }
      deleteQuietly(createdFile);
    } else {
      console.warn(
        `[downloads] job ${id.slice(0, 24)} failed (${job?.providerId || "unknown"}): ${safeErrorText(
          error,
        )}`,
      );
      deleteQuietly(createdFile);
      useDownloadsStore.getState().patchJob(id, {
        status: "error",
        error: error?.message || "Download failed.",
        progress: 0,
      });
    }
  } finally {
    removeDirQuietly(hlsTempDir);
    abortControllers.delete(id);
    cancelRequested.delete(id);
    running.delete(id);
    pumpQueue();
  }
}

function pumpQueue() {
  while (running.size < MAX_CONCURRENT && queue.length > 0) {
    const id = queue.shift();
    if (!id || running.has(id)) continue;
    const job = useDownloadsStore.getState().jobs.find((item) => item.id === id);
    if (!job || job.status !== "queued") continue;
    running.add(id);
    void runJob(id).catch(() => {});
  }
}

const enqueue = (id: string) => {
  if (!queue.includes(id) && !running.has(id)) queue.push(id);
  pumpQueue();
};

type StartOptions = {
  link: string;
  title: string;
  providerId: string;
  type?: string;
  image?: string;
  /** Link to resolve streams from, when it differs from `link` (the job id). */
  sourceLink?: string;
  /** Stream picked in the quality sheet; downloaded without re-resolving. */
  stream?: PlayableStream;
  /** With a video-only `stream`: the audio-only file to join it with. */
  audioStream?: PlayableStream;
};

export async function startDownload(
  options: StartOptions,
): Promise<StartResult> {
  const id = options.link;
  const store = useDownloadsStore.getState();
  const existing = store.jobs.find((job) => job.id === id);

  if (existing) {
    if (existing.status === "completed") {
      return { ok: false, error: "This title is already downloaded." };
    }
    if (isActiveDownload(existing.status)) {
      return { ok: false, error: "This title is already being downloaded." };
    }
    return retryDownload(id);
  }

  const allowed = await networkAllowsDownload();
  if (!allowed.ok) return allowed;

  const located = await ensureDownloadLocation();
  if (!located.ok) return located;

  const prefs = usePreferencesStore.getState();
  const useCustom =
    prefs.downloadLocation === "custom" && !!prefs.downloadDirectoryUri;

  store.upsertJob({
    id,
    link: options.link,
    sourceLink: options.sourceLink,
    title: options.title,
    providerId: options.providerId,
    type: options.type,
    image: options.image,
    status: "queued",
    progress: 0,
    bytesReceived: 0,
    bytesTotal: 0,
    direct: options.stream
      ? {
          link: options.stream.link,
          headers: options.stream.headers,
          format: options.stream.format,
          server: options.stream.server,
          size: Number(options.stream.raw?.size) || undefined,
          height: options.stream.height || undefined,
          // An audio file picked alongside (YouTube layout), or the one the
          // quality sheet paired with a video-only file.
          audio:
            options.audioStream && Number(options.audioStream.raw?.size) > 0
              ? {
                  link: options.audioStream.link,
                  headers: options.audioStream.headers,
                  size: Number(options.audioStream.raw.size),
                }
              : options.stream.companionAudio
                ? {
                    ...options.stream.companionAudio,
                    size: Number(options.stream.companionAudio.size) || undefined,
                  }
                : undefined,
        }
      : undefined,
    storage: useCustom ? "custom" : "app",
    storageUri: useCustom ? prefs.downloadDirectoryUri! : undefined,
    createdAt: Date.now(),
  });
  enqueue(id);
  return { ok: true };
}

export async function retryDownload(id: string): Promise<StartResult> {
  const store = useDownloadsStore.getState();
  const job = store.jobs.find((item) => item.id === id);
  if (!job) return { ok: false, error: "Download not found." };
  if (job.status === "completed") {
    return { ok: false, error: "This title is already downloaded." };
  }
  if (isActiveDownload(job.status)) return { ok: true };

  const allowed = await networkAllowsDownload();
  if (!allowed.ok) {
    store.patchJob(id, { status: "error", error: allowed.error });
    return allowed;
  }

  store.patchJob(id, {
    status: "queued",
    refreshDirect: job.direct?.link ? true : undefined,
    error: undefined,
    progress: 0,
    bytesReceived: 0,
    bytesTotal: 0,
    segmentsDone: undefined,
    segmentsTotal: undefined,
    fileUri: undefined,
    completedAt: undefined,
  });
  enqueue(id);
  return { ok: true };
}

export function cancelDownload(id: string) {
  const index = queue.indexOf(id);
  if (index >= 0) queue.splice(index, 1);
  const store = useDownloadsStore.getState();
  const job = store.jobs.find((item) => item.id === id);
  if (!job || job.status === "completed" || job.status === "cancelled") return;

  if (running.has(id)) cancelRequested.add(id);
  abortControllers.get(id)?.abort();
  if (!running.has(id)) {
    cancelRequested.delete(id);
    store.patchJob(id, {
      status: "cancelled",
      error: undefined,
      progress: 0,
      bytesReceived: 0,
      bytesTotal: 0,
      fileUri: undefined,
    });
  }
}

export async function deleteDownload(id: string) {
  cancelDownload(id);
  const store = useDownloadsStore.getState();
  const job = store.jobs.find((item) => item.id === id);
  if (!job) return;

  if (job.fileUri) {
    try {
      const file = new File(job.fileUri);
      if (file.exists) file.delete();
    } catch {}
  }

  // Let an in-flight job finish tearing down its partial file before removal.
  if (running.has(id)) {
    await new Promise<void>((resolve) => setTimeout(() => resolve(), 250));
  }
  useDownloadsStore.getState().removeJob(id);
}

export function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  if (mb < 1) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}
