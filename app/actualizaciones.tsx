import { Redirect, useLocalSearchParams } from "expo-router";

export default function LegacyActivityRoute() {
  const params = useLocalSearchParams();
  return <Redirect href={{ pathname: "/(tabs)/actividad", params }} />;
}
