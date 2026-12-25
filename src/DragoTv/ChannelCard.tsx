import React from "react";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Image } from "expo-image";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { providerInfo, type TvChannel } from "./providers";

type Props = {
  channel: TvChannel;
  width?: number;
  loading?: boolean;
  onPress: (channel: TvChannel) => void;
  accentColor?: string;
};

export default function ChannelCard({
  channel,
  width,
  loading = false,
  onPress,
  accentColor = "#ef4444",
}: Props) {
  const pInfo = providerInfo(channel.providerId);

  return (
    <TouchableOpacity
      activeOpacity={0.82}
      onPress={() => onPress(channel)}
      disabled={loading}
      style={[styles.card, width ? { width } : styles.gridCard]}
      accessibilityRole="button"
      accessibilityLabel={`Watch ${channel.title} live on ${channel.providerName}`}
    >
      <View style={styles.thumbWrap}>
        {channel.image ? (
          <Image
            source={{ uri: channel.image }}
            style={styles.logo}
            contentFit="contain"
            transition={150}
          />
        ) : (
          <View style={styles.fallbackLogo}>
            <MaterialCommunityIcons
              name="television-classic"
              size={30}
              color="rgba(255,255,255,0.4)"
            />
          </View>
        )}

        <View style={styles.topRow}>
          <View style={[styles.livePill, { backgroundColor: "#e11d48" }]}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>

          {channel.isTamil ? (
            <View style={[styles.langPill, { backgroundColor: accentColor }]}>
              <Text style={styles.langText}>TAMIL</Text>
            </View>
          ) : channel.isIndia ? (
            <View style={styles.indiaPill}>
              <Text style={styles.indiaText}>IN</Text>
            </View>
          ) : null}
        </View>

        {loading ? (
          <View style={styles.loadingOverlay}>
            <ActivityIndicator size="small" color="#fff" />
          </View>
        ) : null}
      </View>

      <View style={styles.meta}>
        <Text style={styles.title} numberOfLines={1}>
          {channel.title}
        </Text>
        <View style={styles.subRow}>
          <View style={[styles.providerDot, { backgroundColor: pInfo.accent }]} />
          <Text style={styles.providerText} numberOfLines={1}>
            {channel.providerName}
          </Text>
          <Text style={styles.sep}>•</Text>
          <Text style={styles.catText} numberOfLines={1}>
            {channel.category}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 14,
    backgroundColor: "#111318",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.08)",
    overflow: "hidden",
  },
  gridCard: {
    flex: 1,
  },
  thumbWrap: {
    width: "100%",
    aspectRatio: 16 / 9,
    backgroundColor: "#181b22",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
  },
  logo: {
    width: "80%",
    height: "80%",
  },
  fallbackLogo: {
    alignItems: "center",
    justifyContent: "center",
  },
  topRow: {
    position: "absolute",
    top: 7,
    left: 7,
    right: 7,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  livePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: "#fff",
  },
  liveText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  langPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  langText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  indiaPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: "rgba(249,115,22,0.88)",
  },
  indiaText: {
    color: "#fff",
    fontSize: 9,
    fontWeight: "800",
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.58)",
    alignItems: "center",
    justifyContent: "center",
  },
  meta: {
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 4,
  },
  title: {
    color: "#f5f7fa",
    fontSize: 13,
    fontWeight: "700",
  },
  subRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  providerDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  providerText: {
    color: "#9aa3b2",
    fontSize: 11,
    fontWeight: "600",
    flexShrink: 1,
  },
  sep: {
    color: "#4f5664",
    fontSize: 10,
  },
  catText: {
    color: "#778195",
    fontSize: 11,
    flexShrink: 1,
  },
});
