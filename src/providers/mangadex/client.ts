import { mangaDexAvailability } from "./availability";
import { mangaDexUuid, MANGADEX_FEED_LIMIT, MANGADEX_FEED_RESULT_LIMIT,
  parseMangaDexAggregate, parseMangaDexFeedPage, type MangaDexFeedScope } from "./editorialChapters";
import { MangaDexError } from "./errors";
import { prepareMangaDexLink } from "./linking";
import { httpRetryAfter } from "../httpRetryAfter";

const API_BASE = "https://api.mangadex.org";
const TIMEOUT_MS = 15_000;
const MAX_BODY_LENGTH = 5_000_000;
export const MANGADEX_ANDROID_USER_AGENT = "DespuesLaVeo-Android-DEV/1";
type Options = Readonly<{
  access?: { mode: "test"; fixtureFetch: typeof fetch } | { mode: "development" | "production"; platform?: string };
  setTimer?: typeof setTimeout;
  clearTimer?: typeof clearTimeout;
  now?: () => number;
}>;

export function createMangaDexClient(options: Options = {}) {
  return buildClient(options).client;
}

function buildClient(options: Options, probe?: (response: Response) => void) {
  const startTimer = options.setTimer ?? setTimeout;
  const stopTimer = options.clearTimer ?? clearTimeout;
  const now = options.now ?? Date.now;
  let cooldownUntil = 0;

  async function request(path: string, signal?: AbortSignal): Promise<unknown> {
    const access = options.access;
    const remote = mangaDexAvailability(access?.mode === "development" ? access.platform : undefined);
    const fixture = access?.mode === "test" && (typeof __DEV__ === "undefined" || __DEV__);
    const remoteEnabled = access?.mode === "development" ? remote.developmentEnabled :
      access?.mode === "production" && remote.productionEnabled;
    if (!fixture && !remoteEnabled && !probe) throw new MangaDexError("unavailable");
    if (signal?.aborted) throw new MangaDexError("cancelled");
    if (now() < cooldownUntil) throw new MangaDexError("cooldown", 429);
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
      const headers = { Accept: "application/json",
        ...(access?.mode === "development" && access.platform === "android" ? { "User-Agent": MANGADEX_ANDROID_USER_AGENT } : {}) };
      const response = await transport(url, { method: "GET", headers,
        credentials: "omit", redirect: "error", signal: controller.signal });
      const retryAfter = response.headers.get("retry-after");
      if (response.status === 429) {
        const receivedAt = now();
        cooldownUntil = Math.max(cooldownUntil, receivedAt + (httpRetryAfter(retryAfter, receivedAt) ?? 10_000));
      }
      probe?.(response);
      if (response.redirected || (response.url && response.url !== url) ||
          (response.status >= 300 && response.status < 400)) throw new MangaDexError("access-rejected", response.status);
      const contentType = response.headers.get("content-type") ?? "";
      if (/html/i.test(contentType)) throw new MangaDexError("transport", response.status);
      if (Number(response.headers.get("content-length")) > MAX_BODY_LENGTH) throw new MangaDexError("invalid-response");
      const body = await response.text();
      if (body.length > MAX_BODY_LENGTH) throw new MangaDexError("invalid-response");
      if (body.trimStart().startsWith("<") || (response.status === 429 && /\bPOWBlock\b/i.test(body))) {
        throw new MangaDexError("transport", response.status);
      }
      if (!response.ok) throw new MangaDexError("http", response.status, retryAfter);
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

  const client = Object.freeze({
    cooldownUntil: () => cooldownUntil,
    async getAggregate(mangaId: string, signal?: AbortSignal) {
      mangaDexUuid(mangaId, "invalid-request");
      return parseMangaDexAggregate(await request(`/manga/${mangaId}/aggregate?includeUnavailable=1`, signal), mangaId);
    },
    async getFeedPage(inventory: MangaDexFeedScope, offset = 0, signal?: AbortSignal) {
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
  return { client, request };
}

let androidProbeStarted = false;
export async function probeMangaDexAndroid(platform: string, signal: AbortSignal) {
  if (typeof __DEV__ === "undefined" || !__DEV__ || platform !== "android" ||
      process.env.EXPO_PUBLIC_MEDIA_REVIEW !== "1" || process.env.EXPO_PUBLIC_MANGADEX_ANDROID_PROBE !== "1" ||
      androidProbeStarted) {
    throw new MangaDexError("unavailable");
  }
  if (signal.aborted) throw new MangaDexError("cancelled");
  androidProbeStarted = true;
  const results: { path: string; status?: number; contentType?: string | null; result?: string }[] = [];
  let current: typeof results[number];
  const { request } = buildClient({ access: { mode: "development", platform } }, response => {
    current.status = response.status;
    current.contentType = response.headers.get("content-type");
  });
  const path = "/manga/32d76d19-8a05-4db0-9fc2-e0b0648fe9d0";
  for (const suffix of ["", "/aggregate?includeUnavailable=1",
    "/feed?includeUnavailable=1&limit=20&offset=0&order%5BcreatedAt%5D=asc"]) {
    current = { path: path + suffix };
    results.push(current);
    try {
      const payload = await request(current.path, signal);
      if (!payload || typeof payload !== "object" || !("result" in payload) || payload.result !== "ok") {
        throw new MangaDexError("invalid-response");
      }
      current.result = "json-ok";
    } catch (error) {
      current.result = error instanceof MangaDexError ? error.code : "transport";
      break;
    }
    if (suffix && suffix.startsWith("/feed")) break;
    await new Promise(resolve => setTimeout(resolve, 1000));
    if (signal.aborted) break;
  }
  return { platform, configuredUserAgent: MANGADEX_ANDROID_USER_AGENT, results };
}

const developmentClients = new Map<string, ReturnType<typeof createMangaDexClient>>();
export function mangaDexDevelopmentClient(platform: string) {
  const existing = developmentClients.get(platform);
  if (existing) return existing;
  const client = createMangaDexClient({ access: { mode: "development", platform } });
  developmentClients.set(platform, client);
  return client;
}
