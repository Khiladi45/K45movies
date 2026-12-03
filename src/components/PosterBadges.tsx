// Small overlays for movie thumbnails: the print (HDRip / PreDVD / Original…)
// top-left and the star rating bottom-right. Pure display, never focusable.
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { printTag, printTone } from "@/lib/printTag";
import { usePostRating } from "@/hooks/usePostRating";

export function PrintBadge({ tag, size = "small" }: { tag: string | null | undefined; size?: "small" | "large" }) {
  if (!tag) return null;
  return (
    <View
      pointerEvents="none"
      style={[styles.print, size === "large" && styles.printLarge, { backgroundColor: printTone(tag) }]}
    >
      <Text style={[styles.printText, size === "large" && styles.textLarge]} numberOfLines={1}>
        {tag}
      </Text>
    </View>
  );
}

export function RatingBadge({ rating, size = "small" }: { rating: number | null | undefined; size?: "small" | "large" }) {
  if (!rating || !(rating > 0)) return null;
  return (
    <View pointerEvents="none" style={[styles.rating, size === "large" && styles.ratingLarge]}>
      <Ionicons name="star" size={size === "large" ? 12 : 9} color="#facc15" />
      <Text style={[styles.ratingText, size === "large" && styles.textLarge]}>{rating.toFixed(1)}</Text>
    </View>
  );
}

/** Inline (not overlaid) version for text rows: "HDRip  ★ 7.4". */
export function InlineBadges({ tag, rating }: { tag?: string | null; rating?: number | null }) {
  if (!tag && !(rating && rating > 0)) return null;
  return (
    <View style={styles.inline} pointerEvents="none">
      {tag ? (
        <View style={[styles.inlinePrint, { backgroundColor: printTone(tag) }]}>
          <Text style={styles.printText}>{tag}</Text>
        </View>
      ) : null}
      {rating && rating > 0 ? (
        <View style={styles.inlineRating}>
          <Ionicons name="star" size={11} color="#facc15" />
          <Text style={styles.ratingText}>{rating.toFixed(1)}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  print: {
    position: "absolute",
    top: 5,
    left: 5,
    maxWidth: "85%",
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
  },
  printLarge: { top: 8, left: 8, paddingHorizontal: 7, paddingVertical: 3 },
  printText: { color: "#fff", fontSize: 9, fontWeight: "800", letterSpacing: 0.2 },
  rating: {
    position: "absolute",
    right: 5,
    bottom: 5,
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "rgba(0,0,0,0.72)",
  },
  ratingLarge: { right: 8, bottom: 8, paddingHorizontal: 7, paddingVertical: 3 },
  ratingText: { color: "#fff", fontSize: 9, fontWeight: "800" },
  textLarge: { fontSize: 12 },
  inline: { flexDirection: "row", alignItems: "center", gap: 8 },
  inlinePrint: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  inlineRating: { flexDirection: "row", alignItems: "center", gap: 3 },
});

/** Print + ★ overlays for a provider post thumbnail (reads its title). */
export function PostBadges({ title, size }: { title: string | null | undefined; size?: "small" | "large" }) {
  const rating = usePostRating(title);
  return (
    <>
      <PrintBadge tag={printTag(title)} size={size} />
      <RatingBadge rating={rating} size={size} />
    </>
  );
}
