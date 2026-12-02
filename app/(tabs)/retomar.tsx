import { useRouter } from "expo-router";
import LibraryScreen from "./biblioteca";

export default function ResumeLibraryRoute() {
  const router = useRouter();
  return <LibraryScreen resumeOnly onReturn={() => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/biblioteca");
  }} />;
}
