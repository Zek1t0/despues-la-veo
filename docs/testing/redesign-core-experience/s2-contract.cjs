const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const { randomUUID } = require("node:crypto");
const { fixture, createV6 } = require("../enriched-media-metadata/sqlite-fixtures.cjs");
const { evolveDatabaseSchema } = require("../../../src/storage/databaseSchema.ts");
const { getLibraryScreenSnapshot } = require("../../../src/storage/libraryScreenSnapshot.ts");
const { saveGranularUnit, listGranularUnits, setGranularDecisions } = require("../../../src/storage/granularRepo.ts");
const { listGranularLibraryProgressWithDb } = require("../../../src/storage/granularPresentationRepo.ts");
const { setPersonalProgress } = require("../../../src/storage/personalProgressRepo.ts");
const { patchMediaMetadataWithDb } = require("../../../src/storage/mediaMetadataRepo.ts");
const { selectResumeTitles } = require("../../../src/core/resumeLibrary.ts");
const { savedContentVisible } = require("../../../src/core/sensitiveContent.ts");
const { subscribeLibraryInvalidation, observeLibraryProjection, publishLibraryInvalidation } = require("../../../src/storage/libraryInvalidation.ts");

require("../../../src/storage/db.ts").initDb = async () => { throw Error("Solo bases TEST"); };
global.fetch = () => { throw Error("TEST sin red"); };

