import { MangaDexError } from "./errors";

export function mangaDexOperationMessage(error: unknown) {
  if (error instanceof MangaDexError) {
    if (error.status === 429 && error.code === "transport") return "MangaDex devolvió una respuesta HTML y limitó las consultas. Volvé a intentar más tarde.";
    if (error.status === 429) return "MangaDex limitó las consultas. Volvé a intentar más tarde.";
    if (error.code === "transport") return "MangaDex no entregó una respuesta JSON utilizable.";
    if (error.code === "timeout") return "La consulta a MangaDex agotó el tiempo disponible.";
    if (error.code === "unverified-link") return "La referencia cruzada de MangaUpdates no coincide o no se pudo verificar.";
    if (error.code === "invalid-request") return "Ingresá un identificador de obra MangaDex válido.";
  }
  return "No se pudo completar la consulta a MangaDex.";
}
