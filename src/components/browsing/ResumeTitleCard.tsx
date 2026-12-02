import React, { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { savedMediaPresentation } from "../../core/mediaPresentation";
import { progressPositionCompatible, type PersonalProgress } from "../../core/personalProgress";
import { progressPositionLabel } from "../../core/personalProgressPresentation";
import { mediaClassificationLabel, titleStatusLabel } from "../../core/presentationLabels";
import type { SavedTitleWithProviderReferences } from "../../core/savedTitle";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, space, type } from "../../theme/presentation";
import { PersonalProgressSummary } from "../progress/PersonalProgressSummary";
import { MediaPoster } from "./MediaPoster";
import type { ReviewArtwork } from "./DetailPoster";

export function ResumeTitleCard({ item, width, progress, marked, onPress, reviewArtwork }: {
  item: SavedTitleWithProviderReferences;
  width: number;
  progress?: PersonalProgress;
  marked?: number;
  reviewArtwork?: ReviewArtwork;
  onPress: () => void;
}) {
  const { theme } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const { imageProvider, metadata } = savedMediaPresentation(item);
  const incompatible = !!progress?.position && !progressPositionCompatible(item, progress.position);
  const classification = `${mediaClassificationLabel(item)} · ${titleStatusLabel(item.status, item.medium)}`;
  const label = [`Abrir ${item.title}`, classification,
    progress?.position && `${incompatible ? "Posición conservada, formato incompatible" : "Última posición manual"}: ${progressPositionLabel(progress.position)}`,
    marked && `${marked} unidades marcadas`,
  ].filter(Boolean).join(". ");
  return <Pressable accessibilityRole="button" accessibilityLabel={label} focusable onPress={onPress}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => ({
      width, flexDirection: "row", alignItems: "center", gap: space.md, padding: space.sm,
      borderRadius: radius.card, backgroundColor: theme.global.surface, borderWidth: 2,
      borderColor: focused || pressed ? theme.global.accent : "transparent",
    })}>
    <MediaPoster identity={item.id} imageProvider={imageProvider} metadata={metadata} posterUrl={item.posterUrl}
      context="list" cacheOnly reviewArtwork={reviewArtwork} style={{ width: 60, height: 90, borderRadius: radius.control }} />
    <View style={{ flex: 1, gap: space.xs }}>
      <Text style={[type.title, { color: theme.global.textPrimary }]}>{item.title}</Text>
      <Text style={[type.caption, { color: theme.global.textSecondary }]}>
        {classification}
      </Text>
      <PersonalProgressSummary progress={progress} incompatible={incompatible} />
      <PersonalProgressSummary marked={marked} />
    </View>
  </Pressable>;
}
