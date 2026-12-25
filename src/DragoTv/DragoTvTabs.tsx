import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import UserSettings from "@/components/settings";
import { useThemeStore } from "@/store/useThemeStore";
import DragoTvHomeScreen from "./screens/DragoTvHomeScreen";
import DragoTvSearchScreen from "./screens/DragoTvSearchScreen";
import DragoTvSourcesScreen from "./screens/DragoTvSourcesScreen";

const Tab = createBottomTabNavigator();

function DragoTvTabBar({ state, navigation, descriptors }: any) {
  const insets = useSafeAreaInsets();
  const { primaryColor } = useThemeStore();

  return (
    <View
      style={[
        styles.bar,
        { paddingBottom: Math.max(insets.bottom, 8), height: 60 + Math.max(insets.bottom, 8) },
      ]}
    >
      {state.routes.map((route: any, index: number) => {
        const focused = state.index === index;
        const { options } = descriptors[route.key];
        const label = options.title ?? route.name;
        const color = focused ? primaryColor : "#7d8594";

        return (
          <TouchableOpacity
            key={route.key}
            style={styles.tab}
            activeOpacity={0.8}
            onPress={() => {
              if (!focused) navigation.navigate(route.name);
            }}
            accessibilityRole="button"
            accessibilityState={focused ? { selected: true } : {}}
            accessibilityLabel={label}
          >
            {options.tabBarIcon?.({ focused, color, size: 22 })}
            <Text style={[styles.label, { color: focused ? "#fff" : "#7d8594" }]}>
              {label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

/**
 * Isolated 5th layout ("Drago TV") containing only the 6 live TV providers:
 * CricfyProvider, JioTvplus, Sportzx, PlayZTV, liveTv, and liveTgTv.
 */
export default function DragoTvTabs() {
  return (
    <View style={{ flex: 1, backgroundColor: "#08090c" }}>
      <Tab.Navigator
        tabBar={(props) => <DragoTvTabBar {...props} />}
        screenOptions={{ headerShown: false }}
        initialRouteName="DragoTvHome"
        backBehavior="initialRoute"
      >
        <Tab.Screen
          name="DragoTvHome"
          component={DragoTvHomeScreen}
          options={{
            title: "Drago TV",
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="television-classic" color={color} size={size} />
            ),
          }}
        />
        <Tab.Screen
          name="DragoTvSearch"
          component={DragoTvSearchScreen}
          options={{
            title: "Search",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="search" color={color} size={size} />
            ),
          }}
        />
        <Tab.Screen
          name="DragoTvSources"
          component={DragoTvSourcesScreen}
          options={{
            title: "Sources",
            tabBarIcon: ({ color, size }) => (
              <MaterialCommunityIcons name="broadcast" color={color} size={size} />
            ),
          }}
        />
        <Tab.Screen
          name="DragoTvSettings"
          component={UserSettings}
          options={{
            title: "Throne",
            tabBarIcon: ({ color, size }) => (
              <Ionicons name="person-circle-outline" color={color} size={size} />
            ),
          }}
        />
      </Tab.Navigator>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    backgroundColor: "#0c0e13",
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.1)",
    paddingTop: 6,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
  },
  label: {
    fontSize: 10.5,
    fontWeight: "600",
  },
});
