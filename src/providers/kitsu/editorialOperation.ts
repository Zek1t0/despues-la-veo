import type { MetadataImageHostPolicy } from "../../core/metadataImageUrl";
import { metadataObject } from "../../core/metadataValidation";
import { KitsuError } from "./errors";
import { kitsuEpisodePath, kitsuEpisodeScope, parseKitsuEpisodePage,
  type KitsuEpisode, type KitsuEpisodePage, type KitsuEpisodeScope } from "./editorialEpisodes";

export const KITSU_EDITORIAL_POLICY = Object.freeze({ pageSize: 20, getBudget: 5 });
export const KITSU_EDITORIAL_SESSION_POLICY = Object.freeze({ getBudget: 25, durationMs: 45_000 });

type PageEvidence = Readonly<{ offset: number; signature: string }>;
export type KitsuEpisodeContinuation = Readonly<{
  scope: KitsuEpisodeScope;
  nextOffset: number;
  relationshipCount: number | null;
  observedIds: readonly string[];
  first: PageEvidence;
  last: PageEvidence;
}>;
export type KitsuEpisodeAction = Readonly<{
  continuation?: KitsuEpisodeContinuation;
  readDeclaredTotal?: boolean;
  session?: Readonly<{ beforeGet: () => void; canWait: (ms: number) => boolean }>;
}>;
export class KitsuEpisodeContinuationError extends KitsuError {
  constructor() { super("invalid-response"); }
}
export type KitsuEpisodeBlock = Readonly<{
  scope: KitsuEpisodeScope;
  episodes: readonly KitsuEpisode[];
  evidence: Readonly<{
    source: "kitsu";
    checkedAt: number;
    declaredTotal: number | null | undefined;
    relationshipCount: number | null;
    observedCount: number;
    traversal: "partial" | "terminal";
    getAttempts: number;
  }>;
  continuation: KitsuEpisodeContinuation | null;
}>;

type Request = (path: string, signal: AbortSignal, beforeGet: () => void) => Promise<unknown>;
function abortCheck(signal?: AbortSignal) { if (signal?.aborted) throw new KitsuError("cancelled"); }
function invalid(): never { throw new KitsuError("invalid-response"); }
function sameScope(a: KitsuEpisodeScope, b: KitsuEpisodeScope) {
  return a.ownerId === b.ownerId && a.animeId === b.animeId;
}
function signature(page: KitsuEpisodePage) {
  return JSON.stringify([page.nextOffset, page.episodes.map(e =>
    [e.reference.externalId, e.number, e.relativeNumber, e.seasonNumber])]);
}

function observe(block: Promise<KitsuEpisodeBlock>, signal?: AbortSignal) {
  if (!signal) return block;
  return new Promise<KitsuEpisodeBlock>((resolve, reject) => {
    const cancel = () => reject(new KitsuError("cancelled"));
    signal.addEventListener("abort", cancel, { once: true });
    void block.then(resolve, reject).finally(() => signal.removeEventListener("abort", cancel));
  });
}

