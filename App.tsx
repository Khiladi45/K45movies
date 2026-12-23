import { useEffect } from "react";
import { Platform } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import "./src/global.css";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { SafeAreaProvider } from "react-native-safe-area-context";
import * as ScreenOrientation from "expo-screen-orientation";
import { queryClient, queryPersistOptions } from "./src/lib/queryClient";
import AppNavigator from "./src/navigation/AppNavigator";
import SandboxWebView from "./src/components/SandboxWebView";
import PlayerOverlay from "./src/player/PlayerOverlay";
import UpdatePrompt from "./src/components/UpdatePrompt";
import { usePlayerStore } from "./src/store/usePlayerStore";
import { ProviderManager } from "./src/services/ProviderManager";
import { useProviderStore } from "./src/store/useProviderStore";
import { startNetworkWarmup, warmProvider } from "./src/lib/networkWarmup";
import { PERF_LOGS } from "./src/lib/perf";
import { warmProviderSession } from "./src/lib/providerApi";

// As early as possible: load the saved provider URLs and open connections to
// the active provider's sites while the first screen renders. The provider
// store is MMKV-backed, so activeProvider is already hydrated here.
if (Platform.OS !== "web") {
  startNetworkWarmup(useProviderStore.getState().activeProvider);
  // Give the first screen's own requests a head start.
  setTimeout(
    () => warmProviderSession(useProviderStore.getState().activeProvider),
    1500,
  );
  useProviderStore.subscribe((state, previous) => {
    if (state.activeProvider !== previous.activeProvider) {
      warmProvider(state.activeProvider);
      warmProviderSession(state.activeProvider);
    }
  });
}

// Dev-only: report when the JS thread (which also runs local providers) is
// blocked, to tell provider parsing cost apart from network time.
if (PERF_LOGS) {
  let expected = Date.now() + 100;
  setInterval(() => {
    const lag = Date.now() - expected;
    if (lag > 250) console.log(`[perf] js thread blocked ${lag}ms`);
    expected = Date.now() + 100;
  }, 100);
}

export default function App() {
  const sessionId = usePlayerStore((s) => s.sessionId);

  useEffect(() => {
    if (Platform.OS === "web") return;
    // Sync the persisted provider store with what's actually on disk and
    // re-download the active bundle if it's missing.
    ProviderManager.reconcileProviderStore().catch(() => {});
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;
    // The app is portrait outside the player. The player unlocks rotation
    // itself; this also restores portrait after the player closes.
    ScreenOrientation.lockAsync(
      ScreenOrientation.OrientationLock.PORTRAIT_UP,
    ).catch(() => {});
  }, []);

  return (
    <SafeAreaProvider>
      <PersistQueryClientProvider
        client={queryClient}
        persistOptions={queryPersistOptions}
      >
        <GestureHandlerRootView style={{ flex: 1 }}>
          <AppNavigator />
          <SandboxWebView />
          <PlayerOverlay key={sessionId} />
          {Platform.OS === "android" && <UpdatePrompt />}
        </GestureHandlerRootView>
      </PersistQueryClientProvider>
    </SafeAreaProvider>
  );
}
