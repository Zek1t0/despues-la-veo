const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const schema = require("../../../src/storage/databaseSchema.ts");
const database = require("../../../src/storage/db.ts");
const titles = require("../../../src/storage/savedTitlesRepo.ts");
const { readCompletionWithDb } = require("../../../src/storage/completionDateRepo.ts");
const { getLibraryBackupExportData } = require("../../../src/storage/libraryBackupExport.ts");
const { parseLibraryBackup } = require("../../../src/core/libraryBackup.ts");
const { createLibraryBackupV13 } = require("../../../src/core/libraryBackupV13.ts");
const { createLibraryBackupV14 } = require("../../../src/core/libraryBackupV14.ts");
const { createConsumptionHistoryService } = require("../../../src/application/consumptionHistoryService.ts");
const { deleteSavedTitleAndPinsWithDb } = require("../../../src/storage/savedTitleIntegrity.ts");

const opened = [];
const open = () => { const value = fixture(); opened.push(value); return value; };
const evolve = async (f, hooks) => schema.evolveDatabaseSchema(f.db, await schema.readUserVersion(f.db), hooks);
const appearance = { status: "unavailable", reason: "pending" };
const dated = { kind: "dated", period: { kind: "all" } };
const all = { kind: "all" };
const month = { kind: "month", year: 2024, month: 2 };
const year = { kind: "year", year: 2024 };
const day = "2024-02-29";
global.fetch = () => { throw new Error("TEST sin red"); };

function parse(raw) {
  const result = parseLibraryBackup(JSON.stringify(raw));
  assert.equal(result.ok, true, result.error?.message);
  return result.payload;
}

async function exportBackup(f, build = createLibraryBackupV14) {
  const { items, pins, appearanceAvailability, ...extras } = await getLibraryBackupExportData(appearance, f.db);
  return build(items, pins, appearanceAvailability, undefined, extras);
}

function seedMarks(f) {
  const chapter = randomUUID();
  const manual = randomUUID();
  const negative = randomUUID();
  const parent = randomUUID();
  f.sqlite.prepare("INSERT INTO media_provider_references VALUES ('mangadex','manga',?,'mu')").run(parent);
  const unit = f.sqlite.prepare("INSERT INTO granular_units VALUES (?, 'mu', NULL, ?, NULL, 2, 0, 1, '000000', ?)");
  unit.run(chapter, JSON.stringify({ kind: "chapter", number: "1", volume: null }), 1);
  for (const id of [manual, negative]) unit.run(id, JSON.stringify({ mode: "chapter", chapter: "1" }), 0);
  const ref = f.sqlite.prepare("INSERT INTO granular_unit_references VALUES ('mu',?,'mangadex','manga',?,'chapter',?)");
  ref.run(chapter, parent, randomUUID());
  ref.run(chapter, parent, randomUUID());
  const decision = f.sqlite.prepare("INSERT INTO granular_decisions VALUES ('mu',?,?,?,42,1)");
  decision.run(chapter, 1, day);
  decision.run(manual, 1, day);
  decision.run(negative, 0, null);
  return { chapter, manual };
}

