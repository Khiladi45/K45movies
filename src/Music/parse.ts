import type { ArtistRef, Card, Item, Mood, Page, Shelf, Song } from "./types";

// Turns YouTube Music's answers into songs, cards and shelves. Everything here
// is forgiving: a field that moved costs a subtitle, not the page.

type Json = any;
type Run = { text: string; id?: string; page?: string };

/** Every value stored under `key`, in document order, not looking inside a match. */
export function findAll(node: Json, key: string, out: Json[] = []): Json[] {
  if (Array.isArray(node)) for (const x of node) findAll(x, key, out);
  else if (node && typeof node === "object") {
    for (const k of Object.keys(node)) {
      if (k === key) out.push(node[k]);
      else findAll(node[k], key, out);
    }
  }
  return out;
}
const find = (node: Json, key: string) => findAll(node, key)[0];

const textOf = (node: Json): string =>
  (node?.runs || []).map((r: Json) => r.text || "").join("") || node?.simpleText || "";

const runsOf = (node: Json): Run[] =>
  (node?.runs || []).map((r: Json) => {
    const browse = r.navigationEndpoint?.browseEndpoint;
    return {
      text: String(r.text || ""),
      id: browse?.browseId,
      page: browse?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType,
    };
  });

const pictureOf = (node: Json): string => {
  const list = find(node, "thumbnails");
  return Array.isArray(list) && list.length ? String(list[list.length - 1].url || "") : "";
};

/** Google resizes covers by their address. */
export function artwork(url: string, size: number): string {
  if (/(googleusercontent|ggpht)\.com/.test(url)) {
    if (/=w\d+-h\d+/.test(url)) return url.replace(/=w\d+-h\d+/, `=w${size}-h${size}`);
    if (/=s\d+/.test(url)) return url.replace(/=s\d+/, `=s${size}`);
  }
  return url;
}

const isClock = (text: string) => /^\d{1,2}(:\d{2}){1,2}$/.test(text.trim());
const isArtistPage = (run: Run) =>
  /ARTIST|USER_CHANNEL/.test(run.page || "") || /^UC/.test(run.id || "");
const isAlbumPage = (run: Run) => /ALBUM|AUDIOBOOK/.test(run.page || "") || /^MPRE/.test(run.id || "");
const SEPARATOR = /^\s*(•|,|&|and|\||x)\s*$/i;
const NOT_A_NAME =
  /^(song|video|single|ep|album|playlist|artist|episode|podcast)$|\b(views|plays|likes|subscribers|monthly audience)\b/i;

/** Artists, album and length from the line under a title. */
export function readByline(runs: Run[]): Pick<Song, "artists" | "album" | "duration"> {
  const artists: ArtistRef[] = runs.filter(isArtistPage).map((r) => ({ name: r.text.trim(), id: r.id }));
  const album = runs.find(isAlbumPage);
  const duration = runs.find((r) => isClock(r.text))?.text.trim();
  if (artists.length === 0) {
    // Small artists have no page: the first part that reads like a name.
    const parts = runs
      .map((r) => r.text)
      .join("")
      .split("•")
      .map((x) => x.trim())
      .filter((x) => x && !NOT_A_NAME.test(x) && !isClock(x) && x !== album?.text && !/^\d{4}$/.test(x));
    if (parts[0]) artists.push({ name: parts[0] });
  }
  return { artists, album: album ? { name: album.text, id: album.id } : undefined, duration };
}

const kindOf = (id: string, page = ""): Card["kind"] | null => {
  if (/ARTIST|USER_CHANNEL/.test(page) || /^UC/.test(id)) return "artist";
  if (/ALBUM/.test(page) || /^MPRE/.test(id)) return "album";
  if (/PLAYLIST/.test(page) || /^VL/.test(id)) return "playlist";
  return null;
};

const cardFrom = (endpoint: Json, title: string, subtitle: string, image: string): Card | null => {
  const id = endpoint?.browseId;
  const page =
    endpoint?.browseEndpointContextSupportedConfigs?.browseEndpointContextMusicConfig?.pageType;
  const kind = id ? kindOf(id, page) : null;
  return kind && title ? { kind, id, title, subtitle, image, params: endpoint.params } : null;
};

/** A row: a song, or an artist / album / playlist in search results. */
export function parseRow(row: Json): Item | null {
  if (!row || /GREY_OUT/.test(row.musicItemRendererDisplayPolicy || "")) return null;
  const columns: Json[] = (row.flexColumns || []).map(
    (c: Json) => c.musicResponsiveListItemFlexColumnRenderer?.text,
  );
  const title = textOf(columns[0]).trim();
  if (!title) return null;
  const image = pictureOf(row.thumbnail);
  const byline = columns.slice(1).flatMap((c) => [...runsOf(c), { text: "•" }]);
  const card = cardFrom(row.navigationEndpoint?.browseEndpoint, title, textOf(columns[1]), image);
  if (card) return { type: "card", card };
  const id =
    row.playlistItemData?.videoId || find(columns[0], "videoId") || find(row.overlay, "videoId");
  if (typeof id !== "string") return null;
  const fixed = textOf(
    row.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer?.text,
  ).trim();
  const facts = readByline(byline);
  return {
    type: "song",
    song: { id, title, image, ...facts, duration: facts.duration || (isClock(fixed) ? fixed : undefined) },
  };
}

