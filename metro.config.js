const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const config = getDefaultConfig(__dirname);

// cheerio's exports map offers a "browser" condition, but Metro's default
// conditionNames omit it and fall through to the ESM build, which imports
// node:stream and fails to resolve. Providers only ever call cheerio.load(),
// which the browser build provides.
const CHEERIO_BROWSER = path.resolve(
  __dirname,
  "node_modules/cheerio/dist/browser/index.js",
);
// Gradle/CMake write thousands of files under android/ and each native
// module's android/build and .cxx folders. Metro watched them all and stayed
// at 100% CPU after every native build, answering the app in 4-8 s. No JS is
// ever imported from those folders.
const ANDROID_BUILD_OUTPUT =
  /[\\/](android[\\/](app[\\/])?build|android[\\/]buildOutput_[^\\/]+|android[\\/]\.cxx|android[\\/]\.gradle|\.gradle|\.cxx)[\\/].*/;
const existingBlockList = config.resolver.blockList;
config.resolver.blockList = [
  ...(Array.isArray(existingBlockList)
    ? existingBlockList
    : existingBlockList
      ? [existingBlockList]
      : []),
  ANDROID_BUILD_OUTPUT,
];

const resolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  const request = moduleName === "cheerio" ? CHEERIO_BROWSER : moduleName;
  return resolveRequest
    ? resolveRequest(context, request, platform)
    : context.resolveRequest(context, request, platform);
};

module.exports = withNativeWind(config, { input: "./src/global.css" });
