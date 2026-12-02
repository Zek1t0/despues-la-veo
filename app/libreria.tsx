import { Redirect, useLocalSearchParams } from "expo-router";

export default function LegacyLibraryRoute() {
  const params = useLocalSearchParams();
  return <Redirect href={{ pathname: "/(tabs)/biblioteca", params }} />;
}
