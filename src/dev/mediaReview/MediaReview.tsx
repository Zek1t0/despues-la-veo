import { TmdbDetail } from "../../../app/tmdb/[type]/[id]";
import { MangaUpdatesDetail } from "../../../app/mangaupdates/series/[id]";
import { ArtReview } from "./ArtReview";
import { ProgressImportReview, type ProgressReviewReport } from "../../components/progress/ProgressImportReview";
import { exportProgressReport } from "../../components/progress/exportProgressReport";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import LibraryScreen, { type LibraryScreenServices } from "../../../app/(tabs)/biblioteca";
import TitleDetailScreen, { type TitleDetailServices } from "../../../app/title/[id]";
import { TitleGridCard } from "../../components/browsing/TitleGridCard";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { mediaClassificationLabel } from "../../core/presentationLabels";
import { fixtureDetails, fixtureSearch, reviewFixtures, reviewRefreshPairs, type ReviewFixture } from "./fixtures";
import type { ReviewSession } from "./session";
import { ManualEntryForm } from "../../components/ManualEntryForm";
import { SearchScreen } from "../../../app/(tabs)/buscar";
import { SEARCH_CATEGORIES, searchResultDestination } from "../../components/search/searchCategories";
import { createKitsuSearchCapability } from "../../providers/kitsu/product";
import { KitsuAnimeDetail } from "../../providers/kitsu/AnimeDetail";
import { createReviewKitsuClient } from "./kitsuFixture";
import { probeMangaDexAndroid } from "../../providers/mangadex/client";

const tmdbFixture = { data: { id: 42, title: "TEST Película sin arte", genres: [{ id: 1, name: "Drama" }] }, savedId: null };
const mangaFixture = { record: { seriesId: "42", title: "TEST Manga guardado sin arte", type: "Manga" as const,
  year: "2024", description: null, originalImage: null, thumbnailImage: null, genres: ["Fantasía"] }, savedId: "fixture-local" };

function useReviewFocusEffect(effect: () => void | (() => void)) { useEffect(effect, [effect]); }

