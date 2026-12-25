import React from "react";
import { Image } from "expo-image";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import type { AppLayout } from "@/store/useLayoutStore";

const RED = "#ff0033";

/** Name beside the logo in the header of each layout. */
export const headerTitle = (layout: AppLayout) =>
  layout === "youtube"
    ? "DragoTube"
    : layout === "music"
      ? "DragoMusic"
      : layout === "tv"
        ? "Drago TV"
        : "DragoFlix";

/** The header logo of a layout: the dragon, a red play button, or a red disc. */
export default function LayoutMark({ layout, size }: { layout: AppLayout; size: number }) {
  if (layout === "youtube") {
    return (
      <Svg width={size * 0.8} height={size * 0.565} viewBox="0 0 34 24">
        <Rect width={34} height={24} rx={7} fill={RED} />
        <Path d="M13.6 6.9v10.2l8.8-5.1z" fill="#fff" />
      </Svg>
    );
  }
  if (layout === "music") {
    return (
      <Svg width={size * 0.68} height={size * 0.68} viewBox="0 0 32 32">
        <Circle cx={16} cy={16} r={16} fill={RED} />
        <Circle cx={16} cy={16} r={9} fill="none" stroke="#fff" strokeWidth={1.7} />
        <Path d="M13.3 11.4v9.2l7.6-4.6z" fill="#fff" />
      </Svg>
    );
  }
  if (layout === "tv") {
    return (
      <Svg width={size * 0.78} height={size * 0.68} viewBox="0 0 32 28">
        <Rect y={4} width={32} height={22} rx={6} fill={RED} />
        <Path d="M12.5 10.5v9l7.5-4.5z" fill="#fff" />
        <Path d="M11 4l5-3 5 3" fill="none" stroke={RED} strokeWidth={2} strokeLinecap="round" />
      </Svg>
    );
  }
  return (
    <Image
      source={require("../../assets/headericon.png")}
      style={{ width: size, height: size }}
      contentFit="contain"
    />
  );
}
