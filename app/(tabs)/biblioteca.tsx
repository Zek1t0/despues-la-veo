import { ActionPanel } from "../../src/components/ActionPanel";
import { OrganizationButton, OrganizationInput, OrganizationOption, OrganizationText } from "../../src/components/organization/OrganizationUI";
import { ResumeTitleCard } from "../../src/components/browsing/ResumeTitleCard";
import type { ReviewArtwork } from "../../src/components/browsing/DetailPoster";
import { selectResumeTitles } from "../../src/core/resumeLibrary";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { controlTarget, gridItemKey, metadataPill, pressedFeedback, radius, space, titleGridColumns, type } from "../../src/theme/presentation";

import { progressPositionCompatible } from "../../src/core/personalProgress";
import { progressPositionLabel } from "../../src/core/personalProgressPresentation";
import { PersonalProgressSummary } from "../../src/components/progress/PersonalProgressSummary";
import { savedContentVisible } from "../../src/core/sensitiveContent";
import { SensitiveFilterStatus } from "../../src/components/browsing/SensitiveContentNotice";
import { useMediaLanguages, type MediaLanguageServices } from "../../src/components/browsing/useMediaLanguages";
import { presentSavedTitle } from "../../src/core/mediaViewProjection";
import { PublicRating } from "../../src/components/browsing/PublicRating";
import { savedMediaPresentation } from "../../src/core/mediaPresentation";
import { MediaPoster } from "../../src/components/browsing/MediaPoster";
import { observeLibraryProjection } from "../../src/storage/libraryInvalidation";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, FlatList, Platform, Pressable, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Tabs, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { deleteSavedTitle, editSavedTitleCompletion, getSavedTitleCompletion } from "../../src/storage/savedTitlesRepo";
import type { CompletionSnapshot } from "../../src/core/completionDate";
import { CompletionDatePanel } from "../../src/components/progress/CompletionDatePanel";
import type { SavedTitleWithProviderReferences, TitleStatus } from "../../src/core/savedTitle";
import { LIBRARY_PIN_CONTEXT } from "../../src/core/contextualPin";
import {
  selectVisibleLibraryTitles,
  type LibraryStatusFilter,
  LIBRARY_CLASSIFICATION_FILTERS,
  type LibraryClassificationFilter,
} from "../../src/core/libraryView";
import { ContextualPinIntentQueue } from "../../src/core/contextualPinIntent";
import { setTitlePinState } from "../../src/storage/titlePinsRepo";
import { getLibraryScreenSnapshot, type LibraryScreenSnapshot } from "../../src/storage/libraryScreenSnapshot";
import { titleStatusLabel, mediaClassificationLabel } from "../../src/core/presentationLabels";
import {
  VIEW_PREFERENCE_DEFAULTS,
  isLibrarySort,
  type LibrarySort,
  type LibraryViewMode,
} from "../../src/core/viewPreferences";
import {
  getViewPreference,
  setViewPreference,
} from "../../src/storage/viewPreferencesRepo";
import { useAppTheme } from "../../src/theme/AppThemeProvider";
import {
  savedTitleOpenAccessibilityLabel,
  PersonalRatingBadge,
  TitleGridCard,

  type ViewOptionsSection,
} from "../../src/components/browsing";

type StatusFilter = LibraryStatusFilter;
type ClassificationFilter = LibraryClassificationFilter;
const emptyProgress: Readonly<Record<string, never>> = Object.freeze(Object.create(null));

