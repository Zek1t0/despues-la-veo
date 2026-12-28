// Learn more https://docs.expo.io/guides/customizing-metro
const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");

const config = getDefaultConfig(__dirname);

// Permite importar assets .wasm (necesario para expo-sqlite en web)
config.resolver.assetExts.push("wasm");

if (process.env.DLV_ANDROID_PUBLIC_RELEASE === "1") {
  const existing = config.resolver.blockList;
  const devRoutes = /[/\\]app[/\\]dev[/\\]/;
  config.resolver.blockList = [...(Array.isArray(existing) ? existing : existing ? [existing] : []), devRoutes];
  const resolveRequest = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, name, platform) => {
    const resolve = resolveRequest ?? context.resolveRequest;
    if (platform === "android" && name.startsWith(".")) {
      const target = path.resolve(path.dirname(context.originModulePath), name);
      if (target === path.join(__dirname, "src/core/androidPublicRelease")) {
        return { type: "sourceFile", filePath: path.join(__dirname, "src/core/androidPublicRelease.enabled.ts") };
      }
      if (target.startsWith(path.join(__dirname, "src/dev") + path.sep)) return { type: "empty" };
    }
    return resolve(context, name, platform);
  };
}

module.exports = config;
