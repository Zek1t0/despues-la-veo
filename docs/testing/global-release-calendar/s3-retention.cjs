const assert = require("node:assert/strict");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { maintainLibraryHistory } = require("../../../src/storage/libraryHistoryMaintenance.ts");
const { readActivityPageWithDb, ACTIVITY_RETENTION_MS } = require("../../../src/storage/libraryActivityRepo.ts");
const { createMetadataRunRepository, RUN_RETENTION_MS } = require("../../../src/storage/metadataRunRepo.ts");

(async () => {
  const f = fixture();
  try {
    createV6(f);
    await evolveDatabaseSchema(f.db, 6);
    const now = Date.UTC(2025, 5, 1);
    const event = f.sqlite.prepare("INSERT INTO library_activity_events VALUES (?,'kitsu',?,'notes','personal','[]',?)");
    const run = f.sqlite.prepare("INSERT INTO library_update_runs VALUES (?,?,?,?,?,?)");
    const counters = JSON.stringify({ total:0, processed:0, changed:0, unchanged:0, skipped:0, failed:0, cancelled:0, pending:0, omissions:{} });
    event.run("expired", now - ACTIVITY_RETENTION_MS - 1, "expired");
    event.run("boundary", now - ACTIVITY_RETENTION_MS, "boundary");
    run.run("expired", now - RUN_RETENTION_MS - 1, now - RUN_RETENTION_MS - 1, "completed", counters, "[]");
    run.run("boundary", now - RUN_RETENTION_MS, now - RUN_RETENTION_MS, "completed", counters, "[]");
    run.run("active", 0, null, "running", counters, "[]");
    const reads = { ...f.db, runAsync: async () => { throw Error("Unexpected write during read"); } };
    const repo = createMetadataRunRepository(reads, () => now);
    assert.deepEqual((await readActivityPageWithDb(reads, "all", undefined, 40, now)).events.map(e => e.id), ["boundary"]);
    assert.equal((await repo.latest()).id, "boundary");
    assert.equal((await repo.lastCompleted()).id, "boundary");
    assert.ok(f.sqlite.prepare("SELECT id FROM library_activity_events WHERE id='expired'").get());
    assert.ok(f.sqlite.prepare("SELECT id FROM library_update_runs WHERE id='expired'").get());

    await maintainLibraryHistory(f.db, () => now);
    assert.deepEqual(f.sqlite.prepare("SELECT id FROM library_activity_events ORDER BY id").all().map(e => e.id), ["boundary"]);
    assert.deepEqual(f.sqlite.prepare("SELECT id FROM library_update_runs ORDER BY id").all().map(e => e.id), ["active", "boundary"]);

    for (let i = 0; i < 2001; i++) event.run("event-" + i, now + i, "event-" + i);
    for (let i = 0; i < 21; i++) run.run("run-" + i, now + i, now + i, "completed", counters, "[]");
    await maintainLibraryHistory(f.db, () => now);
    assert.equal(f.sqlite.prepare("SELECT count(*) n FROM library_activity_events").get().n, 2000);
    assert.equal(f.sqlite.prepare("SELECT count(*) n FROM library_update_runs WHERE state!='running'").get().n, 20);
    assert.equal(f.sqlite.prepare("SELECT id FROM library_activity_events WHERE id='event-0'").get(), undefined);
    assert.equal(f.sqlite.prepare("SELECT id FROM library_update_runs WHERE id='run-0'").get(), undefined);
    assert.equal(f.sqlite.prepare("SELECT state FROM library_update_runs WHERE id='active'").get().state, "running");
    console.log("PASS S3-R01: pure reads, physical age/count pruning, exact boundaries and running protection.");
  } finally { f.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
