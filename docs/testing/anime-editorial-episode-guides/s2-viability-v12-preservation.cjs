const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { verifyGranularSchema } = require("../../../src/storage/granularSchema.ts");
const { createLibraryBackupV11, parseLibraryBackupV11 } = require("../../../src/core/libraryBackupV11.ts");
const { createLibraryBackupV12, parseLibraryBackupV12 } = require("../../../src/core/libraryBackupV12.ts");
const { getLibraryBackupExportData } = require("../../../src/storage/libraryBackupExport.ts");
const { readGranularBackupV12, mergeGranularWithDb } = require("../../../src/storage/granularBackup.ts");
const { resolveIdentity } = require("../../../src/storage/granularRepo.ts");
const { downloadGranularGuide, readGranularGuide } = require("../../../src/storage/granularInventory.ts");
const { readLocalUnitPage, saveGranularNavigation, prepareGranularInterval } = require("../../../src/storage/granularLocalNavigation.ts");
const { parseLibraryBackup } = require("../../../src/core/libraryBackup.ts");
const { mergeLibraryBackup } = require("../../../src/storage/savedTitlesRepo.ts");
require("../../../src/storage/db.ts").initDb = async () => { throw Error("Solo SQLite descartable"); };
global.fetch = () => { throw Error("Sin red"); };

const owner = "multi";
const titleMap = new Map([[owner, owner]]);
const appearance = { status: "unavailable", reason: "pending" };
const kitsu = externalId => ({ provider: "kitsu", parentNamespace: "anime", parentId: "2", namespace: "episode", externalId });
const tmdb = { provider: "tmdb", parentNamespace: "tv", parentId: "2", namespace: "episode", externalId: "2" };
const groupId = randomUUID();
const position = (number, relativeNumber = null) => ({ kind: "episode", number, relativeNumber, seasonNumber: null });
const legacy = [
  [{ mode: "episode", episode: 2 }, [kitsu("2")], null],
  [{ mode: "season-episode", season: 4, episode: 3 }, [kitsu("3")], null],
  [{ mode: "episode", episode: 4 }, [kitsu("4")], groupId],
  [{ mode: "season-episode", season: 1, episode: 5 }, [kitsu("5"), tmdb], null],
  [{ mode: "chapter", chapter: "6.5" }, [kitsu("6")], null],
  [{ mode: "special", label: "Obertura" }, [kitsu("7")], null],
  [{ mode: "episode", episode: 8 }, [kitsu("8"), kitsu("9")], null],
  [{ mode: "episode", episode: 9 }, [kitsu("00010")], null],
  [{ mode: "episode", episode: 10 }, [{ ...kitsu("11"), namespace: "custom" }], null],
  [{ mode: "episode", episode: 11 }, [], null],
];
const empty = { enabled: [], units: [], groups: [], decisions: [] };
const units = legacy.map(([coordinate, references, groupId], index) => ({
  itemId: owner, id: randomUUID(), label: `Histórico ${index}`, coordinate, references, groupId, retired: index === 6,
}));
const decisions = units.map((unit, index) => ({
  itemId: owner, unitId: unit.id, marked: index % 2 === 0,
  consumedOn: index % 2 === 0 ? "2026-12-01" : null, updatedAt: 100 + index,
}));
const historic = { ...empty, units, decisions, groups: [{ itemId: owner, id: groupId, kind: "manual", label: "Grupo", references: [] }] };
const scope = { ownerId: owner, seriesId: "2", language: "es-AR", season: 1 };

async function merge(db, payload, convert = false) {
  let result;
  await db.withTransactionAsync(async () => { result = await mergeGranularWithDb(db, payload, [], titleMap, convert); });
  return result;
}

