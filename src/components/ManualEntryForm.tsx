import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { manualDuplicateCandidates, validateManualContent, type ManualContentInput } from "../core/manualContentEntry";
import { isMediaClassification, type MediaContentFamily, type MediaMedium, type MediaPrimaryFormat } from "../core/mediaClassification";
import type { SavedTitleWithProviderReferences } from "../core/savedTitle";
import { OrganizationButton, OrganizationInput, OrganizationText } from "./organization/OrganizationUI";
import { space } from "../theme/presentation";
import { useAppTheme } from "../theme/AppThemeProvider";
import { ManualProgressDecisionRequired, type ManualProgressDecision } from "../storage/manualContentEntries";

type Services = {
  get(id: string): Promise<SavedTitleWithProviderReferences | null>;
  eligible(id: string): Promise<boolean>;
  list(): Promise<SavedTitleWithProviderReferences[]>;
  save(input: ManualContentInput, id?: string, progressDecision?: ManualProgressDecision): Promise<string>;
  inspect(id: string): void; done(id: string): void; cancel(): void;
  linkExisting?(id: string): Promise<void>;
};
const media: [MediaMedium, string][] = [["audiovisual", "Película, serie o video"], ["comic", "Cómic"], ["literature", "Literatura"]];
const families: [MediaContentFamily, string][] = [[null, "Sin especificar"], ["anime", "Anime"], ["manga", "Manga"], ["manhwa", "Manhwa"], ["manhua", "Manhua"]];
const formats: [MediaPrimaryFormat, string][] = [[null, "Sin especificar"], ["movie", "Película"], ["tv", "Serie"], ["ova", "OVA"], ["ona", "ONA"], ["special", "Especial"], ["music", "Video musical"], ["webtoon", "Webtoon"], ["one-shot", "One-shot"], ["novel", "Novela"], ["light-novel", "Novela ligera"]];

