import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Application from "expo-application";
import { File, Paths } from "expo-file-system";
import * as IntentLauncher from "expo-intent-launcher";
import { Platform } from "react-native";

/**
 * In-app updates for the sideloaded Android APK.
 *
 * The app reads a small JSON file from the provider repo. When its
 * `versionCode` is higher than the installed one, the user is offered the
 * update; the APK downloads inside the app and Android's own installer
 * replaces the app, keeping all its data. See docs/app-updates.md.
 */
export const UPDATE_MANIFEST_URL =
  (__DEV__ && process.env.EXPO_PUBLIC_K45_UPDATE_URL) ||
  "https://raw.githubusercontent.com/Khiladi45/K45movies-api/main/app/update.json";

export type AppUpdate = {
  versionCode: number;
  versionName: string;
  apkUrl: string;
  /** Exact APK size in bytes; a download of another size is rejected. */
  sizeBytes?: number;
  /** What changed, one line per item. */
  notes?: string[];
  /** Users on a versionCode below this cannot skip the update. */
  minSupportedVersionCode?: number;
  publishedAt?: string;
};

export type UpdateCheck =
  | { available: false; currentVersionCode: number }
  | {
      available: true;
      currentVersionCode: number;
      update: AppUpdate;
      mandatory: boolean;
      skipped: boolean;
    };

const SKIPPED_KEY = "k45-update-skipped-version";
const LAST_CHECK_KEY = "k45-update-last-check";
/** Automatic checks at most this often; "Check for updates" ignores it. */
const AUTO_CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;

export const currentVersionCode = (): number =>
  parseInt(Application.nativeBuildVersion || "0", 10) || 0;

export const currentVersionName = (): string =>
  Application.nativeApplicationVersion || "?";

const parseUpdate = (value: any): AppUpdate | null => {
  const versionCode = Number(value?.versionCode);
  const apkUrl = String(value?.apkUrl || "");
  if (!Number.isInteger(versionCode) || versionCode <= 0) return null;
  // Plain http only for testing a development build against a local server.
  if (!/^https:\/\//i.test(apkUrl) && !(__DEV__ && /^http:\/\//i.test(apkUrl))) {
    return null;
  }
  return {
    versionCode,
    versionName: String(value?.versionName || versionCode),
    apkUrl,
    sizeBytes: Number(value?.sizeBytes) > 0 ? Number(value.sizeBytes) : undefined,
    notes: Array.isArray(value?.notes)
      ? value.notes.map((n: any) => String(n)).filter(Boolean)
      : undefined,
    minSupportedVersionCode:
      Number(value?.minSupportedVersionCode) > 0
        ? Number(value.minSupportedVersionCode)
        : undefined,
    publishedAt: value?.publishedAt ? String(value.publishedAt) : undefined,
  };
};

export async function checkForAppUpdate(options?: {
  /** Respect the automatic-check interval (used at launch). */
  automatic?: boolean;
}): Promise<UpdateCheck> {
  const current = currentVersionCode();
  if (Platform.OS !== "android" || current <= 0) {
    return { available: false, currentVersionCode: current };
  }
  if (options?.automatic) {
    const last = Number(await AsyncStorage.getItem(LAST_CHECK_KEY)) || 0;
    if (Date.now() - last < AUTO_CHECK_INTERVAL_MS) {
      return { available: false, currentVersionCode: current };
    }
  }

  const response = await fetch(`${UPDATE_MANIFEST_URL}?t=${Date.now()}`, {
    headers: { "Cache-Control": "no-cache" },
  });
  if (!response.ok) {
    throw new Error(`Update check failed (${response.status})`);
  }
  const update = parseUpdate(await response.json());
  await AsyncStorage.setItem(LAST_CHECK_KEY, String(Date.now()));
  if (!update || update.versionCode <= current) {
    return { available: false, currentVersionCode: current };
  }
  const mandatory =
    !!update.minSupportedVersionCode && current < update.minSupportedVersionCode;
  const skipped =
    !mandatory &&
    Number(await AsyncStorage.getItem(SKIPPED_KEY)) === update.versionCode;
  return { available: true, currentVersionCode: current, update, mandatory, skipped };
}

export const skipAppUpdate = (update: AppUpdate) =>
  AsyncStorage.setItem(SKIPPED_KEY, String(update.versionCode));

let activeDownload: Promise<File> | null = null;

/** Downloads the APK into the app's cache, reporting progress 0..1. */
export function downloadAppUpdate(
  update: AppUpdate,
  onProgress?: (fraction: number) => void,
): Promise<File> {
  if (activeDownload) return activeDownload;
  activeDownload = (async () => {
    // Older update files are dead weight once a newer one is wanted.
    for (const entry of Paths.cache.list()) {
      if (entry instanceof File && /^k45-update-\d+\.apk$/.test(entry.name)) {
        try {
          entry.delete();
        } catch {}
      }
    }
    const file = new File(Paths.cache, `k45-update-${update.versionCode}.apk`);
    const fetchOnce = async () => {
      const task = File.createDownloadTask(update.apkUrl, file, {
        onProgress: ({ bytesWritten, totalBytes }) => {
          const total = totalBytes > 0 ? totalBytes : update.sizeBytes || 0;
          if (total > 0) onProgress?.(Math.min(bytesWritten / total, 1));
        },
      });
      try {
        await task.downloadAsync();
      } finally {
        task.release();
      }
    };
    // One quiet retry: a dropped connection should not cost the user a tap.
    try {
      await fetchOnce();
    } catch {
      onProgress?.(0);
      try {
        if (file.exists) file.delete();
      } catch {}
      try {
        await fetchOnce();
      } catch {
        throw new Error(
          "The update could not be downloaded. Check your connection and try again.",
        );
      }
    }
    const size = file.exists ? file.size || 0 : 0;
    if (size <= 0 || (update.sizeBytes && size !== update.sizeBytes)) {
      try {
        if (file.exists) file.delete();
      } catch {}
      throw new Error("The update did not download completely. Please try again.");
    }
    onProgress?.(1);
    return file;
  })().finally(() => {
    activeDownload = null;
  });
  return activeDownload;
}

const FLAG_GRANT_READ_URI_PERMISSION = 1;
const FLAG_ACTIVITY_NEW_TASK = 0x10000000;

/**
 * Hands the APK to Android's package installer. The first time, Android asks
 * the user to allow K45movies to install apps; the installer then replaces
 * this app and keeps its data, provided the APK is signed with the same key.
 */
export async function installAppUpdate(file: File): Promise<void> {
  await IntentLauncher.startActivityAsync("android.intent.action.VIEW", {
    data: file.contentUri,
    type: "application/vnd.android.package-archive",
    flags: FLAG_GRANT_READ_URI_PERMISSION | FLAG_ACTIVITY_NEW_TASK,
  });
}
