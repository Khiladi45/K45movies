import React, { memo, useEffect, useState } from "react";
import { StyleProp, StyleSheet, View } from "react-native";
import { Image, ImageStyle } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { posterFor } from "@/lib/tmdbPosters";

type Props = {
  uri?: string | null;
  title?: string;
  /** The provider's link; some sites put the film's year only there. */
  link?: string;
  style?: StyleProp<ImageStyle>;
  contentFit?: "cover" | "contain";
  transition?: number;
};

/**
 * A title's poster. When the provider has none, or its image does not load,
 * the poster comes from TMDB; a film icon shows if that has none either.
 */
function PosterImage({
  uri,
  title,
  link,
  style,
  contentFit = "cover",
  transition = 200,
}: Props) {
  const [broken, setBroken] = useState<string | null>(null);
  const [found, setFound] = useState<{ key: string; uri: string | null } | null>(null);
  const key = `${title}|${link}`;
  const usable = uri && broken !== uri ? uri : null;
  const fallback = found?.key === key ? found.uri : null;

  useEffect(() => {
    if (usable || !title) return;
    let live = true;
    posterFor(title, link).then((poster) => {
      if (live) setFound({ key, uri: poster });
    });
    return () => {
      live = false;
    };
  }, [usable, title, link, key]);

  const shown = usable || (fallback && broken !== fallback ? fallback : null);
  if (!shown) {
    return (
      <View style={[styles.empty, style as any]}>
        <Ionicons name="film-outline" size={26} color="#444" />
      </View>
    );
  }
  return (
    <Image
      source={{ uri: shown }}
      style={style}
      contentFit={contentFit}
      transition={transition}
      recyclingKey={shown}
      onError={() => setBroken(shown)}
    />
  );
}

export default memo(PosterImage);

const styles = StyleSheet.create({
  empty: { alignItems: "center", justifyContent: "center", backgroundColor: "#151515" },
});
