import { Alert } from "react-native";
import { Directory, File, FileMode, Paths } from "expo-file-system";
import * as Network from "expo-network";
import { providerApi } from "@/lib/providerApi";
import { PlayableStream, selectPlaybackStreams } from "@/lib/streams";
import { muxFragmentedMp4, type ByteSource } from "@/lib/mp4Mux";
import { DEFAULT_UA } from "@/services/SandboxManager";
import {
  DownloadJob,
  type DownloadTmdbRef,
  isActiveDownload,
  useDownloadsStore,
} from "@/store/useDownloadsStore";
import { usePreferencesStore } from "@/store/usePreferencesStore";

const MAX_CONCURRENT = 2;
const HLS_CONCURRENCY = 12;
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

const sanitizeFileName = (name: string) =>
  name
    .replace(/[\\/:*?"<>|#%&{}$!'@+`=\r\n]/g, " ")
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
        job.link,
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
    `Could not reach this provider after ${PROVIDER_STREAM_ATTEMPTS} attempts: ${safeErrorText(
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
      "Pick where K45 saves downloaded videos. You can change this anytime in Preferences.",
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

type HlsVariant = { url: string; bandwidth: number };

function parseVariants(masterText: string, baseUrl: string): HlsVariant[] {
  const lines = masterText.split(/\r?\n/);
  const variants: HlsVariant[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("#EXT-X-STREAM-INF")) continue;
    const bandwidth = parseInt(
      line.match(/BANDWIDTH=(\d+)/)?.[1] || "0",
      10,
    );
    for (let j = i + 1; j < lines.length; j++) {
      const candidate = lines[j].trim();
      if (!candidate || candidate.startsWith("#")) continue;
      variants.push({
        url: resolveUrl(baseUrl, candidate),
        bandwidth,
      });
      break;
    }
  }
  return variants;
}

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

/** Parallel connections for one plain video file (servers often cap each connection). */
const PARALLEL_PARTS = 8;
/** Smaller files are not worth splitting. */
const MIN_PARALLEL_BYTES = 24 * 1024 * 1024;
const COPY_CHUNK = 4 * 1024 * 1024;

const PART_ATTEMPTS = 3;

/**
 * Total size of the file behind `url`, or 0. Asks for one byte with a Range
 * GET and reads "Content-Range: bytes 0-0/TOTAL" as soon as the headers
 * arrive, then aborts — so a server that ignores ranges never sends the whole
 * file. (Many hosts refuse HEAD, so HEAD is not required.)
 */
function rangeSizeOf(url: string, headers: Record<string, string>, signal: AbortSignal): Promise<number> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(abortError());
    const xhr = new XMLHttpRequest();
    let settled = false;
    const finish = (size: number) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal.removeEventListener("abort", onAbort);
      try {
        xhr.abort();
      } catch {}
      resolve(size);
    };
    const onAbort = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        xhr.abort();
      } catch {}
      reject(abortError());
    };
    const timer = setTimeout(() => finish(0), 10000);
    signal.addEventListener("abort", onAbort);
    xhr.onreadystatechange = () => {
      if (xhr.readyState < 2) return; // HEADERS_RECEIVED
      if (xhr.status !== 206) return finish(0);
      const range = xhr.getResponseHeader("content-range") || "";
      const total = Number(range.split("/")[1]);
      finish(Number.isFinite(total) && total > 0 ? total : 0);
    };
    xhr.onerror = () => finish(0);
    xhr.open("GET", url);
    for (const [name, value] of Object.entries({ ...headers, Range: "bytes=0-0" })) {
      try {
        xhr.setRequestHeader(name, value);
      } catch {}
    }
    xhr.send();
  });
}

/**
 * Progress updates, at most ~3 a second per download. Every store update
 * re-renders the screens and saves the whole downloads list, so updating on
 * every network event (several per second per connection) slowed downloads.
 * Status changes (done, error, saving…) still go through patchJob directly.
 */
const PROGRESS_EVERY_MS = 350;
const lastProgressAt = new Map<string, number>();
const progressPatch = (id: string, patch: Partial<DownloadJob>) => {
  const now = Date.now();
  if (now - (lastProgressAt.get(id) || 0) < PROGRESS_EVERY_MS) return;
  lastProgressAt.set(id, now);
  useDownloadsStore.getState().patchJob(id, patch);
};

/** Lets the screen update between heavy synchronous file steps. */
const yieldToUi = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * Fast path for a plain file: PARALLEL_PARTS native downloads of byte ranges
 * into cache parts, then joined into `destFile`. Returns false (nothing
 * written) when the server does not really serve ranges, so the caller can
 * fall back to one normal download.
 */
async function downloadParallel(
  url: string,
  headers: Record<string, string>,
  destFile: File,
  jobId: string,
  controller: AbortController,
  onProgress: (bytesWritten: number, totalBytes: number) => void,
): Promise<boolean> {
  const { signal } = controller;
  const size = await rangeSizeOf(url, headers, signal);
  if (size < MIN_PARALLEL_BYTES) return false;

  const dir = new Directory(Paths.cache, "k45-parts");
  if (!dir.exists) dir.create({ intermediates: true });
  const key = shortHash(url + destFile.uri);

  // Make sure ranges are honoured (a server that ignores them would send the
  // whole file for every part).
  const probe = new File(dir, `${key}.probe`);
  deleteQuietly(probe);
  try {
    const task = File.createDownloadTask(url, probe, { headers: { ...headers, Range: "bytes=0-1023" }, signal });
    try {
      await task.downloadAsync();
    } finally {
      task.release();
    }
    if (!probe.exists || probe.size !== 1024) return false;
  } catch (error) {
    if (signal.aborted) throw error;
    return false;
  } finally {
    deleteQuietly(probe);
  }

  const partSize = Math.ceil(size / PARALLEL_PARTS);
  const parts = Array.from({ length: PARALLEL_PARTS }, (_, i) => {
    const start = i * partSize;
    const end = Math.min(size - 1, start + partSize - 1);
    return { file: new File(dir, `${key}.part${i}`), start, end, written: 0 };
  }).filter((p) => p.start <= p.end);
  const report = () => onProgress(parts.reduce((n, p) => n + p.written, 0), size);

  try {
    try {
      await Promise.all(
        parts.map(async (part) => {
          let lastError: any = null;
          for (let attempt = 1; attempt <= PART_ATTEMPTS; attempt++) {
            assertNotAborted(signal);
            deleteQuietly(part.file);
            part.written = 0;
            const task = File.createDownloadTask(url, part.file, {
              headers: { ...headers, Range: `bytes=${part.start}-${part.end}` },
              signal,
              onProgress: ({ bytesWritten }) => {
                part.written = bytesWritten;
                report();
              },
            });
            try {
              await task.downloadAsync();
              if (part.file.exists && part.file.size === part.end - part.start + 1) return;
              lastError = new Error("A download part came back incomplete.");
            } catch (error) {
              if (signal.aborted) throw error;
              lastError = error;
            } finally {
              task.release();
            }
            await delay(1000 * attempt, signal);
          }
          throw lastError || new Error("A download part failed.");
        }),
      );
    } catch (error) {
      if (signal.aborted) throw error;
      // Parts keep failing on this host: use one normal connection instead.
      return false;
    }
    assertNotAborted(signal);
    useDownloadsStore.getState().patchJob(jobId, { status: "saving", progress: 1 });

    // Join the parts in order.
    deleteQuietly(destFile);
    destFile.create();
    const out = destFile.open(FileMode.Append);
    try {
      for (const part of parts) {
        const input = part.file.open(readOnlyMode());
        try {
          let left = part.end - part.start + 1;
          input.offset = 0;
          while (left > 0) {
            assertNotAborted(signal);
            const bytes = input.readBytes(Math.min(COPY_CHUNK, left));
            if (!bytes.byteLength) throw new Error("Could not read a download part.");
            out.writeBytes(bytes);
            left -= bytes.byteLength;
            await yieldToUi();
          }
        } finally {
          input.close();
        }
        deleteQuietly(part.file);
      }
    } finally {
      out.close();
    }
    return true;
  } finally {
    for (const part of parts) deleteQuietly(part.file);
  }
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

  const isMaster = /#EXT-X-STREAM-INF/i.test(playlist);
  if (isMaster) {
    if (
      /#EXT-X-MEDIA:(?=[^\r\n]*TYPE=AUDIO)(?=[^\r\n]*URI=")/i.test(playlist)
    ) {
      throw new Error(
        "This HLS stream keeps audio in a separate playlist, so it cannot be saved as one offline file.",
      );
    }
    const variants = parseVariants(playlist, url);
    if (variants.length === 0) {
      throw new Error("This HLS stream has no downloadable variants.");
    }
    const variant = pickVariant(variants, quality);
    playlistUrl = variant.url;
    playlist = await fetchText(playlistUrl, headers, signal);
    assertNotAborted(signal);
  }

  const { segments, initSegment } = parseMediaPlaylist(playlist, playlistUrl);
  if (segments.length === 0) {
    throw new Error("This stream's playlist contains no downloadable segments.");
  }

  const ext: "mp4" | "ts" = initSegment ? "mp4" : "ts";
  const tempDir = new Directory(Paths.cache, "k45-hls", shortHash(jobId));
  if (tempDir.exists) tempDir.delete();
  tempDir.create({ intermediates: true });

  const merged = new File(tempDir, `merged.${ext}`);
  merged.create();
  const handle = merged.open(FileMode.Append);

  useDownloadsStore.getState().patchJob(jobId, {
    status: "merging",
    segmentsDone: 0,
    segmentsTotal: segments.length,
    progress: 0,
  });

  let bytesReceived = 0;
  let nextIndex = 0;
  let done = 0;
  let firstError: any = null;
  let appendChain: Promise<void> = Promise.resolve();

  const appendSegments = async () => {
    if (initSegment) {
      const initFile = new File(tempDir, `init-${shortHash(initSegment)}`);
      await downloadToFile(
        initSegment,
        headers,
        initFile,
        jobId,
        controller,
      );
      assertNotAborted(signal);
      handle.writeBytes(await initFile.bytes());
      bytesReceived += initFile.size || 0;
      deleteQuietly(initFile);
    }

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
        const segmentFile = new File(tempDir, `seg_${index}`);
        let segmentError: any = null;
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            deleteQuietly(segmentFile);
            await downloadToFile(segments[index], headers, segmentFile, jobId, controller);
            segmentError = null;
            break;
          } catch (error) {
            segmentError = error;
            if (signal.aborted) break;
            try {
              await delay(800 * attempt, signal);
            } catch {
              break;
            }
          }
        }
        if (segmentError) {
          firstError = firstError || segmentError;
          return;
        }
        appendChain = appendChain.then(async () => {
          if (firstError) return;
          const bytes = await segmentFile.bytes();
          handle.writeBytes(bytes);
          bytesReceived += bytes.byteLength;
          done += 1;
          deleteQuietly(segmentFile);
          progressPatch(jobId, {
            status: "merging",
            segmentsDone: done,
            segmentsTotal: segments.length,
            progress: done / segments.length,
            bytesReceived,
          });
        });
      }
    };

    const workerCount = Math.min(HLS_CONCURRENCY, segments.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
    await appendChain;
    if (firstError) throw firstError;
  };

  try {
    await appendSegments();
    assertNotAborted(signal);
    handle.close();
    if (!merged.exists || merged.size <= 0) {
      throw new Error("The downloaded stream is empty.");
    }
    return { merged, tempDir, ext };
  } catch (error) {
    try {
      handle.close();
    } catch {}
    deleteQuietly(merged);
    try {
      if (tempDir.exists) tempDir.delete();
    } catch {}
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
    progressPatch(jobId, {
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
          progressPatch(jobId, {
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

async function runJob(id: string) {
  const store = useDownloadsStore.getState();
  const job = store.jobs.find((item) => item.id === id);
  let controller: AbortController | null = null;
  let createdFile: File | null = null;
  let hlsTempDir: Directory | null = null;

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
    const prefs = usePreferencesStore.getState();

    let chosen: {
      link: string;
      headers?: Record<string, string>;
      format?: string;
    };
    if (job.direct?.link) {
      // The user picked this exact stream in the quality sheet; downloading it
      // directly avoids a second provider round-trip.
      chosen = job.direct;
    } else {
      const data = await resolveProviderStreams(job, id, signal);
      const streams: any[] = Array.isArray(data) ? data : data ? [data] : [];
      // Pick a verified candidate instead of blindly using the first URL; this
      // also applies the best/smallest quality preference to separate-quality
      // servers. HLS variants are still selected inside downloadHls.
      const selection = await selectPlaybackStreams(streams, {
        preference:
          prefs.downloadQuality === "smallest" ? "lowest" : "highest",
        signal,
        budgetMs: 7000,
        includeDownloadOnly: true,
      });
      assertNotAborted(signal);
      const picked =
        selection.streams[selection.startIndex] || selection.streams[0];
      if (!picked) throw new Error("This provider returned no playable stream.");
      chosen = {
        link: picked.link,
        headers: picked.headers,
        format: picked.format,
      };
    }

    if (job.direct?.audio) {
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

    if (hls) {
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

      const onFileProgress = (bytesWritten: number, totalBytes: number) => {
        progressPatch(id, {
          status: "downloading",
          bytesReceived: bytesWritten,
          bytesTotal: totalBytes > 0 ? totalBytes : 0,
          progress: totalBytes > 0 ? bytesWritten / totalBytes : 0,
        });
      };
      // App storage: several connections at once when the server allows it;
      // otherwise (or for a chosen folder) one normal download as before.
      const fast =
        job.storage !== "custom" &&
        (await downloadParallel(url, headers, createdFile, id, controller, onFileProgress));
      if (!fast) {
        await downloadToFile(url, headers, createdFile, id, controller, onFileProgress);
      }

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
    if (hlsTempDir) {
      try {
        if (hlsTempDir.exists) hlsTempDir.delete();
      } catch {}
    }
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
  /** Stream picked in the quality sheet; downloaded without re-resolving. */
  stream?: PlayableStream;
  /** With a video-only `stream`: the audio-only file to join it with. */
  audioStream?: PlayableStream;
  /** TV Movie Based: which TMDB title/episode this is (optional). */
  tmdb?: DownloadTmdbRef;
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
    title: options.title,
    providerId: options.providerId,
    type: options.type,
    image: options.image,
    ...(options.tmdb ? { tmdb: options.tmdb } : {}),
    status: "queued",
    progress: 0,
    bytesReceived: 0,
    bytesTotal: 0,
    direct: options.stream
      ? {
          link: options.stream.link,
          headers: options.stream.headers,
          format: options.stream.format,
          size: Number(options.stream.raw?.size) || undefined,
          height: options.stream.height || undefined,
          audio:
            options.audioStream && Number(options.audioStream.raw?.size) > 0
              ? {
                  link: options.audioStream.link,
                  headers: options.audioStream.headers,
                  size: Number(options.audioStream.raw.size),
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
