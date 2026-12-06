const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { verifyGranularSchema } = require("../../../src/storage/granularSchema.ts");
const { createLibraryBackupV11, parseLibraryBackupV11 } = require("../../../src/core/libraryBackupV11.ts");
const { getLibraryBackupExportData } = require("../../../src/storage/libraryBackupExport.ts");
const { mergeLibraryBackup } = require("../../../src/storage/savedTitlesRepo.ts");
const { readGranularBackup } = require("../../../src/storage/granularBackup.ts");
require("../../../src/storage/db.ts").initDb = async () => { throw Error("Solo SQLite descartable"); };
global.fetch = () => { throw Error("La prueba no admite red"); };

const appearance = { status: "unavailable", reason: "pending" };
const owner = "multi"; // La semilla tiene kitsu/anime/2 y tmdb/tv/2 para este propietario.
const kitsu = externalId => ({ provider: "kitsu", parentNamespace: "anime", parentId: "2", namespace: "episode", externalId });
const tmdb = externalId => ({ provider: "tmdb", parentNamespace: "tv", parentId: "2", namespace: "episode", externalId });
const groupId = randomUUID();
const scenarios = [
  ["entero", { mode: "episode", episode: 2 }, [kitsu("2")], null],
  ["temporada explícita", { mode: "season-episode", season: 4, episode: 3 }, [kitsu("3")], null],
  ["grupo existente", { mode: "episode", episode: 4 }, [kitsu("4")], groupId],
  ["referencias mixtas", { mode: "season-episode", season: 1, episode: 5 }, [kitsu("5"), tmdb("5")], null],
  ["capítulo decimal", { mode: "chapter", chapter: "6.5" }, [kitsu("6")], null],
  ["especial textual", { mode: "special", label: "Obertura" }, [kitsu("7")], null],
  ["dos referencias Kitsu", { mode: "episode", episode: 8 }, [kitsu("8"), kitsu("9")], null],
];
const units = scenarios.map(([label, coordinate, references, groupId]) =>
  ({ itemId: owner, id: randomUUID(), label, coordinate, references, groupId, retired: false }));
const decisions = units.map((unit, index) => ({ itemId: owner, unitId: unit.id,
  marked: index % 2 === 0, consumedOn: index % 2 === 0 ? "2026-12-01" : null, updatedAt: 100 + index }));
const granular = { enabled: [], groups: [{ itemId: owner, id: groupId, kind: "manual", label: "Grupo histórico", references: [] }],
  units, decisions };

async function main() {
  const source = fixture(), target = fixture();
  try {
    createV6(source);
    await evolveDatabaseSchema(source.db, 6);
    await evolveDatabaseSchema(target.db, 0);
    const data = await getLibraryBackupExportData(appearance, source.db);
    const backup = createLibraryBackupV11(data.items, data.pins, appearance, undefined, { ...data, granular });
    const parsed = parseLibraryBackupV11(JSON.stringify(backup));
    assert.equal(parsed.ok, true);
    assert.deepEqual(parsed.payload.granularIssues, []);
    const first = await mergeLibraryBackup(parsed.payload, randomUUID, target.db);
    assert.deepEqual(first.granular.issues, []);
    await verifyGranularSchema(target.db);
    const restored = await readGranularBackup(target.db);
    const resolve = unit => restored.units.find(row => row.id === unit.id);
    for (const unit of units) {
      const value = resolve(unit);
      assert.equal(value.itemId, first.effectiveTitleIds?.get?.(owner) ?? restored.groups[0].itemId);
      assert.deepEqual(value.coordinate, unit.coordinate);
      assert.deepEqual(value.references, unit.references);
      assert.equal(value.groupId, unit.groupId);
      const { itemId, ...decision } = restored.decisions.find(row => row.unitId === unit.id);
      const { itemId: incomingOwner, ...expected } = decisions.find(row => row.unitId === unit.id);
      assert.equal(itemId, value.itemId);
      assert.deepEqual(decision, expected);
      console.log("ACEPTADO por v11 y merge real:", unit.label);
    }
    const repeated = await mergeLibraryBackup(parsed.payload, randomUUID, target.db);
    assert.deepEqual(repeated.granular.issues, []);
    assert.deepEqual(await readGranularBackup(target.db), restored);
    assert.equal(await target.db.getFirstAsync("SELECT 1 FROM granular_guide_snapshots"), null);

    // D4.2 admite una rama editorial exclusiva, con un episodio y sin grupo.
    // Las dos primeras entradas son convertibles; las demás requieren una decisión de contrato.
    const compatible = restored.units.filter(unit => unit.groupId === null && unit.references.length === 1 &&
      ["episode", "season-episode"].includes(unit.coordinate.mode));
    assert.deepEqual(compatible.map(unit => unit.label).sort(), ["entero", "temporada explícita"]);
    console.log("BLOQUEO v12: cinco estados restaurables por v11 no tienen una conversión inequívoca según D4.2.");
  } finally {
    source.close();
    target.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
