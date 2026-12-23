import { useMemo } from "react";
import { fetchMix } from "./api";
import { useYtHistoryStore, useYtLikesStore, watchedRatio } from "./history";
import { openVideo, type YtQueue } from "./playerStore";
import { interleave } from "./recommend";
import { useYtLibraryStore } from "./store";
import type { YtVideo } from "./types";
import { notify } from "./utils";

export type AutoPlaylist = {
  key: string;
  title: string;
  subtitle: string;
  image: string;
  /** Known length; mixes are endless-looking and show none. */
  count?: number;
  mix?: boolean;
  load: () => Promise<YtQueue>;
};

const MAX_MIXES = 8;

const unique = (videos: YtVideo[]) => {
  const seen = new Set<string>();
  return videos.filter((v) => !seen.has(v.id) && !!seen.add(v.id));
};

const mixOf = async (seed: YtVideo): Promise<YtVideo[]> => {
  const mix = await fetchMix(seed.id);
  return unique([seed, ...mix.videos]);
};

/** Playlists that build themselves from what was watched, liked and saved. */
export function useAutoPlaylists(): AutoPlaylist[] {
  const history = useYtHistoryStore((s) => s.items);
  const liked = useYtLikesStore((s) => s.liked);
  const saved = useYtLibraryStore((s) => s.saved);

  return useMemo(() => {
    const watched = history.filter((v) => !v.isShort && !v.isLive);
    const likedVideos = liked.filter((v) => !v.isShort);
    const savedVideos = saved.filter((v) => !v.isShort);

    // One mix per channel, so they differ from each other.
    const channels = new Set<string>();
    const seeds = [...watched.filter((v) => watchedRatio(v) > 0.15 || v.position > 45), ...likedVideos]
      .filter((v) => {
        const channel = v.channelName || v.id;
        return !channels.has(channel) && !!channels.add(channel);
      })
      .slice(0, MAX_MIXES);

    const lists: AutoPlaylist[] = [];
    if (seeds.length >= 2) {
      lists.push({
        key: "my-mix",
        title: "My Mix",
        subtitle: seeds.slice(0, 3).map((v) => v.channelName).filter(Boolean).join(", "),
        image: seeds[0].image,
        mix: true,
        load: async () => {
          const parts = await Promise.allSettled(seeds.slice(0, 4).map(mixOf));
          const videos = unique(
            interleave(parts.map((r) => (r.status === "fulfilled" ? r.value : []))),
          ).slice(0, 60);
          return { title: "My Mix", videos };
        },
      });
    }
    for (const seed of seeds) {
      lists.push({
        key: `mix-${seed.id}`,
        title: `Mix - ${seed.title}`,
        subtitle: seed.channelName ? `${seed.channelName} and more` : "Made for you",
        image: seed.image,
        mix: true,
        load: async () => ({ title: `Mix - ${seed.title}`, videos: await mixOf(seed) }),
      });
    }
    const fixed = (key: string, title: string, videos: YtVideo[]) => {
      if (videos.length === 0) return;
      lists.push({
        key,
        title,
        subtitle: videos.length === 1 ? "1 video" : `${videos.length} videos`,
        image: videos[0].image,
        count: videos.length,
        load: async () => ({ title, videos }),
      });
    };
    fixed("watch-again", "Watch again", watched.filter((v) => watchedRatio(v) > 0.5).slice(0, 50));
    fixed("liked", "Liked videos", likedVideos);
    fixed("saved", "Watchlist", savedVideos);
    return lists;
  }, [history, liked, saved]);
}

let opening = false;

/** Loads a playlist and starts its first video. */
export async function playPlaylist(playlist: AutoPlaylist) {
  if (opening) return;
  opening = true;
  try {
    const queue = await playlist.load();
    if (queue.videos.length === 0) throw new Error("empty");
    openVideo(queue.videos[0], { queue, startAt: 0 });
  } catch {
    notify("Couldn't load this playlist");
  } finally {
    opening = false;
  }
}
