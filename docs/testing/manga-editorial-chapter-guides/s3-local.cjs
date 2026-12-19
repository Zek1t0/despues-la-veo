const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const test = require("node:test");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { commitMangaDexInventory } = require("../../../src/storage/mangaDexInventory.ts");
const { readMangaDexSummary } = require("../../../src/storage/mangaDexLocalProjection.ts");
const { state, setGranularDecisions, retireGranularUnit } = require("../../../src/storage/granularRepo.ts");
const { createGranularIntervalConfirmation, prepareGranularInterval, prepareGranularReset, readLocalUnitPage,
  resolveGranularRangeSelection, saveGranularNavigation, readGranularSource } = require("../../../src/storage/granularLocalNavigation.ts");
const { getLibraryBackupExportData } = require("../../../src/storage/libraryBackupExport.ts");
const { mergeLibraryBackup } = require("../../../src/storage/savedTitlesRepo.ts");
const { createLibraryBackupV13 } = require("../../../src/core/libraryBackupV13.ts");
const { parseLibraryBackup } = require("../../../src/core/libraryBackup.ts");
const { mangaDexTestId, prepareMangaDexGranularFixture } = require("../../../src/dev/mediaReview/mangaDexGranularFixture.ts");
const { parseMangaDexAggregate } = require("../../../src/providers/mangadex/editorialChapters.ts");