/** A cover: album, playlist, artist, or a song / video. */
export function parseCover(cover: Json): Item | null {
  const title = textOf(cover?.title).trim();
  if (!title) return null;
  const image = pictureOf(cover.thumbnailRenderer);
  const card = cardFrom(cover.navigationEndpoint?.browseEndpoint, title, textOf(cover.subtitle), image);
  if (card) return { type: "card", card };
  const watch = cover.navigationEndpoint?.watchEndpoint;
  if (!watch?.videoId) return null;
  return { type: "song", song: { id: watch.videoId, title, image, ...readByline(runsOf(cover.subtitle)) } };
}

const parseAny = (node: Json): Item | null =>
  node?.musicResponsiveListItemRenderer
    ? parseRow(node.musicResponsiveListItemRenderer)
    : node?.musicTwoRowItemRenderer
      ? parseCover(node.musicTwoRowItemRenderer)
      : null;

const keep = <T,>(list: (T | null)[]): T[] => list.filter((x): x is T => x !== null);

export const songsOf = (items: Item[]): Song[] => items.flatMap((x) => (x.type === "song" ? [x.song] : []));

export function uniqueSongs(songs: Song[]): Song[] {
  const seen = new Set<string>();
  return songs.filter((s) => !seen.has(s.id) && !!seen.add(s.id));
}

function shelf(title: string, nodes: Json[], rows: boolean, endpoint?: Json): Shelf | null {
  const items = keep((nodes || []).map(parseAny));
  if (items.length === 0) return null;
  const allSongs = items.every((x) => x.type === "song");
  const more = endpoint?.browseEndpoint;
  return {
    title,
    look: rows && allSongs ? "songs" : "cards",
    items,
    more: more?.browseId ? { id: more.browseId, params: more.params } : undefined,
  };
}

/** All shelves of a page, top to bottom. */
export function parseShelves(json: Json): Shelf[] {
  const out: (Shelf | null)[] = [];
  const visit = (node: Json) => {
    if (Array.isArray(node)) {
      // "All" results come as loose rows, one box each.
      if (node.some((x) => x?.musicResponsiveListItemRenderer)) out.push(shelf("", node, true));
      return node.forEach(visit);
    }
    if (!node || typeof node !== "object") return;
    for (const key of Object.keys(node)) {
      const x = node[key];
      if (key === "musicCarouselShelfRenderer") {
        const head = x.header?.musicCarouselShelfBasicHeaderRenderer;
        const more = find(head?.moreContentButton, "navigationEndpoint") || head?.title?.runs?.[0]?.navigationEndpoint;
        out.push(shelf(textOf(head?.title), x.contents, !!x.contents?.[0]?.musicResponsiveListItemRenderer, more));
      } else if (key === "musicShelfRenderer") {
        out.push(shelf(textOf(x.title), x.contents, true, x.bottomEndpoint));
      } else if (key === "gridRenderer") {
        out.push(shelf(textOf(x.header?.gridHeaderRenderer?.title), x.items, false));
      } else if (key === "musicCardShelfRenderer") {
        out.push(topResult(x));
      } else visit(x);
    }
  };
  visit(json?.contents ?? json?.continuationContents ?? json);
  const shelves = keep(out);
  const loose = shelves.filter((s) => !s.title && s.look === "songs" || (!s.title && s.items.length === 1));
  if (loose.length < 2) return shelves;
  // Together they are one list, where the first of them stood.
  const items = loose.flatMap((s) => s.items);
  const together: Shelf = { title: "More results", look: items.every((x) => x.type === "song") ? "songs" : "cards", items };
  return shelves.flatMap((s) => (s === loose[0] ? [together] : loose.includes(s) ? [] : [s]));
}

/** The big first hit of a search. */
function topResult(card: Json): Shelf | null {
  const run = card.title?.runs?.[0];
  const title = textOf(card.title);
  const image = pictureOf(card.thumbnail);
  const top = cardFrom(run?.navigationEndpoint?.browseEndpoint, title, textOf(card.subtitle), image);
  const videoId = run?.navigationEndpoint?.watchEndpoint?.videoId;
  const first: Item | null = top
    ? { type: "card", card: top }
    : videoId
      ? { type: "song", song: { id: videoId, title, image, ...readByline(runsOf(card.subtitle)) } }
      : null;
  const items = keep([first, ...(card.contents || []).map(parseAny)]);
  // Songs listed under an artist leave the name out.
  if (top?.kind === "artist") {
    for (const x of items) if (x.type === "song" && !x.song.artists.length) x.song.artists = [{ name: title, id: top.id }];
  }
  return items.length ? { title: "Top result", look: "songs", items } : null;
}

