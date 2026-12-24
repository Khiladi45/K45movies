# Dragon Music: design and plan

## Why
A music-only layout with the feel of YouTube Music Premium, next to Dragon
Realm, YouTube and Royal Cinema. It takes the place of Dragon TV, which goes.

## What the user gets
- **Home**: suggestion chips (For you, languages, moods), Your favourites (speed
  dial), Quick picks, Listen again, Listen later, "Because you played ...",
  YouTube Music's own rows, new releases and charts.
- **Explore**: new releases, charts, all moods and genres.
- **Library**: liked songs, Listen later (the watchlist), recently played,
  downloads, own playlists, saved albums, playlists and artists.
- **Search**: suggestions, then All / Songs / Albums / Artists / Playlists.
- **Player**: mini player, full player, queue, timed lyrics, related, shuffle,
  repeat, sleep timer. Sound only, goes on with the screen off, endless radio.

## Not in this version
YouTube account sign-in, music videos, an equalizer. Next / previous on the lock
screen: the video library offers play, pause and 10 s jumps there; more needs a
native change and a new build.

## Approaches
1. **App talks to YouTube Music itself, sound through the YouTube provider's
   streams (chosen).** Real songs, albums and artists; reuses tested playback.
2. Filter the YouTube layout's search: quick, but videos instead of songs.
3. A new provider in K45movies-api: updates without an APK, but nothing else
   would use it, and lists, lyrics and radio do not fit the provider shape.

## Structure (`src/Music`)
- `parse.ts` response -> songs, cards, shelves (pure) | `api.ts` requests
- `lyrics.ts` timed lyrics from LRCLIB, else YouTube Music's text
- `queue.ts` order, shuffle, next (pure) | `engine.ts` playback, outside React,
  because React Native draws nothing while the screen is off
- `store.ts` library, history, settings on the phone
- `components/`, `screens/`, `MusicTabs.tsx`

## Steps
1. Remove `src/Tv` and every reference; a saved "tv" layout opens Dragon Realm.
2. Data, parser and tests. 3. Engine, queue and tests. 4. Screens. 5. Type
   check, all tests, emulator: play, next song with the screen off, all screens.