const scope = { source: "mangadex", ownerId: "mu", mangaId: mangaDexTestId };
const appearance = { status: "unavailable", reason: "pending" };
const date = "2025-01-02";
const uuid = n => `16000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
global.fetch = () => { throw Error("Fixture sin red"); };
require("../../../src/storage/db.ts").initDb = async () => { throw Error("Solo bases descartables"); };

async function database(t, work = true) {
  const f = fixture();
  t.after(() => f.close());
  createV6(f, work);
  if (work) await f.db.runAsync("UPDATE saved_titles SET primary_format='webtoon' WHERE id='mu'");
  await evolveDatabaseSchema(f.db, 6);
  if (work) {
    await f.db.runAsync("INSERT INTO media_provider_references VALUES('mangadex','manga',?,'mu')", scope.mangaId);
  }
  return f.db;
}
const page = (db, filter = {}, size = 40, number = 1) => readLocalUnitPage(scope, filter, size, number, db);
const rev = async db => (await state(db, scope.ownerId)).revision;
const decision = async (db, row, marked = true) => setGranularDecisions("mu", await rev(db),
  [{ unitId: row.id, expectedRevision: row.revision ?? null, marked, consumedOn: marked ? date : null }], db);
const readNumber = async (db, number) => (await page(db, { query: String(number) })).rows[0];
function aggregate(rows) {
  return parseMangaDexAggregate({ result: "ok", volumes: { none: { volume: "none",
    chapters: Object.fromEntries(rows.map(([number, id, others = []]) => [String(id), {
      chapter: number, id: uuid(id), others: others.map(uuid), count: 1 + others.length,
    }])) } } }, scope.mangaId);
}

test("Resumen y ámbito local, búsqueda decimal, disponibilidad, fecha y ancla entre páginas", async t => {
  const db = await database(t);
  await prepareMangaDexGranularFixture(db, "mu");
  assert.deepEqual(await readGranularSource("mu",db), { source: `mangadex:${scope.mangaId}`, season: 0 });
  assert.deepEqual({ ...await readMangaDexSummary(scope,db) }, { known:44, marked:0, actionableMarked:0, publications:44, observed:44, feedOffset:null });
  assert.equal((await readLocalUnitPage({ownerId:"mu",source:"manual"},{},40,1,db)).total,0);
  assert.equal((await page(db,{query:"Volumen 1"})).total,44);
  const first = await page(db);
  const second = await page(db,{},40,2);
  assert.equal(first.rows.length,40);
  assert.equal(second.rows.length,4);
  await saveGranularNavigation(scope,second.rows[0].id,2,db);
  assert.equal((await page(db,{},40,"restore")).rows[0].id,second.rows[0].id);
  const fraction = await readNumber(db,"2,50");
  assert.equal(JSON.parse(fraction.coordinate).number,"2.5");
  assert.equal(fraction.chapterUnavailable,1);
  assert.equal(fraction.chapterOrder,1);
  await db.runAsync("UPDATE granular_units SET label='Interludio de prueba' WHERE id=?",fraction.id);
  assert.equal((await page(db,{query:"interludio"})).rows[0].id,fraction.id);
  await decision(db,fraction);
  const endpoints = [first.rows[0].id, second.rows[1].id];
  await assert.rejects(prepareGranularInterval({ownerId:"mu",source:"manual"},[endpoints[0]],[],db),/Extremo/);
  const range = await resolveGranularRangeSelection(scope,endpoints,await rev(db),db);
  assert.equal(range.length,42);
  assert.ok(range.some(row=>row.id===fraction.id));
  const plan = await prepareGranularInterval(scope,[endpoints[1]],[],db);
  assert.ok(plan.partial);
  assert.equal(plan.ids.length,41);
  await createGranularIntervalConfirmation(plan,db).execute([]);
  assert.equal((await readNumber(db,"2.5")).consumed_on,date);
  assert.equal((await readMangaDexSummary(scope,db)).marked,42);
  const pending = await prepareGranularInterval(scope,[second.rows[3].id],[],db);
  await retireGranularUnit("mu",second.rows[3].id,true,await rev(db),db);
  await assert.rejects(createGranularIntervalConfirmation(pending,db).execute([]),/revisión/);
  const marked = await readNumber(db,"2.5");
  await setGranularDecisions("mu",await rev(db),[{unitId:marked.id,expectedRevision:marked.revision,marked:true,consumedOn:"2025-01-03"}],db);
  const edited = await readNumber(db,"2.5");
  assert.equal(edited.consumed_on,"2025-01-03");
  await decision(db,edited,false);
  const unmarked = await readNumber(db,"2.5");
  assert.equal(unmarked.marked,0);
  assert.equal(unmarked.consumed_on,null);
});

test("Especiales y números repetidos pueden marcarse individualmente, conflictos y retirados quedan fuera", async t => {
  const db = await database(t);
  const initial = [["1",1,[]],["2",2,[20]],["3",3,[]],["3",4,[]],[null,5,[]],["4",6,[]],["5",7,[]]];
  await commitMangaDexInventory(scope,aggregate(initial),await rev(db),db);
  const rows = (await page(db)).rows;
  const ambiguous = rows.filter(row=>!row.chapterOrder);
  assert.equal(ambiguous.length,3);
  await decision(db,ambiguous[0]);
  await assert.rejects(prepareGranularInterval(scope,[ambiguous[0].id],[],db),/Extremo/);
  const pending = await readNumber(db,4);
  await retireGranularUnit("mu",pending.id,true,await rev(db),db);
  const [, , ...remaining] = initial;
  await commitMangaDexInventory(scope,aggregate([initial[0],["2",2],["2.5",20],...remaining]),await rev(db),db);
  const conflict = await readNumber(db,2);
  assert.equal(conflict.chapterIdentity,"conflict");
  await assert.rejects(decision(db,conflict),/revisión granular/);
  await assert.rejects(prepareGranularInterval(scope,[conflict.id],[],db),/Extremo/);
  const upper = await readNumber(db,5);
  const plan = await prepareGranularInterval(scope,[upper.id],[],db);
  assert.equal(plan.ids.length,2);
  const data = await getLibraryBackupExportData(appearance,db);
  const raw = createLibraryBackupV13(data.items,data.pins,appearance,undefined,data);
  const backup = parseLibraryBackup(JSON.stringify(raw));
  assert.equal(backup.ok,true);
  const restored = await database(t,false);
  await mergeLibraryBackup(backup.payload,randomUUID,restored);
  const row = await readNumber(restored,2);
  assert.equal(row.id,conflict.id);
  assert.equal(row.chapterIdentity,"unverified");
  await assert.rejects(decision(restored,row),/revisión granular/);
  await assert.rejects(prepareGranularInterval(scope,[row.id],[],restored),/Extremo/);
  assert.equal((await prepareGranularReset(scope,[],restored)).ids.length,0);
});

test("Un fallo después del primer lote conserva sus decisiones y revierte el segundo", async t => {
  const db = await database(t);
  await commitMangaDexInventory(scope,aggregate(Array.from({ length:502 },(_,i)=>[String(i+1),i+1])),await rev(db),db);
  const last = await readNumber(db,502);
  const plan = await prepareGranularInterval(scope,[last.id],[],db);
  assert.deepEqual(plan.ids.length,502);
  const failing = { ...db, runAsync: async (sql,...args) => {
    if (sql.includes("INSERT INTO granular_decisions") && args[1]===last.id) throw Error("Fallo del segundo lote");
    return db.runAsync(sql,...args);
  }};
  const action = createGranularIntervalConfirmation(plan,failing);
  await assert.rejects(action.execute([]),/segundo lote/);
  assert.equal(action.status().confirmedUnits,500);
  assert.equal((await readMangaDexSummary(scope,db)).marked,500);
  assert.equal((await readNumber(db,501)).marked,null);
});