/** Token for the next part of a list, in either of the two forms in use. */
export const nextToken = (json: Json): string | undefined =>
  find(json, "nextContinuationData")?.continuation ||
  find(find(json, "continuationItemRenderer"), "continuationCommand")?.token ||
  undefined;

const rowsOf = (json: Json): Song[] =>
  songsOf(keep(findAll(json, "musicResponsiveListItemRenderer").map(parseRow)));

/** Album, playlist or artist page. */
export function parsePage(json: Json, kind: Card["kind"]): Page {
  if (kind === "artist" || kind === "mood") {
    const head =
      find(json?.header, "musicImmersiveHeaderRenderer") ||
      find(json?.header, "musicVisualHeaderRenderer") ||
      find(json?.header, "musicHeaderRenderer");
    const shelves = parseShelves(json);
    return {
      title: textOf(head?.title),
      subtitle: textOf(head?.monthlyListenerCount) ||
        (textOf(find(head, "subscriberCountText")) && `${textOf(find(head, "subscriberCountText"))} subscribers`) || "",
      description: textOf(head?.description),
      image: pictureOf(head?.thumbnail || head?.foregroundThumbnail),
      songs: songsOf(shelves.find((s) => s.look === "songs")?.items || []),
      shelves,
    };
  }
  const head = find(json, "musicResponsiveHeaderRenderer") || find(json?.header, "musicDetailHeaderRenderer") || {};
  const title = textOf(head.title);
  const image = pictureOf(head.thumbnail);
  const by = runsOf(head.straplineTextOne);
  const owners: ArtistRef[] = by.filter(isArtistPage).map((r) => ({ name: r.text, id: r.id }));
  const tracks = find(json, "musicPlaylistShelfRenderer") || find(json, "musicShelfRenderer");
  const songs = rowsOf(tracks).map((song) =>
    kind === "album"
      ? {
          ...song,
          // Album rows leave out what the header already says.
          image: song.image || image,
          artists: song.artists.length ? song.artists : owners.length ? owners : [{ name: textOf(head.straplineTextOne) }],
          album: { name: title },
        }
      : song,
  );
  return {
    title,
    subtitle: [textOf(head.straplineTextOne), textOf(head.subtitle), textOf(head.secondSubtitle)]
      .filter(Boolean)
      .join(" • "),
    description: textOf(find(head.description, "description") || head.description),
    image,
    songs: uniqueSongs(songs),
    shelves: parseShelves(json).filter((s) => s.look === "cards"),
    next: nextToken(tracks),
  };
}

/** Further tracks of a long playlist. */
export const parseMoreSongs = (json: Json): { songs: Song[]; next?: string } => ({
  songs: rowsOf(json),
  next: nextToken(json),
});

/** The endless list YouTube Music starts from a song. */
export const parseRadio = (json: Json): Song[] =>
  uniqueSongs(
    findAll(json, "playlistPanelVideoRenderer").flatMap((x: Json) => {
      const title = textOf(x.title);
      if (!x.videoId || !title) return [];
      const facts = readByline(runsOf(x.longBylineText || x.shortBylineText));
      return [{ id: x.videoId, title, image: pictureOf(x.thumbnail), ...facts, duration: textOf(x.lengthText) || facts.duration }];
    }),
  );

/** Page ids of the Lyrics and Related tabs beside a song. */
export function parseTabs(json: Json): { lyrics?: string; related?: string } {
  const ids = findAll(json, "tabRenderer").map((t: Json) => t.endpoint?.browseEndpoint?.browseId as string | undefined);
  return { lyrics: ids.find((x) => x?.startsWith("MPLY")), related: ids.find((x) => x?.startsWith("MPTR")) };
}

const hex = (argb: number) => `#${((argb >>> 0) & 0xffffff).toString(16).padStart(6, "0")}`;

export const parseMoods = (json: Json): { title: string; moods: Mood[] }[] =>
  findAll(json, "gridRenderer")
    .map((grid: Json) => ({
      title: textOf(grid.header?.gridHeaderRenderer?.title),
      moods: (grid.items || []).flatMap((x: Json) => {
        const b = x.musicNavigationButtonRenderer;
        const params = b?.clickCommand?.browseEndpoint?.params;
        const title = textOf(b?.buttonText);
        return params && title ? [{ title, params, color: hex(Number(b.solid?.leftStripeColor) || 0x555555) }] : [];
      }),
    }))
    .filter((g) => g.moods.length > 0);

export const parseSuggestions = (json: Json): string[] =>
  findAll(json, "searchSuggestionRenderer")
    .map((x: Json) => textOf(x.suggestion))
    .filter(Boolean);

export const parsePlainLyrics = (json: Json) => {
  const x = find(json, "musicDescriptionShelfRenderer");
  return { text: textOf(x?.description), source: textOf(x?.footer) };
};
