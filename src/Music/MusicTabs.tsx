import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import AddProviders from "@/components/providersAdd";
import UserSettings from "@/components/settings";
import { FooterProvider, FooterScreen } from "@/navigation/footerBar";
import YtBottomBar, { type BarItem } from "@/YouTube/components/YtBottomBar";
import MusicExploreScreen from "./screens/MusicExploreScreen";
import MusicHomeScreen from "./screens/MusicHomeScreen";
import MusicLibraryScreen from "./screens/MusicLibraryScreen";

const Tab = createBottomTabNavigator();

// Library keeps the route name of the other layouts' watchlist, so links to it
// from Settings work in every layout.
const ITEMS: BarItem[] = [
  { route: "HomeTab", label: "Home", icon: "home-outline", iconActive: "home" },
  { route: "Explore", label: "Explore", icon: "compass-outline", iconActive: "compass" },
  { route: "Watchlist", label: "Library", icon: "library-outline", iconActive: "library" },
  { route: "Profile", label: "Settings", icon: "settings-outline", iconActive: "settings" },
];

/** The tab navigator of Dragon Music. */
export default function MusicTabs() {
  return (
    <FooterProvider>
      <Tab.Navigator
        tabBar={(props) => <YtBottomBar {...props} items={ITEMS} />}
        screenLayout={({ route, children }) => <FooterScreen routeKey={route.key}>{children}</FooterScreen>}
        screenOptions={{ headerShown: false }}
        initialRouteName="HomeTab"
        backBehavior="initialRoute"
      >
        <Tab.Screen name="HomeTab" component={MusicHomeScreen} />
        <Tab.Screen name="Explore" component={MusicExploreScreen} />
        <Tab.Screen name="Watchlist" component={MusicLibraryScreen} />
        <Tab.Screen name="Profile" component={UserSettings} />
        <Tab.Screen name="Providers" component={AddProviders} />
      </Tab.Navigator>
    </FooterProvider>
  );
}
