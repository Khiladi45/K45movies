import React, { useEffect, useRef } from "react";
import { StyleSheet, View } from "react-native";
import Video, { type VideoRef } from "react-native-video";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFooterStore } from "@/navigation/footerBar";
import YtToast from "@/YouTube/components/YtToast";
import { BUFFER_AHEAD } from "@/lib/playbackBuffer";
import { ensureBackgroundPermissions } from "@/lib/backgroundPermissions";
import { attach, events, pause, reportPlaying, restoreQueue, suspend, usePlayer } from "../engine";
import { startBackgroundClock, tick } from "../backgroundClock";
import { clearManifests } from "../sources";
import { useMusicSheets } from "../store";
import MiniPlayer from "./MiniPlayer";
import NowPlaying from "./NowPlaying";
import SongSheets from "./SongSheets";

const TAB_ROUTES = ["HomeTab", "Explore", "Watchlist", "Profile", "Providers"];

/** The sound itself. See engine.ts for why it is steered by commands. */
function Sound() {
  const source = usePlayer((s) => s.source);
  const playing = usePlayer((s) => s.playing);
  const ref = useRef<VideoRef | null>(null);
  const started = !!source;
  useEffect(() => {
    if (started) ensureBackgroundPermissions();
  }, [started]);
  if (!source) return null;
  return (
    <Video
      ref={(v) => {
        ref.current = v;
        attach(v as any);
      }}
      source={source as any}
      style={styles.sound}
      paused={!playing}
      playInBackground
      playWhenInactive
      showNotificationControls
      ignoreSilentSwitch="ignore"
      bufferConfig={BUFFER_AHEAD as any}
      progressUpdateInterval={400}
      onLoad={(d) => events.load(Number(d.duration) || 0)}
      onProgress={(d) => {
        tick();
        events.progress(Number(d.currentTime) || 0);
      }}
      onBuffer={(d) => events.buffer(!!d.isBuffering)}
      onPlaybackStateChanged={(d) => reportPlaying(!!d.isPlaying)}
      onAudioBecomingNoisy={pause}
      onEnd={events.end}
      onError={events.error}
    />
  );
}

/** Player, sheets and toast shared by every screen of Dragon Music. */
export default function MusicHost({ routeName }: { routeName?: string }) {
  const insets = useSafeAreaInsets();
  const footerHidden = useFooterStore((s) => s.hidden);
  const onTab = TAB_ROUTES.includes(routeName ?? "HomeTab");
  const bottom = (onTab && !footerHidden ? 57 + insets.bottom : insets.bottom) + 8;
  const videoScreen = routeName === "Player";

  useEffect(() => {
    clearManifests();
    restoreQueue();
    const stopClock = startBackgroundClock();
    return () => {
      stopClock();
      suspend();
      attach(null);
      useMusicSheets.getState().close();
    };
  }, []);
  useEffect(() => {
    if (videoScreen) pause();
  }, [videoScreen]);

  return (
    <>
      <View style={styles.hidden} pointerEvents="none">
        <Sound />
      </View>
      {videoScreen ? null : <MiniPlayer bottom={bottom} />}
      <NowPlaying />
      <SongSheets />
      <YtToast />
    </>
  );
}

const styles = StyleSheet.create({
  hidden: { position: "absolute", width: 1, height: 1, opacity: 0, left: 0, top: 0 },
  sound: { width: 1, height: 1 },
});
