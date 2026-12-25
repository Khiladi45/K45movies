import { Platform } from "react-native";
import { DRMType, type Drm } from "react-native-video";

export type StreamDrmConfig = {
  type?: string;
  licenseUrl?: string;
  headers?: Record<string, string>;
  clearKeys?: Record<string, string>;
};

const CLEARKEY_DATA_PREFIX = "data:application/json;base64,";
const B64_ALPHA =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

function bytesToBase64(bytes: number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64_ALPHA[b0 >> 2];
    out += B64_ALPHA[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64_ALPHA[((b1 & 15) << 2) | (b2 >> 6)] : "=";
    out += i + 2 < bytes.length ? B64_ALPHA[b2 & 63] : "=";
  }
  return out;
}

function hexToBase64Url(hex: string): string | null {
  const clean = hex.replace(/-/g, "").trim();
  if (!/^[0-9a-f]{32}$/i.test(clean)) return null;
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 2) {
    bytes.push(parseInt(clean.slice(i, i + 2), 16));
  }
  return bytesToBase64(bytes)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function asciiToBase64(text: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < text.length; i++) {
    bytes.push(text.charCodeAt(i) & 0xff);
  }
  return bytesToBase64(bytes);
}

/**
 * Converts a provider's optional `Stream.drm` object into a react-native-video
 * `Drm` prop on Android. Returns `undefined` for all non-DRM or non-ClearKey
 * streams so existing playback paths remain completely untouched.
 */
export function buildClearKeyDrmProp(rawDrm?: StreamDrmConfig | null): Drm | undefined {
  if (Platform.OS !== "android" || !rawDrm) return undefined;
  const kind = String(rawDrm.type || "").toLowerCase();
  if (kind !== "clearkey") return undefined;

  if (rawDrm.licenseUrl && /^https?:\/\//i.test(rawDrm.licenseUrl)) {
    const headerEntries = Object.entries(rawDrm.headers || {}).filter(
      ([k, v]) => k && v != null,
    );
    return {
      type: DRMType.CLEARKEY,
      licenseServer: rawDrm.licenseUrl,
      ...(headerEntries.length > 0
        ? {
            headers: Object.fromEntries(
              headerEntries.map(([k, v]) => [k, String(v)]),
            ),
          }
        : {}),
    };
  }

  if (rawDrm.clearKeys && typeof rawDrm.clearKeys === "object") {
    const keys: { kty: "oct"; kid: string; k: string }[] = [];
    for (const [kidHex, keyHex] of Object.entries(rawDrm.clearKeys)) {
      const kid = hexToBase64Url(kidHex);
      const k = hexToBase64Url(String(keyHex || ""));
      if (kid && k) keys.push({ kty: "oct", kid, k });
    }
    if (keys.length === 0) return undefined;
    const jwkJson = JSON.stringify({ keys, type: "temporary" });
    return {
      type: DRMType.CLEARKEY,
      licenseServer: CLEARKEY_DATA_PREFIX + asciiToBase64(jwkJson),
    };
  }

  return undefined;
}