async function main() {
  const source = fixture(), target = fixture(), populated = fixture();
  try {
    for (const f of [source, target, populated]) {
      createV6(f);
      await evolveDatabaseSchema(f.db, 6);
    }
    const data = await getLibraryBackupExportData(appearance, source.db);
    const v11 = createLibraryBackupV11(data.items, data.pins, appearance, undefined, { ...data, granular: historic });
    const historical = parseLibraryBackupV11(JSON.stringify(v11));
    assert.equal(historical.ok, true);
    assert.deepEqual(historical.payload.granularIssues, []);
    assert.deepEqual((await merge(populated.db, historical.payload.granular)).issues, []);
    assert.deepEqual((await readGranularBackupV12(populated.db)).units, historical.payload.granular.units.sort((a,b) => a.id.localeCompare(b.id)));
    const preexisting = await getLibraryBackupExportData(appearance, populated.db);
    assert.equal(preexisting.granular.units.filter(unit => unit.editorial).length, 2);
    assert.deepEqual((await merge(populated.db, historical.payload.granular, true)).issues, []);
    assert.deepEqual(await readGranularBackupV12(populated.db), preexisting.granular);
    assert.deepEqual((await merge(source.db, historical.payload.granular, true)).issues, []);
    const saved = await readGranularBackupV12(source.db);
    assert.deepEqual(saved.units.find(row => row.id === units[0].id).editorial, position(2));
    assert.deepEqual(saved.units.find(row => row.id === units[1].id).editorial, { ...position(3), seasonNumber: 4 });
    for (const row of historical.payload.granular.units.filter(row => row.id !== units[0].id && row.id !== units[1].id)) {
      assert.deepEqual(saved.units.find(unit => unit.id === row.id), row);
    }
    assert.deepEqual(saved.decisions, decisions.slice().sort((a,b) => a.unitId.localeCompare(b.unitId)));
    assert.deepEqual((await merge(source.db, historical.payload.granular, true)).issues, []);
    assert.deepEqual(await readGranularBackupV12(source.db), saved);

    await downloadGranularGuide(scope, new AbortController().signal, { db: source.db, validatedContract: true,
      fetch: async path => path === "/tv/2" ? { id: 2, seasons: [{ id: 1, season_number: 1, episode_count: 1 },
        { id: 2, season_number: 2, episode_count: 1 }] } :
        { id: 1, season_number: 1, episodes: [{ id: 42, season_number: 1, episode_number: 2, air_date: "2090-01-01" }] } });
    await downloadGranularGuide({ ...scope, season: 2 }, new AbortController().signal, { db: source.db, validatedContract: true,
      fetch: async () => ({ id: 2, season_number: 2, episodes: [{ id: 43, season_number: 2, episode_number: 2, air_date: "2080-01-01" }] }) });
    const tmdbBefore = await readGranularGuide(scope, source.db);
    const tmdbScope = { ...scope, source: "tmdb" };
    const firstSeason = await readLocalUnitPage(tmdbScope, { query: "2", status: "pending" }, 20, 1, source.db);
    const secondSeason = await readLocalUnitPage({ ...tmdbScope, season: 2 }, {}, 20, 1, source.db);
    assert.equal(firstSeason.total, 1);
    assert.equal(secondSeason.total, 1);
    assert.notEqual(firstSeason.rows[0].id, secondSeason.rows[0].id);
    assert.equal((await readLocalUnitPage(tmdbScope, { status: "marked" }, 20, 1, source.db)).total, 0);
    assert.deepEqual((await prepareGranularInterval(tmdbScope, [firstSeason.rows[0].id], [], source.db)).ids,
      [{ unitId: firstSeason.rows[0].id, expectedRevision: null, airDate: "2090-01-01" }]);
    await assert.rejects(prepareGranularInterval(tmdbScope, [secondSeason.rows[0].id], [], source.db), /Extremo/);
    await source.db.runAsync("INSERT INTO granular_guide_snapshots VALUES(?,?,?,?,?,?,?,?,?)", owner,
      "kitsu:anime:2", "", 0, 1, 100, "partial", '{"kind":"kitsu-episodes"}', "[]");
    const makeUnit = (index, descriptor) => ({ itemId: owner, id: randomUUID(), references: [kitsu(String(index))],
      groupId: null, label: "TEST", retired: false, editorial: descriptor });
    const editorial = [2, 2.5, 3, null, 2].map((number, index) => makeUnit(100 + index, position(number, 10 + index)));
    const conflict = await merge(source.db, { ...empty, units: [makeUnit(4, position(4)), ...editorial] });
    assert.equal(conflict.issues.length, 1);
    assert.equal((await resolveIdentity(source.db, "unit", { ownerId: owner, reference: kitsu("4") })).id, units[2].id);
    assert.equal((await source.db.getFirstAsync("SELECT status FROM granular_guide_snapshots WHERE series_id='kitsu:anime:2'")).status, "stale");
    assert.deepEqual(await readGranularGuide(scope, source.db), tmdbBefore);
    const all = await readGranularBackupV12(source.db);
    const v12 = createLibraryBackupV12(data.items, data.pins, appearance, undefined, { ...data, granular: all });
    const parsed = parseLibraryBackupV12(JSON.stringify(v12));
    assert.equal(parsed.ok, true);
    assert.deepEqual(parsed.payload.granularIssues, []);
    assert.deepEqual((await merge(target.db, parsed.payload.granular)).issues, []);
    assert.deepEqual((await merge(target.db, parsed.payload.granular)).issues, []);
    assert.deepEqual(await readGranularBackupV12(target.db), all);
    assert.equal(await target.db.getFirstAsync("SELECT 1 FROM granular_guide_snapshots"), null);

    // Aunque sería convertible desde v11, esta unidad declara explícitamente la rama histórica en v12.
    const explicit = { ...units[0], id: randomUUID(), references: [kitsu("777")], label: "Histórica explícita" };
    const explicitDecision = { itemId: owner, unitId: explicit.id, marked: true, consumedOn: "2026-12-01", updatedAt: 777 };
    const incoming = parseLibraryBackup(JSON.stringify(createLibraryBackupV12(data.items, data.pins, appearance, undefined,
      { ...data, granular: { ...all, units: [...all.units, explicit], decisions: [...all.decisions, explicitDecision] } })));
    assert.equal(incoming.ok, true);
    assert.deepEqual((await mergeLibraryBackup(incoming.payload, randomUUID, target.db)).granular.issues, []);
    const reexport = await getLibraryBackupExportData(appearance, target.db);
    const exported = parseLibraryBackup(JSON.stringify(createLibraryBackupV12(reexport.items, reexport.pins, appearance, undefined, reexport)));
    assert.equal(exported.ok, true);
    assert.deepEqual(exported.payload.granular.units.find(row => row.id === explicit.id), explicit);
    assert.deepEqual(exported.payload.granular.decisions.find(row => row.unitId === explicit.id), explicitDecision);

    const insert = source.sqlite.prepare("INSERT INTO granular_units VALUES(?,?,?,?,?,3,0,0,'000000',0)");
    const reference = source.sqlite.prepare("INSERT INTO granular_unit_references VALUES('multi',?,'kitsu','anime','2','episode',?)");
    source.sqlite.exec("BEGIN");
    for (let i = 0; i < 4993; i++) {
      const id = `11111111-1111-1111-1111-${String(i).padStart(12,"0")}`;
      insert.run(id, owner, null, JSON.stringify(position([2, 2.5, 3, null][i % 4])), "TEST");
      reference.run(id, String(i + 1000));
    }
    source.sqlite.exec("COMMIT");
    const from = "FROM granular_units u JOIN granular_unit_references r ON r.owner_id=u.owner_id AND r.entity_id=u.id WHERE u.owner_id=? AND r.provider='kitsu' AND r.parent_namespace='anime' AND r.parent_id='2' AND r.namespace='episode' AND json_extract(u.coordinate,'$.kind')='episode'";
    const number = "json_extract(u.coordinate,'$.number')";
    const query = `SELECT u.id,${number} AS number ${from} ORDER BY ${number} IS NULL,${number},u.id LIMIT 20 OFFSET ?`;
    assert.equal((await source.db.getFirstAsync(`SELECT count(*) AS total ${from}`, owner)).total, 5000);
    for (const [offset, value] of [[0, 2], [1500, 2.5], [3000, 3], [4980, null]]) {
      const rows = await source.db.getAllAsync(query, owner, offset);
      assert.equal(rows.length, 20);
      assert.ok(rows.every(row => row.number === value));
      assert.deepEqual(rows.map(row => row.id), rows.map(row => row.id).sort());
      const local = { ownerId: owner, source: "kitsu", animeId: "2" };
      const page = await readLocalUnitPage(local, {}, 20, offset / 20 + 1, source.db);
      assert.equal(page.total, 5000);
      assert.deepEqual(page.rows.map(row => row.id), rows.map(row => row.id));
      if (value === null) {
        await saveGranularNavigation(local, rows[0].id, 1, source.db);
        assert.equal((await readLocalUnitPage(local, {}, 20, "restore", source.db)).page, 250);
      }
    }
    console.log("Plan SQLite:", (await source.db.getAllAsync("EXPLAIN QUERY PLAN " + query, owner, 4980)).map(row => row.detail));
    for (const f of [source, target, populated]) await verifyGranularSchema(f.db);
    console.log("PASS viabilidad v10/v12, conservación histórica, conversiones, evidencia y ventanas de 20 sobre 5.000 unidades.");
  } finally {
    for (const f of [source, target, populated]) f.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
