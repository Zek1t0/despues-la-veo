module.exports = ({ config }) => {
  if (process.env.DLV_ANDROID_PUBLIC_RELEASE !== "1") return config;

  return {
    ...config,
    android: { ...config.android, allowBackup: false },
    plugins: [
      ...config.plugins.map(plugin => plugin === "expo-secure-store"
        ? ["expo-secure-store", { configureAndroidBackup: false }]
        : plugin),
      "./scripts/withPublicAndroidBackup",
    ],
  };
};
