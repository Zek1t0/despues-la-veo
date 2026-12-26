import { OptionMenu } from "../../src/components/organization/OptionMenu";
import { GranularPreview, granularTitleEligible } from "../../src/components/granular/GranularPreview";
import { MangaDexLink } from "../../src/components/granular/MangaDexLink";
import { OrganizationButton, OrganizationInput } from "../../src/components/organization/OrganizationUI";
import { PersonalProgressSection } from "../../src/components/progress/PersonalProgressSection";
import { CompletionDatePanel } from "../../src/components/progress/CompletionDatePanel";
import type { CompletionEdit, CompletionSnapshot } from "../../src/core/completionDate";
import { civilDateLabel } from "../../src/core/granularCoverage";
import type { ProgressIntent } from "../../src/storage/personalProgressRepo";
import type { PersonalProgress } from "../../src/core/personalProgress";
import { radius, space, type } from "../../src/theme/presentation";
import { savedContentVisible } from "../../src/core/sensitiveContent";
import { activeMetadataDocument } from "../../src/core/mediaMetadataState";
import { SensitiveContentNotice } from "../../src/components/browsing/SensitiveContentNotice";
import { SavedMetadataRefresh } from "../../src/components/browsing/SavedMetadataRefresh";
import type { SavedMetadataRefreshService } from "../../src/application/savedMetadataRefreshService";
import { MetadataSourceSelector } from "../../src/components/browsing/MetadataSourceSelector";
import { selectMetadataSource } from "../../src/storage/mediaMetadataRepo";
import { titleFallbackLabel } from "../../src/core/mediaTitlePresentation";
import { useMediaLanguages, type MediaLanguageServices } from "../../src/components/browsing/useMediaLanguages";
import { presentSavedTitle } from "../../src/core/mediaViewProjection";
import { EditorialDetails } from "../../src/components/browsing/EditorialDetails";
import { savedEditorialRows } from "../../src/core/editorialPresentation";
import { PublicRating } from "../../src/components/browsing/PublicRating";
import { savedMediaPresentation } from "../../src/core/mediaPresentation";
import { DetailSections, type DetailSection } from "../../src/components/browsing/DetailSections";
import { EmptyDetailSummary } from "../../src/components/browsing/EmptyDetailSummary";
import { TitleDetailHeader } from "../../src/components/browsing/TitleDetailHeader";
import { observeLibraryProjection } from "../../src/storage/libraryInvalidation";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  ScrollView, AccessibilityInfo, findNodeHandle,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type {
  SavedTitleWithProviderReferences,
  TitleStatus,
} from "../../src/core/savedTitle";
import { findUnambiguousTmdbReference } from "../../src/core/savedTitleProviderReferences";
import { localMangaUpdatesSources } from "../../src/providers/mangaupdates/product";
import { localKitsuSources } from "../../src/providers/kitsu/product";
import { titleStatusLabel, mediaClassificationLabel, mediaYearLabel } from "../../src/core/presentationLabels";
import { type PinContext } from "../../src/core/contextualPin";
import { ContextualPinIntentQueue } from "../../src/core/contextualPinIntent";
import {
  formatPersonalRating,
  PERSONAL_RATING_MAX,
  PERSONAL_RATING_MIN,
  type PersonalRating,
} from "../../src/core/personalRating";
import {
  applyPersonalRatingConfirmation,
  applyPersonalRatingRollback,
  PersonalRatingIntentQueue,
} from "../../src/core/personalRatingIntent";
import {
  titleDetailPinContextKey,
  titleDetailPinContextLabel,
} from "../../src/core/titleDetailPinContext";
import {
  deleteSavedTitle,
  editSavedTitleCompletion,
  getSavedTitleCompletion,
  setPersonalRating,
  updateSavedTitleMetadata,
  type SavedTitleMetadataPatch,
} from "../../src/storage/savedTitlesRepo";
import { getTitleDetailPinSnapshot } from "../../src/storage/titleDetailPinSnapshot";
import { setTitlePinState } from "../../src/storage/titlePinsRepo";
import { useAppTheme } from "../../src/theme/AppThemeProvider";
import { isManualContentEditable } from "../../src/storage/manualContentEntries";

const STATUS_VALUES: TitleStatus[] = [
  "planned",
  "watching",
  "done",
  "dropped",
];


const UPDATED_AT_FORMATTER = new Intl.DateTimeFormat("es-AR", {
  dateStyle: "medium",
  timeStyle: "short",
});

const INITIAL_PERSONAL_RATING = 70;

function formatUpdatedAt(value: number): string | null {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;

  try {
    return UPDATED_AT_FORMATTER.format(date);
  } catch {
    return null;
  }
}

function TagPill({ tag, onRemove }: { tag: string; onRemove: () => void }) {
  const { theme } = useAppTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        paddingVertical: 8,
        paddingHorizontal: 10,
        borderRadius: 999,
        backgroundColor: theme.global.surfaceSecondary,
        borderWidth: 1,
        borderColor: theme.global.borderStrong,
      }}
    >
      <Text style={{ color: theme.global.textPrimary, fontWeight: "700" }}>{tag}</Text>
      <Pressable
        accessibilityLabel={`Quitar etiqueta ${tag}`}
        accessibilityRole="button"
        focusable
        onPress={onRemove}
        hitSlop={10}
        style={{
          minWidth: 44,
          minHeight: 44,
          borderRadius: 999,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: theme.global.surface,
          borderWidth: 1,
          borderColor: theme.global.border,
        }}
      >
        <Text style={{ color: theme.global.textPrimary, fontWeight: "900" }}>✕</Text>
      </Pressable>
    </View>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const { theme } = useAppTheme();
  return (
    <View
      style={{
        padding: space.md,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: theme.global.border,
        backgroundColor: theme.global.surface,
        gap: 10,
      }}
    >
      {children}
    </View>
  );
}

