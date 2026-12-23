import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import { createMMKV } from "react-native-mmkv";
import type { SubtitleFont, SubtitleWeight } from "@/lib/subtitles";

const mmkv = createMMKV();
export const ytStorage = {
  setItem: (name: string, value: string) => {
    mmkv.set(name, value);
  },
  getItem: (name: string) => mmkv.getString(name) ?? null,
  removeItem: (name: string) => {
    mmkv.remove(name);
  },
};

export const YT_QUALITIES = [
  { value: 0, label: "Auto", hint: "Adjusts to your connection" },
  { value: 4320, label: "8K", hint: "4320p" },
  { value: 2160, label: "4K", hint: "2160p" },
  { value: 1440, label: "2K", hint: "1440p" },
  { value: 1080, label: "1080p", hint: "Full HD" },
  { value: 720, label: "720p", hint: "HD" },
  { value: 480, label: "480p", hint: "Uses less data" },
  { value: 360, label: "360p", hint: "Data saver" },
] as const;

export const DEFAULT_YT_QUALITY = 1080;

export type YtCaptionStyle = {
  size: number;
  font: SubtitleFont;
  weight: SubtitleWeight;
  color: string;
  background: string;
  /** 0 (no box) to 1 (solid). */
  opacity: number;
  shadow: number;
  /** Distance from the bottom edge of the player. */
  bottom: number;
};

export const DEFAULT_CAPTION_STYLE: YtCaptionStyle = {
  size: 15,
  font: "system",
  weight: "600",
  color: "#FFFFFF",
  background: "#000000",
  opacity: 0.7,
  shadow: 0,
  bottom: 18,
};

type PrefsState = {
  /** Preferred height; the next lower one plays when a video lacks it. 0 = Auto. */
  quality: number;
  setQuality: (quality: number) => void;
  captionsOn: boolean;
  /** Track last chosen, "language|title". */
  captionTrack: string;
  setCaptions: (on: boolean, track?: string) => void;
  captionStyle: YtCaptionStyle;
  setCaptionStyle: (patch: Partial<YtCaptionStyle>) => void;
  resetCaptionStyle: () => void;
  miniWidth: number;
  setMiniWidth: (width: number) => void;
};

/** What the user set for the YouTube layout. */
export const useYtPrefsStore = create<PrefsState>()(
  persist(
    (set) => ({
      quality: DEFAULT_YT_QUALITY,
      setQuality: (quality) => set({ quality }),
      captionsOn: false,
      captionTrack: "",
      setCaptions: (captionsOn, track) =>
        set((s) => ({ captionsOn, captionTrack: track ?? s.captionTrack })),
      captionStyle: DEFAULT_CAPTION_STYLE,
      setCaptionStyle: (patch) =>
        set((s) => ({ captionStyle: { ...s.captionStyle, ...patch } })),
      resetCaptionStyle: () => set({ captionStyle: DEFAULT_CAPTION_STYLE }),
      miniWidth: 0,
      setMiniWidth: (miniWidth) => set({ miniWidth }),
    }),
    {
      name: "k45-yt-prefs",
      storage: createJSONStorage(() => ytStorage),
      merge: (saved, current) => {
        const s = (saved as Partial<PrefsState>) || {};
        return {
          ...current,
          ...s,
          captionStyle: { ...DEFAULT_CAPTION_STYLE, ...(s.captionStyle || {}) },
        };
      },
    },
  ),
);
