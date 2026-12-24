export type ArtistRef = { name: string; id?: string };

export type Song = {
  /** YouTube video id. */
  id: string;
  title: string;
  artists: ArtistRef[];
  album?: { name: string; id?: string };
  image: string;
  /** "3:20" */
  duration?: string;
};

export type CardKind = "album" | "playlist" | "artist" | "mood" | "local";

/** Something that opens a page. */
export type Card = {
  kind: CardKind;
  /** Browse id, or for "local" the name of a list on this phone. */
  id: string;
  title: string;
  subtitle: string;
  image: string;
  /** Extra browse argument (moods). */
  params?: string;
};

export type Item = { type: "song"; song: Song } | { type: "card"; card: Card };

export type Shelf = {
  title: string;
  /** "songs" is drawn as rows, "cards" as covers. */
  look: "songs" | "cards";
  items: Item[];
  /** Page with everything of this shelf. */
  more?: { id: string; params?: string };
};

export type Page = {
  title: string;
  subtitle: string;
  description: string;
  image: string;
  /** Tracks of an album or playlist. */
  songs: Song[];
  shelves: Shelf[];
  /** Loads the next part. */
  next?: string;
};

export type Mood = { title: string; params: string; color: string };

export type LyricLine = { at: number; text: string };
export type Lyrics = { synced: LyricLine[]; plain: string; source: string };

export type SearchFilter = "all" | "songs" | "albums" | "artists" | "playlists";
