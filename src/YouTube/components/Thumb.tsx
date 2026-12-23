import React, { memo, useState } from "react";
import type { StyleProp } from "react-native";
import { Image, type ImageContentFit, type ImageStyle } from "expo-image";

/** A video's thumbnail. YouTube lacks the large size of some; those use the small one. */
function Thumb({
  uri,
  style,
  contentFit = "cover",
}: {
  uri: string;
  style: StyleProp<ImageStyle>;
  contentFit?: ImageContentFit;
}) {
  const [failed, setFailed] = useState("");
  const small = uri.replace(/\/(hq720|maxresdefault|sddefault|oardefault|oar2|frame0)(_custom_\d+)?\.jpg.*$/, "/hqdefault.jpg");
  return (
    <Image
      source={{ uri: failed === uri ? small : uri }}
      style={style}
      contentFit={contentFit}
      transition={150}
      onError={() => setFailed(uri)}
    />
  );
}

export default memo(Thumb);