export function createKitsuEditorialOperation(options: {
  apiBase: string;
  imagePolicy?: MetadataImageHostPolicy;
  request: Request;
  now: () => number;
  wait: (ms: number, signal?: AbortSignal) => Promise<void>;
  retryWaitLimit: number;
  budget?: number;
}) {
  const budget = options.budget ?? KITSU_EDITORIAL_POLICY.getBudget;
  if (!Number.isSafeInteger(budget) || budget < 4) throw new KitsuError("invalid-request");
  const size = KITSU_EDITORIAL_POLICY.pageSize;
  const active = new Map<string, { key: string; task: Promise<KitsuEpisodeBlock>; signal: AbortSignal }>();

  async function run(scope: KitsuEpisodeScope, action: KitsuEpisodeAction, signal: AbortSignal) {
    let getAttempts = 0;
    const beforeGet = () => {
      if (getAttempts >= budget) throw new KitsuError("invalid-request");
      action.session?.beforeGet();
      getAttempts++;
    };
    async function get(path: string) {
      const initial = getAttempts;
      try { return await options.request(path, signal, beforeGet); }
      catch (error) {
        if (!(error instanceof KitsuError) || error.code !== "rate-limited" ||
            getAttempts === initial || getAttempts >= budget ||
            error.retryAfterMs === undefined || error.retryAfterMs > options.retryWaitLimit ||
            action.session?.canWait(error.retryAfterMs) === false) throw error;
        await options.wait(error.retryAfterMs, signal);
        return options.request(path, signal, beforeGet);
      }
    }
    async function page(offset: number) {
      const params = new URLSearchParams({ "page[limit]": String(size), "page[offset]": String(offset) });
      return parseKitsuEpisodePage(await get(`${kitsuEpisodePath(scope)}?${params}`),
        scope, options.apiBase, offset, size, options.imagePolicy);
    }

    const previous = action.continuation;
    const ids = new Set(previous?.observedIds);
    let offset: number | null = previous?.nextOffset ?? 0;
    let first = previous?.first, last = previous?.last;
    let relationshipCount = previous?.relationshipCount ?? null;
    let declaredTotal: number | null | undefined;
    if (action.readDeclaredTotal) {
      const params = new URLSearchParams({ "fields[anime]": "episodeCount" });
      const raw = await get(`/anime/${scope.animeId}?${params}`);
      if (!metadataObject(raw) || !metadataObject(raw.data) || raw.data.type !== "anime" ||
          raw.data.id !== scope.animeId || !metadataObject(raw.data.attributes)) invalid();
      const count = raw.data.attributes.episodeCount;
      declaredTotal = typeof count === "number" && Number.isSafeInteger(count) && count >= 0 ? count : null;
    }
    if (previous) {
      for (const edge of previous.first.offset === previous.last.offset ? [previous.first] : [previous.first, previous.last]) {
        const current = await page(edge.offset).catch(error => {
          if (error instanceof KitsuError && error.code === "invalid-response") throw new KitsuEpisodeContinuationError();
          throw error;
        });
        if (signature(current) !== edge.signature || current.relationshipCount !== relationshipCount) {
          throw new KitsuEpisodeContinuationError();
        }
      }
    }
    const episodes: KitsuEpisode[] = [];
    let readPage = false;
    while (offset !== null && getAttempts < budget) {
      const current = await page(offset);
      if (previous && relationshipCount !== current.relationshipCount) throw new KitsuEpisodeContinuationError();
      if (readPage && relationshipCount !== current.relationshipCount) invalid();
      relationshipCount = current.relationshipCount;
      last = { offset, signature: signature(current) };
      first ??= last;
      for (const episode of current.episodes) {
        const id = episode.reference.externalId;
        if (ids.has(id)) {
          if (previous) throw new KitsuEpisodeContinuationError();
          invalid();
        }
        ids.add(id);
        episodes.push(episode);
      }
      offset = current.nextOffset;
      readPage = true;
    }
    abortCheck(signal);
    if (!readPage || !first || !last) throw new KitsuError("invalid-request");
    const continuation = offset === null ? null :
      { scope, nextOffset: offset, relationshipCount, observedIds: [...ids], first, last };
    return { scope, episodes, continuation, evidence: {
      source: "kitsu", checkedAt: options.now(), declaredTotal, relationshipCount, observedCount: ids.size,
      traversal: continuation ? "partial" : "terminal", getAttempts,
    } } satisfies KitsuEpisodeBlock;
  }
  return async (input: KitsuEpisodeScope, action: KitsuEpisodeAction = {}, caller?: AbortSignal) => {
    abortCheck(caller);
    const scope = kitsuEpisodeScope(input);
    const previous = action.continuation;
    if (previous && (!sameScope(previous.scope, scope) || !Number.isSafeInteger(previous.nextOffset) ||
      previous.nextOffset <= 0 || previous.nextOffset !== previous.observedIds.length ||
      new Set(previous.observedIds).size !== previous.nextOffset || previous.first.offset !== 0 ||
      previous.last.offset !== previous.nextOffset - size || previous.last.offset % size !== 0 ||
      (previous.last.offset === 0 && previous.first.signature !== previous.last.signature))) {
      throw new KitsuError("invalid-request");
    }
    const snapshot = { readDeclaredTotal: action.readDeclaredTotal === true, continuation: previous && {
      ...previous, scope, observedIds: [...previous.observedIds], first: { ...previous.first }, last: { ...previous.last },
    }, session: action.session };
    const key = JSON.stringify({ ...snapshot, session: undefined });
    const scopeKey = JSON.stringify([scope.ownerId, scope.animeId]);
    const current = active.get(scopeKey);
    if (current && !current.signal.aborted) {
      if (current.key !== key || action.session) throw new KitsuError("invalid-request");
      return observe(current.task, caller);
    }
    const signal = caller ?? new AbortController().signal;
    const task = run(scope, snapshot, signal).finally(() => {
      if (active.get(scopeKey)?.task === task) active.delete(scopeKey);
    });
    active.set(scopeKey, { key, task, signal });
    return task;
  };
}
