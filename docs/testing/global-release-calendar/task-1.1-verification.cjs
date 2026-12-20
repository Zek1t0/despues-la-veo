const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");

process.env.TZ = "America/New_York";
require.extensions[".ts"] = (module, filename) => {
  module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
  }).outputText, filename);
};
const calendar = require("../../../src/core/releaseCalendar.ts");
const { GUIDE_VALIDITY_MS } = require("../../../src/core/granularCoverage.ts");
const {
  civilReleaseDate, instantReleaseDate, releaseCalendarInterval, releaseEventKey,
  releaseEventMatches, DEFAULT_RELEASE_CALENDAR_FILTERS, guideReleaseValidity, compareReleaseEvents
} = calendar;

assert.equal(civilReleaseDate("2024-02-29").localDay, "2024-02-29");
for (const invalid of [null, 2024, "2024", "2023-02-29", "2024-04-31", "0000-01-01", "2024-1-01"]) {
  assert.equal(civilReleaseDate(invalid), null);
}
for (const invalid of ["2024-03-10", "2024-03-10T12:00:00", "2024-02-30T12:00:00Z",
  "2024-03-10T24:00:00Z", "2024-03-10T12:00:00+99:00", NaN, null]) {
  assert.equal(instantReleaseDate(invalid), null);
}
assert.equal(instantReleaseDate("2024-03-10T04:59:59Z").localDay, "2024-03-09");
assert.equal(instantReleaseDate("2024-03-10T05:00:00Z").localDay, "2024-03-10");
assert.equal(instantReleaseDate("2024-03-10T00:30:00+02:00").localDay, "2024-03-09");
const spring = releaseCalendarInterval("2024-03-10", "2024-03-11");
assert.equal(spring.untilInstant - spring.fromInstant, 23 * 3600000);
const fall = releaseCalendarInterval("2024-11-03", "2024-11-04");
assert.equal(fall.untilInstant - fall.fromInstant, 25 * 3600000);
assert.equal(releaseCalendarInterval("0099-01-01", "0099-01-02").fromInstant, new Date("0099-01-01T00:00:00").valueOf());
for (const range of [["2024-03-10", "2024-03-10"], ["2024-03-11", "2024-03-10"], ["2024", "2025-01-01"]]) {
  assert.throws(() => releaseCalendarInterval(...range));
}
const work = { savedTitleId: "local", workReference: { provider: "tmdb", resourceNamespace: "tv", externalId: "1" },
  kind: "work-release", status: "planned", label: "Obra", evidence: { source: "metadata", validity: "indeterminate", checkedAt: null },
  ...civilReleaseDate("2024-03-10") };
const query = { interval: spring, filters: DEFAULT_RELEASE_CALENDAR_FILTERS, now: spring.fromInstant };
assert.equal(releaseEventMatches(work, query), true);
assert.equal(releaseEventMatches({ ...work, status: "done" }, query), false);
assert.equal(releaseEventMatches({ ...work, status: "watching" }, query), true);
assert.equal(releaseEventMatches({ ...work, status: "dropped" }, query), false);
for (const [date, included] of [["2024-03-10T04:59:59.999Z", false], ["2024-03-10T05:00:00Z", true],
  ["2024-03-11T03:59:59.999Z", true], ["2024-03-11T04:00:00Z", false]]) {
  assert.equal(releaseEventMatches({ ...work, ...instantReleaseDate(date) }, query), included);
}
assert.equal(releaseEventMatches({ ...work, ...civilReleaseDate("2024-03-11") }, query), false);
const episode = { ...work, kind: "episode-air", unitReference: { provider: "tmdb", parentNamespace: "tv", parentId: "1", namespace: "episode", externalId: "2" }};
assert.equal(releaseEventKey(episode), releaseEventKey({ ...episode, ...civilReleaseDate("2024-03-11"), language: "es", label: "Otro" }));
assert.notEqual(releaseEventKey(episode), releaseEventKey({ ...episode, unitReference: { ...episode.unitReference, externalId: "3" } }));
assert.notEqual(releaseEventKey(episode), releaseEventKey({ ...episode, savedTitleId: "other" }));
assert.notEqual(releaseEventKey(episode), releaseEventKey({ ...episode, workReference: { ...work.workReference, provider: "kitsu" } }));
const translation = { ...episode, kind: "translation-publication", language: "es", ...instantReleaseDate("2024-03-10T12:00:00Z") };
const filtered = { ...query, filters: { statuses: ["planned"], sources: ["tmdb"], kinds: ["episode-air", "translation-publication"], languages: ["en"] } };
assert.equal(releaseEventMatches(episode, filtered), true);
assert.equal(releaseEventMatches(translation, filtered), false);
assert.equal(releaseEventMatches({ ...translation, language: null }, { ...filtered, filters: { ...filtered.filters, languages: [null] } }), true);
assert.equal(releaseEventMatches(episode, { ...query, filters: { ...query.filters, sources: [] } }), false);
assert.equal(guideReleaseValidity(null, 1), "indeterminate");
assert.equal(guideReleaseValidity(2, 1), "indeterminate");
assert.equal(guideReleaseValidity(1, 1 + GUIDE_VALIDITY_MS - 1), "current");
assert.equal(guideReleaseValidity(1, 1 + GUIDE_VALIDITY_MS), "expired");
const later = { ...translation, ...instantReleaseDate("2024-03-10T20:00:00Z") };
const ordered = [episode, work, translation, later];
assert.deepEqual([later, work, translation, episode].sort(compareReleaseEvents), ordered);
assert.equal(compareReleaseEvents(work, work), 0);
process.env.TZ = "Asia/Tokyo";
assert.equal(civilReleaseDate("2024-03-10").localDay, "2024-03-10");
assert.equal(instantReleaseDate("2024-03-10T20:00:00Z").localDay, "2024-03-11");
console.log("PASS release calendar: dates, DST, intervals, identity, filters, validity and order.");
