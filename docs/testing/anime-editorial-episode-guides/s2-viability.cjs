const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { verifyGranularSchema } = require("../../../src/storage/granularSchema.ts");
const { createLibraryBackupV11, parseLibraryBackupV11 } = require("../../../src/core/libraryBackupV11.ts");
const { getLibraryBackupExportData } = require("../../../src/storage/libraryBackupExport.ts");
const { mergeLibraryBackup } = require("../../../src/storage/savedTitlesRepo.ts");
const { readGranularBackup } = require("../../../src/storage/granularBackup.ts");
const { granularOrder } = require("../../../src/core/granularTracking.ts");
const { progressPositionLabel } = require("../../../src/core/personalProgressPresentation.ts");
const { saveGranularUnit, listGranularUnits, setGranularDecisions } = require("../../../src/storage/granularRepo.ts");
const { downloadGranularGuide, readGranularGuide } = require("../../../src/storage/granularInventory.ts");
const { parseKitsuEpisodePage } = require("../../../src/providers/kitsu/editorialEpisodes.ts");
require("../../../src/storage/db.ts").initDb = async () => { throw Error("Solo SQLite descartable"); };
global.fetch = () => { throw Error("La prueba no admite red"); };

const appearance = { status: "unavailable", reason: "pending" };
const owner = "multi";
const scope = { ownerId: owner, animeId: "2" };
const historicalScope = { ownerId: owner, seriesId: "2", language: "es-AR", season: 1 };
const cacheKey = "kitsu:anime:2";
const now = new Date(2026, 11, 4, 12).valueOf();
const reference = externalId => ({ provider: "kitsu", parentNamespace: "anime", parentId: "2", namespace: "episode", externalId });
const base = "https://kitsu.io/api/edge";
const rawEpisodes = [2, 2.5, null, 2].map((number, i) => ({
  type: "episodes", id: String(i + 2), attributes: { number, relativeNumber: number, canonicalTitle: "Episodio TEST" },
  relationships: { media: { data: { type: "anime", id: "2" } } },
}));
const page = parseKitsuEpisodePage({ data: rawEpisodes, meta: { count: 4 }, links: {} }, scope, base, 0, 20);
const episode = number => ({ mode: "episode", episode: number });
const encode = (data, granular) => createLibraryBackupV11(data.items, data.pins, appearance,
  "2026-12-04T15:00:00Z", { ...data, granular });
const parse = backup => {
  const parsed = parseLibraryBackupV11(JSON.stringify(backup));
  assert.equal(parsed.ok, true, JSON.stringify(parsed.error));
  return parsed.payload;
};

