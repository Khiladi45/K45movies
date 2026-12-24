import {
  parseMoods, parseMoreSongs, parsePage, parsePlainLyrics, parseRadio, parseShelves, parseSuggestions, parseTabs,
} from "./parse";
import type { Card, Page, SearchFilter, Shelf, Song } from "./types";

const HOST = "https://music.youtube.com";

// The version is the date of a web release; YouTube accepts recent ones.
const clientVersion = () => {
  const day = new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10).replace(/-/g, "");
  return `1.${day}.01.00`;
};

async function call(endpoint: string, body: object, signal?: AbortSignal): Promise<any> {
  const response = await fetch(`${HOST}/youtubei/v1/${endpoint}?prettyPrint=false`, {
    method: "POST",
    signal,
    headers: {
      "Content-Type": "application/json",
      Origin: HOST,
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    },
    body: JSON.stringify({
      // India: home of the languages on the Home chips.
      context: { client: { clientName: "WEB_REMIX", clientVersion: clientVersion(), hl: "en", gl: "IN" } },
      ...body,
    }),
  });
  if (!response.ok) throw new Error(`YouTube Music answered ${response.status}`);
  return response.json();
}

/** Songs only: rows of videos and podcasts are left out. The chart lists play as songs. */
const musicOnly = (shelves: Shelf[]): Shelf[] =>
  shelves
    .map((s) => (s.title === "Video charts" ? { ...s, title: "Charts" } : s))
    .filter((s) => !/podcast|episode|video/i.test(s.title));

const shelvesOf = (json: any): Shelf[] => musicOnly(parseShelves(json));

/** Two or three rows, others on every visit. Without an account there are no more. */
export const fetchHome = async (signal?: AbortSignal) =>
  shelvesOf(await call("browse", { browseId: "FEmusic_home" }, signal));

export const fetchExplore = async (signal?: AbortSignal) =>
  shelvesOf(await call("browse", { browseId: "FEmusic_explore" }, signal));

export const fetchCharts = async (signal?: AbortSignal) =>
  shelvesOf(await call("browse", { browseId: "FEmusic_charts" }, signal));

export const fetchMoods = async (signal?: AbortSignal) =>
  parseMoods(await call("browse", { browseId: "FEmusic_moods_and_genres" }, signal));

const MOOD_PAGE = "FEmusic_moods_and_genres_category";

export async function fetchPage(card: Pick<Card, "kind" | "id" | "params">, signal?: AbortSignal): Promise<Page> {
  const browseId = card.kind === "mood" ? MOOD_PAGE : card.id;
  const page = parsePage(await call("browse", { browseId, params: card.params }, signal), card.kind);
  return { ...page, shelves: musicOnly(page.shelves) };
}

export const fetchMoreSongs = async (token: string, signal?: AbortSignal) =>
  parseMoreSongs(await call("browse", { continuation: token }, signal));

/** Every track, for "Play all" of a long playlist. */
export async function fetchAllSongs(card: Card, first?: Page): Promise<Song[]> {
  const page = first ?? (await fetchPage(card));
  const songs = [...page.songs];
  let next = page.next;
  for (let i = 0; next && i < 9; i++) {
    const part: { songs: Song[]; next?: string } = await fetchMoreSongs(next);
    songs.push(...part.songs);
    next = part.next;
  }
  return songs;
}

const FILTERS: Record<Exclude<SearchFilter, "all">, string> = {
  songs: "EgWKAQIIAWoKEAkQBRAKEAMQBA==",
  albums: "EgWKAQIYAWoKEAkQChAFEAMQBA==",
  artists: "EgWKAQIgAWoKEAkQChAFEAMQBA==",
  playlists: "EgeKAQQoAEABagoQAxAEEAoQCRAF",
};

export const searchMusic = async (query: string, filter: SearchFilter, signal?: AbortSignal) =>
  shelvesOf(await call("search", { query, params: filter === "all" ? undefined : FILTERS[filter] }, signal));

export const fetchSuggestions = async (input: string, signal?: AbortSignal) =>
  parseSuggestions(await call("music/get_search_suggestions", { input }, signal));

const watchNext = (id: string, signal?: AbortSignal) =>
  call("next", { videoId: id, playlistId: `RDAMVM${id}`, isAudioOnly: true }, signal);

/** Songs that go well with this one; the song itself comes first. */
export const fetchRadio = async (id: string, signal?: AbortSignal) => parseRadio(await watchNext(id, signal));

export async function fetchRelated(id: string, signal?: AbortSignal): Promise<Shelf[]> {
  const { related } = parseTabs(await watchNext(id, signal));
  return related ? shelvesOf(await call("browse", { browseId: related }, signal)) : [];
}

export async function fetchPlainLyrics(id: string, signal?: AbortSignal) {
  const { lyrics } = parseTabs(await watchNext(id, signal));
  return lyrics ? parsePlainLyrics(await call("browse", { browseId: lyrics }, signal)) : { text: "", source: "" };
}
