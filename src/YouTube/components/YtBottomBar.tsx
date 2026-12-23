import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ProfileAvatar from "@/components/ProfileAvatar";
import { useProfileStore } from "@/store/useProfileStore";
import { FooterBar, Glass } from "@/navigation/footerBar";

export type BarItem = {
  route: string;
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  iconActive: React.ComponentProps<typeof Ionicons>["name"];
};

// The four tabs of the YouTube layout: Home | Shorts | Watchlist | Settings.
// Search is a stack screen opened from the Home header; "Providers" stays
// registered so the layout can always be switched back, but has no button.
const ITEMS: BarItem[] = [
  { route: "HomeTab", label: "Home", icon: "home-outline", iconActive: "home" },
  { route: "Shorts", label: "Shorts", icon: "film-outline", iconActive: "film" },
  { route: "Watchlist", label: "Watchlist", icon: "bookmark-outline", iconActive: "bookmark" },
  { route: "Profile", label: "Settings", icon: "settings-outline", iconActive: "settings" },
];

export default function YtBottomBar({
  state,
  navigation,
  items = ITEMS,
}: {
  state: any;
  navigation: any;
  /** The TV layout uses the same bar with its own tabs. */
  items?: BarItem[];
}) {
  const insets = useSafeAreaInsets();
  const profile = useProfileStore((s) => s.profiles.find((p) => p.id === s.activeProfileId));
  const activeName: string = state.routes[state.index]?.name;
  const routeKey: string = state.routes[state.index]?.key;
  const onShorts = activeName === "Shorts";

  // The bar is hidden while a Short is playing (full-screen vertical video).
  if (onShorts) return null;

  return (
    <FooterBar routeKey={routeKey} height={insets.bottom + 70}>
    <View style={[styles.bar, { paddingBottom: insets.bottom }]}>
      <Glass routeKey={routeKey} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, styles.tint]} />
      {items.map((item) => {
        const route = state.routes.find((r: any) => r.name === item.route);
        if (!route) return null;
        const focused = activeName === item.route;
        const color = focused ? "#fff" : "#c8c8c8";
        return (
          <TouchableOpacity
            key={item.route}
            style={styles.tab}
            accessibilityRole="button"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={item.label}
            onPress={() => {
              const event = navigation.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (!focused && !event.defaultPrevented) {
                navigation.navigate(item.route);
              }
            }}
          >
            {item.route === "Profile" ? (
              <View style={[styles.avatar, focused && styles.avatarOn]}>
                <ProfileAvatar uri={profile?.avatarUri || "preset:dragon"} size={22} />
              </View>
            ) : (
              <Ionicons name={focused ? item.iconActive : item.icon} size={24} color={color} />
            )}
            <Text style={[styles.label, { color }]}>{item.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
    </FooterBar>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: "rgba(255,255,255,0.16)", paddingTop: 6 },
  tint: { backgroundColor: "rgba(15,15,15,0.42)" },
  tab: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3, minHeight: 50 },
  label: { fontSize: 10 },
  avatar: { width: 26, height: 26, borderRadius: 13, borderWidth: 1.5, borderColor: "transparent", alignItems: "center", justifyContent: "center", marginVertical: -1 },
  avatarOn: { borderColor: "#fff" },
});
