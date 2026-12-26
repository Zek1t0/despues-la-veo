import React, { useEffect, useMemo } from "react";
import { Stack, useRouter } from "expo-router";
import { ThemeProvider } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { AppState, View } from "react-native";
import { TmdbCredentialProvider } from "../providers/tmdb/credential/TmdbCredentialProvider";
import { AppThemeProvider, useAppTheme } from "../theme/AppThemeProvider";
import { createNavigationTheme } from "../theme/navigationTheme";
import { SecondaryBackButton } from "./SecondaryBackButton";
import { maintainLibraryHistory } from "../storage/libraryHistoryMaintenance";
import { WebThemeSynchronizer } from "../theme/WebThemeSynchronizer";

function ThemeBootstrapFallback() {
  const { theme } = useAppTheme();
  return (
    <View style={{ flex: 1, backgroundColor: theme.global.background }}>
      <StatusBar style="light" />
    </View>
  );
}

function ThemedRootLayout() {
  const { theme, effectiveScheme } = useAppTheme();
  const router = useRouter();
  const navigationTheme = useMemo(() => createNavigationTheme(theme), [theme]);

  return (
    <ThemeProvider value={navigationTheme}>
      <WebThemeSynchronizer theme={theme} />
      <StatusBar style={effectiveScheme === "dark" ? "light" : "dark"} />
      <TmdbCredentialProvider>
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: theme.global.background },
            headerBackVisible: false,
            headerLeft: ({ canGoBack }) => canGoBack ? <SecondaryBackButton onPress={() => router.back()} /> : null,
            headerTintColor: theme.global.textPrimary,
            contentStyle: { backgroundColor: theme.global.background },
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="calendario" options={{ title:"Calendario", headerLeft:({canGoBack})=><SecondaryBackButton onPress={()=>canGoBack?router.back():router.replace("/(tabs)/actividad")} /> }} />
          <Stack.Screen name="historial" options={{ title: "Historial y estadísticas",
            headerLeft: ({ canGoBack }) => <SecondaryBackButton onPress={() => canGoBack ? router.back() : router.replace("/(tabs)/actividad")} /> }} />
          <Stack.Screen name="settings/appearance" options={{ title: "Apariencia" }} />
          <Stack.Screen name="settings/tmdb" options={{ title: "Configurar TMDB" }} />
          <Stack.Screen name="settings/about" options={{ title: "Acerca de / Créditos" }} />
        </Stack>
      </TmdbCredentialProvider>
    </ThemeProvider>
  );
}

export default function ProductionRootLayout() {
  useEffect(() => {
    let pending = false;
    const maintain = () => {
      if (pending) return;
      pending = true;
      void maintainLibraryHistory()
        .catch(error => console.warn("No se pudo mantener el historial local.", error))
        .finally(() => { pending = false; });
    };
    maintain();
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") maintain();
    });
    return () => subscription.remove();
  }, []);
  return (
    <AppThemeProvider fallback={<ThemeBootstrapFallback />}>
      <ThemedRootLayout />
    </AppThemeProvider>
  );
}
