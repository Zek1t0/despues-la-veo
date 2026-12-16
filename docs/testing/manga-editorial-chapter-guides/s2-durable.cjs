const assert = require("node:assert/strict");
const test = require("node:test");
const { randomUUID } = require("node:crypto");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { commitMangaDexInventory, confirmMangaDexWorkLink, readMangaDexChapters } = require("../../../src/storage/mangaDexInventory.ts");
const { parseMangaDexAggregate } = require("../../../src/providers/mangadex/editorialChapters.ts");
const { readGranularBackupV13, mergeGranularWithDb } = require("../../../src/storage/granularBackup.ts");
const { getLibraryBackupExportData } = require("../../../src/storage/libraryBackupExport.ts");
const { mergeLibraryBackup } = require("../../../src/storage/savedTitlesRepo.ts");
const { parseLibraryBackup } = require("../../../src/core/libraryBackup.ts");
const { createLibraryBackupV13 } = require("../../../src/core/libraryBackupV13.ts");
const { state, touch } = require("../../../src/storage/granularRepo.ts");
const { prepareMangaDexLink } = require("../../../src/providers/mangadex/linking.ts");
const { mangaUpdatesReference } = require("../../../src/providers/mangaupdates/identity.ts");
global.fetch = () => { throw Error("Fixture sin red"); };
require("../../../src/storage/db.ts").initDb = async () => { throw Error("Solo bases descartables"); };

const uuid = n => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
const scope = { ownerId: "mu", mangaId: uuid(900) };
const appearance = { status: "unavailable", reason: "pending" };
const group = (number, id, others = [], count = others.length + 1) => ({
  chapter: number, id: uuid(id), others: others.map(uuid), count, isUnavailable: true,
});
const inventory = (groups, id = scope.mangaId) => parseMangaDexAggregate({ result: "ok", volumes: Object.fromEntries(
  groups.map((row, index) => [String(index + 1), { volume: String(index + 1), chapters: { [row.chapter]: row } }]),
) }, id);
const parsed = raw => {
  const result = parseLibraryBackup(JSON.stringify(raw));
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.payload;
};
async function database(t, mixed = true) {
  const f = fixture();
  t.after(() => { if (f.sqlite.isOpen) f.close(); });
  createV6(f, mixed);
  await evolveDatabaseSchema(f.db, 6);
  if (mixed) await f.db.runAsync("INSERT INTO media_provider_references VALUES('mangadex','manga',?,'mu')", scope.mangaId);
  return f;
}
const commit = async (f, groups) => commitMangaDexInventory(scope, inventory(groups), (await state(f.db, "mu")).revision, f.db);
async function backup(f) {
  const data = await getLibraryBackupExportData(appearance, f.db);
  return createLibraryBackupV13(data.items, data.pins, appearance, "2026-12-16T00:00:00.000Z", data);
}
const decide = (f, id, active) => f.db.runAsync("INSERT INTO granular_decisions VALUES('mu',?,?,?,?,1)",
  id, Number(active), active ? "2026-12-15" : null, 10);