export function ManualEntryForm({ id, services }: { id?: string; services: Services }) {
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const [title, setTitle] = useState("");
  const [medium, setMedium] = useState<MediaMedium | null>(null);
  const [contentFamily, setFamily] = useState<MediaContentFamily>(null);
  const [primaryFormat, setFormat] = useState<MediaPrimaryFormat>(null);
  const [year, setYear] = useState("");
  const [overview, setOverview] = useState("");
  const [loading, setLoading] = useState(!!id);
  const [loadError, setLoadError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [candidates, setCandidates] = useState<SavedTitleWithProviderReferences[] | null>(null);
  const [progressConflict, setProgressConflict] = useState<ManualProgressDecisionRequired | null>(null);
  const lock = useRef(false);
  const confirmedId = useRef<string | null>(null);
  // The screen stays mounted while a candidate detail is pushed, retaining the draft.
  useEffect(() => {
    if (!id) return;
    let active = true;
    setLoading(true); setLoadError(false); setError(null);
    void (async () => {
      try {
        const item = await services.get(id);
        if (!item || !await services.eligible(id)) throw new Error("Este título no permite edición manual.");
        if (!active) return;
        setTitle(item.title); setMedium(item.medium); setFamily(item.contentFamily); setFormat(item.primaryFormat);
        setYear(item.year == null ? "" : String(item.year)); setOverview(item.overview ?? "");
      } catch (e) {
        if (active) { setError(e instanceof Error ? e.message : "No se pudo cargar el título."); setLoadError(true); }
      } finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
    // Services are bound by the route; a render must never reload over a draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, retry]);

  const changed = () => { setCandidates(null); setError(null); setProgressConflict(null); };
  async function linkExisting(itemId: string) {
    if (lock.current || !services.linkExisting) return;
    lock.current=true;setBusy(true);setError(null);
    try { await services.linkExisting(itemId); services.done(itemId); }
    catch(e) { setError(e instanceof Error ? e.message : "No se pudo vincular. Tu borrador sigue acá."); }
    finally { lock.current=false;setBusy(false); }
  }
  const save = async (separate = false, progressDecision?: ManualProgressDecision) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(null);
    try {
      if (confirmedId.current) { services.done(confirmedId.current); return; }
      if (!medium) throw new Error("Elegí qué tipo de contenido vas a agregar.");
      if (year.trim() && !/^\d+$/.test(year.trim())) throw new Error("El año debe ser un entero entre 1 y 9999.");
      const input = validateManualContent({ title, medium, contentFamily, primaryFormat,
        year: year.trim() ? Number(year.trim()) : null, overview: overview.trim() ? overview : null });
      if (!separate) {
        const matches = manualDuplicateCandidates(await services.list(), input.title, input.year, id);
        if (matches.length) { setCandidates(matches); return; }
      }
      const savedId = await services.save(input, id, progressDecision);
      confirmedId.current = savedId;
      services.done(savedId);
    } catch (e) {
      setProgressConflict(e instanceof ManualProgressDecisionRequired ? e : null);
      setError(e instanceof Error ? e.message : "No se pudo guardar. Tu borrador sigue acá.");
    }
    finally { lock.current = false; setBusy(false); }
  };
  const button = (label: string, action: () => void, selected?: boolean, key = label) =>
    <OrganizationButton key={key} label={label} disabled={busy} selected={selected} onPress={action} />;
  const text = { color: theme.global.textPrimary };
  const incompatible = medium !== null && !isMediaClassification({ medium, contentFamily, primaryFormat });
  return <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: theme.global.background }}
    contentContainerStyle={{ width: "100%", maxWidth: 640, alignSelf: "center", padding: space.lg, paddingBottom: space.xl + insets.bottom, gap: space.lg }}>
    {loading ? <ActivityIndicator accessibilityLabel="Cargando título" /> : !loadError && <>
      <OrganizationInput label="Título obligatorio" editable={!busy} value={title} onChangeText={v => { changed(); setTitle(v); }} />
      <OrganizationText heading>Tipo de contenido *</OrganizationText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{media.map(([value, label]) => button(label, () => { changed(); setMedium(value); }, value === medium))}</View>
      {medium && <>
        <OrganizationText heading>Estilo (opcional)</OrganizationText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{families.filter(([value]) => value === contentFamily || isMediaClassification({ medium, contentFamily: value, primaryFormat: null })).map(([value, label]) => button(label, () => { changed(); setFamily(value); }, value === contentFamily))}</View>
        <OrganizationText heading>Formato (opcional)</OrganizationText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{formats.filter(([value]) => value === primaryFormat || isMediaClassification({ medium, contentFamily: null, primaryFormat: value })).map(([value, label]) => button(label, () => { changed(); setFormat(value); }, value === primaryFormat))}</View>
        {incompatible && <Text accessibilityRole="alert" style={text}>El tipo elegido no es compatible con el estilo o formato anterior. Revisá ambos; podés elegir «Sin especificar».</Text>}
      </>}
      <OrganizationInput label="Año opcional" keyboardType="number-pad" editable={!busy} value={year} onChangeText={v => { changed(); setYear(v); }} />
      <OrganizationInput label="Resumen opcional" multiline editable={!busy} style={{ minHeight: 100, textAlignVertical: "top" }} value={overview} onChangeText={v => { changed(); setOverview(v); }} />
      {candidates && <View style={{ gap: 8 }}>
        <Text accessibilityRole="alert" style={text}>Ya hay títulos parecidos en tu biblioteca. Podés revisarlos y volver con este borrador, o guardar por separado.</Text>
        {candidates.map(item => button(`Ver ${item.title}${item.year == null ? "" : ` (${item.year})`}`, () => services.inspect(item.id), false, item.id))}
        {services.linkExisting && candidates.map(item => button(`Vincular con ${item.title}${item.year == null ? "" : ` (${item.year})`}`, () => { void linkExisting(item.id); }, false, `link-${item.id}`))}
        {button(id ? "Guardar cambios igualmente" : "Crear por separado", () => { void save(true); })}
      </View>}
      <OrganizationButton label={busy ? "Guardando…" : confirmedId.current ? "Abrir título guardado" : "Guardar"} variant="primary" disabled={busy} onPress={() => void save()} />
      {progressConflict && <View style={{ gap: 8 }}>
        <Text accessibilityRole="alert" style={text}>El progreso existente no corresponde a la nueva clasificación. Conservarlo mantiene su numeración original; restablecerlo lo deja sin posición. No cambia el estado personal.</Text>
        {button("Cancelar decisión y seguir editando", () => { setProgressConflict(null); setError(null); })}
        {button("Conservar progreso y guardar", () => { void save(true, { action: "preserve", expected: progressConflict.progress, expectedClassification: progressConflict.classification }); })}
        {button("Restablecer progreso y guardar", () => { void save(true, { action: "reset", expected: progressConflict.progress, expectedClassification: progressConflict.classification }); })}
      </View>}
    </>}
    {error && <Text accessibilityRole="alert" style={text}>{error}</Text>}
    {loadError && button("Reintentar carga", () => setRetry(v => v + 1))}
    <OrganizationButton label="Cancelar" variant="quiet" disabled={busy} onPress={services.cancel} />
  </ScrollView>;
}
