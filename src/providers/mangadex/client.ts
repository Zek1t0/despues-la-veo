import { mangaDexAvailability } from "./availability";
import { mangaDexUuid, MANGADEX_FEED_LIMIT, MANGADEX_FEED_RESULT_LIMIT,
  parseMangaDexAggregate, parseMangaDexFeedPage, type MangaDexInventory } from "./editorialChapters";
import { MangaDexError } from "./errors";
import { prepareMangaDexLink } from "./linking";

const API_BASE = "https://api.mangadex.org";
const TIMEOUT_MS = 15_000;
const MAX_BODY_LENGTH = 5_000_000;
type Options = Readonly<{
  access?: { mode: "test"; fixtureFetch: typeof fetch } | { mode: "development" | "production" };
  setTimer?: typeof setTimeout;
  clearTimer?: typeof clearTimeout;
}>;

export function createMangaDexClient(options: Options = {}) {
  const startTimer = options.setTimer ?? setTimeout;
  const stopTimer = options.clearTimer ?? clearTimeout;

  async function request(path: string, signal?: AbortSignal): Promise<unknown> {
    const access = options.access;
    const remote = mangaDexAvailability();
    const fixture = access?.mode === "test" && (typeof __DEV__ === "undefined" || __DEV__);
    const remoteEnabled = access?.mode === "development" ? remote.developmentEnabled :
      access?.mode === "production" && remote.productionEnabled;
    if (!fixture && !remoteEnabled) throw new MangaDexError("unavailable");
    if (signal?.aborted) throw new MangaDexError("cancelled");
    const transport = fixture ? access.fixtureFetch : fetch;
    const url = API_BASE + path;
    const controller = new AbortController();
    let interrupt: (error: MangaDexError) => void = () => {};
    const interrupted = new Promise<never>((_, reject) => { interrupt = reject; });
    const stop = (code: "cancelled" | "timeout") => {
      interrupt(new MangaDexError(code));
      controller.abort();
    };
    const abort = () => stop("cancelled");
    signal?.addEventListener("abort", abort, { once: true });
    const timer = startTimer(() => stop("timeout"), TIMEOUT_MS);

    const perform = async () => {
      if (controller.signal.aborted) throw new MangaDexError("cancelled");
      const response = await transport(url, { method: "GET", headers: { Accept: "application/json" },
        credentials: "omit", redirect: "error", signal: controller.signal });
      if (response.redirected || (response.url && response.url !== url) ||
          (response.status >= 300 && response.status < 400)) throw new MangaDexError("access-rejected", response.status);
      const contentType = response.headers.get("content-type") ?? "";
      if (/html/i.test(contentType)) throw new MangaDexError("transport", response.status);
      if (Number(response.headers.get("content-length")) > MAX_BODY_LENGTH) throw new MangaDexError("invalid-response");
      const body = await response.text();
      if (body.length > MAX_BODY_LENGTH) throw new MangaDexError("invalid-response");
      if (body.trimStart().startsWith("<")) throw new MangaDexError("transport", response.status);
      if (!response.ok) throw new MangaDexError("http", response.status);
      try { return JSON.parse(body) as unknown; }
      catch { throw new MangaDexError("invalid-response"); }
    };
    try {
      const result = await Promise.race([perform(), interrupted]);
      if (signal?.aborted) throw new MangaDexError("cancelled");
      return result;
    } catch (error) {
      if (error instanceof MangaDexError) throw error;
      throw new MangaDexError("transport");
    } finally {
      stopTimer(timer);
      signal?.removeEventListener("abort", abort);
    }
  }

  return Object.freeze({
    async getAggregate(mangaId: string, signal?: AbortSignal) {
      mangaDexUuid(mangaId, "invalid-request");
      return parseMangaDexAggregate(await request(`/manga/${mangaId}/aggregate?includeUnavailable=1`, signal), mangaId);
    },
    async getFeedPage(inventory: MangaDexInventory, offset = 0, signal?: AbortSignal) {
      const mangaId = mangaDexUuid(inventory.mangaId, "invalid-request");
      if (!Number.isSafeInteger(offset) || offset < 0 || offset % MANGADEX_FEED_LIMIT !== 0 ||
          offset + MANGADEX_FEED_LIMIT > MANGADEX_FEED_RESULT_LIMIT) throw new MangaDexError("invalid-request");
      const params = new URLSearchParams({ includeUnavailable: "1", limit: String(MANGADEX_FEED_LIMIT),
        offset: String(offset), "order[createdAt]": "asc" });
      return parseMangaDexFeedPage(await request(`/manga/${mangaId}/feed?${params}`, signal), inventory, offset);
    },
    async prepareLink(mangaId: string, saved: Parameters<typeof prepareMangaDexLink>[2], signal?: AbortSignal) {
      mangaDexUuid(mangaId, "invalid-request");
      const selection = { ownerId: saved.ownerId, reference: { ...saved.reference } };
      return prepareMangaDexLink(await request(`/manga/${mangaId}`, signal), mangaId, selection);
    },
  });
}
