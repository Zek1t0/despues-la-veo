export class MangaDexError extends Error {
  constructor(readonly code: "unavailable" | "invalid-request" | "invalid-response" | "unverified-link" |
    "access-rejected" | "transport" | "timeout" | "cancelled" | "http", readonly status?: number) {
    super(code);
    this.name = "MangaDexError";
  }
}
