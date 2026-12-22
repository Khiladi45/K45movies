/**
 * Timing logs ("[perf] ..." in logcat / Metro). On in development builds; a
 * release build prints them only when bundled with EXPO_PUBLIC_K45_PERF=1,
 * which is how release-speed measurements are taken. Expo inlines the value
 * at bundle time, so normal release builds carry no logging cost.
 */
export const PERF_LOGS =
  (typeof __DEV__ !== "undefined" && __DEV__) ||
  process.env.EXPO_PUBLIC_K45_PERF === "1";
