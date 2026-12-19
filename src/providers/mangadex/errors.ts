export class MangaDexError extends Error {
  constructor(readonly code: "unavailable" | "invalid-request" | "invalid-response" | "unverified-link" |
    "access-rejected" | "transport" | "timeout" | "cancelled" | "http" | "cooldown", readonly status?: number,
    readonly retryAfter?: string | null) {
    super(code);
    this.name = "MangaDexError";
  }
}
