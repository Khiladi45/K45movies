import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import DetailScreen from "./screens/DetailScreen";
import { HomeGate } from "@/Tmdb/LayoutGates";

const Stack = createNativeStackNavigator();

export default function HomeStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="HomeScreen"
        component={HomeGate}
        // The menu/search header is the first row of each home list, so it
        // scrolls away with the page instead of staying pinned.
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
}
