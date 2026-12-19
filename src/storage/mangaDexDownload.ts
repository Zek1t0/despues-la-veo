import { mangaDexAvailability } from "../providers/mangadex/availability";
import { createMangaDexClient, mangaDexDevelopmentClient } from "../providers/mangadex/client";
import { MangaDexError } from "../providers/mangadex/errors";
import { httpRetryAfter } from "../providers/httpRetryAfter";
import { initDb } from "./db";
import { checkMangaDexCancelled, commitMangaDexFeedPage, commitMangaDexInventory, readMangaDexDownload } from "./mangaDexInventory";
import type { ProgressDatabase } from "./personalProgressRepo";

type Client = ReturnType<typeof createMangaDexClient>;
type Scope = Parameters<typeof readMangaDexDownload>[0];
const active = new WeakMap<ProgressDatabase, Set<string>>();
const nextRequestAt = new WeakMap<Client, number>();
export const MANGADEX_DOWNLOAD_LIMITS = Object.freeze({ requests: 5, pages: 4, elapsedMs: 45_000, spacingMs: 1000,
  retryWaitMs: 10_000 });

function wait(ms: number, signal: AbortSignal) {
  checkMangaDexCancelled(signal);
  return new Promise<void>((resolve, reject) => {
    const abort = () => { clearTimeout(timer); reject(new MangaDexError("cancelled")); };
    const timer = setTimeout(() => { signal.removeEventListener("abort", abort); resolve(); }, ms);
    signal.addEventListener("abort", abort, { once: true });
  });
}

export async function downloadMangaDexInventory(scope: Scope, platform: string, intent: "refresh" | "continue",
  caller: AbortSignal, options: { db?: ProgressDatabase; fixtureClient?: Client; onProgress?: (groups: number) => void;
    timing?: { now: () => number; wait: typeof wait } } = {}) {
  const fixture = options.fixtureClient && !!options.db && (typeof __DEV__ === "undefined" || __DEV__);
  if (!fixture && !mangaDexAvailability(platform).developmentEnabled) throw new MangaDexError("unavailable");
  checkMangaDexCancelled(caller);
  const client = fixture ? options.fixtureClient! : mangaDexDevelopmentClient(platform);
  const db = options.db ?? await initDb();
  checkMangaDexCancelled(caller);
  const key = JSON.stringify([scope.ownerId, scope.mangaId]);
  const operations = active.get(db) ?? new Set<string>();
  if (operations.has(key)) throw Error("La descarga de esta obra ya está en curso.");
  active.set(db, operations);
  operations.add(key);
  const controller = new AbortController(), signal = controller.signal;
  const abort = () => controller.abort();
  caller.addEventListener("abort", abort, { once: true });
  const timing = options.timing ?? { now: Date.now, wait };
  const limits = MANGADEX_DOWNLOAD_LIMITS;
  const deadline = timing.now() + limits.elapsedMs;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; abort(); }, limits.elapsedMs);
  let requests = 0;
  async function request<T>(perform: () => Promise<T>) {
    for (let attempt = 0; ; attempt++) {
      checkMangaDexCancelled(signal);
      const blocked = client.cooldownUntil();
      if (attempt === 0 && blocked > timing.now()) throw new MangaDexError("cooldown", 429);
      const next = nextRequestAt.get(client) ?? 0;
      const delay = Math.max(blocked, next) - timing.now();
      if (requests >= limits.requests || timing.now() >= deadline) throw new MangaDexError("timeout");
      if (delay > limits.retryWaitMs || timing.now() + Math.max(0, delay) >= deadline) throw new MangaDexError("http", 429);
      // Reserve the start time before waiting so concurrent works cannot start together.
      nextRequestAt.set(client, timing.now() + Math.max(0, delay) + limits.spacingMs);
      if (delay > 0) await timing.wait(delay, signal);
      checkMangaDexCancelled(signal);
      if (timing.now() >= deadline) throw new MangaDexError("timeout");
      requests++;
      try {
        const result = await perform();
        checkMangaDexCancelled(signal);
        if (timing.now() >= deadline) throw new MangaDexError("timeout");
        return result;
      }
      catch (error) {
        if (!(error instanceof MangaDexError) || error.code !== "http" || error.status !== 429) throw error;
        const pause = httpRetryAfter(error.retryAfter ?? null, timing.now());
        if (pause === null || pause > limits.retryWaitMs || attempt || requests >= limits.requests) throw error;
      }
    }
  }
  try {
    let current = await readMangaDexDownload(scope, db);
    if (intent === "refresh") {
      const aggregate = await request(() => client.getAggregate(scope.mangaId, signal));
      const saved = await commitMangaDexInventory(scope, aggregate, current.revision, db, { signal });
      options.onProgress?.(saved.known.length);
      current = await readMangaDexDownload(scope, db);
      if (current.revision !== saved.revision) throw Error("La obra o revisión MangaDex cambió.");
    }
    for (let index = 0; current.feed && current.feed.offset !== null && index < limits.pages && requests < limits.requests; index++) {
      const { offset, target, snapshotRevision } = current.feed;
      const page = await request(() => client.getFeedPage(target, offset, signal));
      const next = await commitMangaDexFeedPage(scope, { revision: current.revision, snapshotRevision, offset }, page, signal, db);
      current = { revision: current.revision + 1, feed: { offset: next, target, snapshotRevision: snapshotRevision + 1 } };
    }
    return { canContinue: current.feed?.offset != null };
  } catch (error) {
    if (timedOut) throw new MangaDexError("timeout");
    throw error;
  } finally {
    clearTimeout(timer);
    caller.removeEventListener("abort", abort);
    operations.delete(key);
  }
}
