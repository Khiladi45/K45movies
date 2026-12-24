import { create } from "zustand";
import * as Network from "expo-network";
import { notify } from "@/YouTube/utils";
import { whenOnline } from "@/player/reconnect";
import { ytStorage } from "@/YouTube/prefs";
import { fetchRadio } from "./api";
import { append, insertNext, nextIndex, removeAt, shuffleQueue, unshuffleQueue, type Queue, type Repeat } from "./queue";
import { resolveSong, type AudioSource } from "./sources";
import { useMusicLibrary, useMusicPrefs } from "./store";
import type { Song } from "./types";

// The player lives outside React on purpose. While the screen is off React
// Native applies no view updates and runs no timers, but events and direct
// commands still arrive. So the next song is handed to the native player with a
// command, and nothing on that path waits for a timer or a render.

type Video = {
  setSource: (source: any) => void;
  seek: (seconds: number) => void;
  pause: () => void;
  resume: () => void;
};

type PlayerState = Queue & {
  /** "Tamil hits", "Song radio" */
  title: string;
  shuffled: boolean;
  repeat: Repeat;
  playing: boolean;
  loading: boolean;
  failed: boolean;
  /** Source of the current song; also a prop, so a remounted view has it. */
  source: AudioSource | null;
  expanded: boolean;
  /** Clock time to stop at, or "end" for the end of this song. */
  sleep: number | "end" | null;
};

export const usePlayer = create<PlayerState>(() => ({
  songs: [],
  index: 0,
  original: [],
  title: "",
  shuffled: false,
  repeat: "off",
  playing: false,
  loading: false,
  failed: false,
  source: null,
  expanded: false,
  sleep: null,
}));

/** Apart from the rest: it changes twice a second. */
export const useProgress = create<{ position: number; duration: number }>(() => ({ position: 0, duration: 0 }));

export const useCurrentSong = (): Song | undefined => usePlayer((s) => s.songs[s.index]);

const get = usePlayer.getState;
const set = usePlayer.setState;
const current = () => get().songs[get().index];

let video: Video | null = null;
let sources: AudioSource[] = [];
let sourceAt = 0;
/** Every load gets a number, so a slow answer for a skipped song is dropped. */
let ticket = 0;
let refreshed = false;
let failures = 0;
let counted = false;
let buffering = false;
let ended = false;
let resumeAt = 0;

export const attach = (v: Video | null) => {
  video = v;
};

const isOnline = async () => {
  const state = await Network.getNetworkStateAsync();
  return state.isConnected !== false && state.isInternetReachable !== false;
};

function use(source: AudioSource) {
  const start = resumeAt > 1 ? { startPosition: Math.round(resumeAt * 1000) } : {};
  const next = { ...source, ...start } as AudioSource;
  buffering = true;
  ended = false;
  set({ source: next, loading: true });
  try {
    video?.setSource(next);
    if (get().playing) video?.resume();
  } catch {}
}

async function load(position = 0, fresh = false) {
  const song = current();
  if (!song) return;
  const mine = ++ticket;
  resumeAt = position;
  if (!fresh) {
    refreshed = false;
    counted = false;
  }
  useProgress.setState({ position, duration: 0 });
  set({ loading: true, failed: false });
  save();
  try {
    const found = await resolveSong(song, fresh);
    if (mine !== ticket) return;
    sources = found;
    sourceAt = 0;
    use(found[0]);
    extend().then(prepareNext);
  } catch {
    if (mine === ticket) giveUp(mine);
  }
}

/** Looks up the next song early, so it starts without a gap. */
function prepareNext() {
  const { songs, repeat } = get();
  const next = songs[nextIndex(get(), repeat, false)];
  if (next) resolveSong(next).catch(() => {});
}

/** Endless play: similar songs join before the queue runs out. */
let extending = false;
async function extend() {
  const { songs, index, repeat } = get();
  if (extending || repeat !== "off" || !useMusicPrefs.getState().autoplay || songs.length - index > 3) return;
  const last = songs[songs.length - 1];
  if (!last) return;
  extending = true;
  try {
    const more = await fetchRadio(last.id);
    // Another queue may have started meanwhile.
    if (get().songs.at(-1)?.id === last.id) set(append(get(), more.slice(0, 26)));
    save();
  } catch {
  } finally {
    extending = false;
  }
}

/** Every source failed: ask for new links once, wait for internet, or skip. */
async function giveUp(mine: number) {
  const { position } = useProgress.getState();
  if (!(await isOnline().catch(() => true))) {
    const back = await whenOnline(isOnline, () => mine !== ticket, 15 * 60_000);
    if (mine !== ticket) return;
    if (back) return load(position, true);
  }
  if (!refreshed) {
    refreshed = true;
    return load(position, true);
  }
  failures += 1;
  const song = current();
  if (failures < 3 && nextIndex(get(), get().repeat, false) > get().index) {
    notify(`Couldn't play ${song?.title ?? "this song"}. Playing the next one`);
    return step(1);
  }
  failures = 0;
  set({ loading: false, failed: true, playing: false });
}

function step(by: 1 | -1, auto = false) {
  const { index, repeat, songs } = get();
  const next = by === 1 ? nextIndex(get(), repeat, auto) : index > 0 ? index - 1 : repeat === "all" ? songs.length - 1 : 0;
  if (next < 0) return false;
  set({ index: next, playing: true });
  load();
  return true;
}

// ---- commands ----

export function playSongs(songs: Song[], index = 0, title = "") {
  if (songs.length === 0) return;
  const start = Math.min(Math.max(0, index), songs.length - 1);
  failures = 0;
  set({ songs, index: start, original: [], shuffled: false, title, playing: true });
  load();
}

