const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const ts = require("typescript");

require.extensions[".ts"] = (module, file) => module._compile(ts.transpileModule(fs.readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }, fileName: file,
}).outputText, file);

const { createMangaDexClient } = require("../../../src/providers/mangadex/client.ts");
const { mangaDexAvailability } = require("../../../src/providers/mangadex/availability.ts");
const { parseMangaDexAggregate, parseMangaDexFeedPage } = require("../../../src/providers/mangadex/editorialChapters.ts");
const { mangaUpdatesIdFromMangaDexLink } = require("../../../src/providers/mangadex/linking.ts");
const { mangaUpdatesReference } = require("../../../src/providers/mangaupdates/identity.ts");

const base = "https://api.mangadex.org";
const uuid = index => `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
const soloId = "32d76d19-8a05-4db0-9fc2-e0b0648fe9d0";
const group = (chapter, id, others = [], count = 1 + others.length) => ({
  chapter, id: uuid(id), others: others.map(uuid), count,
});
const volume = (label, chapters) => ({ volume: label, count: Object.keys(chapters).length, chapters });
const aggregate = volumes => ({ result: "ok", volumes });
const solo = aggregate({ 1: volume("1", { 1: { ...group("1", 1, [2], 3), isUnavailable: true } }),
  2: volume("2", { 1: group("1", 3) }) });
const demon = aggregate({ 23: volume("23", { "205.5": group("205.5", 4) }) });
const days = aggregate({ none: volume("none", { "475.5": group("475.5", 5), extra: group("none", 6) }) });
const entry = (index, attributes = {}, mangaId = soloId) => ({
  type: "chapter", id: uuid(index), attributes, relationships: [{ type: "manga", id: mangaId }],
});
const feed = (data, total = data.length, offset = 0) => ({ result: "ok", response: "collection", limit: 20, offset, total, data });
const work = (mu, id = soloId) => ({ result: "ok", data: { id, type: "manga",
  attributes: { title: { en: "Solo Leveling" }, links: { mu } } } });
const saved = (id = "15180124327", ownerId = "solo") => ({ ownerId, reference: mangaUpdatesReference(id) });
const error = code => ({ code });
const fixture = (fixtureFetch, options = {}) => createMangaDexClient({ access: { mode: "test", fixtureFetch }, ...options });

let externalCalls = 0;
global.fetch = () => { externalCalls++; throw Error("Unexpected live transport"); };
test.after(() => assert.equal(externalCalls, 0));

test("Aggregate conserva agrupaciones, números repetidos, fracciones y especiales", () => {
  const inventory = parseMangaDexAggregate(solo, soloId);
  assert.equal(inventory.coverage, "unaccredited");
  assert.deepEqual(inventory.groups.map(group => [group.volume, group.number]), [["1", "1"], ["2", "1"]]);
  assert.deepEqual(inventory.groups[0].members.map(ref => ref.externalId), [uuid(1), uuid(2)]);
  assert.equal(inventory.groups[0].reportedPublicationCount, 3);
  assert.equal(inventory.groups[0].isUnavailable, true);
  assert.deepEqual(inventory.groups[0].representative, {
    provider: "mangadex", parentNamespace: "manga", parentId: soloId, namespace: "chapter", externalId: uuid(1),
  });
  assert.equal(parseMangaDexAggregate(demon, uuid(10)).groups[0].number, "205.5");
  const manhua = parseMangaDexAggregate(days, uuid(11));
  assert.deepEqual(manhua.groups.map(group => [group.volume, group.number]), [[null, "475.5"], [null, null]]);
  assert.deepEqual(parseMangaDexAggregate(aggregate([]), soloId).groups, []);
});

test("Feed enriquece miembros conocidos y conserva grupos indisponibles de Solo Leveling", async () => {
  const calls = [];
  const client = fixture(async (url, init) => {
    calls.push(url);
    assert.equal(init.redirect, "error");
    assert.equal(init.credentials, "omit");
    if (new URL(url).pathname.endsWith("/aggregate")) return Response.json(solo);
    return Response.json(feed([
      entry(1, { title: "A", translatedLanguage: "en", publishAt: "2024-02-29T05:20:00Z", isUnavailable: true }),
      entry(2, { isUnavailable: true }),
      entry(99, { title: "Fuera del inventario" }),
    ]));
  });
  const inventory = await client.getAggregate(soloId);
  const result = await client.getFeedPage(inventory);
  assert.equal(result.nextOffset, null);
  assert.deepEqual(result.publications.map(row => [row.reference.externalId, row.isUnavailable]),
    [[uuid(1), true], [uuid(2), true]]);
  assert.equal(result.publications[0].publicationDate, "2024-02-29T05:20:00Z");
  assert.equal(result.publications[1].title, null);
  assert.equal(result.publications[1].publicationDate, null);
  assert.equal(inventory.groups.length, 2);
  assert.ok(inventory.groups.every(group => !Object.hasOwn(group, "retired")));
  assert.ok(result.publications.every(row => !Object.hasOwn(row, "retired")));
  assert.deepEqual(calls, [
    `${base}/manga/${soloId}/aggregate?includeUnavailable=1`,
    `${base}/manga/${soloId}/feed?includeUnavailable=1&limit=20&offset=0&order%5BcreatedAt%5D=asc`,
  ]);
});

test("Rechaza UUID, membresía contradictoria, páginas inválidas y publicaciones de otra obra", () => {
  const invalid = aggregate({ 1: volume("1", { 1: { ...group("1", 1), id: "bad" } }) });
  const conflicting = aggregate({ 1: volume("1", { 1: group("1", 1), 2: group("2", 2, [1]) }) });
  assert.throws(() => parseMangaDexAggregate(invalid, soloId), error("invalid-response"));
  assert.throws(() => parseMangaDexAggregate(conflicting, soloId), error("invalid-response"));
  const inventory = parseMangaDexAggregate(solo, soloId);
  assert.throws(() => parseMangaDexFeedPage(feed([entry(1, {}, uuid(22))]), inventory, 0), error("invalid-response"));
  assert.throws(() => parseMangaDexFeedPage(feed([entry(1), entry(1)]), inventory, 0), error("invalid-response"));
  assert.throws(() => parseMangaDexFeedPage(feed([], 20, 20), inventory, 0), error("invalid-response"));
  const rows = Array.from({ length: 20 }, (_, index) => entry(index + 1));
  assert.equal(parseMangaDexFeedPage(feed(rows, 30), inventory, 0).nextOffset, 20);
  assert.equal(parseMangaDexFeedPage(feed(rows, 10001, 9980), inventory, 9980).nextOffset, null);
});

test("Vinculación Solo Leveling exacta, explícita y calificada", async () => {
  assert.equal(mangaUpdatesIdFromMangaDexLink("6z1uqw7"), "15180124327");
  const large = 90071992547409931n;
  assert.equal(mangaUpdatesIdFromMangaDexLink(large.toString(36)), large.toString());
  for (const invalid of ["151349", "15180124327", "6Z1UQW7", "06z1uqw7", "6z1uqw7 ", "https://example.org/a", "6z-1", undefined]) {
    assert.throws(() => mangaUpdatesIdFromMangaDexLink(invalid), error("unverified-link"));
  }
  const client = fixture(async url => {
    assert.equal(url, `${base}/manga/${soloId}`);
    return Response.json(work("6z1uqw7"));
  });
  const candidate = await client.prepareLink(soloId, saved());
  assert.equal(candidate.title, "Solo Leveling");
  assert.deepEqual(candidate.confirm(true, saved()), { provider: "mangadex", resourceNamespace: "manga", externalId: soloId });
  assert.throws(() => candidate.confirm(false, saved()), error("unverified-link"));
  assert.throws(() => candidate.confirm(true, saved("15180124328")), error("unverified-link"));
  assert.throws(() => candidate.confirm(true, saved(undefined, "other")), error("unverified-link"));
  const largeSaved = saved(large.toString());
  const largeCandidate = await fixture(async () => Response.json(work(large.toString(36)))).prepareLink(soloId, largeSaved);
  assert.equal(largeCandidate.confirm(true, largeSaved).externalId, soloId);
  for (const mu of [undefined, "6z1uqw8", "151349"]) {
    await assert.rejects(fixture(async () => Response.json(work(mu))).prepareLink(soloId, saved()), error("unverified-link"));
  }
  await assert.rejects(fixture(async () => Response.json(work("6z1uqw7", uuid(22)))).prepareLink(soloId, saved()),
    error("invalid-response"));
});

test("Gates cerrados y validación de host, ruta, redirección y HTML", async () => {
  assert.deepEqual(mangaDexAvailability(), { developmentEnabled: false, productionEnabled: false });
  for (const options of [{}, { access: { mode: "production" } }, { access: { mode: "development" } }]) {
    await assert.rejects(createMangaDexClient(options).getAggregate(soloId), error("unavailable"));
  }
  global.__DEV__ = false;
  try {
    await assert.rejects(fixture(() => assert.fail("TEST en producción")).getAggregate(soloId), error("unavailable"));
  } finally { delete global.__DEV__; }
  const blocked = fixture(() => assert.fail("Unexpected request"));
  await assert.rejects(blocked.getAggregate("https://elsewhere.test"), error("invalid-request"));
  await assert.rejects(blocked.getAggregate(`${soloId}/feed`), error("invalid-request"));
  await assert.rejects(blocked.getFeedPage(parseMangaDexAggregate(solo, soloId), 10_000), error("invalid-request"));
  for (const url of ["https://elsewhere.test", `${base}/chapter/${uuid(1)}`]) {
    const response = Object.defineProperty(Response.json(solo), "url", { value: url });
    await assert.rejects(fixture(async () => response).getAggregate(soloId), error("access-rejected"));
  }
  await assert.rejects(fixture(async () => Response.redirect(base)).getAggregate(soloId), error("access-rejected"));
  for (const status of [200, 403]) {
    await assert.rejects(fixture(async () => new Response("<html>POWBlock</html>", { status })).getAggregate(soloId),
      { code: "transport", status });
  }
  await assert.rejects(fixture(async () => new Response("not json")).getAggregate(soloId), error("invalid-response"));
});

test("Timeout y cancelación interrumpen incluso un transporte que sigue pendiente", async () => {
  let expire, observedSignal;
  const pending = (_url, init) => {
    observedSignal = init.signal;
    return new Promise(() => {});
  };
  const client = fixture(pending, { setTimer: callback => { expire = callback; return 1; }, clearTimer: () => {} });
  const timed = client.getAggregate(soloId);
  expire();
  await assert.rejects(timed, error("timeout"));
  assert.equal(observedSignal.aborted, true);
  const controller = new AbortController();
  const cancelled = client.getAggregate(soloId, controller.signal);
  controller.abort();
  await assert.rejects(cancelled, error("cancelled"));
  assert.equal(observedSignal.aborted, true);
  await assert.rejects(fixture(() => assert.fail("Unexpected request")).getAggregate(soloId, controller.signal), error("cancelled"));
});
