import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ytStorage } from "@/YouTube/prefs";
import type { Card, Song } from "./types";

const storage = createJSONStorage(() => ytStorage);

export type Playlist = { id: string; title: string; songs: Song[]; createdAt: number };
type Played = { song: Song; count: number; at: number };

/** Lists that exist on this phone; own playlists are "playlist:<id>". */
export const LIKED = "liked";
export const LATER = "later";
export const RECENT = "recent";
export const DOWNLOADED = "downloads";

const without = (songs: Song[], id: string) => songs.filter((s) => s.id !== id);
const MAX_PLAYED = 300;

type LibraryState = {
  liked: Song[];
  /** The watchlist of this layout. */
  later: Song[];
  playlists: Playlist[];
  /** Saved albums, playlists and artists. */
  saved: Card[];
  played: Played[];
  /** Each returns true when the thing is in the list afterwards. */
  toggleLiked: (song: Song) => boolean;
  toggleLater: (song: Song) => boolean;
  toggleSaved: (card: Card) => boolean;
  createPlaylist: (title: string, songs?: Song[]) => string;
  renamePlaylist: (id: string, title: string) => void;
  deletePlaylist: (id: string) => void;
  /** False when the song was there already. */
  addToPlaylist: (id: string, song: Song) => boolean;
  removeFromPlaylist: (id: string, songId: string) => void;
  markPlayed: (song: Song) => void;
  forgetPlayed: (songId: string) => void;
  clearPlayed: () => void;
};

export const useMusicLibrary = create<LibraryState>()(
  persist(
    (set, get) => ({
      liked: [],
      later: [],
      playlists: [],
      saved: [],
      played: [],
      toggleLiked: (song) => {
        const has = get().liked.some((s) => s.id === song.id);
        set((s) => ({ liked: has ? without(s.liked, song.id) : [song, ...s.liked] }));
        return !has;
      },
      toggleLater: (song) => {
        const has = get().later.some((s) => s.id === song.id);
        set((s) => ({ later: has ? without(s.later, song.id) : [song, ...s.later] }));
        return !has;
      },
      toggleSaved: (card) => {
        const has = get().saved.some((c) => c.id === card.id);
        set((s) => ({ saved: has ? s.saved.filter((c) => c.id !== card.id) : [card, ...s.saved] }));
        return !has;
      },
      createPlaylist: (title, songs = []) => {
        const id = Date.now().toString(36);
        set((s) => ({
          playlists: [{ id, title: title.trim() || "New playlist", songs, createdAt: Date.now() }, ...s.playlists],
        }));
        return id;
      },
      renamePlaylist: (id, title) =>
        set((s) => ({
          playlists: s.playlists.map((p) => (p.id === id ? { ...p, title: title.trim() || p.title } : p)),
        })),
      deletePlaylist: (id) => set((s) => ({ playlists: s.playlists.filter((p) => p.id !== id) })),
      addToPlaylist: (id, song) => {
        if (get().playlists.find((p) => p.id === id)?.songs.some((s) => s.id === song.id)) return false;
        set((s) => ({
          playlists: s.playlists.map((p) => (p.id === id ? { ...p, songs: [...p.songs, song] } : p)),
        }));
        return true;
      },
      removeFromPlaylist: (id, songId) =>
        set((s) => ({
          playlists: s.playlists.map((p) => (p.id === id ? { ...p, songs: without(p.songs, songId) } : p)),
        })),
      markPlayed: (song) =>
        set((s) => {
          const count = (s.played.find((p) => p.song.id === song.id)?.count ?? 0) + 1;
          return {
            played: [{ song, count, at: Date.now() }, ...s.played.filter((p) => p.song.id !== song.id)].slice(0, MAX_PLAYED),
          };
        }),
      forgetPlayed: (songId) => set((s) => ({ played: s.played.filter((p) => p.song.id !== songId) })),
      clearPlayed: () => set({ played: [] }),
    }),
    { name: "k45-music-library", storage },
  ),
);

export type AudioQuality = "high" | "normal" | "low";
export const AUDIO_QUALITIES: { value: AudioQuality; label: string; hint: string }[] = [
  { value: "high", label: "High", hint: "Best sound, about 160 kbps" },
  { value: "normal", label: "Normal", hint: "About 128 kbps" },
  { value: "low", label: "Data saver", hint: "About 48 kbps" },
];

type PrefsState = {
  quality: AudioQuality;
  setQuality: (quality: AudioQuality) => void;
  /** Goes on with similar songs when the queue ends. */
  autoplay: boolean;
  setAutoplay: (on: boolean) => void;
  /** Remembers what was played. */
  history: boolean;
  setHistory: (on: boolean) => void;
};

export const useMusicPrefs = create<PrefsState>()(
  persist(
    (set) => ({
      quality: "high",
      setQuality: (quality) => set({ quality }),
      autoplay: true,
      setAutoplay: (autoplay) => set({ autoplay }),
      history: true,
      setHistory: (history) => set({ history }),
    }),
    { name: "k45-music-prefs", storage },
  ),
);

type SearchState = { recent: string[]; add: (term: string) => void; remove: (term: string) => void; clear: () => void };

export const useMusicSearches = create<SearchState>()(
  persist(
    (set) => ({
      recent: [],
      add: (term) =>
        set((s) => {
          const t = term.trim();
          return t ? { recent: [t, ...s.recent.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 15) } : s;
        }),
      remove: (term) => set((s) => ({ recent: s.recent.filter((x) => x !== term) })),
      clear: () => set({ recent: [] }),
    }),
    { name: "k45-music-searches", storage },
  ),
);

type SheetState = {
  /** Song whose menu is open. */
  menu: Song | null;
  /** Own playlist the menu was opened from. */
  within?: string;
  picker: Song | null;
  openMenu: (song: Song, within?: string) => void;
  openPicker: (song: Song) => void;
  close: () => void;
};

export const useMusicSheets = create<SheetState>((set) => ({
  menu: null,
  picker: null,
  openMenu: (menu, within) => set({ menu, within, picker: null }),
  openPicker: (picker) => set({ picker, menu: null }),
  close: () => set({ menu: null, picker: null }),
}));