async function resumeContract() {
  const batches = [];
  await listGranularLibraryProgressWithDb({ async getAllAsync(sql, ...ids) {
    assert.match(sql, /SUM\(marked\)[\s\S]*MAX\(updated_at\)/);
    batches.push(ids.length);
    return [];
  } }, Array.from({ length: 801 }, (_, i) => String(i)));
  assert.deepEqual(batches, [400, 400, 1]);
  const f = fixture();
  try {
    createV6(f);
    await evolveDatabaseSchema(f.db, 6);
    const reads = [];
    const originalRead = f.db.getAllAsync;
    f.db.getAllAsync = async (sql, ...parameters) => {
      if (/MAX\(updated_at\)/.test(sql)) reads.push(parameters.length);
      return originalRead(sql, ...parameters);
    };
    const getSnapshot = () => getLibraryScreenSnapshot(f.db);
    const order = snapshot => selectResumeTitles(snapshot.items.filter(row => savedContentVisible(row, true)),
      snapshot.progressById ?? {}, snapshot.granularUpdatedAt ?? {}).map(item => item.id);
    const first = await getSnapshot();
    assert.deepEqual(order(first), ["kitsu", "manual", "multi", "tmdb"]);
    assert.deepEqual(reads, [5]);
    assert.equal(first.pins[0].savedTitleId, "tmdb");
    assert.equal(selectResumeTitles(first.items, {}, { kitsu: 0 }).at(-1).id, "kitsu");

    const unitId = randomUUID();
    const coordinate = { mode: "episode", episode: 2 };
    const season = { ...coordinate, episode: 3 };
    await saveGranularUnit({ id: unitId, ownerId: "tmdb", coordinate, groupId: null, label: null }, 0, f.db);
    const decide = async (marked, expectedRevision, now) => {
      const page = await listGranularUnits("tmdb", 20, null, f.db);
      return setGranularDecisions("tmdb", page.revision, [{ unitId, marked, expectedRevision, consumedOn: null }], f.db, now);
    };
    const invalidations = [];
    const unsubscribe = subscribeLibraryInvalidation(event => invalidations.push(event.ids));
    try {
      const outcome = await decide(true, null, 1000);
      const marked = await getSnapshot();
      assert.equal(order(marked)[0], "tmdb");
      assert.equal(marked.granularCounts.tmdb, 1);
      assert.equal(marked.granularUpdatedAt.tmdb, 1000);
      assert.deepEqual(invalidations.at(-1), ["tmdb"]);

      const title = marked.items.find(item => item.id === "kitsu");
      const saveCursor = (position, expected, now) => setPersonalProgress({
        itemId: title.id, position, expected, expectedClassification: title,
      }, f.db, now);
      await saveCursor(coordinate, null, 2000);
      assert.equal(order(await getSnapshot())[0], "kitsu");

      const revision = f.sqlite.prepare("SELECT revision FROM granular_decisions WHERE unit_id=?").get(unitId).revision;
      assert.ok(outcome);
      await decide(false, revision, 3000);
      const unmarked = await getSnapshot();
      assert.equal(order(unmarked)[0], "tmdb");
      assert.equal(unmarked.granularUpdatedAt.tmdb, 3000);
      assert.equal(unmarked.granularCounts.tmdb, undefined);
      assert.equal(unmarked.items.find(item => item.id === "tmdb").updatedAt, 20);
      await assert.rejects(decide(true, revision, 9000));
      assert.equal((await getSnapshot()).granularUpdatedAt.tmdb, 3000);

      await saveCursor(season, unmarked.progressById.kitsu, 4000);
      const corrected = await getSnapshot();
      assert.equal(order(corrected)[0], "kitsu");
      for (const [cursorFails, granularFails] of [[true, false], [false, true], [true, true]]) {
        const read = f.db.getAllAsync;
        f.db.getAllAsync = async (sql, ...params) => {
          if (cursorFails && sql.includes("FROM personal_title_progress")) throw Error("Cursor TEST");
          if (granularFails && sql.includes("MAX(updated_at)")) throw Error("Granular TEST");
          return read(sql, ...params);
        };
        try {
          const partial = await getSnapshot();
          assert.ok(partial.progressReadError);
          assert.equal(partial.progressById?.kitsu?.updatedAt, cursorFails ? undefined : 4000);
          assert.equal(partial.granularUpdatedAt?.tmdb, granularFails ? undefined : 3000);
        } finally { f.db.getAllAsync = read; }
      }
      const recovered = await getSnapshot();
      assert.equal(recovered.progressReadError, null);
      assert.equal(recovered.granularCounts.tmdb, undefined);
      assert.equal(recovered.granularUpdatedAt.tmdb, 3000);
      await saveCursor(null, corrected.progressById.kitsu, 5000);
      const reset = await getSnapshot();
      assert.equal(reset.progressById.kitsu.position, null);
      assert.equal(order(reset)[0], "kitsu");
      await patchMediaMetadataWithDb(f.db, "tmdb", { provider: "tmdb", resourceNamespace: "tv", externalId: "1" },
        { synopsis: { kind: "known", value: { text: "Sinopsis editorial TEST", language: "es" } } }, 6000);
      assert.deepEqual(order(await getSnapshot()), order(reset));
      await patchMediaMetadataWithDb(f.db, "kitsu", { provider: "kitsu", resourceNamespace: "anime", externalId: "1" },
        { sensitive: { kind: "known", value: true } }, 7000);
      assert.ok(!order(await getSnapshot()).includes("kitsu"));
      f.sqlite.exec("CREATE TEMP TABLE saved_test_copy AS SELECT * FROM saved_titles WHERE id='tmdb'; DELETE FROM saved_titles WHERE id='tmdb';");
      const deleted = await getSnapshot();
      assert.ok(!deleted.items.some(item => item.id === "tmdb"));
      assert.equal(deleted.granularUpdatedAt.tmdb, undefined);
      f.sqlite.exec("INSERT INTO saved_titles SELECT * FROM saved_test_copy");
      const restored = await getSnapshot();
      assert.ok(restored.items.some(item => item.id === "tmdb"));
      assert.equal(restored.granularUpdatedAt.tmdb, undefined);
    } finally {
      unsubscribe();
    }
  } finally {
    f.close();
  }
}