export function shufflePlay(songs: Song[], title = "") {
  if (songs.length === 0) return;
  const mixed = shuffleQueue({ songs, index: Math.floor(Math.random() * songs.length), original: [] });
  failures = 0;
  set({ ...mixed, shuffled: true, title, playing: true });
  load();
}

/** One song, followed by songs like it. */
export function playRadio(song: Song) {
  playSongs([song], 0, `${song.title} radio`);
}

export function toggle() {
  const { playing, source, failed } = get();
  if (playing) return pause();
  set({ playing: true });
  // After a restart, a failure or the end of the queue there is nothing loaded.
  if (!source || failed) return void load(useProgress.getState().position);
  if (ended) seek(0);
  ended = false;
  video?.resume();
}

export function pause() {
  set({ playing: false });
  video?.pause();
}

export function seek(to: number) {
  const { duration } = useProgress.getState();
  // Nothing is loaded yet after a restart.
  if (!duration || !get().source) return;
  const position = Math.max(0, Math.min(to, duration - 0.5));
  useProgress.setState({ position });
  video?.seek(position);
}

export function next() {
  if (!step(1)) notify("This is the last song");
}

export function previous() {
  if (useProgress.getState().position > 4) seek(0);
  else step(-1);
}

export function jumpTo(index: number) {
  if (index === get().index) return;
  set({ index, playing: true });
  load();
}

export function playNext(song: Song) {
  if (!current()) return playSongs([song]);
  set(insertNext(get(), [song]));
  save();
  prepareNext();
  notify("Plays next");
}

export function addToQueue(songs: Song[]) {
  if (!current()) return playSongs(songs);
  const before = get().songs.length;
  set(append(get(), songs));
  save();
  notify(get().songs.length > before ? "Added to queue" : "Already in the queue");
}

export function removeFromQueue(index: number) {
  set(removeAt(get(), index));
  save();
}

export function toggleShuffle() {
  const on = !get().shuffled;
  set({ ...(on ? shuffleQueue(get()) : unshuffleQueue(get())), shuffled: on });
  save();
  prepareNext();
}

export const cycleRepeat = () =>
  set((s) => ({ repeat: s.repeat === "off" ? "all" : s.repeat === "all" ? "one" : "off" }));

export const setSleep = (minutes: number | "end" | null) =>
  set({ sleep: typeof minutes === "number" ? Date.now() + minutes * 60_000 : minutes });

export const setExpanded = (expanded: boolean) => set({ expanded });

/** Stops and empties the player. */
export function closePlayer() {
  ticket++;
  video?.pause();
  set({ songs: [], original: [], index: 0, playing: false, loading: false, source: null, expanded: false, sleep: null });
  useProgress.setState({ position: 0, duration: 0 });
  save();
}

/** Leaving the layout: silent, but the queue is still there on return. */
export function suspend() {
  ticket++;
  resumeAt = useProgress.getState().position;
  video?.pause();
  save();
  set({ playing: false, loading: false, source: null, expanded: false });
}

// ---- events of the native player ----

export const events = {
  load(duration: number) {
    useProgress.setState({ duration });
  },
  progress(position: number) {
    if (get().loading && position < resumeAt - 1) return;
    useProgress.setState({ position });
    if (position > 1) {
      if (position > resumeAt + 3) failures = 0;
      if (get().loading && !buffering) set({ loading: false });
    }
    if (!counted && position > 20) {
      counted = true;
      const song = current();
      if (song && useMusicPrefs.getState().history) useMusicLibrary.getState().markPlayed(song);
    }
    const { sleep } = get();
    // Checked here because timers stand still while the screen is off.
    if (typeof sleep === "number" && Date.now() >= sleep) {
      set({ sleep: null });
      pause();
    }
  },
  buffer(on: boolean) {
    buffering = on;
    set({ loading: on });
  },
  /** Play or pause from the notification, a headset or a phone call. */
  playing(on: boolean) {
    if (on) {
      if (!get().playing) set({ playing: true });
      return;
    }
    if (!get().playing) return;
    const mine = ticket;
    // Buffering, a jump and the end also report "not playing".
    setTimeout(() => {
      if (mine === ticket && !buffering && !ended && !get().loading && !isPlayingNow) set({ playing: false });
    }, 350);
  },
  end() {
    if (ended) return;
    ended = true;
    if (get().sleep === "end") {
      set({ sleep: null, playing: false });
      video?.pause();
      return;
    }
    if (get().repeat === "one") {
      counted = false;
      ended = false;
      seek(0);
      video?.resume();
      return;
    }
    if (!step(1, true)) {
      set({ playing: false });
      video?.pause();
    }
  },
  error() {
    if (sourceAt + 1 < sources.length) {
      resumeAt = useProgress.getState().position;
      use(sources[++sourceAt]);
    } else giveUp(ticket);
  },
};

let isPlayingNow = false;
export const reportPlaying = (on: boolean) => {
  isPlayingNow = on;
  events.playing(on);
};

// ---- the queue survives a restart ----

const KEY = "k45-music-queue";

function save() {
  const { songs, index, title } = get();
  // A long queue keeps the part around the current song.
  const from = Math.max(0, index - 20);
  ytStorage.setItem(KEY, JSON.stringify({ songs: songs.slice(from, from + 120), index: index - from, title }));
}

export function restoreQueue() {
  if (get().songs.length > 0) return;
  try {
    const old = JSON.parse(ytStorage.getItem(KEY) || "{}");
    if (Array.isArray(old.songs) && old.songs[old.index]) set({ songs: old.songs, index: old.index, title: old.title || "" });
  } catch {}
}
