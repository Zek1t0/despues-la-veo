const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
require.extensions[".ts"] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: file,
}).outputText, file);

const { createKitsuClient } = require("../../../src/providers/kitsu/client.ts");
const { kitsuEpisodeAvailability } = require("../../../src/providers/kitsu/editorialEpisodes.ts");
const { kitsuProductSearch, loadKitsuProductDetail, loadKitsuProductEpisodeBlock } = require("../../../src/providers/kitsu/product.ts");
const base = "https://kitsu.app/api/edge";
const animeId = "900719925474099312345";
const scope = { ownerId: "fixture", animeId };
const path = `/anime/${animeId}/episodes`;
const link = (offset, route = path) => `${base}${route}?page%5Blimit%5D=20&page%5Boffset%5D=${offset}`;
const error = code => ({ code });
const hugeId = index => String(90071992547409931234500n + BigInt(index));
const episode = (index, attributes = {}, parent = animeId) => ({
  type: "episodes", id: hugeId(index), attributes: { number: index + 1, ...attributes },
  relationships: { media: { data: { type: "anime", id: parent } } },
});
const page = (count, offset, makeEpisode = episode) => ({
  data: Array.from({ length: Math.min(20, count - offset) }, (_, index) => makeEpisode(offset + index)),
  meta: { count }, links: { next: offset + 20 < count ? link(offset + 20) : null },
});
const works = {
  finished: { status: "finished", episodeCount: 1, subtype: "TV" },
  current: { status: "current", episodeCount: 101, subtype: "TV" },
  upcoming: { status: "upcoming", episodeCount: 1, subtype: "TV" },
  special: { status: "finished", episodeCount: 1, subtype: "special" },
};
const asResponse = payload => payload instanceof Response ? payload : Response.json(payload);
const allowedImage = "https://media.kitsu.app/episodes/thumbnails/1/original.jpeg";
function harness(handler, overrides = {}) {
  let now = 1000;
  const calls = [];
  const client = createKitsuClient({
    fetchImplementation: () => { throw Error("Unexpected live transport"); },
    timing: { now: () => now, wait: async ms => { now += ms; } },
    metadataOptions: { imagePolicy: { exactHosts: ["media.kitsu.app"] } },
    ...overrides,
    editorial: { getBudget: overrides.budget, access: { mode: "test", fixtureFetch: async (raw, init) => {
      const url = new URL(raw);
      assert.equal(url.origin, new URL(base).origin);
      assert.match(url.pathname, /^\/api\/edge\/anime\/\d+(?:\/episodes)?$/);
      assert.equal(init.method, "GET");
      assert.equal(init.credentials, "omit");
      assert.equal(init.redirect, "error");
      const offset = url.searchParams.get("page[offset]");
      calls.push({ offset: offset === null ? null : Number(offset), now });
      return asResponse(await handler(calls.at(-1).offset, calls.length, init, url));
    } } },
  });
  return { client, calls };
}
const originalFetch = global.fetch;
const originalDev = global.__DEV__;
let networkCalls = 0;
global.fetch = () => { networkCalls++; throw Error("External network forbidden"); };
global.__DEV__ = true;
async function main() {
  const first = harness(offset => offset === null
    ? { data: { type: "anime", id: animeId, attributes: works.finished } }
    : page(1, offset, index => {
      const row = episode(index, { relativeNumber: 1.5, seasonNumber: 1, canonicalTitle: "TEST", titles: { es: "Prueba" },
        synopsis: "<p>Resumen</p>", thumbnail: { original: allowedImage }, length: 24.5, airdate: "2026-12-03" });
      row.relationships.media = { links: { related: `${base}/episodes/${row.id}/media` } };
      return row;
    }));
  const normal = await first.client.getEpisodeBlock(scope, { readDeclaredTotal: true });
  const record = normal.episodes[0];
  assert.deepEqual(record.reference, { provider: "kitsu", parentNamespace: "anime", parentId: animeId,
    namespace: "episode", externalId: hugeId(0) });
  assert.equal(record.relativeNumber, 1.5);
  assert.equal(record.seasonNumber, 1);
  assert.equal(record.title, "TEST");
  assert.deepEqual(record.titles, [{ locale: "es", title: "Prueba" }]);
  assert.equal(record.synopsis, "Resumen");
  assert.equal(record.thumbnail, allowedImage);
  assert.equal(record.durationMinutes, 24.5);
  assert.deepEqual(record.airDate, { date: "2026-12-03", provider: "kitsu", field: "airdate" });
  assert.equal(kitsuEpisodeAvailability(record.airDate, "2026-12-04"), "past");
  assert.equal(normal.evidence.declaredTotal, 1);
  assert.equal(normal.evidence.getAttempts, first.calls.length);
  assert.ok(first.calls[1].now - first.calls[0].now >= 1000);

  const variants = harness(offset => page(6, offset, index => episode(index, [
    { airDate: "2026-12-04" }, { airdate: "2026-12-05" },
    { airdate: "2026-02-30", number: -1, length: Infinity, thumbnail: { original: "https://evil.test/x" } },
    {}, { airdate: "2026-12-05", airDate: "2026-12-06" }, { airdate: "invalid", airDate: "2026-12-05" },
  ][index])));
  const records = (await variants.client.getEpisodeBlock(scope)).episodes;
  assert.deepEqual(records.map(row => kitsuEpisodeAvailability(row.airDate, "2026-12-04")),
    ["today-time-unknown", "expected", "unknown", "unknown", "unknown", "expected"]);
  assert.equal(records[0].airDate.field, "airDate");
  assert.equal(records[2].number, null);
  assert.equal(records[2].durationMinutes, null);
  assert.equal(records[2].thumbnail, null);
  assert.equal(records[3].title, null);
  assert.equal(records[3].relativeNumber, null);

  for (const kind of ["upcoming", "special"]) {
    const otherScope = { ownerId: kind, animeId: kind === "special" ? "3424" : "48322" };
    const fixture = harness(offset => offset === null
      ? { data: { type: "anime", id: otherScope.animeId, attributes: works[kind] } }
      : page(1, offset, index => episode(index, {}, otherScope.animeId)));
    const block = await fixture.client.getEpisodeBlock(otherScope, { readDeclaredTotal: true });
    assert.equal(block.evidence.declaredTotal, 1);
    assert.equal(block.episodes[0].number, record.number);
    assert.notDeepEqual(block.episodes[0].reference, record.reference);
    assert.equal(block.episodes[0].seasonNumber, null);
    assert.equal(block.episodes[0].airDate, null);
  }
  const empty = await harness(offset => page(0, offset)).client.getEpisodeBlock(scope);
  assert.equal(empty.evidence.observedCount, 0);
  assert.equal(empty.evidence.traversal, "terminal");
  assert.equal(empty.evidence.relationshipCount, 0);
  console.log("PASS identity, work isolation, optional fields, civil dates, thumbnail policy and empty inventory");

  const current = harness(offset => offset === null
    ? { data: { type: "anime", id: animeId, attributes: works.current } } : page(101, offset));
  const partial = await current.client.getEpisodeBlock(scope, { readDeclaredTotal: true });
  assert.equal(partial.evidence.declaredTotal, 101);
  assert.equal(partial.evidence.traversal, "partial");
  assert.equal(partial.evidence.getAttempts, 5);
  assert.equal(partial.episodes.length, 80);
  const terminal = await current.client.getEpisodeBlock(scope, { continuation: partial.continuation });
  assert.equal(terminal.evidence.traversal, "terminal");
  assert.equal(terminal.evidence.observedCount, 101);
  assert.equal(terminal.evidence.getAttempts, 4);
  assert.equal(terminal.episodes.length, 21);
  assert.deepEqual(current.calls.map(call => call.offset), [null, 0, 20, 40, 60, 0, 60, 80, 100]);
  const changed = harness(offset => page(101, offset, index => episode(index, { number: index + 2 })));
  await assert.rejects(changed.client.getEpisodeBlock(scope, { continuation: partial.continuation }), error("invalid-response"));
  assert.equal(changed.calls.length, 1);
  const bounded = harness(offset => page(101, offset), { budget: 4 });
  assert.equal((await bounded.client.getEpisodeBlock(scope)).evidence.getAttempts, 4);
  assert.ok(current.calls.every((call, i, list) => i === 0 || call.now - list[i - 1].now >= 1000));
  console.log("PASS real GET budget, internal override, boundary rereads, continuation and sequential spacing");

  for (const payload of [
    { data: null, links: {} },
    { ...page(1, 0), data: [episode(0, {}, "2")] },
    { ...page(1, 0), data: [{ ...episode(0), id: 12 }] },
    { ...page(1, 0), data: [{ ...episode(0), attributes: null }] },
    { ...page(2, 0), data: [episode(0), episode(0)] },
    { ...page(21, 0), links: { next: link(0) } },
    { ...page(21, 0), links: { next: link(40) } },
    { ...page(21, 0), links: { next: link(20, "/anime/2/episodes") } },
    { ...page(21, 0), links: { next: link(20).replace("kitsu.app", "outside.test") } },
    { ...page(21, 0), links: { next: link(20) + "&page%5Boffset%5D=40" } },
    { ...page(1, 0), meta: { count: 2 } },
  ]) {
    const bad = harness(() => payload);
    await assert.rejects(bad.client.getEpisodeBlock(scope), error("invalid-response"));
    assert.equal(bad.calls.length, 1);
  }
  const duplicate = harness(offset => page(21, offset, index => episode(index % 20)));
  await assert.rejects(duplicate.client.getEpisodeBlock(scope), error("invalid-response"));
  const inconsistent = harness(offset => page(offset === 0 ? 21 : 22, offset));
  await assert.rejects(inconsistent.client.getEpisodeBlock(scope), error("invalid-response"));
  console.log("PASS malformed, contradictory and duplicate responses, non-advancing and unsafe links");

  const limited = harness((offset, call) => call === 1
    ? new Response(null, { status: 429, headers: { "Retry-After": "2" } }) : page(101, offset));
  const retry = await limited.client.getEpisodeBlock(scope);
  assert.equal(retry.evidence.getAttempts, 5);
  assert.deepEqual(limited.calls.map(call => call.offset), [0, 0, 20, 40, 60]);
  assert.ok(limited.calls[1].now - limited.calls[0].now >= 2000);
  const blocked = harness(() => new Response(null, { status: 429 }));
  await assert.rejects(blocked.client.getEpisodeBlock(scope), error("rate-limited"));
  await assert.rejects(blocked.client.getEpisodeBlock(scope), error("rate-limited"));
  assert.equal(blocked.calls.length, 1);
  const timedOut = harness(() => new Promise(() => {}), { setTimer: callback => setTimeout(callback, 0) });
  await assert.rejects(timedOut.client.getEpisodeBlock(scope), error("timeout"));

  let finish;
  const joined = harness(() => new Promise(resolve => { finish = resolve; }));
  const owner = joined.client.getEpisodeBlock(scope);
  const observer = new AbortController();
  const leaving = joined.client.getEpisodeBlock(scope, {}, observer.signal);
  const remaining = joined.client.getEpisodeBlock(scope);
  observer.abort();
  await assert.rejects(leaving, error("cancelled"));
  finish(page(1, 0));
  assert.equal(await owner, await remaining);
  assert.equal(joined.calls.length, 1);
  const controller = new AbortController();
  const cancelled = harness((_, __, init) => new Promise(() => {
    assert.ok(init.signal);
    controller.abort();
    assert.equal(init.signal.aborted, true);
  }));
  await assert.rejects(cancelled.client.getEpisodeBlock(scope, {}, controller.signal), error("cancelled"));
  console.log("PASS 429 with and without Retry-After, timeout, cancellation and observer isolation");

  global.__DEV__ = false;
  await assert.rejects(loadKitsuProductEpisodeBlock(scope, "web"), error("unavailable"));
  await assert.rejects(first.client.getEpisodeBlock(scope), error("unavailable"));
  const direct = createKitsuClient({ fetchImplementation: global.fetch, apiBase: "https://kitsu.io/api/edge",
    editorial: { access: { mode: "development", platform: "android" } } });
  await assert.rejects(direct.getEpisodeBlock(scope), error("unavailable"));
  global.__DEV__ = true;
  await assert.rejects(loadKitsuProductEpisodeBlock(scope, "ios"), error("unavailable"));
  assert.equal(networkCalls, 0);
  const productRequests = [];
  global.fetch = async raw => {
    const url = new URL(raw);
    assert.equal(url.origin, "https://kitsu.io");
    productRequests.push(url.pathname);
    const work = { type: "anime", id: animeId, attributes: { canonicalTitle: "TEST" } };
    if (url.pathname.endsWith("/episodes")) return asResponse(page(1, 0));
    return asResponse({ data: url.pathname.endsWith("/anime") ? [work] : work });
  };
  assert.equal((await kitsuProductSearch(() => "web").search("TEST"))[0].reference.externalId, animeId);
  assert.equal((await loadKitsuProductDetail(animeId, "android")).id, animeId);
  assert.equal((await loadKitsuProductEpisodeBlock(scope, "android")).episodes[0].reference.externalId, hugeId(0));
  assert.deepEqual(productRequests, ["/api/edge/anime", `/api/edge/anime/${animeId}`, `/api/edge${path}`]);
  console.log("PASS closed production and unsupported platform gates, zero external requests, episode lookups or image downloads");
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => {
  global.fetch = originalFetch;
  if (originalDev === undefined) delete global.__DEV__;
  else global.__DEV__ = originalDev;
});
