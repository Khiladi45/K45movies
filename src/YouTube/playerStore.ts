import { create } from "zustand";
import { resumePosition } from "./history";
import type { YtVideo } from "./types";

export type YtQueue = { title: string; videos: YtVideo[] };

export type YtSession = {
  video: YtVideo;
  /** A downloaded file to play instead of streaming. */
  localUri?: string;
  /** Resume position in seconds. */
  startAt?: number;
  /** The playlist or mix being played. */
  queue?: YtQueue;
};

type OpenOptions = Omit<YtSession, "video">;

type PlayerState = {
  /** Play the next video when one ends. */
  autoplay: boolean;
  toggleAutoplay: () => void;
  /** Start the playlist again after its last video. */
  loop: boolean;
  toggleLoop: () => void;
  /** What is playing, in the video page or the floating player. */
  session: YtSession | null;
  mode: "page" | "mini";
  open: (video: YtVideo, options?: OpenOptions) => void;
  minimize: () => void;
  expand: () => void;
  close: () => void;
};

/**
 * One player for the whole YouTube layout. The video page and the floating
 * player are two looks of the same surface, so moving between them never
 * interrupts playback.
 */
export const useYtPlayerStore = create<PlayerState>((set) => ({
  autoplay: true,
  toggleAutoplay: () => set((s) => ({ autoplay: !s.autoplay })),
  loop: false,
  toggleLoop: () => set((s) => ({ loop: !s.loop })),
  session: null,
  mode: "page",
  open: (video, options = {}) =>
    set((s) =>
      s.session?.video.id === video.id && s.session.localUri === options.localUri
        ? { mode: "page", session: { ...s.session, queue: options.queue ?? s.session.queue } }
        : { mode: "page", session: { video, ...options } },
    ),
  minimize: () => set({ mode: "mini" }),
  expand: () => set({ mode: "page" }),
  close: () => set({ session: null, mode: "page" }),
}));

/** Opens a video, continuing where it was left. */
export const openVideo = (video: YtVideo, options: OpenOptions = {}) =>
  useYtPlayerStore.getState().open(video, {
    ...options,
    startAt: options.startAt ?? resumePosition(video.id),
  });

type FeedState = {
  /** A new number is a new feed. */
  home: number;
  shorts: number;
  refreshHome: () => void;
  nextShorts: () => number;
};

const newSession = () => Math.floor(Math.random() * 0x7fffffff);

export const useYtFeedStore = create<FeedState>((set) => ({
  home: newSession(),
  shorts: newSession(),
  refreshHome: () => set({ home: newSession() }),
  nextShorts: () => {
    const shorts = newSession();
    set({ shorts });
    return shorts;
  },
}));

type UiState = {
  menuFor: YtVideo | null;
  downloadFor: YtVideo | null;
  openMenu: (video: YtVideo) => void;
  closeMenu: () => void;
  openDownload: (video: YtVideo) => void;
  closeDownload: () => void;
};

/** Which sheet is open. One host component renders them for every screen. */
export const useYtUiStore = create<UiState>((set) => ({
  menuFor: null,
  downloadFor: null,
  openMenu: (menuFor) => set({ menuFor }),
  closeMenu: () => set({ menuFor: null }),
  openDownload: (downloadFor) => set({ downloadFor, menuFor: null }),
  closeDownload: () => set({ downloadFor: null }),
}));

type ToastState = {
  message: string;
  id: number;
  show: (message: string) => void;
};

export const useYtToastStore = create<ToastState>((set) => ({
  message: "",
  id: 0,
  show: (message) => set((s) => ({ message, id: s.id + 1 })),
}));
