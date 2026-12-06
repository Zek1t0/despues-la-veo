const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { verifyGranularSchema } = require("../../../src/storage/granularSchema.ts");
const { createKitsuClient } = require("../../../src/providers/kitsu/client.ts");
const { downloadKitsuInventory, readKitsuInventory, readKitsuEpisodeAirDate } = require("../../../src/storage/kitsuInventory.ts");
const { readLocalUnitPage, saveGranularNavigation, prepareGranularInterval, createGranularIntervalConfirmation } =
  require("../../../src/storage/granularLocalNavigation.ts");
const { setGranularDecisions } = require("../../../src/storage/granularRepo.ts");
const { createLibraryBackupV12 } = require("../../../src/core/libraryBackupV12.ts");
const { parseLibraryBackup } = require("../../../src/core/libraryBackup.ts");
const { getLibraryBackupExportData } = require("../../../src/storage/libraryBackupExport.ts");
const { mergeLibraryBackup } = require("../../../src/storage/savedTitlesRepo.ts");
require("../../../src/storage/db.ts").initDb = async () => { throw Error("Solo SQLite descartable"); };
global.fetch = () => { throw Error("Sin red"); };
global.__DEV__ = true;

const ownerId = "multi", animeId = "2", scope = { ownerId, animeId };
const local = { ...scope, source: "kitsu" };
const base = "https://kitsu.io/api/edge";
const appearance = { status: "unavailable", reason: "pending" };
const now = new Date(2026, 11, 5, 12).valueOf();
const actionSignal = () => new AbortController().signal;