async function observerContract() {
  const applied = [];
  const errors = [];
  let release;
  let fail;
  let next = 0;
  const observer = observeLibraryProjection(async () => {
    next++;
    if (next === 1 || next === 4) return new Promise((resolve, reject) => { release = resolve; fail = reject; });
    if (next === 6) throw Error("Snapshot completo TEST");
    return next;
  }, value => applied.push(value), undefined, error => errors.push(error));
  try {
    const first = observer.refresh();
    await Promise.resolve();
    assert.equal(typeof release, "function");
    publishLibraryInvalidation(["TEST"]);
    fail(new Error("lectura anterior obsoleta"));
    await first;
    assert.deepEqual(applied, [2]);
    assert.deepEqual(errors, []);
    await observer.refresh();
    assert.deepEqual(applied, [2, 3]);
    const outdated = observer.refresh();
    await Promise.resolve();
    publishLibraryInvalidation(["TEST"]);
    release(4);
    await outdated;
    assert.deepEqual(applied, [2, 3, 5]);
    await observer.refresh();
    assert.equal(errors[0]?.message, "Snapshot completo TEST");
    assert.deepEqual(applied, [2, 3, 5]);
    await observer.refresh();
    assert.deepEqual(applied, [2, 3, 5, 7]);
  } finally { observer(); }
}

function navigationContract() {
  let canGoBack = true;
  const destinations = [];
  const router = {
    canGoBack: () => canGoBack,
    back: () => destinations.push("back"),
    replace: route => destinations.push(route),
  };
  const load = Module._load;
  const jsx = (type, props) => ({ type, props });
  const theme = require("../../../src/theme/resolver.ts").resolveTheme("dark", "original");
  require.extensions[".tsx"] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText, filename);
  Module._load = function (name, ...args) {
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (name === "react") return { useState: value => [value, () => {}] };
    if (name === "expo-router") return { Tabs: { Screen: "Tab" }, Redirect: "Redirect", useRouter: () => router };
    if (name === "react-native") return { Text: "Text", View: "View", Pressable: "Pressable", useWindowDimensions: () => ({ width: 320, fontScale: 2 }) };
    if (name === "@expo/vector-icons") return { Ionicons: "Icon" };
    if (name === "react-native-safe-area-context") return { useSafeAreaInsets: () => ({ bottom: 24 }) };
    if (name.endsWith("AppThemeProvider")) return { useAppTheme: () => ({ theme }) };
    if (name.endsWith("OrganizationUI")) return { OrganizationButton: "Button" };
    if (name.endsWith("MediaPoster")) return { MediaPoster: "Poster" };
    if (name.endsWith("PersonalProgressSummary")) return { PersonalProgressSummary: "Progress" };
    return load.call(this, name, ...args);
  };
  try {
    const layout = require("../../../app/(tabs)/_layout.tsx").default();
    assert.equal(layout.props.initialRouteName, "biblioteca");
    assert.equal(layout.props.backBehavior, "history");
    assert.deepEqual(layout.props.children.filter(tab => tab.props.options.href !== null)
      .map(tab => tab.props.options.title), ["Biblioteca", "Buscar", "Actividad"]);
    const entry = require("../../../app/index.tsx").default();
    assert.equal(entry.props.href, "/(tabs)/biblioteca");
    const hidden = layout.props.children.filter(tab => tab.props.options.href === null);
    assert.deepEqual(hidden.map(tab => tab.props.name), ["retomar", "etiquetas", "ajustes"]);
    hidden[1].props.options.headerLeft().props.onPress();
    canGoBack = false;
    hidden[2].props.options.headerLeft().props.onPress();
    assert.deepEqual(destinations, ["back", "/(tabs)/biblioteca"]);
    for (const route of ["library-picker.tsx", "manual-entry.tsx", "organize/index.tsx",
      "organize/recommendations/catalog.tsx", "title/[id].tsx"]) {
      assert.ok(fs.existsSync(path.resolve(__dirname, "../../../app", route)));
    }
    const { ResumeTitleCard } = require("../../../src/components/browsing/ResumeTitleCard.tsx");
    const item = { id: "demo", title: "TEST", status: "watching", medium: "audiovisual",
      primaryFormat: "tv", contentFamily: null, providerReferences: [] };
    for (const progress of [undefined, { position: null }, { position: { mode: "chapter", chapter: "2.5" } }]) {
      const card = ResumeTitleCard({ item, progress, marked: 2, width: 220, onPress() {} });
      const [poster, details] = card.props.children;
      assert.equal(poster.props.cacheOnly, true);
      const [, , cursor, marks] = details.props.children;
      assert.equal(marks.props.marked, 2);
      assert.equal(cursor.props.incompatible, !!progress?.position);
    }
  } finally {
    Module._load = load;
  }
}

