import { admittedImageUrl, TMDB_IMAGE_HOSTS } from "../../core/mediaImagePresentation";
export function posterUrl(posterPath?: string | null, size: "w185" | "w342" = "w342") {
  if (!posterPath) return null;
  return admittedImageUrl(`https://image.tmdb.org/t/p/${size}${posterPath}`, TMDB_IMAGE_HOSTS);
}
