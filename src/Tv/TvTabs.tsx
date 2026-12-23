import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import AddProviders from "@/components/providersAdd";
import UserSettings from "@/components/settings";
import { FooterProvider, FooterScreen } from "@/navigation/footerBar";
import YtBottomBar, { type BarItem } from "@/YouTube/components/YtBottomBar";
import TvFavoritesScreen from "./screens/TvFavoritesScreen";
import TvGuideScreen from "./screens/TvGuideScreen";
import TvHomeScreen from "./screens/TvHomeScreen";

const Tab = createBottomTabNavigator();

// Favorites keeps the route name of the other layouts' watchlist, so links to
// it from Settings work in every layout.
const ITEMS: BarItem[] = [
  { route: "HomeTab", label: "TV", icon: "tv-outline", iconActive: "tv" },
  { route: "Guide", label: "Channels", icon: "grid-outline", iconActive: "grid" },
  { route: "Watchlist", label: "Favorites", icon: "heart-outline", iconActive: "heart" },
  { route: "Profile", label: "Settings", icon: "settings-outline", iconActive: "settings" },
];

/** The tab navigator of the TV layout. */
export default function TvTabs() {
  return (
    <FooterProvider>
      <Tab.Navigator
        tabBar={(props) => <YtBottomBar {...props} items={ITEMS} />}
        screenLayout={({ route, children }) => <FooterScreen routeKey={route.key}>{children}</FooterScreen>}
        screenOptions={{ headerShown: false }}
        initialRouteName="HomeTab"
        backBehavior="initialRoute"
      >
        <Tab.Screen name="HomeTab" component={TvHomeScreen} />
        <Tab.Screen name="Guide" component={TvGuideScreen} />
        <Tab.Screen name="Watchlist" component={TvFavoritesScreen} />
        <Tab.Screen name="Profile" component={UserSettings} />
        <Tab.Screen name="Providers" component={AddProviders} />
      </Tab.Navigator>
    </FooterProvider>
  );
}