async function artworkContract() {
  const load = Module._load;
  const jsx = (type, props) => ({ type, props });
  const requested = [];
  const url = "https://image.tmdb.org/t/p/w185/test.jpg";
  let platform = "android";
  let cacheHit = true;
  let failed = false;
  let hook = 0;
  const state = [];
  const Image = Object.assign(() => {}, {
    async queryCache(urls) {
      requested.push(...urls);
      return cacheHit ? { [url]: "disk" } : {};
    },
  });
  Module._load = function (name, ...args) {
    if (name === "react/jsx-runtime") return { jsx, jsxs: jsx };
    if (name === "react") return {
      useState(initial) {
        const index = hook++;
        if (!(index in state)) state[index] = initial;
        return [state[index], value => { state[index] = value; }];
      },
      useEffect: callback => callback(),
    };
    if (name === "react-native") return { Image, Platform: { get OS() { return platform; } },
      PixelRatio: { get: () => 1 }, View: "View", StyleSheet: { absoluteFillObject: {}, create: value => value } };
    if (name.endsWith("PosterPlaceholder")) return { PosterPlaceholder: "Placeholder" };
    if (name.endsWith("usePosterImageError")) return {
      usePosterImageError: () => ({ imageFailed: failed, onImageError: () => { failed = true; } }),
    };
    return load.call(this, name, ...args);
  };
  try {
    const { MediaPoster } = require("../../../src/components/browsing/MediaPoster.tsx");
    const { DetailPoster } = require("../../../src/components/browsing/DetailPoster.tsx");
    const input = { identity: "art-test", imageProvider: "tmdb", posterUrl: url, cacheOnly: true, context: "list" };
    const render = (override = {}) => { hook = 0; return MediaPoster({ ...input, ...override }); };
    render().props.onLayout({ nativeEvent: { layout: { width: 60 } } });
    assert.equal(render().props.children.props.posterUrl, null);
    await Promise.resolve();
    const cached = render().props.children.props;
    assert.equal(cached.posterUrl, url);
    assert.ok(requested.every(request => request === url));
    const hit = DetailPoster(cached);
    assert.deepEqual(hit.props.source, { uri: url, cache: "only-if-cached" });
    hit.props.onError();
    assert.equal(DetailPoster(cached).type, "Placeholder");
    failed = false;
    cacheHit = false;
    const missed = render({ identity: "cache-miss" }).props.children.props;
    assert.equal(missed.posterUrl, null);
    await Promise.resolve();
    assert.equal(DetailPoster(render({ identity: "cache-miss" }).props.children.props).type, "Placeholder");
    assert.equal(DetailPoster(render({ posterUrl: null }).props.children.props).type, "Placeholder");
    platform = "web";
    assert.equal(DetailPoster({ ...cached, posterUrl: url }).type, "Placeholder");
    global.__DEV__ = false;
    assert.equal(DetailPoster({ ...cached, reviewArtwork: 17 }).type, "Placeholder");
    global.__DEV__ = true;
    assert.equal(DetailPoster({ ...cached, reviewArtwork: 17 }).props.source, 17);
  } finally { delete global.__DEV__; Module._load = load; }
}

resumeContract().then(observerContract).then(async () => {
  navigationContract();
  await artworkContract();
  console.log("PASS S2: rutas, SQLite, lecturas parciales, invalidación, sensibilidad, recencia y portadas sin red.");
}).catch(error => { console.error(error); process.exitCode = 1; });
