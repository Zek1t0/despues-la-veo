const assert = require("node:assert/strict");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { ensureLibrarySchema } = require("../../../src/storage/databaseSchema.ts");
const { updateMediaMetadataWithDb } = require("../../../src/storage/mediaMetadataRepo.ts");
const { createConsumptionHistoryService } = require("../../../src/application/consumptionHistoryService.ts");
const { readCompletionWithDb } = require("../../../src/storage/completionDateRepo.ts");
const { editSavedTitleCompletion } = require("../../../src/storage/savedTitlesRepo.ts");
const database = require("../../../src/storage/db.ts");

(async () => {
  const f = fixture();
  try {
    createV6(f);
    await ensureLibrarySchema(f.db);
    const now = Date.now();
    const provenance = {
      reference: { provider: "kitsu", resourceNamespace: "anime", externalId: "1" },
      normalizerVersion: 1, fetchedAt: now, checkedAt: now, sourceUpdatedAt: null,
    };
    await updateMediaMetadataWithDb(f.db, "kitsu", { version: 1, provenance, fields: { sensitive: true } }, now);
    f.sqlite.exec(`UPDATE saved_titles SET status='done' WHERE id IN ('tmdb','kitsu');
      INSERT INTO personal_title_completion VALUES ('kitsu','2025-01-02',1),('tmdb','2025-01-01',1);`);
    const service = createConsumptionHistoryService(f.db);
    const scope = { kind: "dated", period: { kind: "all" } };
    const all = await service.page({ scope, limit: 1 });
    assert.equal(all.records[0].itemId, "kitsu");
    assert.ok(all.next);
    const filters = { hideSensitive: true };
    const filtered = await service.page({ scope, limit: 1, filters });
    assert.equal(filtered.records[0].itemId, "tmdb");
    assert.equal(filtered.next, undefined);
    assert.deepEqual((await service.stats(scope.period, filters)).map(row => row.category), ["tv"]);
    assert.deepEqual(await service.works("TEST kitsu", true), []);
    assert.equal((await service.works("TEST kitsu", false))[0].id, "kitsu");
    await assert.rejects(service.page({ scope, limit: 1, filters }, all.next), /cambió/);
    console.log("PASS S2: ocultación sensible antes de paginar, agregar y buscar obras.");

    database.initDb = async () => f.db;
    const expected = await readCompletionWithDb(f.db, "kitsu");
    f.sqlite.exec("UPDATE saved_titles SET title='Ficha confirmada', notes='Nota confirmada', personal_rating=91 WHERE id='kitsu'");
    await editSavedTitleCompletion("kitsu", { expected, status: "planned" });
    const row = f.sqlite.prepare("SELECT title, notes, personal_rating, status FROM saved_titles WHERE id='kitsu'").get();
    assert.deepEqual({ ...row }, { title: "Ficha confirmada", notes: "Nota confirmada", personal_rating: 91, status: "planned" });
    assert.equal((await readCompletionWithDb(f.db, "kitsu")).completedOn, null);
    await assert.rejects(service.page({ scope, limit: 1 }, all.next), /cambió/);

    const planned = await readCompletionWithDb(f.db, "kitsu");
    await editSavedTitleCompletion("kitsu", { expected: planned, status: "done" });
    const newDated = await service.restorePage({ scope, limit: 1 }, { keys: ["completion-kitsu", "completion-tmdb"], ordinal: 0 });
    assert.deepEqual(newDated.records.map(row => row.itemId), ["tmdb"]);
    assert.equal(newDated.anchorKey, "completion-tmdb");
    const undated = { kind: "undated" };
    assert.equal((await service.page({ scope: undated })).records[0].itemId, "kitsu");

    const completed = await readCompletionWithDb(f.db, "kitsu");
    await editSavedTitleCompletion("kitsu", { expected: completed, status: "done", completedOn: "2024-12-31" });
    const restored = await service.restorePage({ scope, limit: 1 }, { keys: ["completion-kitsu", "completion-tmdb"], ordinal: 0 });
    assert.deepEqual(restored.records.map(row => row.itemId), ["kitsu"]);
    assert.equal(restored.offset, 1);
    assert.equal(restored.next, undefined);
    console.log("PASS S2-R01: actualización de estado sin pisar datos y reconstrucción con cursores nuevos.");
  } finally {
    f.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
