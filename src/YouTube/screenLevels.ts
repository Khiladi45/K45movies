// Brightness and volume, changed by swiping in fullscreen. Both modules are
// optional: without them the swipes simply do nothing.
let VolumeManager: any = null;
try {
  VolumeManager = require("react-native-volume-manager").VolumeManager;
} catch {}
let Brightness: any = null;
try {
  Brightness = require("expo-brightness");
} catch {}

/** What the user picked last; used again the next time a video is fullscreen. */
let picked: number | null = null;

export const setBrightness = (value: number) => {
  picked = value;
  Brightness?.setBrightnessAsync?.(value).catch(() => {});
};

export const setVolume = (value: number) => {
  Promise.resolve(VolumeManager?.setVolume?.(value, { showUI: false })).catch(() => {});
};

/** Fullscreen begins: current levels, 0..1. */
export async function takeLevels(): Promise<{ brightness: number; volume: number }> {
  if (picked !== null) setBrightness(picked);
  const [brightness, volume] = await Promise.all([
    picked ?? Promise.resolve(Brightness?.getBrightnessAsync?.()).catch(() => undefined),
    Promise.resolve(VolumeManager?.getVolume?.()).catch(() => undefined),
  ]);
  const level = typeof volume === "number" ? volume : (volume as any)?.volume;
  return {
    brightness: typeof brightness === "number" ? brightness : 0.5,
    volume: typeof level === "number" ? level : 0.5,
  };
}

/** Fullscreen ends: the phone's own brightness is back in charge. */
export const releaseBrightness = () => {
  Promise.resolve(Brightness?.restoreSystemBrightnessAsync?.()).catch(() => {});
};
