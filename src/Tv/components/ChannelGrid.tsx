import React from "react";
import { FlatList, useWindowDimensions } from "react-native";
import { useFooterScroll, useFooterSpace } from "@/navigation/footerBar";
import type { TvChannel } from "../channels";
import type { TvList } from "../store";
import ChannelCard from "./ChannelCard";

const COLUMNS = 3;
const GAP = 12;
const PAD = 14;

/** Channels three by three. */
export default function ChannelGrid({
  channels,
  list,
  header,
  empty,
}: {
  channels: TvChannel[];
  list?: TvList;
  header?: React.ReactElement;
  empty?: React.ReactElement;
}) {
  const { width } = useWindowDimensions();
  const footerScroll = useFooterScroll();
  const footerSpace = useFooterSpace();
  const card = Math.floor((width - PAD * 2 - GAP * (COLUMNS - 1)) / COLUMNS);
  return (
    <FlatList
      {...footerScroll}
      data={channels}
      keyExtractor={(c) => c.id}
      numColumns={COLUMNS}
      renderItem={({ item }) => <ChannelCard channel={item} width={card} list={list} />}
      columnWrapperStyle={{ gap: GAP, paddingHorizontal: PAD }}
      contentContainerStyle={{ gap: 16, paddingBottom: footerSpace }}
      ListHeaderComponent={header}
      ListEmptyComponent={empty}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={15}
      windowSize={7}
    />
  );
}