async function migrationAndDates() {
  const f = open();
  createV6(f);
  await evolve(f);
  f.sqlite.exec(`
    DROP TRIGGER retire_title_completion;
    DROP TABLE personal_title_completion;
    PRAGMA user_version=10;
    UPDATE saved_titles SET status='done' WHERE id='tmdb';
    UPDATE saved_titles SET primary_format='movie' WHERE id='kitsu';
  `);
  const marks = seedMarks(f);
  const before = f.sqlite.prepare("SELECT * FROM saved_titles ORDER BY id").all();
  const beforeDecisions = f.sqlite.prepare("SELECT * FROM granular_decisions ORDER BY unit_id").all();
  await assert.rejects(evolve(f, { beforeVersion11Published() { throw new Error("TEST rollback V11"); } }), /rollback V11/);
  assert.equal(await schema.readUserVersion(f.db), 10);
  assert.equal(f.sqlite.prepare("SELECT name FROM sqlite_master WHERE name='personal_title_completion'").get(), undefined);
  await evolve(f);
  await evolve(f);
  assert.equal(await schema.readUserVersion(f.db), 11);
  assert.deepEqual(f.sqlite.prepare("SELECT * FROM saved_titles ORDER BY id").all(), before);
  assert.deepEqual(f.sqlite.prepare("SELECT * FROM granular_decisions ORDER BY unit_id").all(), beforeDecisions);
  assert.equal((await readCompletionWithDb(f.db, "tmdb")).completedOn, undefined);

  database.initDb = async () => f.db;
  const initial = await titles.getSavedTitleCompletion("kitsu");
  const complete = { expected: initial, status: "done", completedOn: day };
  const write = f.db.runAsync;
  f.db.runAsync = (sql, ...params) => {
    if (sql.includes("INSERT INTO personal_title_completion")) throw new Error("TEST fallo fecha");
    return write(sql, ...params);
  };
  await assert.rejects(titles.editSavedTitleCompletion("kitsu", complete), /fallo fecha/);
  f.db.runAsync = write;
  assert.deepEqual(await titles.getSavedTitleCompletion("kitsu"), initial);
  const completed = await titles.editSavedTitleCompletion("kitsu", complete);
  assert.equal(completed.completedOn, day);
  await assert.rejects(titles.editSavedTitleCompletion("kitsu", complete), /cambiaron/);
  const edit = (expected, completedOn) => titles.editSavedTitleCompletion("kitsu", { expected, status: "done", completedOn });
  await assert.rejects(edit(completed, "2025-02-29"), /inválida/);
  await assert.rejects(edit(completed, "9999-12-31"), /futura/);
  const revised = await edit(completed, "2024-03-01");
  assert.equal(revised.updatedAt, completed.updatedAt);
  await assert.rejects(edit(completed, null), /cambiaron/);
  const removed = await edit(revised, null);
  assert.equal(removed.updatedAt, revised.updatedAt);
  assert.equal(removed.completedOn, null);
  const restored = await edit(removed, day);
  await assert.rejects(edit(completed, null), /cambiaron/);
  await titles.updateSavedTitleMetadata("kitsu", { status: "watching" });
  const watching = await titles.getSavedTitleCompletion("kitsu");
  assert.equal(watching.completedOn, null);
  await assert.rejects(edit(restored, day), /cambiaron/);
  const omitted = await titles.editSavedTitleCompletion("kitsu", { expected: watching, status: "done" });
  assert.equal(omitted.completedOn, null);
  await edit(omitted, day);
  const doomed = await titles.getSavedTitleCompletion("multi");
  await titles.editSavedTitleCompletion("multi", { expected: doomed, status: "done", completedOn: day });
  await f.db.withTransactionAsync(() => deleteSavedTitleAndPinsWithDb(f.db, "multi"));
  assert.equal(f.sqlite.prepare("SELECT * FROM personal_title_completion WHERE saved_title_id='multi'").get(), undefined);
  return { f, marks };
}

async function projectionAndBackup(f, marks) {
  const service = createConsumptionHistoryService(f.db);
  const feb = await service.stats(month);
  assert.deepEqual(feb.map(row => ({ ...row })), [
    { category: "anime", kind: "completion", total: 1, undated: 0 },
    { category: "manga", kind: "chapter", total: 2, undated: 0 },
  ]);
  assert.deepEqual(await service.stats(year), feb);
  assert.deepEqual(await service.stats({ ...month, month: 3 }), []);
  assert.deepEqual(await service.stats(month, { category: "movie" }), []);
  const guide = { provider: "mangadex" };
  const guided = await service.page({ scope: dated, filters: { source: guide, itemId: "mu" } });
  assert.equal(guided.records.length, 1);
  assert.equal(guided.records[0].id, marks.chapter);
  assert.deepEqual(guided.records[0].sources, ["mangadex"]);
  assert.equal(guided.records[0].retired, true);
  assert.equal((await service.stats(all, { source: "manual" }))[0].total, 1);
  assert.deepEqual((await service.page({ scope: { kind: "undated" } })).records.map(row => row.id), ["tmdb"]);
  assert.equal((await service.stats(all)).find(row => row.category === "tv").undated, 1);

  const query = { scope: dated, limit: 1 };
  let page = await service.page(query);
  const records = [...page.records];
  const initialCursor = page.next;
  while (page.next) {
    page = await service.page(query, page.next);
    records.push(...page.records);
  }
  assert.deepEqual(new Set(records.map(row => row.id)), new Set([marks.chapter, marks.manual, "kitsu"]));
  assert.equal(records.length, 3);
  assert.ok(records.every(row => row.day === day));

  const raw = await exportBackup(f);
  assert.equal(raw.version, 14);
  for (const missing of [{ ...raw, granular: undefined }, { ...raw, completionDecisions: undefined }]) {
    assert.equal(parseLibraryBackup(JSON.stringify(missing)).ok, false);
  }
  const unsupported = parseLibraryBackup(JSON.stringify({ ...raw, version: 15 }));
  assert.equal(unsupported.ok, false);
  assert.match(unsupported.error.message, /v1–v14/);
  const historical = await exportBackup(f, createLibraryBackupV13);
  assert.equal(parse({ ...historical, completionDecisions: raw.completionDecisions }).completionDecisions, undefined);
  const invalid = parse({ ...raw, completionDecisions: [
    ...raw.completionDecisions, ...raw.completionDecisions, { itemId: "tmdb", completedOn: "2024-02-30" },
  ] });
  assert.equal(invalid.completionDecisions.length, 0);
  assert.equal(invalid.completionIssues.length, 3);
  assert.deepEqual(parse({ ...raw, completionDecisions: [] }).completionDecisions, []);

  const current = await titles.getSavedTitleCompletion("kitsu");
  let notifications = 0;
  const unsubscribe = service.subscribe(() => notifications++);
  await titles.editSavedTitleCompletion("kitsu", { expected: current, status: "done", completedOn: null });
  assert.equal(notifications, 1);
  unsubscribe();
  await assert.rejects(service.page(query, initialCursor), /cambió/);
  const cleared = await exportBackup(f);
  assert.deepEqual(cleared.completionDecisions.map(row => ({ ...row })), [{ itemId: "kitsu", completedOn: null }]);

  const target = open();
  await evolve(target);
  const fresh = createConsumptionHistoryService(target.db);
  const merge = value => titles.mergeLibraryBackup(parse(value), randomUUID, target.db);
  const aliased = { ...historical, items: historical.items.map(item => item.id === "kitsu" ?
    { ...item, id: "existing-kitsu" } : item) };
  await merge(aliased);
  const dateOnly = await merge(raw);
  assert.equal(dateOnly.changedIds.length, 1);
  const mapped = dateOnly.changedIds[0];
  assert.equal(mapped, "existing-kitsu");
  assert.equal((await readCompletionWithDb(target.db, mapped)).completedOn, day);
  const conflict = await merge(cleared);
  assert.equal(conflict.conflicts.length, 1);
  assert.equal((await readCompletionWithDb(target.db, mapped)).completedOn, day);
  assert.deepEqual((await merge(raw)).changedIds, []);
  assert.deepEqual(await fresh.stats(month), feb);

  // A historical state update can leave Completado, but its timestamp never becomes a date.
  const newer = { ...historical, items: historical.items.map(item => item.id === "kitsu" ?
    { ...item, status: "watching", updatedAt: item.updatedAt + 1 } : item) };
  await merge(newer);
  assert.equal((await readCompletionWithDb(target.db, mapped)).status, "watching");
  assert.equal((await readCompletionWithDb(target.db, mapped)).completedOn, null);
  const incompatible = await merge(raw);
  assert.equal(incompatible.completionIssues.length, 1);
  assert.equal((await readCompletionWithDb(target.db, mapped)).completedOn, null);

  const removedTarget = open();
  await evolve(removedTarget);
  await titles.mergeLibraryBackup(parse(cleared), randomUUID, removedTarget.db);
  const rejected = await titles.mergeLibraryBackup(parse(raw), randomUUID, removedTarget.db);
  assert.equal(rejected.conflicts.length, 1);
  assert.deepEqual((await exportBackup(removedTarget)).completionDecisions.map(row => row.completedOn), [null]);
}

