import { admittedImageUrl } from "../../core/mediaImagePresentation";
import { imagePolicy } from "./imageRuntime";
import React from "react";
import { Image, Platform, type StyleProp, type ViewStyle, type ImageStyle } from "react-native";
import { PosterPlaceholder } from "./PosterPlaceholder";
import { usePosterImageError } from "./usePosterImageError";

export type ReviewArtwork = number | { uri: string; width?: number; height?: number };

export function DetailPoster({ identity, posterUrl, style, imageProvider = "tmdb", resizeMode = "cover", cacheOnly = false, reviewArtwork }: {
  identity: string;
  imageProvider?: string | null;
  resizeMode?: "cover" | "contain";
  posterUrl?: string | null;
  cacheOnly?: boolean;
  reviewArtwork?: ReviewArtwork;
  style: StyleProp<ViewStyle & ImageStyle>;
}) {
  posterUrl = cacheOnly && Platform.OS === "web" ? null : admittedImageUrl(posterUrl, imagePolicy(imageProvider));
  const bundled = typeof __DEV__ !== "undefined" && __DEV__ &&
    (typeof reviewArtwork === "number" || (Platform.OS === "web" && reviewArtwork?.uri.startsWith("/assets/")))
    ? reviewArtwork : undefined;
  const bundledKey = typeof bundled === "object" ? bundled.uri : bundled;
  const { imageFailed, onImageError } = usePosterImageError(identity, bundledKey === undefined ? posterUrl : `test-asset:${bundledKey}`);
  const source = bundled ?? (posterUrl ? { uri: posterUrl, ...(cacheOnly ? { cache: "only-if-cached" as const } : {}) } : null);
  return source && !imageFailed
    ? <Image accessible={false} accessibilityElementsHidden importantForAccessibility="no" aria-hidden
        source={source} resizeMode={resizeMode} style={style} onError={onImageError}
        onLoad={event => {
          // Post-load diagnostic only: source.uri is not a guaranteed final network URL.
          const reported = event.nativeEvent.source?.uri;
          if (bundled === undefined && reported && !admittedImageUrl(reported, imagePolicy(imageProvider))) onImageError();
        }} />
    : <PosterPlaceholder style={style} />;
}