function LibraryDestination({ label, icon, onPress }: {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>["name"];
  onPress: () => void;
}) {
  const { theme } = useAppTheme();
  const [focused, setFocused] = useState(false);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} focusable onPress={onPress}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
    style={({ pressed }) => ({
      flexGrow: 1, flexBasis: "auto", minWidth: 112, maxWidth: "100%", minHeight: 48, padding: space.sm, gap: space.sm,
      flexDirection: "row", alignItems: "center", borderRadius: radius.card, borderWidth: 2,
      backgroundColor: theme.global.surface, borderColor: focused || pressed ? theme.global.accent : "transparent",
    })}>
    <Ionicons name={icon} size={22} color={theme.global.accent} accessible={false} />
    <Text style={[type.control, { flexShrink: 1, minWidth: 0, color: theme.global.textPrimary }]}>{label}</Text>
  </Pressable>;
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { theme } = useAppTheme();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      focusable
      onPress={onPress}
      style={{
        alignItems: "center",
        justifyContent: "center",
        minHeight: 44,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: active
          ? theme.global.selectedSurface
          : theme.global.surfaceSecondary,
        borderWidth: 1,
        borderColor: active
          ? theme.global.selectedBorder
          : theme.global.borderStrong,
      }}
    >
      <Text
        style={{
          color: active
            ? theme.global.selectedForeground
            : theme.global.textPrimary,
          fontWeight: active ? "900" : "700",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function Pill({
  accessibilityLabel,
  text,
}: {
  accessibilityLabel?: string;
  text: string;
}) {
  const { theme } = useAppTheme();

  return (
    <View
      style={{
        ...metadataPill.container,
        backgroundColor: theme.global.surfaceSecondary,
        borderColor: theme.global.borderStrong,
      }}
    >
      <Text
        accessibilityLabel={accessibilityLabel}
        style={[metadataPill.text, { color: theme.global.textPrimary }]}
      >
        {text}
      </Text>
    </View>
  );
}

export type LibraryScreenServices = Readonly<{
  languagePreferences?: MediaLanguageServices;
  reviewArtwork?: Readonly<Record<string, ReviewArtwork>>;
  getLibraryScreenSnapshot: typeof getLibraryScreenSnapshot;
  deleteSavedTitle: typeof deleteSavedTitle;
  getSavedTitleCompletion: typeof getSavedTitleCompletion;
  editSavedTitleCompletion: typeof editSavedTitleCompletion;
  setTitlePinState: typeof setTitlePinState;
  getViewPreference: typeof getViewPreference;
  setViewPreference: typeof setViewPreference;
  useFocusEffect: typeof useFocusEffect;
  useRouter: () => Pick<ReturnType<typeof useRouter>, "push">;
}>;
const personalLibraryServices: LibraryScreenServices = {
  getLibraryScreenSnapshot, deleteSavedTitle, getSavedTitleCompletion, editSavedTitleCompletion, setTitlePinState,
  getViewPreference, setViewPreference, useFocusEffect, useRouter,
};

/** Bindings are fixed for this mounted screen; default remains the personal repository. */
export default function LibraryScreen({ bindings, resumeOnly = false, onReturn }: { bindings?: LibraryScreenServices; resumeOnly?: boolean; onReturn?: () => void } = {}) {
  const {
    getLibraryScreenSnapshot, deleteSavedTitle, getSavedTitleCompletion, editSavedTitleCompletion, setTitlePinState,
    getViewPreference, setViewPreference, useFocusEffect, useRouter,
  } = bindings ?? personalLibraryServices;
  const router = useRouter();
  const { theme } = useAppTheme();
  const { languages,preference,ready:mediaReady,error:mediaError,retry:retryMedia } = useMediaLanguages(!bindings || !!bindings.languagePreferences, bindings?.languagePreferences);
  const { width: windowWidth, fontScale } = useWindowDimensions();

  const [items, setItems] = useState<SavedTitleWithProviderReferences[]>([]);
  const [pinnedAtById, setPinnedAtById] = useState<Map<string, number>>(new Map());
  const [loading, setLoading] = useState(true);
  const [completionDraft, setCompletionDraft] = useState<{ id: string; status: TitleStatus; expected: CompletionSnapshot } | null>(null);
  const completionLock = useRef(false);
  const completionAnchor = useRef<View>(null);
  const quickButtons = useRef(new Map<string, View>());
  const [snapshotReady, setSnapshotReady] = useState(false);
  const [progressSnapshot, setProgressSnapshot] = useState<Pick<LibraryScreenSnapshot,
    "progressById" | "granularCounts" | "granularUpdatedAt" | "progressReadError">>();
  const { progressById: cursorById, granularCounts = emptyProgress, granularUpdatedAt = emptyProgress, progressReadError } = progressSnapshot ?? {};
  const progressById: NonNullable<LibraryScreenSnapshot["progressById"]> = cursorById ?? emptyProgress;
  const [snapshotError, setSnapshotError] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [classificationFilter, setClassificationFilter] = useState<ClassificationFilter>("all");
  const [viewMode, setViewMode] = useState<LibraryViewMode>(
    VIEW_PREFERENCE_DEFAULTS["library.viewMode"]
  );
  const [sort, setSort] = useState<LibrarySort>(
    VIEW_PREFERENCE_DEFAULTS["library.sort"]
  );
  const [preferencesReady, setPreferencesReady] = useState(false);
  const [panel, setPanel] = useState<"sort" | "filters" | null>(null);
  const sortButton = useRef<View>(null);
  const filterButton = useRef<View>(null);
  const insets = useSafeAreaInsets();
  const confirmedViewMode = useRef<LibraryViewMode>(
    VIEW_PREFERENCE_DEFAULTS["library.viewMode"]
  );
  const confirmedSort = useRef<LibrarySort>(
    VIEW_PREFERENCE_DEFAULTS["library.sort"]
  );
  const latestViewMode = useRef<LibraryViewMode>(
    VIEW_PREFERENCE_DEFAULTS["library.viewMode"]
  );
  const latestSort = useRef<LibrarySort>(
    VIEW_PREFERENCE_DEFAULTS["library.sort"]
  );
  const viewModeWriteQueue = useRef<Promise<void>>(Promise.resolve());
  const sortWriteQueue = useRef<Promise<void>>(Promise.resolve());
  const viewModeSelectionId = useRef(0);
  const sortSelectionId = useRef(0);
  const latestPinnedAtById = useRef<Map<string, number>>(new Map());
  const pinIntentQueues = useRef<Map<string, ContextualPinIntentQueue>>(new Map());
  const pinIntentRevision = useRef(0);
  const mounted = useRef(true);

  const showPreferenceError = useCallback(() => {
    const message = "No se pudo guardar la preferencia. Se restauró el valor anterior.";
    if (Platform.OS === "web") {
      window.alert(message);
      return;
    }
    Alert.alert("Error al guardar", message);
  }, []);

  useEffect(() => {
    let active = true;
    mounted.current = true;

    async function loadPreferences() {
      const [viewResult, sortResult] = await Promise.allSettled([
        getViewPreference("library.viewMode"),
        getViewPreference("library.sort"),
      ]);
      if (!active) return;

      const loadedViewMode =
        viewResult.status === "fulfilled"
          ? viewResult.value
          : VIEW_PREFERENCE_DEFAULTS["library.viewMode"];
      const loadedSort =
        sortResult.status === "fulfilled"
          ? sortResult.value
          : VIEW_PREFERENCE_DEFAULTS["library.sort"];

      confirmedViewMode.current = loadedViewMode;
      confirmedSort.current = loadedSort;
      latestViewMode.current = loadedViewMode;
      latestSort.current = loadedSort;
      setViewMode(loadedViewMode);
      setSort(loadedSort);
      setPreferencesReady(true);
    }

    void loadPreferences();
    return () => {
      active = false;
      mounted.current = false;
    };
  }, []);

  const selectViewMode = useCallback(
    (next: LibraryViewMode) => {
      if (!preferencesReady || next === latestViewMode.current) return;
      const selectionId = ++viewModeSelectionId.current;
      latestViewMode.current = next;
      setViewMode(next);

      viewModeWriteQueue.current = viewModeWriteQueue.current
        .then(async () => {
          try {
            await setViewPreference("library.viewMode", next);
            confirmedViewMode.current = next;
          } catch (error) {
            console.error("No se pudo guardar la apariencia de Biblioteca.", error);
            if (selectionId !== viewModeSelectionId.current || !mounted.current) return;

            latestViewMode.current = confirmedViewMode.current;
            setViewMode(confirmedViewMode.current);
            showPreferenceError();
          }
        })
        .catch((error) => {
          console.error("Falló inesperadamente la cola de apariencia.", error);
        });
    },
    [preferencesReady, showPreferenceError]
  );

  const selectSort = useCallback(
    (next: LibrarySort) => {
      if (!preferencesReady || next === latestSort.current) return;
      const selectionId = ++sortSelectionId.current;
      latestSort.current = next;
      setSort(next);

      sortWriteQueue.current = sortWriteQueue.current
        .then(async () => {
          try {
            await setViewPreference("library.sort", next);
            confirmedSort.current = next;
          } catch (error) {
            console.error("No se pudo guardar el orden de Biblioteca.", error);
            if (selectionId !== sortSelectionId.current || !mounted.current) return;

            latestSort.current = confirmedSort.current;
            setSort(confirmedSort.current);
            showPreferenceError();
          }
        })
        .catch((error) => {
          console.error("Falló inesperadamente la cola de orden.", error);
        });
    },
    [preferencesReady, showPreferenceError]
  );

  const optionSections = useMemo<ViewOptionsSection[]>(
    () => [
      {
        presentation: "compact",
        id: "sort",
        title: "Ordenar",
        selectedId: sort,
        onSelect: (optionId) => {
          if (isLibrarySort(optionId)) void selectSort(optionId);
        },
        options: [
          { id: "updated-desc", title: "Recientes" },
          { id: "title-asc", title: "Título A–Z" },
          { id: "title-desc", title: "Título Z–A" },
          { id: "rating-desc", title: "Puntuación TMDB" },
          { id: "personal-rating-desc", title: "Mi puntuación: mayor primero" },
          { id: "personal-rating-asc", title: "Mi puntuación: menor primero" },
          { id: "year-desc", title: "Año más reciente" },
        ],
      },
      {
        presentation: "compact",
        id: "status",
        title: "Estado",
        selectedId: statusFilter,
        onSelect: (optionId) => {
          if (
            optionId === "all" ||
            optionId === "planned" ||
            optionId === "watching" ||
            optionId === "done" ||
            optionId === "dropped"
          ) {
            setStatusFilter(optionId);
          }
        },
        options: [
          { id: "all", title: "Todos" },
          { id: "planned", title: "Planeados" },
          { id: "watching", title: titleStatusLabel("watching") },
          { id: "done", title: "Terminados" },
          { id: "dropped", title: "Abandonados" },
        ],
      },
    ],
    [selectSort, sort, statusFilter]
  );

  const observation = useRef<{ refresh: () => Promise<void> } | null>(null);
  useFocusEffect(useCallback(() => {
    const observer = observeLibraryProjection(async () => {
      const pinRevision = pinIntentRevision.current;
      await Promise.all([...pinIntentQueues.current.values()].map(queue => queue.whenIdle()));
      return { snapshot: await getLibraryScreenSnapshot(), pinRevision };
    }, ({ snapshot, pinRevision }) => {
      setItems(snapshot.items);
      setProgressSnapshot({
        progressById: snapshot.progressById,
        granularCounts: snapshot.granularCounts,
        granularUpdatedAt: snapshot.granularUpdatedAt,
        progressReadError: snapshot.progressReadError,
      });
      if (pinRevision === pinIntentRevision.current) {
        const pins = new Map(snapshot.pins.map(pin => [pin.savedTitleId, pin.pinnedAt]));
        latestPinnedAtById.current = pins;
        pinIntentQueues.current.clear();
        setPinnedAtById(pins);
      }
      setSnapshotReady(true);
      setSnapshotError(null);
      setLoading(false);
    }, undefined, error => {
      console.error("No se pudo cargar la Biblioteca.", error);
      setSnapshotError("No se pudo cargar la Biblioteca. Podés volver a intentar.");
      setLoading(false);
    }, true);
    observation.current = observer;
    return () => { observation.current = null; observer(); };
  }, [getLibraryScreenSnapshot]));

  const refresh = useCallback(async (showLoading = false) => {
    if (showLoading) setLoading(true);
    await observation.current?.refresh();
  }, []);

  const publicItems = useMemo(() => mediaReady && !mediaError
    ? items.filter(item => savedContentVisible(item, preference.value.hideSensitive)).map(item => presentSavedTitle(item, languages))
    : [], [items, languages, mediaReady, mediaError, preference.value.hideSensitive]);

  const visibleItems = useMemo(() => selectVisibleLibraryTitles({
    items: publicItems, pinnedAtById, query: q, sort, statusFilter, classificationFilter,
  }), [publicItems, pinnedAtById, q, sort, statusFilter, classificationFilter]);
  const resumeItems = useMemo(() => snapshotError ? [] : selectResumeTitles(publicItems, progressById, granularUpdatedAt),
    [publicItems, progressById, granularUpdatedAt, snapshotError]);
  const gridGap = 12;
  const maxLibraryWidth = 1200;
  const headerMargin = space.lg + Math.max(0, (windowWidth - maxLibraryWidth) / 2);
  const availableListWidth = Math.max(0, Math.min(windowWidth - 2 * space.lg - insets.left - insets.right, 1168));
  const gridColumns =
    viewMode === "grid" && !resumeOnly
      ? titleGridColumns(availableListWidth, gridGap, fontScale)
      : 1;
  const gridCardWidth = Math.floor(
    (availableListWidth - gridGap * (gridColumns - 1)) / gridColumns
  );
  const listLayoutKey = `${viewMode}-${gridColumns}-${resumeOnly}`;

  async function remove(id: string) {
    if (Platform.OS === "web") {
      const ok = window.confirm("¿Seguro que querés borrar este ítem?");
      if (!ok) return;
      await deleteSavedTitle(id);
      latestPinnedAtById.current.delete(id);
      pinIntentQueues.current.delete(id);
      setPinnedAtById((current) => {
        const next = new Map(current);
        next.delete(id);
        return next;
      });
      await refresh();
      return;
    }

    Alert.alert("Borrar", "¿Seguro que querés borrar este ítem?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Borrar",
        style: "destructive",
        onPress: async () => {
          await deleteSavedTitle(id);
          latestPinnedAtById.current.delete(id);
          pinIntentQueues.current.delete(id);
          setPinnedAtById((current) => {
            const next = new Map(current);
            next.delete(id);
            return next;
          });
          await refresh();
        },
      },
    ]);
  }

  async function toggleDone(item: SavedTitleWithProviderReferences) {
    if (completionLock.current || completionDraft) return;
    completionLock.current = true;
    try {
      const expected = await getSavedTitleCompletion(item.id);
      if (!mounted.current) return;
      if (!expected || expected.status !== item.status) throw new Error("El estado cambió. Volvé a intentar.");
      const status = expected.status === "done" ? "planned" : "done";
      if (status === "done" || expected.completedOn) {
        completionAnchor.current = quickButtons.current.get(item.id) ?? null;
        setCompletionDraft({ id: item.id, status, expected });
        return;
      }
      await editSavedTitleCompletion(item.id, { status, expected });
      await refresh();
    } catch (error) {
      const message = error instanceof Error ? error.message : "No se pudo cambiar el estado.";
      if (Platform.OS === "web") window.alert(message);
      else Alert.alert("Estado", message);
      await refresh();
    } finally {
      completionLock.current = false;
    }
  }

  const showPinError = useCallback(() => {
    const message = "No se pudo cambiar el pin de Biblioteca. Se restauró el último estado confirmado.";
    if (Platform.OS === "web") {
      window.alert(message);
      return;
    }
    Alert.alert("Error al fijar", message);
  }, []);

  const toggleLibraryPin = useCallback((savedTitleId: string) => {
    pinIntentRevision.current++;
    const intent = pinIntentQueues.current.get(savedTitleId) ??
      new ContextualPinIntentQueue(latestPinnedAtById.current.get(savedTitleId) ?? null);
    pinIntentQueues.current.set(savedTitleId, intent);
    const nextPinnedAt = intent.getLatest() === null ? Date.now() : null;
    const updateLocalState = (pinnedAt: number | null) => {
      if (!mounted.current) return;
      const next = new Map(latestPinnedAtById.current);
      if (pinnedAt !== null) next.set(savedTitleId, pinnedAt);
      else next.delete(savedTitleId);
      latestPinnedAtById.current = next;
      setPinnedAtById(new Map(next));
    };

    void intent.request(
      nextPinnedAt,
      (pinnedAt) => setTitlePinState(savedTitleId, LIBRARY_PIN_CONTEXT, pinnedAt),
      {
        onOptimistic: updateLocalState,
        onRollback: updateLocalState,
        onError: (error) => {
          console.error("No se pudo cambiar el pin de Biblioteca.", error);
          if (mounted.current) showPinError();
        },
      }
    );
  }, [showPinError]);

  const clearFilters = () => {
    setQ("");
    setStatusFilter("all");
    setClassificationFilter("all");
  };
  const hasFilters = !!q.trim() || statusFilter !== "all" || classificationFilter !== "all";
  const sortLabel = optionSections.find(section => section.id === "sort")
    ?.options.find(option => option.id === sort)?.title;

  const addManual = () => router.push("/manual-entry");
  const openTitle = (id: string) => router.push({ pathname: "/title/[id]", params: { id, pinContext: "library" } });
  const resumeWidth = Math.min(360, availableListWidth - space.xl);
  const renderResume = (item: SavedTitleWithProviderReferences, width: number) =>
    <ResumeTitleCard key={item.id} item={item} width={width} progress={progressById[item.id]}
      marked={granularCounts[item.id]} reviewArtwork={bindings?.reviewArtwork?.[item.id]} onPress={() => openTitle(item.id)} />;
  const row = { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.sm } as const;

  const libraryHeader = resumeOnly ? (
    <View style={{ gap: space.md }}>
      {onReturn && <OrganizationButton label="Volver a Biblioteca" icon="arrow-back" onPress={onReturn} />}
      <OrganizationText heading prominent>Retomar · Todos</OrganizationText>
    </View>
  ) : (
    <View style={{ gap: space.xl }}>
      {bindings && <View style={[row, { justifyContent: "space-between" }]}>
        <OrganizationText heading prominent>Biblioteca</OrganizationText>
        <OrganizationButton label="Ajustes" icon="settings-outline" iconOnly onPress={() => router.push("/(tabs)/ajustes")} />
      </View>}
      {resumeItems.length > 0 && <View style={{ gap: space.sm }}>
        <View style={[row, { justifyContent: "space-between" }]}>
          <OrganizationText heading prominent>Retomar</OrganizationText>
          {resumeItems.length > 4 && <OrganizationButton label="Ver todos" variant="quiet" icon="chevron-forward" onPress={() => router.push("/(tabs)/retomar")} />}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="library-resume-carousel"
          contentContainerStyle={{ gap: space.sm }} keyboardShouldPersistTaps="handled">
          {resumeItems.slice(0, 4).map(item => renderResume(item, Math.max(1, resumeWidth)))}
        </ScrollView>
      </View>}
      <View style={row}>
        <LibraryDestination label="Colecciones" icon="folder-outline" onPress={() => router.push("/organize/collections")} />
        <LibraryDestination label="Etiquetas" icon="pricetag-outline" onPress={() => router.push("/(tabs)/etiquetas")} />
        <OrganizationButton label="Recomendaciones" icon="mail-outline"
          onPress={() => router.push("/organize/recommendations")} />
      </View>
      <View style={{ gap: space.md }}>
        <OrganizationText heading prominent>Todos mis títulos</OrganizationText>
        <View style={[row, { columnGap: space.xs }]}>
          <OrganizationButton label="¿Qué veo hoy?" variant="link" icon="shuffle-outline" onPress={() => router.push("/library-picker")} />
          <OrganizationButton label="Alta manual" accessibilityLabel="Agregar manualmente" variant="link" icon="add" onPress={addManual} />
        </View>
        <OrganizationInput label="Buscar en Biblioteca" placeholder="Título o etiqueta" value={q} onChangeText={setQ} />
        <View style={row}>
          <OrganizationButton label={sortLabel ?? "Recientes"} icon="chevron-down" buttonRef={sortButton}
            expanded={panel === "sort"} onPress={() => setPanel("sort")} disabled={!preferencesReady} />
          <OrganizationButton label="Filtros" icon={statusFilter === "all" ? "options-outline" : "checkmark-circle-outline"}
            selectionIcon={false} buttonRef={filterButton} selected={statusFilter !== "all"}
            expanded={panel === "filters"} onPress={() => setPanel("filters")} />
          <OrganizationButton label={viewMode === "grid" ? "Mostrar Biblioteca en detalle" : "Mostrar Biblioteca en mosaico"}
            icon={viewMode === "grid" ? "list-outline" : "grid-outline"} iconOnly
            disabled={!preferencesReady} onPress={() => void selectViewMode(viewMode === "grid" ? "detail" : "grid")} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.sm }}>
          {LIBRARY_CLASSIFICATION_FILTERS.map(({ value, label }) => <OrganizationButton key={value} label={label}
            selected={classificationFilter === value} onPress={() => setClassificationFilter(value)} />)}
        </ScrollView>
        <View testID="library-result-tools" style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <View accessibilityLiveRegion="polite" style={{ flex: 1, minWidth: 0 }}>
            {!snapshotError && snapshotReady && mediaReady && !mediaError &&
              <OrganizationText muted>{visibleItems.length} {visibleItems.length === 1 ? "resultado" : "resultados"}</OrganizationText>}
          </View>
          <OrganizationButton label="Limpiar" accessibilityLabel="Limpiar filtros" variant="quiet" disabled={!hasFilters} onPress={clearFilters} />
        </View>
      </View>
    </View>
  );

  return (
    <>
      {completionDraft && <CompletionDatePanel expected={completionDraft.expected} status={completionDraft.status}
        triggerRef={completionAnchor} onClose={() => setCompletionDraft(null)} onSave={async edit => {
          await editSavedTitleCompletion(completionDraft.id, edit);
          await refresh();
        }} />}
      {!bindings && !resumeOnly && <Tabs.Screen options={{ headerTitleContainerStyle: { marginStart: headerMargin },
        headerRight: () => <View style={{ marginEnd: headerMargin }}>
          <OrganizationButton label="Ajustes" icon="settings-outline" iconOnly onPress={() => router.push("/(tabs)/ajustes")} />
        </View> }} />}
      <View style={{ alignSelf: "center", backgroundColor: theme.global.background, flex: 1,
        maxWidth: maxLibraryWidth, paddingLeft: space.lg + insets.left, paddingRight: space.lg + insets.right, width: "100%" }}>
      {!snapshotError && progressReadError != null && <View accessibilityLiveRegion="polite" style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.xs }}>
        <OrganizationText muted>Parte del progreso no está disponible.</OrganizationText>
        <OrganizationButton label="Reintentar progreso" variant="quiet" onPress={() => void refresh()} />
      </View>}
      <SensitiveFilterStatus active={preference.value.hideSensitive} ready={mediaReady} error={mediaError} onRetry={retryMedia}/>
      {(loading || !mediaReady || snapshotError || !snapshotReady || mediaError) &&
        <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0 }}>{libraryHeader}</ScrollView>}
      {loading || (!mediaReady && !mediaError) ? (
        <View style={{ alignItems: "center", gap: 10, paddingVertical: 32 }}>
          <ActivityIndicator color={theme.global.textPrimary} />
          <Text style={{ color: theme.global.textSecondary }}>Cargando Biblioteca…</Text>
        </View>
      ) : snapshotError || !snapshotReady ? (
        <View style={{ alignItems: "flex-start", gap: 10, paddingVertical: 24 }}>
          <Text style={{ color: theme.semantic.dangerText, fontSize: 17, fontWeight: "900" }}>
            No se pudo cargar la Biblioteca
          </Text>
          <Text style={{ color: theme.global.textSecondary }}>
            {snapshotError ?? "El estado de la Biblioteca aún no está disponible."}
          </Text>
          <Pressable
            accessibilityLabel="Reintentar cargar la Biblioteca"
            accessibilityRole="button"
            focusable
            onPress={() => void refresh(true)}
            style={({ pressed }) => ({
              alignItems: "center",
              backgroundColor: theme.global.surfaceSecondary,
              borderColor: theme.global.borderStrong,
              borderRadius: 12,
              borderWidth: 1,
              justifyContent: "center",
              minHeight: 44,
              opacity: pressed ? 0.78 : 1,
              paddingHorizontal: 14,
              paddingVertical: 8,
            })}
          >
            <Text style={{ color: theme.global.textPrimary, fontWeight: "900" }}>Reintentar</Text>
          </Pressable>
        </View>
      ) : mediaError ? null : (
        <FlatList
          nativeID={resumeOnly ? undefined : "library-inventory-scroll"}
          tabIndex={Platform.OS === "web" && !resumeOnly ? 0 : undefined}
          accessibilityLabel={resumeOnly ? "Títulos para retomar" : "Inventario de Biblioteca"}
          testID={!resumeOnly && viewMode === "grid" ? "library-inventory-grid" : undefined}
          columnWrapperStyle={
            gridColumns > 1 ? { gap: gridGap } : undefined
          }
          data={resumeOnly ? resumeItems : visibleItems}
          ListHeaderComponent={libraryHeader}
          keyboardShouldPersistTaps="handled"
          key={listLayoutKey}
          keyExtractor={(x) => gridItemKey(x.id)}
          numColumns={gridColumns}
          contentContainerStyle={{ gap: viewMode === "grid" ? gridGap : 10, paddingVertical: space.xl }}
          renderItem={({ item }) => {
            if (resumeOnly) return renderResume(item, availableListWidth);
            if (viewMode === "grid") {
              return (
                <TitleGridCard
                  identity={item.id}
                  accessibilityLabel={savedTitleOpenAccessibilityLabel(item)}
                  isPinned={pinnedAtById.has(item.id)}
                  onPress={() =>
                    router.push({
                      pathname: "/title/[id]",
                      params: { id: item.id, pinContext: "library" },
                    })
                  }
                  posterUrl={item.posterUrl} imageProvider={savedMediaPresentation(item).imageProvider} metadata={savedMediaPresentation(item).metadata}
                  personalRating={item.personalRating}
                  progress={progressById[item.id]} granularMarked={granularCounts[item.id]}
                  progressIncompatible={!!progressById[item.id]?.position && !progressPositionCompatible(item, progressById[item.id].position)}
                  style={gridColumns === 1 ? { width: "100%" } : { width: gridCardWidth, flexShrink: 1 }}
                  title={item.title}
                  kindLabel={mediaClassificationLabel(item)}
                />
              );
            }

            const overview = item.overview?.trim() ?? "";
            const tagsPreview = (item.tags ?? []).slice(0, 3);

            return (
              <View
                style={{
                  padding: space.md,
                  borderRadius: radius.card,
                  borderWidth: 1,
                  borderColor: theme.global.border,
                  backgroundColor: theme.global.surface,
                  gap: space.sm,
                }}
              >
                <Pressable
                  accessible
                  accessibilityLabel={[savedTitleOpenAccessibilityLabel(item, true), progressById[item.id]?.position ? `Última posición manual: ${progressPositionLabel(progressById[item.id].position!)}` : null, granularCounts[item.id] ? `${granularCounts[item.id]} unidades marcadas` : null].filter(Boolean).join(". ")}
                  accessibilityRole="button"
                  focusable
                  onPress={() =>
                    router.push({
                      pathname: "/title/[id]",
                      params: { id: item.id, pinContext: "library" },
                    })
                  }
                  style={({ pressed }) => ({ opacity: pressed ? 0.82 : 1 })}
                >
                  <View
                    accessible={false}
                    aria-hidden
                    accessibilityElementsHidden
                    importantForAccessibility="no-hide-descendants"
                    style={{ flexDirection: "row", gap: 12 }}
                  >
                    <MediaPoster context="list" identity={item.id} posterUrl={item.posterUrl} imageProvider={savedMediaPresentation(item).imageProvider} metadata={savedMediaPresentation(item).metadata} style={{ width: 70, height: 105, borderRadius: 12 }} />

                    <View style={{ flex: 1, minWidth: 0, gap: space.xs }}>
                      <Text numberOfLines={2} ellipsizeMode="tail" style={[type.title, { color: theme.global.textPrimary }]}>
                        {item.title}
                        {item.year ? ` (${item.year})` : ""}
                      </Text>

                      <Text style={[type.caption, { color: theme.global.textSecondary }]}>{mediaClassificationLabel(item)}</Text>
                      <PersonalProgressSummary marked={granularCounts[item.id]} progress={progressById[item.id]} incompatible={!!progressById[item.id]?.position && !progressPositionCompatible(item, progressById[item.id].position)} />
                      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: space.xs }}>
                        <Pill text={titleStatusLabel(item.status, item.medium)} />
                        <PersonalRatingBadge value={item.personalRating} showPersonalLabel />
                      </View>
                      <PublicRating value={savedMediaPresentation(item).rating} />

                      {!!overview && (
                        <Text style={[type.caption, { color: theme.global.textSecondary }]} numberOfLines={2} ellipsizeMode="tail">
                          {overview}
                        </Text>
                      )}

                      {tagsPreview.length > 0 && (
                        <Text style={[type.caption, { color: theme.global.textSecondary }]} numberOfLines={1} ellipsizeMode="tail">
                          Etiquetas: {tagsPreview.join(", ")}
                          {item.tags.length > 3 ? "…" : ""}
                        </Text>
                      )}
                    </View>
                  </View>
                </Pressable>

                <View style={{ flexDirection: "row", gap: space.sm, flexWrap: "wrap", alignItems: "center" }}>
                  <Pressable
                    ref={control => {
                      if (control) quickButtons.current.set(item.id, control);
                      else quickButtons.current.delete(item.id);
                    }}
                    accessibilityLabel={
                      item.status === "done"
                        ? `Marcar ${item.title} como planeado`
                        : `Marcar ${item.title} como terminado`
                    }
                    accessibilityRole="button"
                    focusable
                    onPress={() => void toggleDone(item)}
                    style={({ pressed }) => [{
                      minHeight: controlTarget,
                      justifyContent: "center",
                      paddingVertical: 8,
                      paddingHorizontal: 10,
                      borderRadius: 12,
                      backgroundColor: theme.global.surfaceSecondary,
                      borderWidth: 1,
                      borderColor: theme.global.borderStrong,
                    }, pressed && pressedFeedback]}
                  >
                    <Text style={{ color: theme.global.textPrimary, fontWeight: "800" }}>
                      {item.status === "done"
                        ? "Marcar como planeado"
                        : "Marcar como terminado"}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityLabel={
                      pinnedAtById.has(item.id)
                        ? "Desfijar de Biblioteca"
                        : "Fijar en Biblioteca"
                    }
                    accessibilityRole="button"
                    accessibilityState={{ selected: pinnedAtById.has(item.id) }}
                    focusable
                    onPress={() => toggleLibraryPin(item.id)}
                    style={({ pressed }) => ({
                      alignItems: "center",
                      backgroundColor: theme.global.surfaceSecondary,
                      borderColor: theme.global.borderStrong,
                      borderRadius: 12,
                      borderWidth: 1,
                      justifyContent: "center",
                      minHeight: 44,
                      opacity: pressed ? 0.78 : 1,
                      paddingHorizontal: 12,
                      paddingVertical: 8,
                    })}
                  >
                    <Text
                      style={{
                        color: theme.global.textPrimary,
                        fontWeight: "800",
                      }}
                    >
                      {pinnedAtById.has(item.id) ? "Desfijar" : "Fijar"}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityLabel={`Borrar ${item.title}`}
                    accessibilityRole="button"
                    focusable
                    onPress={() => remove(item.id)}
                    style={({ pressed }) => [{
                      alignItems: "center",
                      minHeight: controlTarget,
                      minWidth: controlTarget,
                      justifyContent: "center",
                      borderRadius: radius.control,
                      marginLeft: "auto",
                    }, pressed && pressedFeedback]}
                  >
                    <Ionicons name="trash-outline" size={20} color={theme.global.textSecondary} />
                  </Pressable>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={resumeOnly ? <OrganizationText muted>No hay títulos en curso.</OrganizationText> :
            <View style={{ paddingVertical: space.xl, gap: space.sm, alignItems: "flex-start" }}>
              <Text accessibilityRole="header" style={[type.heading, { color: theme.global.textPrimary }]}>
                {items.length === 0 ? "Tu Biblioteca está vacía" :
                  hasFilters ? "No hay coincidencias" : "No hay títulos visibles"}
              </Text>
              {items.length === 0 && !bindings && (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                  <Chip label="Buscar" active={false} onPress={() => router.push("/buscar")} />
                  <OrganizationButton label="Agregar manualmente" onPress={addManual} />
                </View>
              )}
            </View>
          }
        />
      )}

      <ActionPanel centered={panel === "filters"} title={panel === "sort" ? "Ordenar Biblioteca" : "Filtros de Biblioteca"}
        visible={panel !== null} triggerRef={panel === "sort" ? sortButton : filterButton} onClose={() => setPanel(null)}>
        {optionSections.filter(section => panel === "sort" ? section.id === "sort" : section.id !== "sort").map(section => (
          <View key={section.id}>
            {panel === "filters" && <OrganizationText heading>{section.title}</OrganizationText>}
            {section.options.map(option => <OrganizationOption key={option.id} label={option.title}
              selected={section.selectedId === option.id} onPress={() => {
                section.onSelect(option.id);
                if (panel === "sort") setPanel(null);
              }} />)}
          </View>
        ))}
      </ActionPanel>
      </View>
    </>
  );
}
