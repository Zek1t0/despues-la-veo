import React from "react";
import { Platform, Text, View, useWindowDimensions } from "react-native";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, space, type } from "../../theme/presentation";
import { DetailPoster } from "./DetailPoster";
import { MediaBanner } from "./MediaBanner";
import { MediaPoster, type MediaPosterProps } from "./MediaPoster";

type Props = Pick<MediaPosterProps, "identity" | "imageProvider" | "metadata" | "posterUrl" | "cacheOnly"> & {
  title: string;
  subtitle: string;
  genres?: readonly string[];
  fallbackLabel?: string | null;
  backdropUrl?: string | null;
};

const backdropStyle = { width: "100%", aspectRatio: 4.2, borderRadius: radius.control } as const;

export function TitleDetailHeader({ title, subtitle, genres, fallbackLabel, posterUrl, backdropUrl, ...art }: Props) {
  const { theme } = useAppTheme();
  const { width, fontScale } = useWindowDimensions();
  const stacked = width - space.lg * 2 - 80 - space.md < 156 * fontScale;
  return <View style={{ gap: space.md }}>
    {backdropUrl
      ? <DetailPoster identity={`${art.identity}:backdrop`} imageProvider={art.imageProvider} posterUrl={backdropUrl} cacheOnly={art.cacheOnly} style={backdropStyle} />
      : <MediaBanner {...art} style={backdropStyle} />}
    <View style={{ flexDirection: stacked ? "column" : "row", flexWrap: "wrap", alignItems: "flex-start", gap: space.md }}>
      <MediaPoster {...art} posterUrl={posterUrl} style={{ width: 80, height: 120, borderRadius: radius.control }} />
      <View testID={Platform.OS === "web" && !stacked ? "detail-header-copy" : undefined}
        style={{ flex: stacked ? undefined : 1, width: stacked ? "100%" : undefined, minWidth: 0, maxWidth: "100%", gap: space.xs }}>
        <Text accessibilityRole="header" style={[type.heading, { color: theme.global.textPrimary }]}>{title}</Text>
        <Text style={{ color: theme.global.textSecondary }}>{subtitle}</Text>
        {!!genres?.length && <Text style={{ color: theme.global.textSecondary }}>{genres.join(" · ")}</Text>}
        {fallbackLabel ? <Text style={{ color: theme.global.textMuted }}>{fallbackLabel}</Text> : null}
      </View>
    </View>
  </View>;
}