export function MediaReview({ session, onReset, onOpenS1, onOpenS2, onOpenGranular, onOpenMangaDex }: { session: ReviewSession; onReset(): Promise<void>; onOpenS1?: () => void; onOpenS2?: () => void; onOpenGranular?: (size: number) => void; onOpenMangaDex?:()=>void }) {
  const { theme, setScheme } = useAppTheme();
  const [page, setPage] = useState<"discover" | "remote" | "library" | "local" | "manual" | "anime-search" | "anime-detail" | "art" | "tmdb-detail" | "manga-detail">("discover");
  const [animeId, setAnimeId] = useState("1");
  const [manualDraft, setManualDraft] = useState<{ id?: string; key: number; target: "primary" | "restore" } | null>(null);
  const [manualEligible, setManualEligible] = useState(false);
  const [target, setTarget] = useState<"primary" | "restore">("primary");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<ReviewFixture>(reviewFixtures[0]);
  const [localId, setLocalId] = useState("");
  const [revision, setRevision] = useState(0);
  const [message, setMessage] = useState("Corpus original TEST; no es un proveedor productivo.");
  const [probeReport, setProbeReport] = useState<string | null>(null);
  const probe = useRef<AbortController | null>(null);
  useEffect(() => () => probe.current?.abort(), []);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);
  const [json, setJson] = useState<string | null>(null);
  const [progressReport, setProgressReport] = useState<ProgressReviewReport | null>(null);
  const repository = target === "primary" ? session.source : session.restored;
  const animeClient = useMemo(() => createReviewKitsuClient(offline), [offline]);
  const animeCategory = SEARCH_CATEGORIES.find(category => category.id === "anime")!;
  const animeSearch = useMemo(() => ({ category: animeCategory, capability: createKitsuSearchCapability(animeClient),
    destination: (result: Parameters<typeof searchResultDestination>[1]) => searchResultDestination(animeCategory, result) }), [animeCategory, animeClient]);
  useEffect(() => {
    let active = true; setManualEligible(false);
    if (page === "local" && localId) void repository.eligible(localId).then(value => { if (active) setManualEligible(value); }).catch(() => {});
    return () => { active = false; };
  }, [repository, page, localId, revision]);
  const navigation = useMemo(() => ({
    back: () => setPage("library"),
  }), []);
  const router = useMemo(() => ({
    back: navigation.back,
    push: (route: Parameters<ReturnType<LibraryScreenServices["useRouter"]>["push"]>[0]) => {
      if (typeof route === "string") {
        setMessage(`Destino TEST · ${route}`);
        return;
      }
      if (typeof route !== "object" || !("params" in route) || typeof route.params?.id !== "string") {
        throw new Error("La revisión no navega a rutas productivas.");
      }
      setLocalId(route.params.id); setPage("local");
    },
  }), [navigation]);
  const libraryBindings: LibraryScreenServices = useMemo(() => ({ ...repository,
    useRouter: () => router, useFocusEffect: useReviewFocusEffect,
  }), [repository, router]);
  const detailBindings: TitleDetailServices = useMemo(() => ({ ...repository,
    useRouter: () => router, useFocusEffect: useReviewFocusEffect,
    useParams: () => ({ id: localId, pinContext: "library" }),
  }), [repository, router, localId]);
  const action = async (operation: () => Promise<string | void>) => {
    setBusy(true);
    try { const result = await operation(); if (result) setMessage(result); setRevision(value => value + 1); }
    catch (error) { setMessage(`TEST: ${error instanceof Error ? error.message : String(error)}`); }
    finally { setBusy(false); }
  };
  const button = (label: string, onPress: () => void, disabled = false) => <Pressable
    key={label} accessibilityRole="button" accessibilityLabel={label}
    accessibilityState={{ disabled: disabled || busy }} disabled={disabled || busy}
    onPress={onPress} style={{ minHeight: 44, justifyContent: "center", padding: 10, borderWidth: 1,
      borderColor: theme.global.borderStrong, borderRadius: 10, opacity: disabled || busy ? 0.45 : 1 }}>
    <Text style={{ color: theme.global.textPrimary }}>{label}</Text>
  </Pressable>;
  const details = fixtureDetails(selected);
  const saveSelected = () => void action(async () => {
    const id = await session.save(selected); setLocalId(id); setTarget("primary");
    return `Guardado en biblioteca de prueba: ${id}`;
  });
  const download = async () => {
    const value = await session.exportTest(); setJson(value);
    const name = `TEST-media-review-v7-${session.identity}.json`;
    if (Platform.OS === "web") {
      const url = URL.createObjectURL(new Blob([value], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = name; link.click(); URL.revokeObjectURL(url);
    } else {
      const files = await import("expo-file-system/legacy"), sharing = await import("expo-sharing");
      if (!files.cacheDirectory) throw new Error("No hay directorio temporal para export TEST.");
      const path = files.cacheDirectory + name;
      await files.writeAsStringAsync(path, value);
      if (await sharing.isAvailableAsync()) await sharing.shareAsync(path, { mimeType: "application/json" });
    }
    return `Export TEST v7 listo: ${name}`;
  };
  return <View style={{ flex: 1, backgroundColor: theme.global.background }}>
    <View style={{ padding: 12, gap: 4, borderBottomWidth: 2, borderColor: theme.global.accent }}>
      <Text accessibilityRole="header" style={{ color: theme.global.textPrimary, fontWeight: "900", fontSize: 18 }}>TEST · revisión de medios · DBs aisladas</Text>
      {onOpenS1 && button("Abrir galería S1 TEST", onOpenS1)}
      {onOpenGranular && button("Abrir seguimiento granular TEST", () => onOpenGranular(12))}
      {onOpenMangaDex && button("Abrir descarga MangaDex TEST", onOpenMangaDex)}
      {Platform.OS === "android" && process.env.EXPO_PUBLIC_MANGADEX_ANDROID_PROBE === "1" &&
        button("Comprobar transporte Android · hasta 3 consultas", () => {
          if (probe.current) return;
          const controller = new AbortController();
          probe.current = controller;
          setProbeReport("Consultando MangaDex…");
          void probeMangaDexAndroid(Platform.OS, controller.signal).then(report => {
            if (!controller.signal.aborted) setProbeReport(JSON.stringify(report, null, 2));
          }).catch(error => { if (!controller.signal.aborted) setProbeReport(String(error)); });
        }, probeReport !== null)}
      {probeReport && <Text selectable>{probeReport}</Text>}
      {onOpenGranular && button("Abrir seguimiento granular TEST · 500 unidades", () => onOpenGranular(500))}
      {onOpenGranular && button("Abrir seguimiento granular TEST · 5.000 unidades", () => onOpenGranular(5000))}
      {onOpenS2 && button("Abrir Biblioteca S2 TEST", onOpenS2)}
      {button("Abrir ficha TMDB TEST", () => setPage("tmdb-detail"))}
      {button("Abrir ficha MangaUpdates TEST", () => setPage("manga-detail"))}
      {button("Abrir ficha Kitsu TEST", () => { setAnimeId("1"); setPage("anime-detail"); })}
    </View>
    <ScrollView style={{ height: 240, maxHeight: 240, flexGrow: 0, flexShrink: 0 }} contentContainerStyle={{ padding: 12, gap: 4 }}>
      <Text selectable style={{ color: theme.global.textSecondary }}>Origen: {session.names.primary}</Text>
      <Text selectable style={{ color: theme.global.textSecondary }}>Restore: {session.names.restore}</Text>
      <Text accessibilityLiveRegion="polite" style={{ color: theme.global.textPrimary }}>{message}</Text>
      <Text style={{ color: theme.global.textSecondary }}>Base activa: {target}. Fuente sintética: {offline ? "desconectada" : "disponible"}. La DB personal no participa.</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, padding: 8 }}>
      {button("Fixtures", () => setPage("discover"))}
      {button("Tema claro TEST", () => void setScheme("light"))}
      {button("Tema oscuro TEST", () => void setScheme("dark"))}
      {button("Anime Kitsu TEST · sin red real", () => setPage("anime-search"))}
      {button("Biblioteca de prueba", () => { setTarget("primary"); setPage("library"); })}
      {button("Agregar manual TEST", () => { setManualDraft({ key: Date.now(), target }); setPage("manual"); }, !!manualDraft)}
      {manualDraft && button("Volver al borrador TEST", () => setPage("manual"))}
      {!progressReport && page === "local" && manualEligible && button("Editar manual TEST", () => { setManualDraft({ id: localId, key: Date.now(), target }); setPage("manual"); }, !!manualDraft)}
      {button("Biblioteca restaurada", () => { setTarget("restore"); setPage("library"); })}
      {button("Sembrar / resembrar corpus", () => void action(async () => { await session.seed(); return "20 fixtures guardadas por el pipeline real."; }), offline)}
      {button(offline ? "Reconectar fuente sintética" : "Simular sin red", () => setOffline(value => !value))}
      {button("Exportar TEST v7", () => void action(download))}
      {button("Preparar importación v10 TEST", () => void action(async () => { setProgressReport(await session.prepareProgressReviewTest()); return "TEST: v10 importado; local T3/E07 conservado frente a backup T3/E10."; }))}
      {button("Reexportar progreso v10 TEST", () => void action(async () => { await exportProgressReport(await session.exportProgressTest()); return "TEST: reexportación v10 completa desde segunda base."; }))}
      {button("Restaurar TEST en segunda DB", () => void action(async () => {
        if (!json) throw new Error("Exportá TEST primero.");
        const result = await session.importTest(json); setTarget("restore"); setPage("library");
        return `Restore real: ${result.inserted} insertados, ${result.updated} actualizados; ${result.pins.inserted} pins.`;
      }), !json)}
      {button("Idiomas TEST: inglés primero", () => void action(() => repository.setMediaLanguages(["en","es","ja-Latn"])))}
      {button("Idiomas TEST: español primero", () => void action(() => repository.setMediaLanguages(["es","en","ja-Latn"])))}
      {button("Imágenes y puntuaciones sección 3", () => setPage("art"))}
      {button("Reset SOLO estas DBs de revisión", () => void action(onReset))}
    </View>
    </ScrollView>
    {progressReport && <ScrollView><ProgressImportReview key={progressReport.importedAt} report={progressReport} apply={session.applyProgressTest} exportReport={exportProgressReport} close={() => setProgressReport(null)} /></ScrollView>}
    {!progressReport && page === "art" && <ArtReview />}
    {!progressReport && page === "anime-search" && <SearchScreen categories={[animeCategory]} initialCategory="anime" resolveCategory={() => animeSearch}
      bindings={{ ...repository, openResult: destination => {
        const match = /^\/kitsu\/anime\/([1-9][0-9]*)$/.exec(destination);
        if (!match) throw new Error("Destino TEST inválido.");
        setAnimeId(match[1]); setPage("anime-detail");
      } }} />}
    {!progressReport && page === "tmdb-detail" && <TmdbDetail type="movie" id="42" fixture={tmdbFixture} />}
    {!progressReport && page === "manga-detail" && <MangaUpdatesDetail parameter="42" fixture={mangaFixture} />}
    {!progressReport && page === "anime-detail" && <KitsuAnimeDetail key={`${target}-${animeId}-${offline}`} id={animeId} services={{
      languagePreferences: repository.languagePreferences, available: true, load: (id, signal) => animeClient.getAnime(id, signal), saved: repository.savedProvider, save: repository.saveProvider,
      open: id => { setLocalId(id); setPage("local"); }, source: async () => { setMessage("TEST: no se abre la fuente real Kitsu."); },
    }} />}
    {!progressReport && manualDraft && <View style={{ flex: page === "manual" ? 1 : 0, display: page === "manual" ? "flex" : "none" }}>
      <ManualEntryForm key={manualDraft.key} id={manualDraft.id} services={{ ...(manualDraft.target === "primary" ? session.source : session.restored),
        inspect: id => { setTarget(manualDraft.target); setLocalId(id); setPage("local"); },
        done: id => { setTarget(manualDraft.target); setLocalId(id); setManualDraft(null); setPage("local"); setRevision(v => v + 1); },
        cancel: () => { setManualDraft(null); setPage("library"); } }} />
    </View>}
    {!progressReport && page === "discover" && <ScrollView contentContainerStyle={{ padding: 12, gap: 10 }}>
      <TextInput accessibilityLabel="Buscar fixtures originales" value={query} onChangeText={setQuery} placeholder="Buscar corpus TEST…"
        style={{ color: theme.global.textPrimary, borderColor: theme.global.border, borderWidth: 1, padding: 12 }} />
      {fixtureSearch(query).map(result => {
        const fixture = reviewFixtures.find(value => value.reference.provider === result.reference.provider && value.reference.resourceNamespace === result.reference.resourceNamespace && value.reference.externalId === result.reference.externalId)!;
        return <TitleGridCard key={fixture.key} title={result.displayTitle} kindLabel={mediaClassificationLabel(fixture.snapshot)} posterUrl={result.posterUrl}
          accessibilityLabel={`Abrir fixture ${result.displayTitle}`} onPress={() => {
            if (offline) { setMessage("Fuente sintética desconectada; Biblioteca local sigue usable."); return; }
            setSelected(fixture); setLocalId(""); setPage("remote");
          }} />;
      })}
    </ScrollView>}
    {!progressReport && page === "remote" && <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text accessibilityRole="header" style={{ color: theme.global.textPrimary, fontSize: 22 }}>{details.snapshot.title}</Text>
      <Text style={{ color: theme.global.textSecondary }}>{mediaClassificationLabel(details.snapshot)} · {details.snapshot.year ?? "Sin fecha"}</Text>
      <Text style={{ color: theme.global.textPrimary }}>{details.snapshot.overview ?? "Sin descripción."}</Text>
      <Text selectable style={{ color: theme.global.textSecondary }}>{JSON.stringify(details.reference)}</Text>
      {button("Guardar en biblioteca de prueba", saveSelected, offline)}
      {button("Abrir detalle local guardado", () => { setTarget("primary"); setPage("local"); }, !localId)}
      {button("Guardar con portada rota de prueba", () => void action(async () => {
        const id = await session.save(selected, { posterUrl: "http://127.0.0.1:1/review-missing.png" });
        setLocalId(id); setTarget("primary"); setPage("local"); return "URL de fallo local; sin portada de catálogo.";
      }), offline)}
      <Text style={{ color: theme.global.textPrimary }}>Pares explícitos de refresh (sembrar corpus primero)</Text>
      {reviewRefreshPairs.map(pair => button(`Refresh ${pair.key}`, () => void action(async () => {
        const fixture = reviewFixtures.find(value => value.key === pair.fixture)!;
        let id: string;
        try {
          id = await session.save(fixture, { ...pair.patch, title: `${fixture.snapshot.title} · refresh`, genres: ["Género externo TEST"] } as Parameters<typeof session.save>[1], pair.reference ?? fixture.reference);
        } catch (error) {
          if (!("reject" in pair && pair.reject)) throw error;
          return `Rechazo esperado ${pair.key}: ${String(error)}`;
        }
        if ("reject" in pair && pair.reject) throw new Error("El caso inválido fue aceptado.");
        setLocalId(id); setTarget("primary"); return `Refresh real ${pair.key}: ${id}. Revisar clasificación y datos personales.`;
      }), offline))}
    </ScrollView>}
    {!progressReport && page === "library" && <LibraryScreen key={`${target}-${revision}`} bindings={libraryBindings} />}
    {!progressReport && page === "local" && <TitleDetailScreen key={`${target}-${localId}-${revision}`} bindings={detailBindings} />}
  </View>;
}