const savePersonalProgress = async (intent: ProgressIntent) => (await import("../../src/storage/personalProgressRepo")).setPersonalProgress(intent);
type DetailParams = { calendar?: string | string[]; history?: string | string[]; id?: string | string[]; pinContext?: string | string[]; tag?: string | string[] };
export type TitleDetailServices = Readonly<{
  setPersonalProgress?: typeof savePersonalProgress;
  metadataRefreshService?: SavedMetadataRefreshService;
  languagePreferences?: MediaLanguageServices;
  selectMetadataSource?: typeof selectMetadataSource;
  getTitleDetailPinSnapshot: typeof getTitleDetailPinSnapshot;
  deleteSavedTitle: typeof deleteSavedTitle;
  setPersonalRating: typeof setPersonalRating;
  updateSavedTitleMetadata: typeof updateSavedTitleMetadata;
  setTitlePinState: typeof setTitlePinState;
  useFocusEffect: typeof useFocusEffect;
  useRouter: () => Pick<ReturnType<typeof useRouter>, "back" | "push"> & Partial<Pick<ReturnType<typeof useRouter>, "canGoBack" | "replace">>;
  useParams: () => DetailParams;
}>;
const personalDetailServices: TitleDetailServices = {
  getTitleDetailPinSnapshot, deleteSavedTitle, setPersonalRating, updateSavedTitleMetadata,
  setTitlePinState, useFocusEffect, useRouter, useParams: () => useLocalSearchParams<DetailParams>(),
};