test("Conservar UUID, marcas y referencias en cambios, splits, merges y observaciones incompletas", async t => {
  const f = await database(t);
  const first = await commit(f, [group("1", 1, [2]), group("1", 3)]);
  const a = (await readMangaDexChapters(f.db, scope)).find(row => row.members.includes(uuid(1))).id;
  const b = (await readMangaDexChapters(f.db, scope)).find(row => row.members.includes(uuid(3))).id;
  assert.notEqual(a, b);
  await decide(f, a, true);
  await decide(f, b, false);
  const marks = await f.db.getAllAsync("SELECT * FROM granular_decisions ORDER BY unit_id");
  const update = await commit(f, [group("1", 2, [1]), group("1", 3)]);
  assert.deepEqual(update.known, first.known);
  assert.equal(update.revision, first.revision);
  const partial = await commit(f, [group("1", 2, [4], 3)]);
  assert.equal(partial.incomplete, true);
  assert.deepEqual(partial.conflicts, [a]);
  assert.equal((await readMangaDexChapters(f.db, scope)).some(row => row.members.includes(uuid(4))), false);
  const split = await commit(f, [group("1", 1), group("1.5", 2), group("1", 3)]);
  assert.deepEqual(split.known, [b]);
  assert.deepEqual(split.conflicts, [a]);
  const merge = await commit(f, [group("1", 1, [3])]);
  assert.deepEqual(new Set(merge.conflicts), new Set([a, b]));
  assert.deepEqual(merge.known, []);
  const missing = await commit(f, [group("1", 4)]);
  assert.equal(missing.known.length, 1);
  assert.ok(![a, b].includes(missing.known[0]));
  assert.ok((await readMangaDexChapters(f.db, scope)).every(row => !row.retired));
  assert.deepEqual(await f.db.getAllAsync("SELECT * FROM granular_decisions ORDER BY unit_id"), marks);
  await touch(f.db, "mu");
  await assert.rejects(commitMangaDexInventory(scope, inventory([]), missing.revision, f.db), /revisión/);
  await assert.rejects(readMangaDexChapters(f.db, { ...scope, mangaId: uuid(901) }), /ámbito/);
  await f.db.runAsync("INSERT INTO media_provider_references VALUES('mangadex','manga',?,'mu')", uuid(901));
  await commitMangaDexInventory({ ...scope, mangaId: uuid(901) }, inventory([group("1", 1)], uuid(901)),
    (await state(f.db, "mu")).revision, f.db);
  assert.equal((await readMangaDexChapters(f.db, { ...scope, mangaId: uuid(901) })).length, 1);
  const reopened = fixture(f.file);
  try { assert.deepEqual(await readMangaDexChapters(reopened.db, scope), await readMangaDexChapters(f.db, scope)); }
  finally { reopened.close(); }
});

test("S2-R01: split A/B seguido solo por B conserva el conflicto al reabrir y tras restaurar v13", async t => {
  const source = await database(t);
  const joined = group("1", 1, [2]);
  const onlyB = group("1.5", 2);
  const id = (await commit(source, [joined])).known[0];
  await decide(source, id, true);
  const original = await readGranularBackupV13(source.db);
  assert.deepEqual((await commit(source, [group("1", 1), onlyB])).conflicts, [id]);

  source.close();
  const reopened = fixture(source.file);
  t.after(() => reopened.close());
  const snapshot = db => db.getFirstAsync("SELECT issues FROM granular_guide_snapshots");
  assert.deepEqual(JSON.parse((await snapshot(reopened.db)).issues), [id]);
  const raw = await backup(reopened);
  assert.deepEqual(raw.granular, original);
  const restored = await database(t, false);
  assert.deepEqual((await mergeLibraryBackup(parsed(raw), randomUUID, restored.db)).granular.issues, []);
  assert.equal(await snapshot(restored.db), null);

  for (const target of [reopened, restored]) {
    for (const groups of [[onlyB], [], [group("1", 2, [1], 3)]]) {
      const result = await commit(target, groups);
      assert.deepEqual(result.known, []);
      assert.deepEqual(result.conflicts, [id]);
      assert.deepEqual(JSON.parse((await snapshot(target.db)).issues), [id]);
      assert.deepEqual(await readGranularBackupV13(target.db), original);
    }
    const resolved = await commit(target, [group("1", 2, [1])]);
    assert.deepEqual(resolved.known, [id]);
    assert.deepEqual(resolved.conflicts, []);
    assert.deepEqual(await readGranularBackupV13(target.db), original);
  }
});

test("S2-R01: una fusión detectada sigue pendiente si solo vuelve una agrupación original", async t => {
  const f = await database(t);
  const a = group("1", 1), b = group("2", 2);
  const { known } = await commit(f, [a, b]);
  for (const id of known) await decide(f, id, true);
  const original = await readGranularBackupV13(f.db);
  assert.deepEqual(new Set((await commit(f, [group("3", 1, [2])])).conflicts), new Set(known));
  const onlyB = await commit(f, [b]);
  assert.deepEqual(onlyB.known, []);
  assert.deepEqual(new Set(onlyB.conflicts), new Set(known));
  assert.deepEqual(await readGranularBackupV13(f.db), original);
  const resolved = await commit(f, [a, b]);
  assert.deepEqual(resolved.known, known);
  assert.deepEqual(resolved.conflicts, []);
});

