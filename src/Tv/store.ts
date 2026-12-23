import { useQuery } from "@tanstack/react-query";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { createMMKV } from "react-native-mmkv";
import { fetchLive } from "@/YouTube/api";
import { CHANNELS, GENRES, channelOf, type TvChannel, type TvGenre } from "./channels";

const mmkv = createMMKV();

type TvState = {
  favorites: string[];
  recent: string[];
  toggleFavorite: (id: string) => boolean;
  watched: (id: string) => void;
};

export const useTvStore = create<TvState>()(
  persist(
    (set, get) => ({
      favorites: [],
      recent: [],
      toggleFavorite: (id) => {
        const on = !get().favorites.includes(id);
        set((s) => ({ favorites: on ? [...s.favorites, id] : s.favorites.filter((x) => x !== id) }));
        return on;
      },
      watched: (id) => set((s) => ({ recent: [id, ...s.recent.filter((x) => x !== id)].slice(0, 15) })),
    }),
    {
      name: "k45-tv",
      storage: createJSONStorage(() => ({
        setItem: (name, value) => mmkv.set(name, value),
        getItem: (name) => mmkv.getString(name) ?? null,
        removeItem: (name) => void mmkv.remove(name),
      })),
    },
  ),
);

export type TvList = "favorites" | "recent" | TvGenre;

type TvSession = {
  /** The channel on screen. */
  channel: TvChannel | null;
  /** The list it was picked from; next and previous stay inside it. */
  list: TvList;
  play: (channel: TvChannel, list?: TvList) => void;
  stop: () => void;
};

export const useTvSession = create<TvSession>((set) => ({
  channel: null,
  list: "tamil",
  play: (channel, list) => {
    set({ channel, list: list ?? channel.genre });
    useTvStore.getState().watched(channel.id);
  },
  stop: () => set({ channel: null }),
}));

export const channelsOf = (ids: string[]): TvChannel[] =>
  ids.map(channelOf).filter((c): c is TvChannel => !!c);

/** The channels next and previous go through. "Recent" would reorder itself. */
export function useZapList(): TvChannel[] {
  const list = useTvSession((s) => s.list);
  const genre = useTvSession((s) => s.channel?.genre);
  const favorites = useTvStore((s) => s.favorites);
  if (list === "favorites" && favorites.length > 1) return channelsOf(favorites);
  const key = list === "favorites" || list === "recent" ? genre : list;
  return CHANNELS.filter((c) => c.genre === key);
}

export const listTitle = (list: TvList) =>
  list === "favorites" ? "Favorites" : list === "recent" ? "Recently watched" : (GENRES.find((g) => g.key === list)?.label ?? "");

/** Which video a channel streams now. Broadcasters start a new one now and then. */
export const useTvLive = (id?: string) =>
  useQuery({
    queryKey: ["tv", "live", id],
    queryFn: async ({ signal }) => (await fetchLive(id!, signal)) ?? null,
    enabled: !!id,
    staleTime: 1000 * 60 * 3,
    gcTime: 1000 * 60 * 10,
    retry: 2,
  });