async function restoreFailures(f) {
  const raw = await exportBackup(f);
  const target = open();
  await evolve(target);
  const merge = value => titles.mergeLibraryBackup(parse(value), randomUUID, target.db);
  await merge({ ...raw, completionDecisions: [] });
  const decisions = [
    { itemId: "tmdb", completedOn: day },
    { itemId: "kitsu", completedOn: day },
    { itemId: "mu", completedOn: null },
  ];
  const payload = { ...raw, completionDecisions: decisions };
  const run = target.db.runAsync;
  const transaction = target.db.withTransactionAsync;
  target.db.withTransactionAsync = task => transaction(async () => {
    await task();
    throw new Error("TEST fallo global antes del commit");
  });
  try {
    await assert.rejects(merge(payload), /fallo global/);
    assert.equal(target.sqlite.prepare("SELECT COUNT(*) AS count FROM personal_title_completion").get().count, 0);
  } finally {
    target.db.withTransactionAsync = transaction;
  }

  target.db.runAsync = async (sql, ...params) => {
    const result = await run(sql, ...params);
    if (sql.includes("INSERT INTO personal_title_completion") && params[0] === "kitsu") {
      throw new Error("TEST fallo aislado de finalización");
    }
    return result;
  };
  try {
    const result = await merge(payload);
    assert.deepEqual(result.failed, [{ reference: "kitsu", reason: "TEST fallo aislado de finalización" }]);
    assert.equal(result.completionIssues, undefined);
    assert.deepEqual(result.changedIds, ["tmdb", "mu"]);
    assert.deepEqual((await exportBackup(target)).completionDecisions.map(row => ({ ...row })), [decisions[2], decisions[0]]);
  } finally {
    target.db.runAsync = run;
  }
  assert.deepEqual((await merge(payload)).changedIds, ["kitsu"]);
  assert.deepEqual((await merge(payload)).changedIds, []);
}

migrationAndDates().then(async ({ f, marks }) => {
  await projectionAndBackup(f, marks);
  await restoreFailures(f);
})
  .then(() => console.log("PASS S1: migración y rollback, fechas, proyección y backup V14."))
  .catch(error => { console.error(error); process.exitCode = 1; })
  .finally(() => opened.forEach(f => f.close()));