test("Confirmación del vínculo y concurrencia de inventario aisladas en transacción", async t => {
  const f = await database(t);
  const owner = "mu";
  const title = await f.db.getFirstAsync("SELECT * FROM saved_titles WHERE id=?", owner);
  const revision = (await state(f.db, owner)).revision;
  const candidate = prepareMangaDexLink({ result: "ok", data: { id: scope.mangaId, type: "manga",
    attributes: { links: { mu: "6z1uqw7" } } } }, scope.mangaId,
    { ownerId: owner, reference: mangaUpdatesReference("15180124327") });
  await f.db.runAsync("DELETE FROM media_provider_references WHERE provider='mangadex'");
  await assert.rejects(confirmMangaDexWorkLink(owner, candidate, true, f.db), /unverified-link/);
  await f.db.runAsync("DELETE FROM media_provider_references WHERE provider='mangaupdates'");
  await f.db.runAsync("INSERT INTO media_provider_references VALUES('mangaupdates','series','15180124327',?)", owner);
  await assert.rejects(confirmMangaDexWorkLink(owner, candidate, false, f.db), /unverified-link/);
  await confirmMangaDexWorkLink(owner, candidate, true, f.db);
  await confirmMangaDexWorkLink(owner, candidate, true, f.db);
  assert.deepEqual(await f.db.getFirstAsync("SELECT * FROM saved_titles WHERE id=?", owner), title);
  assert.equal((await state(f.db, owner)).revision, revision + 1);
  const competing = await Promise.allSettled([group("1", 1), group("2", 2)].map(row =>
    commitMangaDexInventory(scope, inventory([row]), revision + 1, f.db)));
  assert.deepEqual(competing.map(result => result.status), ["fulfilled", "rejected"]);
  const before = await readGranularBackupV13(f.db);
  const fail = { ...f.db, runAsync: async (sql, ...args) => {
    if (sql.includes("INSERT INTO granular_unit_references")) throw Error("Fallo de membresía");
    return f.db.runAsync(sql, ...args);
  } };
  await assert.rejects(commitMangaDexInventory(scope, inventory([group("2", 2)]), revision + 2, fail), /Fallo de membresía/);
  assert.deepEqual(await readGranularBackupV13(f.db), before);
});

