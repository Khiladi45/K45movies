import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useNavigation } from "@react-navigation/native";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useThemeStore } from "@/store/useThemeStore";
import { getCachedDragoTv, loadAllDragoTv, type DragoTvLoadResult } from "../api";
import { DRAGO_TV_PROVIDERS, type DragoTvProviderId } from "../providers";
import { useDragoTvFilterStore } from "../store";

export default function DragoTvSourcesScreen() {
  const { primaryColor } = useThemeStore();
  const navigation = useNavigation<any>();
  const setSelectedProvider = useDragoTvFilterStore((s) => s.setSelectedProvider);
  const setSelectedCategory = useDragoTvFilterStore((s) => s.setSelectedCategory);

  const [data, setData] = useState<DragoTvLoadResult | null>(() => getCachedDragoTv());
  const [refreshing, setRefreshing] = useState(false);

  const refresh = useCallback(async (force = false) => {
    setRefreshing(true);
    try {
      const res = await loadAllDragoTv(force);
      setData(res);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!getCachedDragoTv()) refresh(false);
  }, [refresh]);

  const openProvider = (id: DragoTvProviderId) => {
    setSelectedProvider(id);
    setSelectedCategory("All");
    navigation.navigate("DragoTvHome");
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Drago TV Sources</Text>
          <Text style={styles.subtitle}>6 dedicated live TV & sports providers</Text>
        </View>
        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => refresh(true)}
          activeOpacity={0.75}
          disabled={refreshing}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color={primaryColor} />
          ) : (
            <Ionicons name="refresh" size={19} color="#e5e7eb" />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        {DRAGO_TV_PROVIDERS.map((p) => {
          const st = data?.statuses[p.id];
          const ok = st?.status === "ok" && (st?.count ?? 0) > 0;
          return (
            <TouchableOpacity
              key={p.id}
              activeOpacity={0.82}
              style={styles.card}
              onPress={() => openProvider(p.id)}
            >
              <View style={[styles.iconBox, { backgroundColor: `${p.accent}20` }]}>
                <MaterialCommunityIcons name={p.icon} size={26} color={p.accent} />
              </View>
              <View style={styles.info}>
                <View style={styles.nameRow}>
                  <Text style={styles.name}>{p.name}</Text>
                  <View
                    style={[
                      styles.badge,
                      {
                        backgroundColor: !st
                          ? "rgba(148,163,184,0.16)"
                          : ok
                            ? "rgba(34,197,94,0.16)"
                            : "rgba(239,68,68,0.16)",
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.badgeText,
                        { color: !st ? "#94a3b8" : ok ? "#4ade80" : "#f87171" },
                      ]}
                    >
                      {!st ? "IDLE" : ok ? "LIVE" : "UNAVAILABLE"}
                    </Text>
                  </View>
                </View>
                <Text style={styles.tagline} numberOfLines={2}>
                  {p.tagline}
                </Text>
                {st && ok ? (
                  <View style={styles.statsRow}>
                    <Text style={styles.stat}>{st.count} channels</Text>
                    {st.tamilCount > 0 ? (
                      <Text style={[styles.stat, { color: primaryColor }]}>
                        • {st.tamilCount} Tamil
                      </Text>
                    ) : null}
                    {st.indiaCount > 0 ? (
                      <Text style={[styles.stat, { color: "#fb923c" }]}>
                        • {st.indiaCount} India
                      </Text>
                    ) : null}
                  </View>
                ) : st?.error ? (
                  <Text style={styles.errText} numberOfLines={1}>
                    {st.error}
                  </Text>
                ) : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color="#556070" />
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#08090c" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
  },
  title: { color: "#fff", fontSize: 22, fontWeight: "800", letterSpacing: -0.3 },
  subtitle: { color: "#8b93a0", fontSize: 12.5, marginTop: 2 },
  refreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "#14161c",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
  },
  content: { paddingHorizontal: 16, gap: 10, paddingBottom: 110 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#111318",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    padding: 14,
  },
  iconBox: {
    width: 48,
    height: 48,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  info: { flex: 1, gap: 3 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { color: "#f5f7fa", fontSize: 15.5, fontWeight: "700" },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 5 },
  badgeText: { fontSize: 9.5, fontWeight: "800", letterSpacing: 0.4 },
  tagline: { color: "#8b93a0", fontSize: 12, lineHeight: 16 },
  statsRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2, flexWrap: "wrap" },
  stat: { color: "#cbd5e1", fontSize: 11.5, fontWeight: "600" },
  errText: { color: "#f87171", fontSize: 11.5, marginTop: 2 },
});
