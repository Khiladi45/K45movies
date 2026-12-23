import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { queryClient } from "@/lib/queryClient";
import { loadHomePage, loadShorts, type ShortsCursor, type ShortsPage } from "./recommend";
import {
  downloadOptions,
  fetchCaptions,
  fetchMix,
  prefetchStreams,
  fetchComments,
  fetchPlayback,
  fetchStreamList,
  fetchSuggestions,
  fetchWatch,
  masterStream,
  qualitiesOf,
} from "./api";
import { loadSearch, type SearchPage } from "./search";
import { useYtPlayerStore } from "./playerStore";
import type { YtHomeTab, YtVideo } from "./types";

const FIVE_MIN = 1000 * 60 * 5;

const uniqueVideos = (pages: YtVideo[][]): YtVideo[] => {
  const seen = new Set<string>();
  const items: YtVideo[] = [];
  for (const page of pages)
    for (const v of page)
      if (!seen.has(v.id)) {
        seen.add(v.id);
        items.push(v);
      }
  return items;
};

const homeQuery = (tab: YtHomeTab, session: number) => ({
  queryKey: ["yt", "home", tab.key, session],
  initialPageParam: 0,
  queryFn: ({ pageParam, signal }: { pageParam: number; signal?: AbortSignal }) =>
    loadHomePage(tab, session, pageParam, signal),
  staleTime: Infinity,
  retry: 1,
});

/**
 * Endless Home feed of one tab. A new `session` is a new feed; the previous
 * one stays on screen until it has loaded.
 */
export const useYtHome = (tab: YtHomeTab, session: number) =>
  useInfiniteQuery({
    ...homeQuery(tab, session),
    getNextPageParam: (last: YtVideo[], all: YtVideo[][], param: number) =>
      // Three empty pages in a row means the network is gone, not the feed.
      all.length >= 3 && all.slice(-3).every((page) => page.length === 0) ? undefined : param + 1,
    select: (data) => uniqueVideos(data.pages),
    placeholderData: (previous: any, query: any) =>
      query?.queryKey?.[2] === tab.key ? previous : undefined,
    gcTime: 1000 * 60 * 10,
  });

const shortsQuery = (session: number, seed?: string) => ({
  queryKey: ["yt", "shortsfeed", session, seed ?? ""],
  initialPageParam: { page: 0, seed } as ShortsCursor,
  queryFn: ({ pageParam, signal }: { pageParam: ShortsCursor; signal?: AbortSignal }) =>
    loadShorts(pageParam, signal),
  staleTime: Infinity,
  retry: 1,
  gcTime: 1000 * 60 * 30,
});

/** Endless Shorts. With a `seed` the feed continues from that Short. */
export const useYtShortsFeed = (session: number, seed?: string, enabled = true) =>
  useInfiniteQuery({
    ...shortsQuery(session, seed),
    enabled,
    getNextPageParam: (last: ShortsPage, all: ShortsPage[]) =>
      all.length >= 3 && all.slice(-3).every((page) => page.items.length === 0)
        ? undefined
        : last.next,
    select: (data) => uniqueVideos(data.pages.map((page) => page.items)),
  });

/** Loads the first batch of a Shorts feed ahead of time. */
export const prepareShorts = (session: number) =>
  queryClient
    .fetchInfiniteQuery(shortsQuery(session) as any)
    .then((data: any) => {
      const items: YtVideo[] = data?.pages?.[0]?.items ?? [];
      // A video that is starting comes first.
      if (!useYtPlayerStore.getState().session) {
        items.slice(0, 2).forEach((v) => prefetchStreams(v.link));
      }
      Image.prefetch(items.slice(0, 4).map((v) => v.image));
    })
    .catch(() => {});

export const useYtMix = (videoId?: string) =>
  useQuery({
    queryKey: ["yt", "mix", videoId],
    queryFn: ({ signal }) => fetchMix(videoId!, signal),
    enabled: !!videoId,
    staleTime: 1000 * 60 * 30,
    retry: 1,
  });

export const useYtCaptions = (uri?: string) =>
  useQuery({
    queryKey: ["yt", "captions", uri],
    queryFn: ({ signal }) => fetchCaptions(uri!, signal),
    enabled: !!uri,
    staleTime: 1000 * 60 * 60,
    retry: 1,
  });

/** Endless results of a search: videos, and the Shorts found with them. */
export const useYtSearch = (query: string) =>
  useInfiniteQuery({
    queryKey: ["yt", "results", query.trim().toLowerCase()],
    enabled: query.trim().length > 0,
    initialPageParam: 0,
    queryFn: ({ pageParam, signal }) => loadSearch(query, pageParam as number, signal),
    getNextPageParam: (last: SearchPage, all: SearchPage[]) => (last.more ? all.length : undefined),
    select: (data) => ({
      videos: uniqueVideos(data.pages.map((page) => page.videos)),
      shorts: uniqueVideos(data.pages.map((page) => page.shorts)),
    }),
    // Read on from where it was: a refetch would shuffle what is on screen.
    staleTime: Infinity,
    gcTime: 1000 * 60 * 10,
    retry: 1,
  });

export const useYtSuggestions = (query: string) =>
  useQuery({
    queryKey: ["yt", "suggest", query.trim().toLowerCase()],
    queryFn: ({ signal }) => fetchSuggestions(query, signal),
    enabled: query.trim().length > 0,
    staleTime: FIVE_MIN,
    retry: 0,
  });

export const useYtWatch = (video: YtVideo | undefined, link: string, enabled = true) =>
  useQuery({
    queryKey: ["yt", "watch", link],
    queryFn: ({ signal }) => fetchWatch(video, link, signal),
    enabled: enabled && !!link,
    staleTime: FIVE_MIN,
    retry: 1,
  });

/** Comments (continuation = null) or the replies of one comment. */
export const useYtComments = (link: string, replyToken?: string, enabled = true) =>
  useInfiniteQuery({
    queryKey: ["yt", "comments", link, replyToken ?? ""],
    enabled: enabled && !!link,
    initialPageParam: replyToken as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      fetchComments(link, (pageParam as string | undefined) || undefined, signal),
    getNextPageParam: (last) => last.continuation,
    staleTime: FIVE_MIN,
    retry: 1,
  });

export const useYtPlayback = (link: string, enabled = true) =>
  useQuery({
    queryKey: ["yt", "playback", link],
    queryFn: ({ signal }) => fetchPlayback(link, signal),
    enabled: enabled && !!link,
    // Stream URLs are signed and expire, so keep them only briefly.
    staleTime: 1000 * 60 * 10,
    retry: 1,
  });

/** Every rendition of a video: gear-menu heights, the master, downloadable files. */
export const useYtStreamInfo = (link: string, enabled = true) =>
  useQuery({
    queryKey: ["yt", "streaminfo", link],
    queryFn: async ({ signal }) => {
      const streams = await fetchStreamList(link, signal);
      return {
        qualities: qualitiesOf(streams),
        master: masterStream(streams),
        downloads: downloadOptions(streams),
      };
    },
    enabled: enabled && !!link,
    staleTime: 1000 * 60 * 10,
    retry: 1,
  });