test("Backup v13 mixto, idempotencia, conflictos y rollback", async t => {
  const source = await database(t);
  const id = (await commit(source, [group("205.5", 1, [2])])).known[0];
  await decide(source, id, true);
  await source.db.withTransactionAsync(async () => {
    const ref = (provider, parentNamespace, parentId, namespace, externalId) => ({ provider, parentNamespace, parentId, namespace, externalId });
    const rows = [
      { id: uuid(10), itemId: "kitsu", editorial: { kind: "episode", number: 1, relativeNumber: null, seasonNumber: null },
        references: [ref("kitsu", "anime", "1", "episode", "1")] },
      { id: uuid(11), itemId: "tmdb", coordinate: { mode: "season-episode", season: 1, episode: 1 },
        references: [ref("tmdb", "tv", "1", "episode", "1")] },
      { id: uuid(12), itemId: "manual", coordinate: { mode: "special", label: "Extra" }, references: [] },
    ];
    const data = { groups: [], enabled: [], units: rows.map(row => ({ ...row, label: null, retired: false, groupId: null })),
      decisions: rows.map((row, index) => ({ itemId: row.itemId, unitId: row.id, marked: index !== 1,
        consumedOn: index === 1 ? null : "2026-12-15", updatedAt: 30 })) };
    const report = await mergeGranularWithDb(source.db, data, [], new Map(rows.map(row => [row.itemId, row.itemId])));
    assert.deepEqual(report.issues, []);
  });
  const raw = await backup(source);
  const payload = parsed(raw);
  assert.equal(payload.version, 13);
  assert.equal(payload.granular.units.length, 4);
  assert.deepEqual(payload.granularIssues, []);
  assert.equal(Object.hasOwn(raw.granular, "snapshots"), false);
  assert.equal(parseLibraryBackup(JSON.stringify({ ...raw, granular: undefined })).ok, false);
  for (const populated of [false, true]) {
    const dest = await database(t, populated);
    const preexisting = await backup(dest);
    const restore = async data => mergeLibraryBackup(parsed(data), randomUUID, dest.db);
    const first = await restore(raw);
    assert.deepEqual(first.granular.issues, []);
    const after = await backup(dest);
    assert.deepEqual(after.granular, raw.granular);
    assert.equal((await restore(raw)).granular.preservedEqual, 4);
    assert.deepEqual((await backup(dest)).granular, after.granular);
    assert.deepEqual(await dest.db.getAllAsync("SELECT * FROM granular_guide_snapshots"), []);
    assert.equal((await readMangaDexChapters(dest.db, scope))[0].id, id);
    const contradictory = structuredClone(raw);
    const row = contradictory.granular.units.find(unit => unit.id === id);
    contradictory.granular.units.push({ ...row, id: uuid(50) });
    assert.ok((await restore(contradictory)).granular.issues.length);
    const differentParent = structuredClone(raw);
    differentParent.granular.units.find(unit => unit.id === id).references[0].parentId = uuid(901);
    assert.ok((await restore(differentParent)).granular.issues.length);
    const displaced = structuredClone(raw);
    displaced.granular.units.find(unit => unit.id === id).references = [row.references[0]];
    displaced.granular.units.find(unit => unit.id === id).id = uuid(50);
    displaced.granular.decisions.find(decision => decision.unitId === id).unitId = uuid(50);
    assert.ok((await restore(displaced)).granular.issues.some(issue => /ambigua/.test(issue.reason)));
    assert.deepEqual((await backup(dest)).granular, after.granular);
    const rollback = await database(t, populated);
    const fail = { ...rollback.db, withTransactionAsync: task => rollback.db.withTransactionAsync(async () => {
      await task();
      assert.equal((await readGranularBackupV13(rollback.db)).decisions.length, 4);
      throw Error("Fallo inducido al confirmar");
    }) };
    await assert.rejects(mergeLibraryBackup(payload, randomUUID, fail), /Fallo inducido/);
    assert.deepEqual(await backup(rollback), preexisting);
    const copy = await database(t, false);
    await mergeLibraryBackup(parsed(preexisting), randomUUID, copy.db);
    assert.deepEqual(await backup(copy), preexisting);
  }
});

test("Despacho y merge históricos v1–v12 preservan capítulos existentes", async t => {
  const dest = await database(t);
  const id = (await commit(dest, [group("1", 1)])).known[0];
  await decide(dest, id, true);
  const original = await readGranularBackupV13(dest.db);
  for (let version = 1; version <= 12; version++) {
    const old = { id: `legacy-${version}`, provider: "tmdb", type: "movie", externalId: String(100 + version),
      title: `Histórico v${version}`, personalRating: null };
    const { type, provider, externalId, ...portable } = old;
    const refs = [{ provider, resourceNamespace: type, externalId }];
    const item = version <= 4 ? old : version === 5 ? { ...portable, type, providerReferences: refs }
      : { ...portable, medium: "audiovisual", contentFamily: null, primaryFormat: "movie", providerReferences: refs };
    const raw = { version, exportedAt: "2026-12-16T00:00:00.000Z", items: [item], pins: [], progress: [],
      collections: [], collectionMemberships: [], recommendations: [],
      granular: version >= 11 ? { enabled: [], groups: [], units: [], decisions: [] } : original };
    const payload = parsed(raw);
    assert.equal(payload.version, version);
    assert.deepEqual(payload.invalid, []);
    await mergeLibraryBackup(payload, randomUUID, dest.db);
    assert.deepEqual(await readGranularBackupV13(dest.db), original);
  }
});
