import React from "react";
import { Text, useWindowDimensions } from "react-native";
import { Tabs, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAppTheme } from "../../src/theme/AppThemeProvider";
import { OrganizationButton } from "../../src/components/organization/OrganizationUI";

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { width, fontScale=1 } = useWindowDimensions();
  const labelLines=Math.ceil(10*7*fontScale/Math.max(32,width/3-12));
  const { theme } = useAppTheme();
  const router = useRouter();
  const returnToLibrary = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/biblioteca");
  };
  const secondaryHeader = () => <OrganizationButton label="Volver" icon="arrow-back" iconOnly variant="quiet" onPress={returnToLibrary} />;

  return (
    <Tabs
      initialRouteName="biblioteca"
      backBehavior="history"
      screenOptions={({ route }) => {
        const icon = (() => {
          switch (route.name) {
            case "buscar":
              return { on: "search", off: "search-outline" } as const;
            case "biblioteca":
              return { on: "library", off: "library-outline" } as const;
            case "etiquetas":
              return { on: "pricetag", off: "pricetag-outline" } as const;
            case "actividad":
              return { on: "refresh-circle", off: "refresh-circle-outline" } as const;
            case "ajustes":
              return { on: "settings", off: "settings-outline" } as const;
            default:
              return { on: "ellipse", off: "ellipse-outline" } as const;
          }
        })();

        const label = (() => {
          switch (route.name) {
            case "buscar":
              return "Buscar";
            case "biblioteca":
              return "Biblioteca";
            case "etiquetas":
              return "Etiquetas";
            case "actividad":
              return "Actividad";
            case "ajustes":
              return "Ajustes";
            default:
              return route.name;
          }
        })();

        return {
          headerStyle: { backgroundColor: theme.global.background },
          headerTintColor: theme.global.textPrimary,

          tabBarAccessibilityLabel: label,
          tabBarLabel: ({color}) => <Text style={{color,fontSize:12,fontWeight:"700",textAlign:"center",width:"100%"}}>{label}</Text>,
          tabBarLabelStyle: { fontSize: 12, fontWeight: "700" },

          tabBarActiveTintColor: theme.global.accent,
          tabBarInactiveTintColor: theme.global.textMuted,

          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons
              name={focused ? icon.on : icon.off}
              size={size ?? 22}
              color={color}
            />
          ),

          tabBarStyle: {
            backgroundColor: theme.global.background,
            borderTopColor: theme.global.border,
            borderTopWidth: 1,

            // ✅ evita conflicto con barra del sistema
            height: Math.max(58,38+labelLines*14*fontScale) + insets.bottom,
            paddingBottom: 8 + insets.bottom,
            paddingTop: 6,

            // ✅ web: que no se corte fácil
            overflow: "hidden",
          },

          tabBarItemStyle: {
            paddingHorizontal: 6,
          },
        };
      }}
    >
      {/* Opcional: orden fijo */}
      <Tabs.Screen name="biblioteca" options={{ title: "Biblioteca" }} />
      <Tabs.Screen name="buscar" options={{ title: "Buscar" }} />
      <Tabs.Screen name="actividad" options={{ title: "Actividad" }} />
      <Tabs.Screen name="retomar" options={{ title: "Retomar", href: null }} />
      <Tabs.Screen name="etiquetas" options={{ title: "Etiquetas", href: null, headerLeft: secondaryHeader }} />
      <Tabs.Screen name="ajustes" options={{ title: "Ajustes", href: null, headerLeft: secondaryHeader }} />
    </Tabs>
  );
}
