import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { create } from "zustand";
import type { File } from "expo-file-system";
import {
  AppUpdate,
  checkForAppUpdate,
  currentVersionName,
  downloadAppUpdate,
  installAppUpdate,
  skipAppUpdate,
} from "@/lib/appUpdate";
import { useThemeStore } from "@/store/useThemeStore";

type PromptState = {
  update: AppUpdate | null;
  mandatory: boolean;
  show: (update: AppUpdate, mandatory: boolean) => void;
  hide: () => void;
};

const usePromptStore = create<PromptState>((set) => ({
  update: null,
  mandatory: false,
  show: (update, mandatory) => set({ update, mandatory }),
  hide: () => set({ update: null, mandatory: false }),
}));

/**
 * Checks for a newer APK and opens the update sheet when there is one.
 * Returns what it found so a "Check for updates" button can say so.
 */
export async function promptForAppUpdate(options?: {
  automatic?: boolean;
}): Promise<"update" | "latest"> {
  const result = await checkForAppUpdate(options);
  if (!result.available) return "latest";
  if (options?.automatic && result.skipped) return "update";
  usePromptStore.getState().show(result.update, result.mandatory);
  return "update";
}

type Phase =
  | { kind: "idle" }
  | { kind: "downloading"; progress: number }
  | { kind: "ready"; file: File }
  | { kind: "error"; message: string };

export default function UpdatePrompt() {
  const { update, mandatory, hide } = usePromptStore();
  const primaryColor = useThemeStore((s) => s.primaryColor);
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });

  // Launch check: quiet on failure, at most every few hours.
  useEffect(() => {
    const timer = setTimeout(() => {
      promptForAppUpdate({ automatic: true }).catch(() => {});
    }, 4000);
    return () => clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (update) setPhase({ kind: "idle" });
  }, [update]);

  // A required update cannot be dismissed with the back button.
  useEffect(() => {
    if (!update || !mandatory) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => true);
    return () => sub.remove();
  }, [update, mandatory]);

  const install = useCallback(async (file: File) => {
    try {
      await installAppUpdate(file);
    } catch (error: any) {
      setPhase({
        kind: "error",
        message:
          error?.message ||
          "Android did not open the installer. Allow DragoFlix to install apps, then try again.",
      });
    }
  }, []);

  const start = useCallback(async () => {
    if (!update) return;
    setPhase({ kind: "downloading", progress: 0 });
    try {
      const file = await downloadAppUpdate(update, (progress) =>
        setPhase({ kind: "downloading", progress }),
      );
      setPhase({ kind: "ready", file });
      await install(file);
    } catch (error: any) {
      setPhase({
        kind: "error",
        message: error?.message || "The update could not be downloaded.",
      });
    }
  }, [install, update]);

  if (!update) return null;

  const later = () => {
    if (mandatory) return;
    hide();
  };
  const skip = () => {
    void skipAppUpdate(update);
    hide();
  };

  const busy = phase.kind === "downloading";
  const percent =
    phase.kind === "downloading" ? Math.round(phase.progress * 100) : 0;

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      onRequestClose={later}
      statusBarTranslucent
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <View style={[styles.badge, { backgroundColor: `${primaryColor}22` }]}>
            <Ionicons name="arrow-up-circle" size={30} color={primaryColor} />
          </View>
          <Text style={styles.title}>
            {mandatory ? "Update required" : "Update available"}
          </Text>
          <Text style={styles.subtitle}>
            Version {update.versionName} · you have {currentVersionName()}
          </Text>

          {update.notes && update.notes.length > 0 && (
            <ScrollView style={styles.notes} contentContainerStyle={{ gap: 8 }}>
              {update.notes.map((note, index) => (
                <View key={index} style={styles.noteRow}>
                  <View style={[styles.dot, { backgroundColor: primaryColor }]} />
                  <Text style={styles.noteText}>{note}</Text>
                </View>
              ))}
            </ScrollView>
          )}

          {busy && (
            <View style={styles.progressWrap}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${percent}%`, backgroundColor: primaryColor },
                  ]}
                />
              </View>
              <Text style={styles.progressText}>Downloading… {percent}%</Text>
            </View>
          )}
          {phase.kind === "error" && (
            <Text style={styles.error}>{phase.message}</Text>
          )}

          <TouchableOpacity
            style={[
              styles.primary,
              { backgroundColor: primaryColor, opacity: busy ? 0.6 : 1 },
            ]}
            disabled={busy}
            onPress={() =>
              phase.kind === "ready" ? void install(phase.file) : void start()
            }
          >
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryText}>
                {phase.kind === "ready"
                  ? "Install"
                  : phase.kind === "error"
                    ? "Try again"
                    : "Update now"}
              </Text>
            )}
          </TouchableOpacity>

          {!mandatory && !busy && (
            <View style={styles.secondaryRow}>
              <TouchableOpacity onPress={later} style={styles.secondary}>
                <Text style={styles.secondaryText}>Later</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={skip} style={styles.secondary}>
                <Text style={styles.secondaryText}>Skip this version</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#141414",
    borderRadius: 20,
    padding: 22,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#262626",
  },
  badge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
  },
  title: { color: "#fff", fontSize: 20, fontWeight: "700" },
  subtitle: { color: "#8b93a0", fontSize: 13, marginTop: 4 },
  notes: { alignSelf: "stretch", maxHeight: 200, marginTop: 18 },
  noteRow: { flexDirection: "row", alignItems: "flex-start", gap: 10 },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
  noteText: { color: "#d4d4d4", fontSize: 14, flex: 1, lineHeight: 20 },
  progressWrap: { alignSelf: "stretch", marginTop: 18 },
  progressTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: "#262626",
    overflow: "hidden",
  },
  progressFill: { height: 6, borderRadius: 3 },
  progressText: { color: "#8b93a0", fontSize: 12, marginTop: 6, textAlign: "center" },
  error: { color: "#f87171", fontSize: 13, marginTop: 14, textAlign: "center" },
  primary: {
    alignSelf: "stretch",
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 20,
  },
  primaryText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  secondaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignSelf: "stretch",
    marginTop: 8,
  },
  secondary: { paddingVertical: 10, paddingHorizontal: 6 },
  secondaryText: { color: "#8b93a0", fontSize: 14 },
});
