const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");

const root = path.resolve(__dirname, "../../..");
const source = file => path.join(root, file);
const load = Module._load;
Module._load = function (name, parent, main) {
  return name === "react-native" ? { Platform: { OS: "android" } } : load.call(this, name, parent, main);
};
require.extensions[".ts"] = (module, filename) => {
  const { outputText } = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  });
  module._compile(outputText, filename);
};

const marker = require(source("src/core/androidPublicRelease.ts"));
const availability = require(source("src/providers/mangaupdates/availability.ts"));
const { tmdbRequestWithToken } = require(source("src/providers/tmdb/tmdbTransport.ts"));
const { productionSearchCategories } = require(source("src/components/search/searchCategories.ts"));
const { admittedImageUrl, TMDB_IMAGE_HOSTS } = require(source("src/core/mediaImagePresentation.ts"));
const { withoutProviderArtwork } = require(source("src/core/withoutProviderArtwork.ts"));
const { initialMetadataState, projectMediaMetadata } = require(source("src/core/mediaMetadataState.ts"));
const { loadMangaUpdatesProductDetail } = require(source("src/providers/mangaupdates/product.ts"));
const { createTmdbRefreshCapability } = require(source("src/providers/tmdb/metadataRefresh.ts"));
const { kitsuAvailability } = require(source("src/providers/kitsu/availability.ts"));
const { mangaDexAvailability } = require(source("src/providers/mangadex/availability.ts"));
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require(source("src/storage/databaseSchema.ts"));
const { getLibraryBackupExportData } = require(source("src/storage/libraryBackupExport.ts"));
const { createLibraryBackupV14 } = require(source("src/core/libraryBackupV14.ts"));
const { parseLibraryBackup } = require(source("src/core/libraryBackup.ts"));

async function main() {
  const { expo } = require(source("app.json"));
  assert.equal(expo.version, "1.0.0");
  assert.equal(expo.android.versionCode, 1);
  assert.equal(expo.android.package, "com.zekito.despueslaveo");
  assert.equal(availability.mangaUpdatesAvailability("android").productionEnabled, true);

  process.env.DLV_ANDROID_PUBLIC_RELEASE = "1";
  const { resolver } = require(source("metro.config.js"));
  const context = { originModulePath: source("app/_layout.tsx"), resolveRequest: () => ({ type: "fallback" }) };
  assert.equal(resolver.resolveRequest(context, "../src/dev/mediaReview/ReviewRoot", "android").type, "empty");
  assert.equal(resolver.resolveRequest(context, "../src/dev/mediaReview/mode", "android").type, "empty");
  assert.equal(resolver.resolveRequest(context, "../src/dev/mediaReview/ReviewRoot", "web").type, "fallback");
  for (const file of fs.readdirSync(source("app/dev"))) {
    assert.ok(resolver.blockList.some(pattern => pattern.test(source("app/dev/" + file))));
  }
  const selection = resolver.resolveRequest(context, "../src/core/androidPublicRelease", "android");
  assert.equal(selection.filePath, source("src/core/androidPublicRelease.enabled.ts"));
  marker.androidPublicRelease = require(selection.filePath).androidPublicRelease;

  const unexpected = () => assert.fail("Transporte remoto invocado");
  await assert.rejects(tmdbRequestWithToken("canario-sintetico", "/authentication", {
    fetchImplementation: unexpected,
  }), { kind: "public-use-pending" });
  await assert.rejects(loadMangaUpdatesProductDetail("123", "android", undefined, undefined, { getSeries: unexpected }),
    { code: "platform-unavailable" });
  assert.deepEqual(productionSearchCategories("android"), []);
  const refresh = createTmdbRefreshCapability({ available: () => true, generation: () => 1, load: unexpected });
  assert.equal(refresh.eligibility({}).enabled, false);
  await assert.rejects(refresh.load({}, undefined), { code: "unavailable" });
  assert.equal(kitsuAvailability("android").productionEnabled, false);
  assert.equal(mangaDexAvailability("android").productionEnabled, false);

  const posterUrl = "https://image.tmdb.org/t/p/w342/restricted.jpg";
  assert.equal(admittedImageUrl(posterUrl, TMDB_IMAGE_HOSTS), null);
  const reference = { provider: "tmdb", resourceNamespace: "tv", externalId: "123" };
  const item = { id: "local", providerReferences: [reference], title: "Obra sintética",
    medium: "audiovisual", contentFamily: null, primaryFormat: "tv", posterUrl, overview: "Resumen",
    status: "done", personalRating: 8, tags: ["personal"], notes: "Nota", createdAt: 1, updatedAt: 2 };
  const baseline = initialMetadataState(item, [reference]);
  item.metadataState = { ...baseline, selection: { reference, updatedAt: 2 }, documents: [{
    snapshot: baseline.baseline.snapshot, changedAt: 2,
    metadata: { version: 1, provenance: { reference, normalizerVersion: 1, fetchedAt: null,
      checkedAt: null, sourceUpdatedAt: null },
    fields: { posterImages: [{ url: posterUrl, variant: "w342" }],
      bannerImages: [{ url: posterUrl, variant: "w342" }] } },
  }] };
  const portable = withoutProviderArtwork(item);
  assert.equal(JSON.stringify(portable).includes(posterUrl), false);
  assert.equal(item.metadataState.documents[0].metadata.fields.posterImages[0].url, posterUrl);
  assert.deepEqual(portable.providerReferences, [reference]);
  assert.equal(portable.notes, "Nota");
  assert.deepEqual(projectMediaMetadata(portable.metadataState), { ...projectMediaMetadata(item.metadataState), posterUrl: null });
  const database = fixture(":memory:");
  try {
    createV6(database);
    database.sqlite.prepare("UPDATE saved_titles SET poster_url = ? WHERE id = 'tmdb'").run(posterUrl);
    await evolveDatabaseSchema(database.db, 6);
    const { items, pins, appearanceAvailability, ...extras } = await getLibraryBackupExportData(
      { status: "unavailable", reason: "pending" }, database.db
    );
    const json = JSON.stringify(createLibraryBackupV14(items, pins, appearanceAvailability, undefined, extras));
    assert.equal(json.includes(posterUrl), false);
    const result = parseLibraryBackup(json);
    assert.equal(result.ok, true, result.error?.message);
    assert.equal(result.payload.version, 14);
    const restored = result.payload.items.find(value => value.id.value === "tmdb");
    assert.deepEqual(restored.providerReferences, [{ ...reference, externalId: "1" }]);
    assert.deepEqual(restored.notes, { present: true, value: "TEST note" });
    assert.equal(database.sqlite.prepare("SELECT poster_url FROM saved_titles WHERE id = 'tmdb'").get().poster_url, posterUrl);
  } finally {
    database.close();
  }
  console.log("R1: configuración, exclusión de desarrollo, gates y copia sin arte verificados.");
}

main().catch(error => { console.error(error); process.exitCode = 1; });