/** Reuses the same editor and intent queues with explicit, mount-stable repository bindings. */
export default function TitleDetailScreen({ bindings }: { bindings?: TitleDetailServices } = {}) {
  const { getTitleDetailPinSnapshot, deleteSavedTitle, setPersonalRating,
    updateSavedTitleMetadata, setTitlePinState, useFocusEffect, useRouter, useParams } = bindings ?? personalDetailServices;
  const { theme } = useAppTheme();
  const { languages,preference,ready:mediaReady,error:mediaError,retry:retryMedia } = useMediaLanguages(!bindings || !!bindings.languagePreferences, bindings?.languagePreferences);
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const { id, pinContext, tag, calendar, history } = useParams();
  const localOpening = calendar === "1" || history === "1";

  const [section, setSection] = useState<DetailSection>("summary");
  const scroll = useRef<ScrollView>(null);
  const ratingTarget = useRef<View>(null);
  const ratingTrigger = useRef<View>(null);
  const ratingOrigin = useRef<DetailSection>("summary");
  const [ratingDraft, setRatingDraft] = useState<{ value: PersonalRating } | null>(null);
  const ratingSaveLock = useRef(false);
  const statusSaveLock = useRef(false);
  const [savingStatus,setSavingStatus]=useState(false);
  const statusTrigger = useRef<View>(null);
  const dateTrigger = useRef<View>(null);
  const [completion, setCompletion] = useState<{ id: string; value: CompletionSnapshot } | null>(null);
  const [completionDraft, setCompletionDraft] = useState<{ id: string; expected: CompletionSnapshot; status: TitleStatus; fromDate: boolean } | null>(null);
  const [quickTarget, setQuickTarget] = useState(false);
  useEffect(() => {
    setRatingDraft(null);
    setCompletionDraft(null);
    setQuickTarget(false);
  }, [id]);
  useEffect(() => {
    if (section !== "personal" || !quickTarget) return;
    const frame = requestAnimationFrame(() => {
      const target = ratingTarget.current;
      const scroller = scroll.current;
      if (!target || !scroller) return;
      if (Platform.OS === "web") {
        const element = target as unknown as HTMLElement;
        element.scrollIntoView({ block: "nearest" });
        element.focus({ preventScroll: true });
      } else {
        const content = scroller.getInnerViewNode();
        if (!content) return;
        target.measureLayout(content, (_x, y) => {
          scroller.scrollTo({ y: Math.max(0, y - space.sm), animated: false });
          const handle = findNodeHandle(target);
          if (handle != null) AccessibilityInfo.setAccessibilityFocus(handle);
        });
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [quickTarget, section]);
  const openRating = () => {
    if (!ratingDraft) {
      ratingOrigin.current = section;
      setRatingDraft({ value: item?.personalRating ?? INITIAL_PERSONAL_RATING });
    }
    setSection("personal");
    setQuickTarget(true);
  };
  const [focused, setFocused] = useState(true);
  const [loading, setLoading] = useState(true);
  const [progress, setProgress] = useState<PersonalProgress | null>(null);
  const [progressError, setProgressError] = useState<unknown | null>(null);
  const [item, setItem] = useState<SavedTitleWithProviderReferences | null>(null);
  const [revealed,setRevealed]=useState<string|null>(null);
  // Hiding/revealing the same navigation must not create another automatic opening.
  const automaticOpening=useRef<{id:unknown;used:boolean}>({id,used:false});
  if(automaticOpening.current.id!==id)automaticOpening.current={id,used:false};
  const claimAutomaticOpening=useCallback(()=>{if(localOpening||automaticOpening.current.id!==id||automaticOpening.current.used)return false;automaticOpening.current.used=true;return true;},[id,localOpening]);
  const completionId = !bindings && item?.status === "done" && item.id === id && focused ? item.id : null;
  useEffect(() => {
    if (!completionId) return;
    return observeLibraryProjection(() => getSavedTitleCompletion(completionId), value => {
      setCompletion(value && { id: completionId, value });
    }, ids => ids.includes(completionId), () => setCompletion(null), true);
  }, [completionId]);
  const accessKey=JSON.stringify([id,item?.id,item?.createdAt,preference.updatedAt,item?.metadataState?.selection,
    item?.metadataState?activeMetadataDocument(item.metadataState)?.changedAt:null]);
  useEffect(()=>{setRevealed(null);},[accessKey]);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => { setFocused(false); setRevealed(null); };
  }, [id]));
  const [manualEditable, setManualEditable] = useState(false);
  const [effectivePinContext, setEffectivePinContext] = useState<PinContext | null>(null);
  const [pinnedAt, setPinnedAt] = useState<number | null>(null);
  const [pinReady, setPinReady] = useState(false);
  const [pinReadError, setPinReadError] = useState<string | null>(null);

  const [notes, setNotes] = useState("");
  const [dirtyNotes, setDirtyNotes] = useState(false);
  const [notesPending, setNotesPending] = useState(false);
  const notesLock = useRef(false);
  const notesDraft = useRef("");
  const notesDraftDirty = useRef(false);

  const [newTag, setNewTag] = useState("");
  const [tagHint, setTagHint] = useState<string | null>(null);
  const [ratingPending, setRatingPending] = useState(false);
  const [ratingError, setRatingError] = useState<string | null>(null);
  const loadGeneration = useRef(0);
  const visibleTitleId = useRef<string | null>(null);
  const deletedTitleIds = useRef<Set<string>>(new Set());
  const visiblePinContextKey = useRef<string | null>(null);
  const pinIntentQueues = useRef<Map<string, ContextualPinIntentQueue>>(new Map());
  const ratingIntentQueues = useRef<Map<string, PersonalRatingIntentQueue>>(new Map());

  const tags = useMemo(() => item?.tags ?? [], [item]);
  const formattedUpdatedAt = item ? formatUpdatedAt(item.updatedAt) : null;

  useEffect(() => () => { loadGeneration.current++; }, []);

  const load = useCallback(async (options?: { preserveNotesDraft?: boolean }) => {
    const savedTitleId = typeof id === "string" ? id : null;
    const generation = ++loadGeneration.current;
    setLoading(true);
    setPinReady(false);
    setPinReadError(null);
    setRatingPending(false);
    setRatingError(null);
    visibleTitleId.current = savedTitleId;
    visiblePinContextKey.current = null;
    if (!savedTitleId) {
      setItem(null);
      setEffectivePinContext(null);
      setPinnedAt(null);
      visibleTitleId.current = null;
      setLoading(false);
      return;
    }
    try {
      const titleQueuePrefix = `${savedTitleId}\u0000`;
      await Promise.all(
        [...pinIntentQueues.current.entries()]
          .filter(([key]) => key.startsWith(titleQueuePrefix))
          .map(([, queue]) => queue.whenIdle())
      );
      await ratingIntentQueues.current.get(savedTitleId)?.whenIdle();
      const snapshot = await getTitleDetailPinSnapshot(savedTitleId, { pinContext, tag });
      const editable = !bindings && snapshot.item && snapshot.item.providerReferences.length === 0
        ? await isManualContentEditable(savedTitleId) : false;
      if (generation !== loadGeneration.current) return;
      setManualEditable(!!editable);
      setItem(snapshot.item);
      if (!snapshot.progressReadError) setProgress(snapshot.progress ?? null);
      setProgressError(snapshot.progressReadError ?? null);
      if (snapshot.item) {
        const ratingQueue = ratingIntentQueues.current.get(savedTitleId);
        const confirmed = {
          value: snapshot.item.personalRating,
          updatedAt: snapshot.item.updatedAt,
        };
        if (ratingQueue) ratingQueue.reconcileConfirmed(confirmed);
        else ratingIntentQueues.current.set(savedTitleId, new PersonalRatingIntentQueue(confirmed));
      }
      if (options?.preserveNotesDraft && notesDraftDirty.current) {
        setNotes(notesDraft.current);
        setDirtyNotes(true);
      } else {
        const persistedNotes = snapshot.item?.notes ?? "";
        notesDraft.current = persistedNotes;
        notesDraftDirty.current = false;
        setNotes(persistedNotes);
        setDirtyNotes(false);
      }
      setTagHint(null);
      setEffectivePinContext(snapshot.context);
      setPinnedAt(snapshot.pinnedAt);

      if (snapshot.item && snapshot.pinReadError === null) {
        const contextKey = titleDetailPinContextKey(snapshot.item.id, snapshot.context);
        visiblePinContextKey.current = contextKey;
        pinIntentQueues.current.set(
          contextKey,
          new ContextualPinIntentQueue(snapshot.pinnedAt)
        );
        setPinReady(true);
      } else if (snapshot.item) {
        const message = "No se pudo leer el estado de fijado. Podés volver a intentar.";
        setPinReadError(message);
        Alert.alert("Error al cargar el pin", message);
      }
    } catch (e: any) {
      if (generation !== loadGeneration.current) return;
      Alert.alert("Error", e?.message ?? "No se pudo cargar el título.");
      setItem(null);
      setEffectivePinContext(null);
      setPinnedAt(null);
      visibleTitleId.current = null;
    } finally {
      if (generation === loadGeneration.current) setLoading(false);
    }
  }, [id, pinContext, tag]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  useEffect(() => {
    if (typeof id !== "string") return;
    return observeLibraryProjection(async () => {
      await ratingIntentQueues.current.get(id)?.whenIdle();
      await Promise.all([...pinIntentQueues.current.values()].map(queue => queue.whenIdle()));
      return getTitleDetailPinSnapshot(id, { pinContext, tag });
    }, snapshot => {
      loadGeneration.current++;
      setItem(snapshot.item);
      if (!snapshot.progressReadError) setProgress(snapshot.progress ?? null);
      setProgressError(snapshot.progressReadError ?? null);
      setLoading(false);
      if (snapshot.item) ratingIntentQueues.current.get(id)?.reconcileConfirmed({ value: snapshot.item.personalRating, updatedAt: snapshot.item.updatedAt });
      if (!notesDraftDirty.current) {
        const persisted = snapshot.item?.notes ?? "";
        notesDraft.current = persisted; setNotes(persisted);
      }
      setEffectivePinContext(snapshot.context);
      setPinnedAt(snapshot.pinnedAt);
      // Notes drafts and personal intent queues are deliberately retained.
    }, ids => ids.includes(id));
  }, [id, pinContext, tag]);

  const displayItem = item ? presentSavedTitle(item, languages) : null;
  const pinContextLabel = effectivePinContext
    ? titleDetailPinContextLabel(effectivePinContext)
    : "Biblioteca";

  const showPinWriteError = useCallback((contextLabel: string) => {
    const message = `No se pudo cambiar el pin en ${contextLabel}. Se restauró el último estado confirmado.`;
    Alert.alert("Error al fijar", message);
  }, []);

  const requestPersonalRating = useCallback((next: PersonalRating) => {
    if (!item) return Promise.resolve(false);
    const savedTitleId = item.id;
    const intent = ratingIntentQueues.current.get(savedTitleId) ??
      new PersonalRatingIntentQueue({
        value: item.personalRating,
        updatedAt: item.updatedAt,
      });
    ratingIntentQueues.current.set(savedTitleId, intent);
    if (next === intent.getLatest()) return Promise.resolve(true);

    const isVisible = () =>
      visibleTitleId.current === savedTitleId && !deletedTitleIds.current.has(savedTitleId);
    setRatingError(null);
    setRatingPending(true);
    return intent.request(next, (value) => setPersonalRating(savedTitleId, value), {
      onOptimistic: (value) => {
        if (!isVisible()) return;
        setItem((current) => current?.id === savedTitleId
          ? { ...current, personalRating: value }
          : current);
      },
      onConfirmed: ({ confirmed, latest }) => {
        if (!isVisible()) return;
        setItem((current) => current?.id === savedTitleId
          ? applyPersonalRatingConfirmation(current, { confirmed, latest })
          : current);
      },
      onRollback: (confirmed) => {
        if (!isVisible()) return;
        setItem((current) => current?.id === savedTitleId
          ? applyPersonalRatingRollback(current, confirmed)
          : current);
      },
      onError: (error) => {
        console.error("No se pudo guardar la puntuación personal.", error);
        if (!isVisible()) return;
        setRatingError("No se pudo guardar tu puntuación. Se restauró el último valor confirmado.");
      },
    }).then(() => {
      if (isVisible()) setRatingPending(intent.isPending());
      return isVisible() && intent.getConfirmed().value === next;
    });
  }, [item]);

  const adjustPersonalRating = (delta: number) => {
    setRatingDraft(draft => {
      if (!draft) return draft;
      const next = (draft.value ?? INITIAL_PERSONAL_RATING) + delta;
      return next >= PERSONAL_RATING_MIN && next <= PERSONAL_RATING_MAX ? { value: next } : draft;
    });
  };

  function closeRatingEditor() {
    setRatingDraft(null);
    setQuickTarget(false);
    setSection(ratingOrigin.current);
    requestAnimationFrame(() => {
      const trigger = ratingTrigger.current;
      if (!trigger) return;
      trigger.focus();
      if (Platform.OS !== "web") {
        const handle = findNodeHandle(trigger);
        if (handle != null) AccessibilityInfo.setAccessibilityFocus(handle);
      }
    });
  }

  async function saveRatingDraft() {
    if (!ratingDraft || ratingSaveLock.current) return;
    ratingSaveLock.current = true;
    try {
      if (await requestPersonalRating(ratingDraft.value)) closeRatingEditor();
    } finally {
      ratingSaveLock.current = false;
    }
  }

  const togglePin = useCallback(() => {
    if (!item || !effectivePinContext || !pinReady) return;
    const context = effectivePinContext;
    const contextKey = titleDetailPinContextKey(item.id, context);
    const intent =
      pinIntentQueues.current.get(contextKey) ?? new ContextualPinIntentQueue(pinnedAt);
    pinIntentQueues.current.set(contextKey, intent);
    const nextPinnedAt = intent.getLatest() === null ? Date.now() : null;

    const updateVisibleState = (next: number | null) => {
      if (visiblePinContextKey.current !== contextKey) return;
      setPinnedAt(next);
    };

    void intent.request(
      nextPinnedAt,
      (next) => setTitlePinState(item.id, context, next),
      {
        onOptimistic: updateVisibleState,
        onRollback: updateVisibleState,
        onError: (error) => {
          console.error(`No se pudo cambiar el pin en ${titleDetailPinContextLabel(context)}.`, error);
          if (visiblePinContextKey.current === contextKey) {
            showPinWriteError(titleDetailPinContextLabel(context));
          }
        },
      }
    );
  }, [effectivePinContext, item, pinReady, pinnedAt, showPinWriteError]);

  const headerTitle = useMemo(() => {
    const t = item?.title ?? "Título";
    return t.length > 28 ? t.slice(0, 28) + "…" : t;
  }, [item]);

  const tmdbHref = useMemo(() => {
    if (!item) return null;
    const reference = findUnambiguousTmdbReference(item);
    return reference
      ? `/tmdb/${reference.resourceNamespace}/${reference.externalId}`
      : null;
  }, [item]);

  const save = useCallback(
    async (patch: SavedTitleMetadataPatch) => {
      if (!item) return;
      const savedTitleId = item.id;
      await ratingIntentQueues.current.get(savedTitleId)?.whenIdle();
      const updated = await updateSavedTitleMetadata(savedTitleId, patch);
      if (patch.tags) await load({ preserveNotesDraft: true });
      else if (visibleTitleId.current === savedTitleId) {
        const ratingQueue = ratingIntentQueues.current.get(savedTitleId);
        setItem((current) => current?.id === savedTitleId
          ? {
              ...updated,
              personalRating: ratingQueue
                ? ratingQueue.getLatest()
                : updated.personalRating,
              updatedAt: Math.max(current.updatedAt, updated.updatedAt),
            }
          : current);
      }
    },
    [item, load]
  );

  const setStatus = useCallback(
    async (status: TitleStatus, fromDate = false) => {
      if (!item || statusSaveLock.current) return;
      statusSaveLock.current = true; setSavingStatus(true);
      try {
        if (!bindings && (status === "done" || item.status === "done")) {
          const expected = await getSavedTitleCompletion(item.id);
          if (visibleTitleId.current !== item.id) return;
          if (!expected || expected.status !== item.status) throw new Error("El estado cambió. Volvé a abrir la edición.");
          if (status === "done" || expected.completedOn) {
            setCompletionDraft({ id: item.id, expected, status, fromDate });
            return;
          }
          const confirmed = await editSavedTitleCompletion(item.id, { expected, status });
          setItem(current => current?.id === item.id && current.updatedAt <= confirmed.updatedAt ?
            { ...current, status: confirmed.status, updatedAt: confirmed.updatedAt } : current);
          return;
        }
        await save({ status });
      } catch (e: any) {
        Alert.alert("Error", e?.message ?? "No se pudo guardar el estado.");
      } finally { statusSaveLock.current = false; setSavingStatus(false); }
    },
    [item, bindings, save]
  );

  async function confirmCompletion(id: string, edit: CompletionEdit) {
    const confirmed = await editSavedTitleCompletion(id, edit);
    if (visibleTitleId.current !== id) return;
    setCompletion({ id, value: confirmed });
    setItem(current => current?.id === id && current.updatedAt <= confirmed.updatedAt ?
      { ...current, status: confirmed.status, updatedAt: confirmed.updatedAt } : current);
  }

  const saveNotes = useCallback(async () => {
    if (!item || notesLock.current) return;
    notesLock.current = true;
    setNotesPending(true);
    try {
      const confirmed = notes.trim() ? notes : null;
      await save({ notes: confirmed });
      notesDraft.current = confirmed ?? "";
      setNotes(confirmed ?? "");
      notesDraftDirty.current = false;
      setDirtyNotes(false);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "No se pudieron guardar las notas.");
    } finally {
      notesLock.current = false;
      setNotesPending(false);
    }
  }, [item, notes, save]);

  const addTag = useCallback(async () => {
    if (!item) return;
    const t = newTag.trim();
    if (!t) return;

    const exists = tags.some((x) => x.toLowerCase() === t.toLowerCase());
    if (exists) {
      setTagHint("Esa etiqueta ya existe.");
      setNewTag("");
      return;
    }

    try {
      await save({ tags: [t, ...tags] });
      setNewTag("");
      setTagHint(`Etiqueta agregada: ${t}`);
      setTimeout(() => setTagHint(null), 1200);
    } catch (e: any) {
      Alert.alert("Error", e?.message ?? "No se pudo agregar la etiqueta.");
    }
  }, [item, newTag, save, tags]);

  const removeTag = useCallback(
    async (tag: string) => {
      if (!item) return;
      try {
        await save({ tags: tags.filter((x) => x !== tag) });
        setTagHint(`Etiqueta borrada: ${tag}`);
        setTimeout(() => setTagHint(null), 1200);
      } catch (e: any) {
        Alert.alert("Error", e?.message ?? "No se pudo borrar la etiqueta.");
      }
    },
    [item, save, tags]
  );

  const doDelete = useCallback(async () => {
    if (!item) return;
    const savedTitleId = item.id;
    await ratingIntentQueues.current.get(savedTitleId)?.whenIdle();
    deletedTitleIds.current.add(savedTitleId);
    try {
      await deleteSavedTitle(savedTitleId);
      visibleTitleId.current = null;
      router.back();
    } catch (error) {
      deletedTitleIds.current.delete(savedTitleId);
      throw error;
    }
  }, [item, router]);

  const confirmDelete = useCallback(() => {
    if (!item) return;

    if (Platform.OS === "web") {
      const ok = window.confirm("¿Seguro que querés borrar este título?");
      if (ok) void doDelete();
      return;
    }

    Alert.alert("Borrar", "¿Seguro que querés borrar este título?", [
      { text: "Cancelar", style: "cancel" },
      { text: "Borrar", style: "destructive", onPress: () => void doDelete() },
    ]);
  }, [doDelete, item]);

  const visibilityUnknown=!mediaReady;
  const blocked=!!item&&item.id===id&&!savedContentVisible(item,preference.value.hideSensitive)&&revealed!==accessKey;
  if(visibilityUnknown||(!loading&&blocked))return <>
    {!bindings&&<Stack.Screen options={{title:"Contenido oculto",headerRight:()=>null}}/>}
    <SensitiveContentNotice pending={visibilityUnknown} error={visibilityUnknown?mediaError:null} onReveal={()=>setRevealed(accessKey)} onBack={()=>{
      if(router.canGoBack?.()===false){if(router.replace)router.replace("/(tabs)/biblioteca");else router.push("/(tabs)/biblioteca");}
      else router.back();
    }} onRetry={retryMedia}/>
  </>;
  if ((loading && !item) || (!!item && item.id !== id)) {
    return (
      <>
      {!bindings&&<Stack.Screen options={{title:"Título",headerRight:()=>null}}/>}
      <View style={{ flex: 1, padding: 16, justifyContent: "center", gap: 10, backgroundColor: theme.global.background }}>
        <ActivityIndicator color={theme.global.accent} />
        <Text style={{ color: theme.global.textSecondary, textAlign: "center" }}>Cargando…</Text>
      </View>
      </>
    );
  }

  if (!item) {
    return (
      <>
        {!bindings && <Stack.Screen
          options={{
            title: "Título",
          }}
        />}
        <View style={{ flex: 1, padding: 16, gap: 10, backgroundColor: theme.global.background }}>
          <Text style={{ color: theme.global.textPrimary, fontWeight: "900", fontSize: 18 }}>
            No encontrado
          </Text>
          <Text style={{ color: theme.global.textSecondary }}>
            Este ítem no existe (o fue borrado).
          </Text>
          <Pressable
            accessibilityRole="button"
            focusable
            onPress={() => router.back()}
            style={{
              minHeight: 44,
              padding: 12,
              borderRadius: 12,
              backgroundColor: theme.global.surface,
              borderWidth: 1,
              borderColor: theme.global.border,
              alignItems: "center",
            }}
          >
            <Text style={{ color: theme.global.textPrimary, fontWeight: "900" }}>Volver</Text>
          </Pressable>
        </View>
      </>
    );
  }

  const openCollections = () => router.push({ pathname: "/organize/collections/title", params: { itemId: item.id } });
  return (
    <>
      {!bindings && <Stack.Screen
        options={{
          title: headerTitle,
          headerRight: () =>
            tmdbHref ? (
              <Pressable
                accessibilityLabel="Abrir este título en TMDB"
                accessibilityRole="button"
                focusable
                onPress={() => router.push(tmdbHref)}
                style={{
                  marginEnd: space.sm,
                  minHeight: 44,
                  justifyContent: "center",
                  paddingVertical: 6,
                  paddingHorizontal: 10,
                  borderRadius: 10,
                  backgroundColor: theme.global.surface,
                  borderWidth: 1,
                  borderColor: theme.global.border,
                }}
              >
                <Text style={{ color: theme.global.textPrimary, fontWeight: "900" }}>TMDB</Text>
              </Pressable>
            ) : null,
        }}
      />}

      <ScrollView
        ref={scroll}
        style={{ backgroundColor: theme.global.background }}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          alignSelf: "center",
          gap: space.md,
          maxWidth: 800,
          padding: space.lg,
          paddingLeft: space.lg + insets.left,
          paddingRight: space.lg + insets.right,
          paddingBottom: 16 + (Platform.OS === "web" ? 0 : insets.bottom),
          width: "100%",
        }}
      >
        <TitleDetailHeader cacheOnly={localOpening} identity={item.id} {...savedMediaPresentation(item)} posterUrl={item.posterUrl}
          title={displayItem?.title ?? item.title} subtitle={`${mediaClassificationLabel(item)} · ${mediaYearLabel(item.medium)}: ${item.year ?? "Sin fecha"}`}
          genres={item.genres} fallbackLabel={displayItem && titleFallbackLabel(displayItem.resolvedTitle)} />
        {!bindings && manualEditable && <Pressable accessibilityRole="button"
          onPress={() => router.push({ pathname: "/manual-entry", params: { id: item.id } })}
          style={{ minHeight: 44, justifyContent: "center", padding: 12, borderRadius: 12, backgroundColor: theme.global.surfaceSecondary }}>
          <Text style={{ color: theme.global.textPrimary, fontWeight: "700" }}>Editar título</Text>
        </Pressable>}

        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <View style={{ flexGrow: 1, flexBasis: 140, minWidth: 0 }}><OptionMenu anchorRef={statusTrigger} stretch title="Estado" label={titleStatusLabel(item.status, item.medium)} accessibilityLabel={`Cambiar estado: ${titleStatusLabel(item.status, item.medium)}`} icon="chevron-down"
            options={STATUS_VALUES.map(value => ({ label: titleStatusLabel(value, item.medium), selected: item.status === value, disabled: savingStatus,
              onPress: () => { if (item.status !== value) void setStatus(value); } }))} /></View>
          <OrganizationButton label={item.personalRating == null ? "Calificar" : formatPersonalRating(item.personalRating)} accessibilityLabel={item.personalRating == null ? "Calificar" : `Puntuación personal: ${formatPersonalRating(item.personalRating)} de 10`} icon="star-outline" buttonRef={ratingTrigger} onPress={() => openRating()} />
          {!bindings && <OrganizationButton label="Colecciones del título" icon="folder-outline" iconOnly
            onPress={openCollections} />}
        </View>
        {!bindings && item.status === "done" && <OrganizationButton buttonRef={dateTrigger} icon="calendar-outline"
          label={completion?.id === item.id && completion.value.completedOn
            ? `Finalización: ${civilDateLabel(completion.value.completedOn)}` : "Fecha de finalización"}
          accessibilityLabel="Editar fecha de finalización" disabled={savingStatus} onPress={() => void setStatus("done", true)} />}
        {completionDraft?.id === item.id && <CompletionDatePanel expected={completionDraft.expected} status={completionDraft.status}
          triggerRef={completionDraft.fromDate ? dateTrigger : statusTrigger} onClose={() => setCompletionDraft(null)}
          onSave={edit => confirmCompletion(item.id, edit)} />}
        <DetailSections value={section} onChange={value => { setQuickTarget(false); setSection(value); }} personal />
        <View aria-hidden={section !== "summary"} accessibilityElementsHidden={section !== "summary"} importantForAccessibility={section === "summary" ? "auto" : "no-hide-descendants"}
          style={{ gap: space.md, display: section === "summary" ? "flex" : "none" }}>
        <GranularPreview key={`granular-preview:${item.id}`} item={item} isolated={!!bindings} active={focused && section === "summary"} />
        {!bindings&&focused&&section==="summary"&&<MangaDexLink key={item.id} item={item}/>}

        {!item.overview?.trim() && (bindings || !granularTitleEligible(item)) && <EmptyDetailSummary />}
        {item.overview?.trim() && <Card>
          <Text accessibilityRole="header" style={[type.title, { color: theme.global.textPrimary }]}>Sinopsis</Text>
          <Text style={{ color: theme.global.textSecondary }}>{item.overview}</Text>
        </Card>}
        </View>
        <View aria-hidden={section !== "personal"} accessibilityElementsHidden={section !== "personal"} importantForAccessibility={section === "personal" ? "auto" : "no-hide-descendants"}
          style={{ gap: space.md, display: section === "personal" ? "flex" : "none" }}>
        {(bindings || !granularTitleEligible(item)) && <PersonalProgressSection key={`personal-progress:${item.id}`} itemId={item.id} active={focused && section === "personal"} classification={item} progress={progress?.itemId === item.id ? progress : null} loading={loading} readError={progressError}
          save={bindings ? (intent => bindings.setPersonalProgress ? bindings.setPersonalProgress(intent) : Promise.reject(new Error("Guardado de progreso TEST no configurado."))) : savePersonalProgress}
          onConfirmed={setProgress} onRetry={() => {
            const generation = ++loadGeneration.current;
            void getTitleDetailPinSnapshot(item.id, { pinContext, tag }).then(snapshot => {
              if (generation !== loadGeneration.current) return;
              if (!snapshot.progressReadError) setProgress(snapshot.progress ?? null);
              setProgressError(snapshot.progressReadError ?? null); setItem(snapshot.item); setLoading(false);
            }).catch(error => { if (generation === loadGeneration.current) { setProgressError(error); setLoading(false); } });
          }} />}
        <Card>
          {pinReady ? (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: pinnedAt !== null }}
              focusable
              onPress={togglePin}
              style={({ pressed }) => ({
                alignItems: "center",
                backgroundColor: pinnedAt === null ? theme.global.accent : theme.global.surfaceSecondary,
                borderColor: pinnedAt === null ? theme.global.accent : theme.global.borderStrong,
                borderRadius: 12,
                borderWidth: 1,
                justifyContent: "center",
                minHeight: 44,
                opacity: pressed ? 0.78 : 1,
                paddingHorizontal: 14,
                paddingVertical: 10,
              })}
            >
              <Text
                style={{
                  color: pinnedAt === null ? theme.global.onAccent : theme.global.textPrimary,
                  fontWeight: "900",
                }}
              >
                {pinnedAt === null
                  ? `Fijar en ${pinContextLabel}`
                  : `Desfijar de ${pinContextLabel}`}
              </Text>
            </Pressable>
          ) : (
            <View style={{ gap: 10 }}>
              <Text style={{ color: theme.global.textSecondary }}>
                {pinReadError ?? "Cargando estado de fijado…"}
              </Text>
              {pinReadError ? (
                <Pressable
                  accessibilityRole="button"
                  focusable
                  onPress={() => void load()}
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
                    paddingVertical: 10,
                  })}
                >
                  <Text style={{ color: theme.global.textPrimary, fontWeight: "900" }}>Reintentar</Text>
                </Pressable>
              ) : null}
            </View>
          )}
        </Card>

        {/* Puntuaciones */}
        <Card>
          <View
            style={{
              flexDirection: windowWidth < 390 ? "column" : "row",
              gap: 16,
            }}
          >
            <View style={{ flex: 1, gap: 4 }}>
              <View ref={ratingTarget} collapsable={false} accessible accessibilityRole="header" accessibilityLabel="Tu puntuación" tabIndex={-1}><Text style={[type.title, { color: theme.global.textPrimary }]}>Tu puntuación</Text></View>
              <Text
                accessibilityLabel={item.personalRating === null
                  ? "Mi puntuación: sin calificar"
                  : `Mi puntuación: ${formatPersonalRating(item.personalRating)} de 10`}
                style={{ color: theme.global.textPrimary, fontSize: 26, fontWeight: "900" }}
              >
                {item.personalRating === null
                  ? "Sin calificar"
                  : `${formatPersonalRating(item.personalRating)} / 10`}
              </Text>
            </View>
            <PublicRating value={savedMediaPresentation(item).rating} />
          </View>

          {!ratingDraft ? (
            <OrganizationButton label={item.personalRating == null ? "Calificar" : "Editar puntuación"}
              accessibilityLabel="Editar mi puntuación" onPress={() => openRating()} />
          ) : (
            <>
              <Text accessibilityLiveRegion="polite" style={{ color: theme.global.textPrimary }}>
                Borrador: {ratingDraft.value == null ? "Sin calificar" : formatPersonalRating(ratingDraft.value)}
              </Text>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {([
                  { delta: -10, text: "−1.0", label: "Disminuir mi puntuación en 1.0" },
                  { delta: -1, text: "−0.1", label: "Disminuir mi puntuación en 0.1" },
                  { delta: 1, text: "+0.1", label: "Aumentar mi puntuación en 0.1" },
                  { delta: 10, text: "+1.0", label: "Aumentar mi puntuación en 1.0" },
                ] as const).map((control) => {
                  const next = (ratingDraft.value ?? INITIAL_PERSONAL_RATING) + control.delta;
                  const disabled = ratingPending || next < PERSONAL_RATING_MIN || next > PERSONAL_RATING_MAX;
                  return (
                    <Pressable
                      key={control.delta}
                      accessibilityLabel={control.label}
                      accessibilityRole="button"
                      accessibilityState={{ disabled }}
                      disabled={disabled}
                      focusable
                      onPress={() => adjustPersonalRating(control.delta)}
                      style={({ pressed }) => ({
                        alignItems: "center",
                        backgroundColor: theme.global.surfaceSecondary,
                        borderColor: theme.global.borderStrong,
                        borderRadius: 12,
                        borderWidth: 1,
                        flexGrow: 1,
                        justifyContent: "center",
                        minHeight: 44,
                        minWidth: 72,
                        opacity: disabled ? 0.4 : pressed ? 0.78 : 1,
                        paddingHorizontal: 12,
                        paddingVertical: 10,
                      })}
                    >
                      <Text style={{ color: theme.global.textPrimary, fontWeight: "900" }}>{control.text}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Pressable
                accessibilityLabel="Quitar mi puntuación"
                accessibilityRole="button"
                focusable
                disabled={ratingPending || ratingDraft.value == null}
                onPress={() => setRatingDraft({ value: null })}
                style={({ pressed }) => ({
                  alignItems: "center",
                  borderColor: theme.global.borderStrong,
                  borderRadius: 12,
                  borderWidth: 1,
                  justifyContent: "center",
                  minHeight: 44,
                  opacity: pressed ? 0.78 : 1,
                  paddingHorizontal: 14,
                  paddingVertical: 10,
                })}
              >
                <Text style={{ color: theme.global.textPrimary, fontWeight: "800" }}>Quitar puntuación</Text>
              </Pressable>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
                <OrganizationButton label="Guardar puntuación" variant="primary" disabled={ratingPending} onPress={() => void saveRatingDraft()} />
                <OrganizationButton label="Cancelar puntuación" variant="quiet" disabled={ratingPending} onPress={closeRatingEditor} />
              </View>
            </>
          )}
          {ratingPending ? (
            <Text accessibilityLiveRegion="polite" style={{ color: theme.global.textMuted }}>
              Guardando puntuación…
            </Text>
          ) : null}
          {ratingError ? (
            <Text accessibilityLiveRegion="assertive" style={{ color: theme.semantic.personalRatingErrorText,
              backgroundColor: theme.global.background, padding: space.sm, borderRadius: radius.control }}>
              {ratingError}
            </Text>
          ) : null}
        </Card>

        {!bindings && <OrganizationButton label="Añadir a colecciones" onPress={openCollections} />}

        {/* Etiquetas */}
        <Card>
          <View style={{ gap: 4 }}>
            <Text accessibilityRole="header" style={[type.title, { color: theme.global.textPrimary }]}>Etiquetas</Text>
            <Text style={{ color: theme.global.textMuted }}>Se guardan automáticamente al agregar o borrar.</Text>
            {!!tagHint && <Text style={{ color: theme.global.textSecondary, fontWeight: "800" }}>{tagHint}</Text>}
          </View>

          <View
            style={{
              alignItems: "center",
              flexDirection: windowWidth < 390 ? "column" : "row",
              gap: 10,
            }}
          >
            <TextInput
              value={newTag}
              accessibilityLabel="Nueva etiqueta"
              onChangeText={setNewTag}
              placeholder="Ej: Con: Martina"
              placeholderTextColor={theme.global.textMuted}
              onSubmitEditing={() => void addTag()}
              style={{
                flex: 1,
                minHeight: 44,
                width: windowWidth < 390 ? "100%" : undefined,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: 12,
                borderWidth: 1,
                borderColor: theme.global.borderStrong,
                backgroundColor: theme.global.inputBackground,
                color: theme.global.textPrimary,
              }}
              returnKeyType="done"
            />
            <Pressable
              accessibilityLabel="Agregar etiqueta"
              accessibilityRole="button"
              focusable
              onPress={() => void addTag()}
              style={{
                minHeight: 44,
                justifyContent: "center",
                width: windowWidth < 390 ? "100%" : undefined,
                paddingVertical: 10,
                paddingHorizontal: 14,
                borderRadius: 12,
                backgroundColor: theme.global.accent,
                borderWidth: 1,
                borderColor: theme.global.accent,
              }}
            >
              <Text style={{ color: theme.global.onAccent, fontWeight: "900" }}>Agregar</Text>
            </Pressable>
          </View>

          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {tags.length === 0 ? (
              <Text style={{ color: theme.global.textSecondary }}>Todavía no hay etiquetas.</Text>
            ) : (
              tags.map((t) => <TagPill key={t} tag={t} onRemove={() => void removeTag(t)} />)
            )}
          </View>
        </Card>

        {/* Notas */}
        <Card>
          <Text accessibilityRole="header" style={[type.title, { color: theme.global.textPrimary }]}>Notas</Text>

          <OrganizationInput
            label="Notas"
            editable={!notesPending}
            value={notes}
            onChangeText={(t) => {
              notesDraft.current = t;
              notesDraftDirty.current = true;
              setNotes(t);
              setDirtyNotes(true);
            }}
            placeholder="Escribí una nota…"
            multiline
            style={{
              minHeight: 104,
              textAlignVertical: "top",
            }}
          />

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ disabled: !dirtyNotes || notesPending }}
            focusable
            onPress={() => void saveNotes()}
            disabled={!dirtyNotes || notesPending}
            style={{
              minHeight: 44,
              justifyContent: "center",
              paddingVertical: 12,
              borderRadius: 12,
              backgroundColor: dirtyNotes ? theme.global.accent : theme.semantic.disabledSurface,
              alignItems: "center",
            }}
          >
            <Text style={{ color: dirtyNotes ? theme.global.onAccent : theme.semantic.disabledText, fontWeight: "900" }}>
              {notesPending ? "Guardando notas…" : dirtyNotes ? "Guardar notas" : "Sin cambios"}
            </Text>
          </Pressable>

          {dirtyNotes && <OrganizationButton label="Cancelar notas" variant="quiet" disabled={notesPending} onPress={() => {
            const persisted = item.notes ?? "";
            notesDraft.current = persisted; notesDraftDirty.current = false;
            setNotes(persisted); setDirtyNotes(false);
          }} />}
          <Text style={{ color: theme.global.textMuted }}>
            {formattedUpdatedAt
              ? `Actualizado: ${formattedUpdatedAt}`
              : "Fecha de actualización no disponible."}
          </Text>
        </Card>

        </View>
        <View aria-hidden={section !== "information"} accessibilityElementsHidden={section !== "information"} importantForAccessibility={section === "information" ? "auto" : "no-hide-descendants"}
          style={{ gap: space.md, display: section === "information" ? "flex" : "none" }}>
        <EditorialDetails rows={savedEditorialRows(item)} summary={item.overview} />

        {localKitsuSources(item.providerReferences, Platform.OS).map(source => <View key={source.reference.externalId} style={{ gap: 8 }}>
          <Text style={{ color: theme.global.textSecondary }}>{source.label}</Text>
          {source.destination && !bindings && <Pressable accessibilityRole="button" onPress={() => router.push(source.destination!)} style={{ minHeight: 44, justifyContent: "center" }}>
            <Text style={{ color: theme.global.textPrimary }}>Ver en Kitsu</Text></Pressable>}
        </View>)}
        {localMangaUpdatesSources(item.providerReferences, Platform.OS).map(source => (
          <View key={source.reference.externalId} style={{ gap: 8 }}>
            <Text style={{ color: theme.global.textSecondary }}>{source.label}</Text>
            {source.destination && !bindings && <Pressable accessibilityRole="button" accessibilityLabel="Abrir esta obra en MangaUpdates"
              onPress={() => { if (source.destination) router.push(source.destination); }} style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={{ color: theme.global.textPrimary }}>Ver en MangaUpdates</Text>
            </Pressable>}
            <Pressable accessibilityRole="link" accessibilityLabel="Abrir el sitio oficial de MangaUpdates"
              onPress={() => { void Linking.openURL(source.providerUrl).catch(() => Alert.alert("MangaUpdates", "No pudimos abrir el sitio de la fuente.")); }}
              style={{ minHeight: 44, justifyContent: "center" }}>
              <Text style={{ color: theme.global.textPrimary }}>Sitio de MangaUpdates</Text>
            </Pressable>
          </View>
        ))}
        <SavedMetadataRefresh claimAutomaticOpening={claimAutomaticOpening} key={`refresh:${item.id}`} item={item} enabled={!bindings || !!bindings.metadataRefreshService} service={bindings?.metadataRefreshService} />
        {(!bindings || bindings.selectMetadataSource) && <MetadataSourceSelector key={`source:${item.id}`} item={item} select={bindings?.selectMetadataSource ?? selectMetadataSource} />}

        </View>
        {section === "personal" && <Pressable
          accessibilityRole="button"
          focusable
          onPress={confirmDelete}
          style={{
            minHeight: 44,
            justifyContent: "center",
            paddingVertical: 14,
            borderRadius: radius.card,
            backgroundColor: theme.semantic.dangerSurface,
            alignItems: "center",
            borderWidth: 1,
            borderColor: theme.semantic.dangerBorder,
          }}
        >
          <Text style={{ color: theme.semantic.onDangerSurface, fontWeight: "900" }}>Borrar</Text>
        </Pressable>}
      </ScrollView>
    </>
  );
}
