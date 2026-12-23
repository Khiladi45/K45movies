import React from "react";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import UserSettings from "@/components/settings";
import AddProviders from "@/components/providersAdd";
import { FooterProvider, FooterScreen } from "@/navigation/footerBar";
import YtBottomBar from "./components/YtBottomBar";
import YtHomeScreen from "./screens/YtHomeScreen";
import YtShortsScreen from "./screens/YtShortsScreen";
import YtWatchlistScreen from "./screens/YtWatchlistScreen";

const Tab = createBottomTabNavigator();

/**
 * The tab navigator used while Settings → Layout is "YouTube Layout".
 *
 * The bar shows Home | Shorts | Watchlist | Settings. Home is the initial
 * route and `backBehavior="initialRoute"` sends Back from any other tab to
 * Home; Back on Home leaves the app. Search is a root-stack screen.
 */
export default function YtTabs() {
  return (
    <FooterProvider>
    <Tab.Navigator
      tabBar={(props) => <YtBottomBar {...props} />}
      screenLayout={({ route, children }) =>
        // Shorts has no footer, and its players draw best without a wrapper.
        route.name === "Shorts" ? (
          <>{children}</>
        ) : (
          <FooterScreen routeKey={route.key}>{children}</FooterScreen>
        )
      }
      screenOptions={{ headerShown: false }}
      initialRouteName="HomeTab"
      backBehavior="initialRoute"
    >
      <Tab.Screen name="HomeTab" component={YtHomeScreen} />
      <Tab.Screen name="Shorts" component={YtShortsScreen} />
      <Tab.Screen name="Watchlist" component={YtWatchlistScreen} />
      <Tab.Screen name="Profile" component={UserSettings} />
      <Tab.Screen name="Providers" component={AddProviders} />
    </Tab.Navigator>
    </FooterProvider>
  );
}