async function main() {
  const f = fixture(), dest = fixture();
  try {
    createV6(f);
    await evolveDatabaseSchema(f.db, 6);
    await evolveDatabaseSchema(dest.db, 0);
    for (let version = 1; version <= 11; version++) {
      const historical = parseLibraryBackup(JSON.stringify({ version, exportedAt: "2026-12-05T12:00:00Z",
        items: [], pins: [], collections: [], collectionMemberships: [], recommendations: [], progress: [],
        granular: { enabled: [], groups: [], units: [], decisions: [] } }));
      assert.equal(historical.ok, true);
      assert.equal(historical.payload.version, version);
      await mergeLibraryBackup(historical.payload, randomUUID, dest.db);
    }
    let time = now, count = 120, total = 123, failWrite = false, lateDate = null;
    const requests = [];
    const client = createKitsuClient({
      apiBase: base, fetchImplementation: global.fetch,
      timing: { now: () => time, wait: async ms => { time += ms; } },
      editorial: { access: { mode: "test", fixtureFetch: async raw => {
        const url = new URL(raw);
        assert.equal(url.origin, "https://kitsu.io");
        requests.push(url.pathname + url.search);
        if (!url.pathname.endsWith("/episodes")) return Response.json({ data: { type: "anime", id: animeId, attributes: { episodeCount: total } } });
        const offset = Number(url.searchParams.get("page[offset]"));
        const rows = Array.from({ length: Math.min(20, count - offset) }, (_, step) => {
          const index = step + offset;
          return { type: "episodes", id: String(index + 1), attributes: {
            number: index === 0 ? null : index === 1 ? 2.5 : index + 1,
            relativeNumber: index + 5000, canonicalTitle: `Episodio ${index + 1}`,
            airdate: index === 2 ? "2026-12-06" : index === 3 ? "2026-12-05" : index === 100 ? lateDate : null,
          } };
        });
        return Response.json({ data: rows, meta: { count }, links: { next: offset + 20 < count ?
          `${base}/anime/2/episodes?page%5Blimit%5D=20&page%5Boffset%5D=${offset + 20}` : null } });
      } } },
    });
    const load = (input, action, signal) => client.getEpisodeBlock(input, action, signal);
    const download = intent => downloadKitsuInventory(scope, "web", intent, actionSignal(), { db: f.db, load });
    assert.equal((await readKitsuInventory(scope, f.db, now)).coverage, "unknown");
    await download("refresh");
    const first = await readKitsuInventory(scope, f.db, time);
    assert.equal(first.coverage, "partial");
    assert.equal(first.evidence.getAttempts, 5);
    assert.equal(first.durable, 80);
    assert.equal(first.next, "2026-12-06");
    assert.equal(first.currentDay, 1);
    assert.equal(first.evidence.declaredTotal, 123);
    const run = f.db.runAsync;
    f.db.runAsync = async (sql, ...args) => {
      if (failWrite && sql.startsWith("INSERT INTO granular_guide_snapshots")) throw Error("Rollback TEST");
      return run(sql, ...args);
    };
    failWrite = true;
    await assert.rejects(download("continue"), /Rollback TEST/);
    assert.deepEqual(await readKitsuInventory(scope, f.db, time), first);
    failWrite = false;
    await download("continue");
    const complete = await readKitsuInventory(scope, f.db, time);
    assert.equal(complete.coverage, "terminal");
    assert.equal(complete.durable, 120);
    assert.equal(complete.evidence.declaredTotal, 123);
    assert.equal((await readKitsuInventory(scope, f.db, now - 1)).stale, true);
    assert.equal((await readKitsuInventory(scope, f.db, time + 604800000)).stale, true);
    total = null;
    count = 0;
    await download("refresh");
    const empty = await readKitsuInventory(scope, f.db, time);
    assert.equal(empty.coverage, "empty");
    assert.equal(empty.evidence.declaredTotal, null);
    assert.equal(empty.durable, 120);
    count = 120;
    await download("refresh");
    count = 121;
    await assert.rejects(download("continue"), error => error.code === "invalid-response");
    const contradicted = await readKitsuInventory(scope, f.db, time);
    assert.equal(contradicted.durable, 120);
    assert.equal(contradicted.continuation, null);
    assert.equal(contradicted.stale, true);
    const aborted = new AbortController();
    aborted.abort();
    await assert.rejects(downloadKitsuInventory(scope, "web", "refresh", aborted.signal, { db: f.db, load }),
      error => error.code === "cancelled");
    const beforeLocal = requests.length;
    const decimal = await readLocalUnitPage(local, { query: "2,5" }, 20, 1, f.db);
    assert.equal(decimal.rows.length, 1);
    assert.equal((await readLocalUnitPage(local, { query: "5119" }, 20, 1, f.db)).total, 1);
    const last = await readLocalUnitPage(local, {}, 20, 6, f.db);
    const unnumbered = last.rows.at(-1);
    assert.equal(JSON.parse(unnumbered.coordinate).number, null);
    await saveGranularNavigation(local, unnumbered.id, 1, f.db);
    const reopened = fixture(f.file);
    try {
      assert.equal((await readLocalUnitPage(local, {}, 20, "restore", reopened.db)).page, 6);
      assert.equal((await readLocalUnitPage({ ownerId, source: "manual" }, {}, 20, "restore", reopened.db)).page, 1);
    } finally { reopened.close(); }
    await assert.rejects(prepareGranularInterval(local, [unnumbered.id], [], f.db), /Extremo/);
    await setGranularDecisions(ownerId, last.revision, [{ unitId: unnumbered.id, expectedRevision: null, marked: true, consumedOn: "2026-12-04" }], f.db, now);
    const end = last.rows.at(-2);
    const plan = await prepareGranularInterval(local, [end.id], [end.id], f.db, now);
    assert.equal(plan.ids.length, 119);
    assert.equal(plan.hidden, 118);
    const confirmation = createGranularIntervalConfirmation(plan, f.db);
    const future = plan.ids.find(entry => entry.airDate === "2026-12-06");
    await assert.rejects(confirmation.confirm(0, [], null, now), /fechas editoriales/);
    assert.equal(confirmation.status().confirmedUnits, 0);
    assert.equal((await confirmation.confirm(0, [future.unitId], null, now)).confirmedUnits, 119);
    assert.equal(requests.length, beforeLocal);
    const savedDecisions = f.sqlite.prepare("SELECT * FROM granular_decisions ORDER BY unit_id");
    const decisionsBefore = savedDecisions.all();
    const late = (await readLocalUnitPage(local, { query: "5100" }, 20, 1, f.db)).rows[0];
    const assertDecisions = () => assert.deepEqual(savedDecisions.all(), decisionsBefore);
    const assertLate = async (date, status) => {
      const value = await readKitsuEpisodeAirDate(scope, late.id, f.db, time);
      assert.equal(value.date.date, date);
      assert.equal(value.status, status);
      assertDecisions();
    };
    count = 120;
    lateDate = "2026-12-08";
    await download("refresh");
    await download("continue");
    await assertLate(lateDate, "observed");
    count = 0;
    await download("refresh");
    const r01Empty = await readKitsuInventory(scope, f.db, time);
    assert.equal(r01Empty.observed, 0);
    assert.equal(r01Empty.conserved, 120);
    assert.equal(r01Empty.next, null);
    assert.equal(r01Empty.retainedDates.future, 2);
    await assertLate(lateDate, "retained");
    count = 120;
    await download("refresh");
    const short = await readKitsuInventory(scope, f.db, time);
    assert.equal(short.observed, 80);
    assert.equal(short.conserved, 40);
    assert.equal(short.future, 1);
    assert.equal(short.retainedDates.future, 1);
    await assertLate(lateDate, "retained");
    await download("continue");
    assert.equal((await readKitsuInventory(scope, f.db, time)).future, 2);
    await assertLate(lateDate, "observed");
    lateDate = "2026-12-09";
    await download("refresh");
    await download("continue");
    await assertLate(lateDate, "observed");
    lateDate = null;
    await download("refresh");
    await download("continue");
    await assertLate("2026-12-09", "retained");
    const noDate = await readKitsuInventory(scope, f.db, time);
    assert.equal(noDate.observed, 120);
    assert.equal(noDate.future, 1);
    assert.equal(noDate.retainedDates.future, 1);
    const offline = fixture(f.file);
    try {
      const expired = await readKitsuInventory(scope, offline.db, time + 604800000);
      assert.equal(expired.stale, true);
      assert.equal(expired.next, null);
      assert.equal((await readKitsuEpisodeAirDate(scope, late.id, offline.db, time + 604800000)).status, "retained");
      assertDecisions();
    } finally { offline.close(); }
    await download("refresh");
    time += 604800000;
    await download("continue");
    const lateContinuation = await readKitsuInventory(scope, f.db, time);
    assert.equal(lateContinuation.stale, false);
    assert.equal(lateContinuation.next, null);
    assert.equal((await readKitsuEpisodeAirDate(scope, future.unitId, f.db, time)).status, "retained");
    assertDecisions();
    const markedLate = (await readLocalUnitPage(local, { query: "5100" }, 20, 1, f.db));
    await setGranularDecisions(ownerId, markedLate.revision,
      [{ unitId: late.id, expectedRevision: markedLate.rows[0].revision, marked: false, consumedOn: null }], f.db, now);
    const retainedPlan = await prepareGranularInterval(local, [late.id], [late.id], f.db, now);
    assert.deepEqual(retainedPlan.ids.map(unit => [unit.unitId, unit.airDate]), [[late.id, "2026-12-09"]]);
    const retainedConfirmation = createGranularIntervalConfirmation(retainedPlan, f.db);
    await assert.rejects(retainedConfirmation.confirm(0, [], null, now), /fechas editoriales/);
    assert.equal((await retainedConfirmation.confirm(0, [late.id], null, now)).confirmedUnits, 1);
    const data = await getLibraryBackupExportData(appearance, f.db);
    const backup = createLibraryBackupV12(data.items, data.pins, appearance, undefined, data);
    const parsed = parseLibraryBackup(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    assert.equal(parseLibraryBackup(JSON.stringify({ ...backup, granular: undefined })).ok, false);
    const invalid = parseLibraryBackup(JSON.stringify({ ...backup, granular: { ...backup.granular,
      units: [{ ...backup.granular.units[0], coordinate: { mode: "episode", episode: 1 } }] } }));
    assert.equal(invalid.ok, true);
    assert.equal(invalid.payload.granularIssues.length, 1);
    const restored = await mergeLibraryBackup(parsed.payload, randomUUID, dest.db);
    assert.deepEqual(restored.granular.issues, []);
    assert.deepEqual((await mergeLibraryBackup(parsed.payload, randomUUID, dest.db)).granular.issues, []);
    await verifyGranularSchema(dest.db);
    assert.equal(await dest.db.getFirstAsync("SELECT 1 FROM granular_guide_snapshots"), null);
    assert.equal(await dest.db.getFirstAsync("SELECT 1 FROM app_preferences WHERE key GLOB 'granular.navigation:*'"), null);
    const id = index => `11111111-1111-1111-1111-${String(index).padStart(12,"0")}`;
    const manual = { ownerId, source: "manual" };
    const seed = f.sqlite.prepare("INSERT INTO granular_units VALUES(?,?,NULL,?,?,0,0,?,'000000',0)");
    f.sqlite.exec("BEGIN");
    for (let index = 1; index <= 5000; index++) {
      seed.run(id(index), ownerId, JSON.stringify({ mode: "episode", episode: index }), `Manual ${index}`, index);
    }
    f.sqlite.exec("COMMIT");
    assert.equal((await readLocalUnitPage(manual, {}, 20, 250, f.db)).rows.at(-1).id, id(5000));
    assert.equal((await readLocalUnitPage(manual, { query: "4999" }, 20, 1, f.db)).rows[0].id, id(4999));
    const long = await prepareGranularInterval(manual, [id(5000)], [], f.db, now);
    assert.equal(long.ids.length, 5000);
    assert.equal(createGranularIntervalConfirmation(long, f.db).batches.length, 10);
    const medium = await prepareGranularInterval(manual, [id(1020)], [id(1020)], f.db, now);
    const batched = createGranularIntervalConfirmation(medium, f.db);
    assert.deepEqual(batched.batches.map(batch => batch.length), [500, 500, 20]);
    await batched.confirm(0, [], "2026-12-03", now);
    f.db.runAsync = async (sql, ...args) => {
      if (sql.startsWith("INSERT INTO granular_decisions") && args[1] === id(510)) throw Error("Lote TEST");
      return run(sql, ...args);
    };
    await assert.rejects(batched.confirm(1, [], null, now), /Lote TEST/);
    assert.deepEqual(batched.status(), { completed: 1, pending: 2, confirmedUnits: 500, pendingUnits: 520 });
    const rolledBack = await readLocalUnitPage(manual, { query: "501" }, 20, 1, f.db);
    assert.equal(rolledBack.rows.find(row => row.id === id(501)).marked, null);
    f.db.runAsync = run;
    await setGranularDecisions(ownerId, rolledBack.revision,
      [{ unitId: id(5000), expectedRevision: null, marked: true, consumedOn: null }], f.db, now);
    await assert.rejects(batched.confirm(1, [], null, now), /revisión granular cambió/);
    assert.equal((await readLocalUnitPage(manual, { query: "1" }, 20, 1, f.db)).rows.find(row => row.id === id(1)).consumed_on, "2026-12-03");
    console.log("PASS inventario paginado, rollback, vigencia, navegación offline, intervalos y backup v12 público.");
  } finally {
    f.close();
    dest.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
