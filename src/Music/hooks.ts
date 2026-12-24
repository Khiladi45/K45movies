import { useMemo } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useDownloadsStore } from "@/store/useDownloadsStore";
import {
  fetchCharts, fetchExplore, fetchHome, fetchMoods, fetchMoreSongs, fetchPage, fetchRadio, fetchRelated, fetchSuggestions, searchMusic,
} from "./api";
import { fetchLyrics } from "./lyrics";
import { uniqueSongs } from "./parse";
import { weave } from "./queue";
import { downloadedSongs } from "./sources";
import { DOWNLOADED, LATER, LIKED, RECENT, useMusicLibrary } from "./store";
import type { Card, Mood, SearchFilter, Song } from "./types";

const HOUR = 3600_000;
const common = { staleTime: HOUR, gcTime: 6 * HOUR, retry: 1 } as const;

export const useHomeRows = () => useQuery({ queryKey: ["music", "home"], queryFn: ({ signal }) => fetchHome(signal), ...common });
export const useExplore = () => useQuery({ queryKey: ["music", "explore"], queryFn: ({ signal }) => fetchExplore(signal), ...common });
export const useCharts = () => useQuery({ queryKey: ["music", "charts"], queryFn: ({ signal }) => fetchCharts(signal), ...common });
export const useMoods = () =>
  useQuery({ queryKey: ["music", "moods"], queryFn: ({ signal }) => fetchMoods(signal), ...common, staleTime: 24 * HOUR });

export const moodCard = (mood: Mood): Card => ({
  kind: "mood", id: `mood:${mood.params}`, params: mood.params, title: mood.title, subtitle: "", image: "",
});

export const usePage = (card: Card | undefined) =>
  useQuery({
    queryKey: ["music", "page", card?.id],
    queryFn: ({ signal }) => fetchPage(card!, signal),
    enabled: !!card && card.kind !== "local",
    ...common,
  });

/** Tracks after the first part of a long playlist. */
export const useMoreSongs = (token?: string) =>
  useInfiniteQuery({
    queryKey: ["music", "more", token],
    enabled: false,
    initialPageParam: token,
    queryFn: ({ pageParam, signal }) => fetchMoreSongs(pageParam!, signal),
    getNextPageParam: (last) => last.next,
    ...common,
  });

export const useMusicSearch = (query: string, filter: SearchFilter) =>
  useQuery({
    queryKey: ["music", "search", query.toLowerCase(), filter],
    queryFn: ({ signal }) => searchMusic(query, filter, signal),
    enabled: !!query,
    ...common,
  });

export const useSuggestions = (input: string) =>
  useQuery({
    queryKey: ["music", "suggest", input.toLowerCase()],
    queryFn: ({ signal }) => fetchSuggestions(input, signal),
    enabled: !!input,
    ...common,
    retry: 0,
  });

export const useRelated = (id: string | undefined, enabled: boolean) =>
  useQuery({ queryKey: ["music", "related", id], queryFn: ({ signal }) => fetchRelated(id!, signal), enabled: enabled && !!id, ...common });

export const useLyrics = (song: Song | undefined, enabled: boolean) =>
  useQuery({
    queryKey: ["music", "lyrics", song?.id],
    queryFn: ({ signal }) => fetchLyrics(song!, signal),
    enabled: enabled && !!song,
    ...common,
    staleTime: 24 * HOUR,
  });

/** Suggestions from what was played, liked and saved last: a mix of three radios. */
export function useQuickPicks() {
  const played = useMusicLibrary((s) => s.played);
  const liked = useMusicLibrary((s) => s.liked);
  const later = useMusicLibrary((s) => s.later);
  const seeds = useMemo(
    () =>
      uniqueSongs([...played.slice(0, 2).map((p) => p.song), ...liked.slice(0, 2), ...later.slice(0, 1)])
        .slice(0, 3)
        .map((s) => s.id),
    [played, liked, later],
  );
  return useQuery({
    queryKey: ["music", "picks", seeds.join()],
    enabled: seeds.length > 0,
    // The old picks stay while new ones load, so the row never jumps away.
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const lists = await Promise.all(seeds.map((id) => fetchRadio(id, signal).catch(() => [] as Song[])));
      return weave(lists, new Set(seeds)).slice(0, 24);
    },
    ...common,
  });
}

export type LocalList = { title: string; subtitle: string; songs: Song[]; playlistId?: string };

/** One of the lists kept on this phone. */
export function useLocalList(id: string): LocalList | null {
  const library = useMusicLibrary();
  const jobs = useDownloadsStore((s) => s.jobs);
  return useMemo(() => {
    const count = (songs: Song[]) => `${songs.length} ${songs.length === 1 ? "song" : "songs"}`;
    const list = (title: string, songs: Song[], playlistId?: string) => ({ title, songs, subtitle: count(songs), playlistId });
    if (id === LIKED) return list("Liked songs", library.liked);
    if (id === LATER) return list("Listen later", library.later);
    if (id === RECENT) return list("Recently played", library.played.map((p) => p.song));
    if (id === DOWNLOADED) return list("Downloads", downloadedSongs(jobs));
    const own = library.playlists.find((p) => `playlist:${p.id}` === id);
    return own ? list(own.title, own.songs, own.id) : null;
  }, [id, library, jobs]);
}

export const localCard = (id: string, title: string, subtitle = "", image = ""): Card => ({ kind: "local", id, title, subtitle, image });
