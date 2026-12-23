import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { YtVideo } from "./types";
import { ytStorage } from "./prefs";

export type WatchedVideo = YtVideo & {
  watchedAt: number;
  /** Where playback stopped, in seconds. */
  position: number;
  /** Length in seconds (0 until known). */
  length: number;
};

const MAX_HISTORY = 500;

type HistoryState = {
  items: WatchedVideo[];
  paused: boolean;
  record: (video: YtVideo, position: number, length: number) => void;
  remove: (id: string) => void;
  clear: () => void;
  setPaused: (paused: boolean) => void;
};

/** Everything watched in the YouTube layout, newest first. Stays on the device. */
export const useYtHistoryStore = create<HistoryState>()(
  persist(
    (set) => ({
      items: [],
      paused: false,
      record: (video, position, length) =>
        set((s) => {
          if (s.paused || !video.id) return s;
          const old = s.items.find((v) => v.id === video.id);
          const entry: WatchedVideo = {
            ...old,
            ...video,
            // A Short may be recorded before its details are known.
            title: video.title && video.title !== "Short" ? video.title : old?.title || video.title,
            channelName: video.channelName || old?.channelName || "",
            channelAvatar: video.channelAvatar || old?.channelAvatar,
            watchedAt: Date.now(),
            position,
            length: length || old?.length || 0,
          };
          return {
            items: [entry, ...s.items.filter((v) => v.id !== video.id)].slice(0, MAX_HISTORY),
          };
        }),
      remove: (id) => set((s) => ({ items: s.items.filter((v) => v.id !== id) })),
      clear: () => set({ items: [] }),
      setPaused: (paused) => set({ paused }),
    }),
    { name: "k45-yt-history", storage: createJSONStorage(() => ytStorage) },
  ),
);

/** 0..1, how much of a video was watched. */
export const watchedRatio = (v: Pick<WatchedVideo, "position" | "length">) =>
  v.length > 0 ? Math.max(0, Math.min(1, v.position / v.length)) : 0;

/** Where to continue a video: 0 when it was barely started or finished. */
export const resumePosition = (id: string): number => {
  const item = useYtHistoryStore.getState().items.find((v) => v.id === id);
  if (!item || item.isShort || item.isLive || item.position < 10) return 0;
  return watchedRatio(item) > 0.95 ? 0 : item.position;
};

type LikesState = {
  liked: YtVideo[];
  toggle: (video: YtVideo) => boolean;
};

/** Videos the user liked; also a strong signal for what to suggest. */
export const useYtLikesStore = create<LikesState>()(
  persist(
    (set, get) => ({
      liked: [],
      toggle: (video) => {
        const has = get().liked.some((v) => v.id === video.id);
        set((s) => ({
          liked: has ? s.liked.filter((v) => v.id !== video.id) : [video, ...s.liked].slice(0, 500),
        }));
        return !has;
      },
    }),
    { name: "k45-yt-likes", storage: createJSONStorage(() => ytStorage) },
  ),
);

type LocalComment = { id: string; text: string; at: number };
type LocalCommentsState = {
  byVideo: Record<string, LocalComment[]>;
  add: (videoId: string, text: string) => void;
  remove: (videoId: string, id: string) => void;
};

/** Comments written in the app. There is no YouTube sign-in, so they stay here. */
export const useYtLocalCommentsStore = create<LocalCommentsState>()(
  persist(
    (set) => ({
      byVideo: {},
      add: (videoId, text) =>
        set((s) => ({
          byVideo: {
            ...s.byVideo,
            [videoId]: [
              { id: `${Date.now()}`, text, at: Date.now() },
              ...(s.byVideo[videoId] || []),
            ],
          },
        })),
      remove: (videoId, id) =>
        set((s) => ({
          byVideo: {
            ...s.byVideo,
            [videoId]: (s.byVideo[videoId] || []).filter((c) => c.id !== id),
          },
        })),
    }),
    { name: "k45-yt-comments", storage: createJSONStorage(() => ytStorage) },
  ),
);
