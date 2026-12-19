const assert = require("node:assert/strict");
const fs = require("node:fs");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { getLibraryBackupExportData } = require("../../../src/storage/libraryBackupExport.ts");
const { createLibraryBackupV13 } = require("../../../src/core/libraryBackupV13.ts");
const { parseLibraryBackup } = require("../../../src/core/libraryBackup.ts");
const { mergeGranularWithDb } = require("../../../src/storage/granularBackup.ts");

const work = "12000000-0000-4000-8000-000000000001";
const uuid = n => `13000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const ref = (provider, parentNamespace, parentId, namespace, externalId) =>
  ({ provider, parentNamespace, parentId, namespace, externalId });
const linkOnly = process.argv[3] === "link";

async function main() {
  const f = fixture();
  try {
    createV6(f);
    await evolveDatabaseSchema(f.db, 6);
    const owner = linkOnly ? "TEST-S4-LINK" : "TEST-S4-CHAPTER";
    await f.db.runAsync(`INSERT INTO saved_titles
      (id,medium,content_family,title,tags_json,status,genres_json,created_at,updated_at)
      VALUES (?,'comic','manga',?,'[]','planned','[]',11,21)`, owner, linkOnly ? "TEST S4 vínculo" : "TEST S4 capítulos");
    await f.db.runAsync("INSERT INTO media_provider_references VALUES('mangaupdates','series','15180124327',?)", owner);

    if (!linkOnly) {
      await f.db.runAsync("INSERT INTO media_provider_references VALUES('mangadex','manga',?,?)", work, owner);
      const units = [
        { id: uuid(1), itemId: owner, editorial: { kind: "chapter", number: "2.5", volume: "1" },
          references: [ref("mangadex", "manga", work, "chapter", uuid(20))] },
        { id: uuid(2), itemId: "kitsu", editorial: { kind: "episode", number: 2, relativeNumber: null, seasonNumber: null },
          references: [ref("kitsu", "anime", "1", "episode", "2")] },
        { id: uuid(3), itemId: "tmdb", coordinate: { mode: "season-episode", season: 1, episode: 3 },
          references: [ref("tmdb", "tv", "1", "episode", "3")] },
        { id: uuid(4), itemId: owner, coordinate: { mode: "chapter", chapter: "4" }, references: [] },
      ].map(unit => ({ ...unit, groupId: null, label: null, retired: false }));
      await f.db.withTransactionAsync(async () => {
        const report = await mergeGranularWithDb(f.db, { groups: [], enabled: [], units, decisions: units.map(unit =>
          ({ itemId: unit.itemId, unitId: unit.id, marked: true, consumedOn: "2025-01-02", updatedAt: 30 })) },
        [], new Map(units.map(unit => [unit.itemId, unit.itemId])));
        assert.deepEqual(report.issues, []);
      });
    }
    const appearance = { status: "unavailable", reason: "pending" };
    const data = await getLibraryBackupExportData(appearance, f.db);
    const items = data.items.filter(item => item.id === owner || (!linkOnly && ["kitsu", "tmdb"].includes(item.id)));
    assert.equal(items.length, linkOnly ? 1 : 3);
    const backup = createLibraryBackupV13(items, [], appearance, "2026-12-16T00:00:00.000Z", data);
    const raw = JSON.stringify(backup);
    const parsed = parseLibraryBackup(raw);
    assert.equal(parsed.ok, true, JSON.stringify(parsed));
    assert.deepEqual(parsed.payload.granularIssues, []);
    assert.equal(parsed.payload.granular.units.length, linkOnly ? 0 : 4);
    fs.writeFileSync(process.argv[2], raw);
  } finally {
    f.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
