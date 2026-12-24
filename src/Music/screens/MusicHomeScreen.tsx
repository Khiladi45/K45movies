import React, { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useFooterScroll, useFooterSpace } from "@/navigation/footerBar";
import { queryClient } from "@/lib/queryClient";
import Chips from "../components/Chips";
import { MINI_HEIGHT } from "../components/MiniPlayer";
import MusicHeader from "../components/MusicHeader";
import { CardShelf, ShelfSkeleton, ShelfView, SongColumns, Trouble } from "../components/Shelves";
import SpeedDial from "../components/SpeedDial";
import { localCard, moodCard, useCharts, useExplore, useHomeRows, useMoods, usePage, useQuickPicks, useRelated } from "../hooks";
import { openCard } from "../open";
import { songsOf } from "../parse";
import { LATER, RECENT, useMusicLibrary } from "../store";
import { MU } from "../theme";
import type { Item, Mood, Song } from "../types";

const YOU = "For you";
/** Suggestion types after "For you", in this order when YouTube offers them. */
const SUGGESTIONS = [
  "Tamil", "Hindi", "Telugu", "Malayalam", "Romance", "Party", "Chill", "Feel good", "Sad", "Workout", "Energize", "Focus", "Sleep", "Devotional", "Kannada", "Punjabi", "Pop", "Hip-hop", "Rock", "K-Pop",
];

const asItems = (songs: Song[]): Item[] => songs.map((song) => ({ type: "song", song }));

function ForYou({ tamil }: { tamil?: Mood }) {
  const played = useMusicLibrary((s) => s.played);
  const later = useMusicLibrary((s) => s.later);
  const picks = useQuickPicks();
  const rows = useHomeRows();
  const explore = useExplore();
  const charts = useCharts();
  const language = usePage(tamil ? moodCard(tamil) : undefined);
  const last = played[0]?.song;
  const related = useRelated(last?.id, !!last);

  const languageSongs = language.data?.songs ?? [];
  const personal = picks.data ?? [];
  const again = useMemo(() => asItems(played.slice(0, 20).map((p) => p.song)), [played]);
  const nothing = !rows.data && !explore.data && !charts.data && !language.data;
  if (nothing && rows.isError && explore.isError) {
    return (
      <>
        <SpeedDial />
        <Trouble text="Couldn't reach YouTube Music. Your downloads still play from the Library." onRetry={() => queryClient.refetchQueries({ queryKey: ["music"], type: "active" })} />
      </>
    );
  }
  return (
    <>
      <SpeedDial />
      {personal.length ? <SongColumns title="Quick picks" over="From what you play and like" songs={personal} radio /> : null}
      {again.length ? <CardShelf title="Listen again" items={again} size={118} action="More" onAction={() => openCard(localCard(RECENT, "Recently played"))} /> : null}
      {later.length ? <CardShelf title="Listen later" items={asItems(later.slice(0, 20))} size={118} action="More" onAction={() => openCard(localCard(LATER, "Listen later"))} /> : null}
      {nothing ? <><ShelfSkeleton /><ShelfSkeleton /></> : null}
      {languageSongs.length ? <SongColumns title={`${tamil!.title} hits`} songs={languageSongs.slice(0, 24)} /> : null}
      {(rows.data ?? []).map((s, i) => <ShelfView key={s.title + i} shelf={s} />)}
      {last && related.data?.length ? (
        <SongColumns title={last.title} over="Because you played" songs={songsOf(related.data[0].items)} />
      ) : null}
      {(explore.data ?? []).map((s, i) => <ShelfView key={s.title + i} shelf={s} />)}
      {(charts.data ?? []).filter((s) => s.title !== "Languages").map((s, i) => <ShelfView key={s.title + i} shelf={s} />)}
      {(language.data?.shelves ?? []).filter((s) => s.look === "cards" && !/community/i.test(s.title)).map((s, i) => (
        <CardShelf key={s.title + i} title={s.title} over={tamil?.title} items={s.items} />
      ))}
    </>
  );
}

function MoodRows({ mood }: { mood: Mood }) {
  const page = usePage(moodCard(mood));
  if (page.isLoading) return <><ShelfSkeleton /><ShelfSkeleton /><ShelfSkeleton /></>;
  if (page.isError) return <Trouble text={`Couldn't load ${mood.title} music.`} onRetry={() => page.refetch()} />;
  return <>{(page.data?.shelves ?? []).map((s, i) => <ShelfView key={s.title + i} shelf={s} />)}</>;
}

export default function MusicHomeScreen() {
  const moods = useMoods();
  const [chip, setChip] = useState(YOU);
  const [refreshing, setRefreshing] = useState(false);
  const scroll = useFooterScroll();
  const space = useFooterSpace();
  const all = useMemo(() => (moods.data ?? []).flatMap((g) => g.moods), [moods.data]);
  const offered = useMemo(
    () => SUGGESTIONS.map((t) => all.find((m) => m.title === t)).filter((m): m is Mood => !!m),
    [all],
  );
  const mood = offered.find((m) => m.title === chip);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await queryClient.refetchQueries({ queryKey: ["music"], type: "active" }).catch(() => {});
    setRefreshing(false);
  }, []);
  return (
    <View style={styles.page}>
      <LinearGradient colors={MU.glow} style={styles.glow} />
      <MusicHeader />
      <Chips items={[YOU, ...offered.map((m) => m.title)].map((label) => ({ key: label, label }))} value={mood ? chip : YOU} onChange={setChip} />
      <ScrollView
        {...scroll}
        key={mood ? chip : YOU}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: space + MINI_HEIGHT + 16 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor="#fff" colors={["#ff4b2b"]} progressBackgroundColor="#1b1b1b" />}
      >
        {mood ? <MoodRows mood={mood} /> : <ForYou tamil={offered[0]} />}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: MU.bg },
  glow: { position: "absolute", top: 0, left: 0, right: 0, height: 360 },
});
