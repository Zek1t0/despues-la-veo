const assert = require("node:assert/strict");
const os = require("node:os");
const { performance } = require("node:perf_hooks");
const { fixture } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { ensureLibrarySchema } = require("../../../src/storage/databaseSchema.ts");
const { createConsumptionHistoryService } = require("../../../src/application/consumptionHistoryService.ts");

const month = { kind: "month", year: 2026, month: 12 };
const all = { kind: "all" };
const scope = { kind: "dated", period: all };
const categories = [
  ["audiovisual", null, "tv"], ["audiovisual", "anime", "tv"],
  ["comic", "manga", null], ["comic", "manhwa", null], ["comic", "manhua", null],
];
const names = ["primera página", "página siguiente", "agregado mensual", "agregado total", "ancla distante"];
const days = Array.from({length: 365}, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));

async function corpus(count) {
  const f = fixture();
  try {
    await ensureLibrarySchema(f.db);
    const sql = f.sqlite;
    const work = sql.prepare(`INSERT INTO saved_titles(id,title,medium,content_family,primary_format,status,tags_json,genres_json,created_at,updated_at)
      VALUES(?,?,?,?,?,?,'[]','[]',1,1)`);
    const completion = sql.prepare("INSERT INTO personal_title_completion VALUES(?,?,1)");
    const unit = sql.prepare("INSERT INTO granular_units VALUES(?,?,NULL,?,NULL,?,0,?,'000000',?)");
    const decision = sql.prepare("INSERT INTO granular_decisions VALUES(?,?,?,?,1,1)");
    const reference = sql.prepare("INSERT INTO granular_unit_references VALUES(?,?,'tmdb','tv',?,'episode',?)");
    sql.exec("BEGIN");
    for (let i = 0; i < 30; i++) {
      work.run(`work-${i}`, `Obra ${i}`, ...categories[i % categories.length], i % 3 ? "watching" : "done");
      if (i % 3 === 0 && i !== 0) completion.run(`work-${i}`, days[364 - i]);
    }
    for (let i = 0; i < count; i++) {
      const owner = i % 2 ? i % 30 : 0; // One long inventory and many smaller works.
      const comic = categories[owner % categories.length][0] === "comic";
      const id = `20000000-0000-0000-0000-${String(i).padStart(12, "0")}`;
      unit.run(id, `work-${owner}`, JSON.stringify(comic ? { mode: "chapter", chapter: String(i + 1) } : { mode: "episode", episode: i + 1 }),
        comic ? 2 : 0, i + 1, Number(i % 31 === 0));
      if (i % 2 === 0) reference.run(`work-${owner}`, id, String(owner + 1), String(i + 1));
      const marked = i % 5 !== 0;
      decision.run(`work-${owner}`, id, Number(marked), marked && i % 7 ? days[i % days.length] : null);
    }
    sql.exec("COMMIT; ANALYZE;");

    let calls = [];
    const service = createConsumptionHistoryService({
      async getAllAsync(query, ...params) {
        const values = await f.db.getAllAsync(query, ...params);
        calls.push({ query, params, returned: values.length });
        return values;
      },
    });
    const first = await service.page({ scope, limit: 30 });
    assert.ok(first.next);
    const operations = [
      () => service.page({ scope, limit: 30 }),
      () => service.page({ scope, limit: 30 }, first.next),
      () => service.stats(month, { source: { provider: "tmdb" }, hideSensitive: true }),
      () => service.stats(all),
      () => service.restorePage({ scope, limit: 30 }, { keys: [], ordinal: count - 26 }),
    ];
    const results = [];
    for (const [index, execute] of operations.entries()) {
      await execute();
      const timings = [];
      let queries = 0;
      let maxRows = 0;
      for (let sample = 0; sample < 30; sample++) {
        calls = [];
        const start = performance.now();
        await execute();
        timings.push(performance.now() - start);
        queries = Math.max(queries, calls.length);
        maxRows = Math.max(maxRows, ...calls.map(call => call.returned));
      }
      assert.ok(queries <= 2 && maxRows <= 31, names[index]);
      timings.sort((a, b) => a - b);
      const plan = calls.flatMap(({query, params}) => sql.prepare("EXPLAIN QUERY PLAN " + query).all(...params).map(row => row.detail));
      results.push({ operation: names[index], p50: +timings[14].toFixed(2), p95: +timings[28].toFixed(2), queries, maxRows, plan });
    }
    return { units: count, results };
  } finally {
    f.close();
  }
}

(async () => {
  const results = [];
  for (const count of [100, 1000, 5000]) results.push(await corpus(count));
  const f = fixture();
  try {
    console.log(JSON.stringify({ node: process.version, sqlite: f.sqlite.prepare("SELECT sqlite_version() AS version").get().version,
      cpu: os.cpus()[0]?.model, results }, null, 2));
  } finally {
    f.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
