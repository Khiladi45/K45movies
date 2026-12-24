import React, { memo } from "react";
import { StyleSheet, View } from "react-native";
import { Image } from "expo-image";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import { artwork } from "../parse";
import { MU } from "../theme";

/** Square cover, or a round one for artists. */
function Cover({ uri, size, round, radius = 6 }: { uri: string; size: number; round?: boolean; radius?: number }) {
  const borderRadius = round ? size / 2 : radius;
  // Covers come in any size; ask for the one that is drawn.
  const wanted = size <= 60 ? 120 : size <= 200 ? 400 : 800;
  return (
    <View style={[styles.box, { width: size, height: size, borderRadius }]}>
      <MaterialCommunityIcons name={round ? "account-music" : "music-note"} size={size * 0.4} color="#4a4a4a" />
      {uri ? (
        <Image
          source={{ uri: artwork(uri, wanted) }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={150}
          recyclingKey={uri}
        />
      ) : null}
    </View>
  );
}
export default memo(Cover);

const styles = StyleSheet.create({
  box: { backgroundColor: MU.raised, overflow: "hidden", alignItems: "center", justifyContent: "center" },
});
