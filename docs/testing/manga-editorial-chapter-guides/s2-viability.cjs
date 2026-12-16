const assert = require("node:assert/strict");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { verifyGranularSchema } = require("../../../src/storage/granularSchema.ts");

const work = "32d76d19-8a05-4db0-9fc2-e0b0648fe9d0";
const unit = "00000000-0000-4000-8000-000000000001";
const oldUnit = "00000000-0000-4000-8000-000000000002";
const descriptor = { kind: "chapter", number: "205.5", volume: null };
const schema = ({ sqlite }) => sqlite.prepare("SELECT * FROM sqlite_master ORDER BY name").all();

async function prove(existing) {
  let db = fixture();
  try {
    if (existing) createV6(db);
    await evolveDatabaseSchema(db.db, existing ? 6 : 0);
    if (!existing) db.sqlite.exec(`INSERT INTO saved_titles
      SELECT 'mu', 'comic', 'manga', NULL, 'TEST comic', 2001, NULL, NULL, NULL, NULL, '[]', 'planned', '[]', NULL, 11, 21`);
    db.sqlite.prepare("INSERT INTO granular_units VALUES(?, 'mu', NULL, ?, NULL, 2, 0, 2, '500000', 0)")
      .run(oldUnit, '{"mode":"chapter","chapter":"2.5"}');
    const before = schema(db);
    const legacy = db.sqlite.prepare("SELECT * FROM granular_units WHERE id=?").get(oldUnit);
    if (existing) { const { file } = db; db.close(); db = fixture(file); }
    await db.db.withTransactionAsync(async () => {
      await db.db.runAsync("INSERT INTO media_provider_references VALUES ('mangadex','manga',?,'mu')", work);
      await db.db.runAsync("INSERT INTO granular_units VALUES(?, 'mu', NULL, ?, NULL, 2, 0, 205, '500000', 0)",
        unit, JSON.stringify(descriptor));
      await db.db.runAsync("INSERT INTO granular_unit_references VALUES('mu',?,'mangadex','manga',?,'chapter',?)",
        unit, work, unit);
      await db.db.runAsync("INSERT INTO granular_decisions VALUES('mu',?,1,'2026-12-16',100,1)", unit);
      await db.db.runAsync("INSERT INTO granular_guide_snapshots VALUES('mu',?,'',0,1,100,'partial',?,'[]')",
        `mangadex:manga:${work}`, '{"kind":"mangadex-chapters"}');
    });
    const { file } = db;
    db.close();
    db = fixture(file);
    assert.equal(db.sqlite.prepare("PRAGMA user_version").get().user_version, 10);
    assert.deepEqual(schema(db), before);
    assert.deepEqual(db.sqlite.prepare("SELECT * FROM granular_units WHERE id=?").get(oldUnit), legacy);
    assert.deepEqual(JSON.parse(db.sqlite.prepare("SELECT coordinate FROM granular_units WHERE id=?").get(unit).coordinate), descriptor);
    assert.equal(db.sqlite.prepare("SELECT consumed_on FROM granular_decisions WHERE unit_id=?").get(unit).consumed_on, "2026-12-16");
    assert.equal(db.sqlite.prepare("SELECT count(*) AS n FROM granular_unit_references WHERE parent_id<>?").get(work).n, 0);
    await verifyGranularSchema(db.db);
    assert.deepEqual(db.sqlite.prepare("PRAGMA foreign_key_check").all(), []);
  } finally { db.close(); }
}

(async () => {
  await prove(false);
  await prove(true);
  console.log("SQLite v10 nuevo y existente: mismo esquema, fila histórica intacta y lectura offline tras reapertura.");
})().catch(error => { console.error(error); process.exitCode = 1; });