async function main() {
  const source = fixture(), dest = fixture();
  try {
    createV6(source);
    await evolveDatabaseSchema(source.db, 6);
    await evolveDatabaseSchema(dest.db, 0);
    const historicalFetch = async path => path === "/tv/2"
      ? { id: 2, seasons: [{ id: 2, season_number: 1, episode_count: 1 }] }
      : { id: 2, show_id: 2, season_number: 1, episodes: [{ id: 2, season_number: 1, episode_number: 2 }] };
    await downloadGranularGuide(historicalScope, new AbortController().signal,
      { db: source.db, fetch: historicalFetch, validatedContract: true, now: () => now });
    const historical = await readGranularGuide(historicalScope, source.db, now);
    assert.equal(historical.status, "accredited");
    const manualId = randomUUID();
    const revision = () => listGranularUnits(owner, 1, null, source.db).then(result => result.revision);
    await saveGranularUnit({ ownerId: owner, id: manualId, label: null, coordinate: episode(2), groupId: null }, await revision(), source.db);
    const insert = async (index, coordinate) => {
      const id = randomUUID(), ref = page.episodes[index].reference;
      await source.db.withTransactionAsync(async () => {
        await source.db.runAsync("INSERT INTO granular_units VALUES(?,?,?,?,?,?,?,?,?,0)",
          id, owner, null, JSON.stringify(coordinate), "Episodio TEST", ...granularOrder(coordinate));
        await source.db.runAsync("INSERT INTO granular_unit_references VALUES(?,?,?,?,?,?,?)",
          owner, id, ref.provider, ref.parentNamespace, ref.parentId, ref.namespace, ref.externalId);
      });
      return id;
    };
    const kitsuId = await insert(0, episode(2));
    const sameNumber = await insert(3, episode(2));
    await setGranularDecisions(owner, await revision(), [{ unitId: kitsuId, marked: true,
      consumedOn: "2026-12-01", expectedRevision: null }], source.db, now);
    await source.db.runAsync("INSERT INTO granular_guide_snapshots VALUES(?,?,?,?,?,?,?,?,?)", owner, cacheKey, "", 0,
      1, now, "partial", JSON.stringify({ kind: "kitsu-episodes", members: [kitsuId, sameNumber] }), "[]");
    assert.deepEqual(await readGranularGuide(historicalScope, source.db, now), historical);
    assert.deepEqual((await listGranularUnits(owner, 10, null, source.db, { source: "manual" })).rows.map(row => row.id), [manualId]);
    assert.equal((await listGranularUnits(owner, 10, null, source.db, { source: "tmdb", seriesId: "2", season: 1 })).rows.length, 1);
    await verifyGranularSchema(source.db);
    const data = await getLibraryBackupExportData(appearance, source.db);
    const published = encode(data, data.granular);
    const portable = parse(published);
    assert.deepEqual(portable.granularIssues, []);
    assert.ok(!JSON.stringify(published).includes("kitsu-episodes"));
    const first = await mergeLibraryBackup(portable, randomUUID, dest.db);
    const repeated = await mergeLibraryBackup(portable, randomUUID, dest.db);
    assert.deepEqual(first.granular.issues, []);
    assert.deepEqual(repeated.granular.issues, []);
    await verifyGranularSchema(dest.db);
    const restored = await readGranularBackup(dest.db);
    assert.deepEqual(restored.units.filter(unit => unit.references.some(ref => ref.provider === "kitsu")).map(unit => unit.id).sort(),
      [kitsuId, sameNumber].sort());
    assert.equal(restored.decisions.find(decision => decision.unitId === kitsuId).consumedOn, "2026-12-01");
    assert.equal(await dest.db.getFirstAsync("SELECT 1 FROM granular_guide_snapshots"), null);
    console.log("PASS v10 exacto, colisión Kitsu/TMDB, unidad manual, snapshot TMDB histórico, UUID y fecha v11, reimportación y caché ausente.");

    // SQLite admite JSON arbitrario en coordinate. El exportador vigente es el límite real.
    for (const [index, coordinate] of [[1, episode(2.5)], [2, null]]) {
      const id = randomUUID();
      const ref = page.episodes[index].reference;
      await source.db.runAsync("INSERT INTO granular_units VALUES(?,?,?,?,?,?,?,?,?,0)",
        id, owner, null, JSON.stringify(coordinate), null, 3, 0, 0, "000000");
      await source.db.runAsync("INSERT INTO granular_unit_references VALUES(?,?,?,?,?,?,?)",
        owner, id, ref.provider, ref.parentNamespace, ref.parentId, ref.namespace, ref.externalId);
      const block = await readGranularBackup(source.db);
      assert.throws(() => encode(data, block), /snapshot granular contiene datos inválidos/);
      const injected = parse({ ...published, granular: block });
      assert.equal(injected.granularIssues.length, 1);
      assert.ok(!injected.granular.units.some(unit => unit.id === id));
      await source.db.runAsync("DELETE FROM granular_units WHERE id=?", id);
    }
    const chapter = { mode: "chapter", chapter: "2.5" };
    const carrier = { mode: "special", label: "Episodio sin número" };
    assert.equal(progressPositionLabel(chapter, true), "Cap. 2.5");
    assert.match(progressPositionLabel(carrier, true), /^Especial:/);
    assert.deepEqual(granularOrder({ mode: "special", label: "Episodio 2.5" }), granularOrder(carrier));
    assert.notEqual(page.episodes[1].number, page.episodes[2].number);
    assert.equal(page.episodes[3].number, page.episodes[0].number);
    console.log("BLOQUEO: v11 rechaza episodio fraccionario y coordenada ausente. Capítulo o especial se interpretan como tales; especial tampoco conserva orden numérico.");
  } finally {
    source.close();
    dest.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
