import React, { useEffect, useMemo, useRef, useState } from "react";
import { FlatList, Platform, Pressable, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, space, type } from "../../theme/presentation";
import { getConsumptionHistoryService } from "../../application/consumptionHistoryService";
import type { ConsumptionCategory, ConsumptionFilters, ConsumptionPeriod } from "../../core/consumptionHistory";
import { calendarDayLabel, calendarMonth, shiftCalendarMonth } from "../../core/releaseCalendarPresentation";
import { localCivilDay } from "../../core/granularCoverage";
import { CalendarButton } from "../calendar/ReleaseCalendarUI";
import { ActionPanel } from "../ActionPanel";
import { OrganizationButton, OrganizationError, OrganizationInput, OrganizationText } from "../organization/OrganizationUI";
import { useMediaLanguages } from "../browsing/useMediaLanguages";

type Service = Awaited<ReturnType<typeof getConsumptionHistoryService>>;
type Page = Awaited<ReturnType<Service["page"]>>;
type Stats = Awaited<ReturnType<Service["stats"]>>;
type Record = Page["records"][number];
type Work = Awaited<ReturnType<Service["works"]>>[number];
type Row = { key: string; day: string } | { key: string; record: Record };
type ReturnAnchor = { scopeKey: string; loadedKey: string; keys: string[]; ordinal: number };
const recordKey = (record: Record) => `${record.kind}-${record.id}`;

const categories = {
  movie: "Películas", tv: "Series", anime: "Anime", manga: "Manga", manhwa: "Manhwa", manhua: "Manhua", other: "Otros",
} satisfies { [Key in ConsumptionCategory]: string };
const sources: { [key: string]: string } = {
  completion: "Fecha personal", manual: "Tu lista", tmdb: "TMDB", kitsu: "Kitsu", mangadex: "MangaDex",
};
const metrics = { completion: "Finalizaciones", episode: "Marcas de episodios", chapter: "Marcas de capítulos", special: "Marcas de especiales" } as const;
const sourceKeys = Object.keys(sources);

function recordLabel(record: Record) {
  const position = record.position;
  if (record.kind === "completion") return "Obra finalizada";
  if (record.label) return record.label;
  if (position && "kind" in position) {
    const name = position.kind === "chapter" ? "Capítulo" : "Episodio";
    return position.number === null ? name : `${name} ${position.number}`;
  }
  switch (position?.mode) {
    case "chapter": return `Capítulo ${position.chapter}`;
    case "episode": return `Episodio ${position.episode}`;
    case "season-episode": return `Temporada ${position.season} · Episodio ${position.episode}`;
    case "special": return position.label;
    default: return "Especial";
  }
}

function HistoryEntry({ record, onOpen }: { record: Record; onOpen: () => void }) {
  const { theme } = useAppTheme();
  const label = recordLabel(record);
  const details = [...record.sources.map(source => sources[source] ?? source), ...(record.retired ? ["Unidad retirada"] : [])].join(" · ");
  return <Pressable testID={recordKey(record)} focusable accessibilityRole="button" accessibilityLabel={`Abrir ${record.title}, ${label}, ${details}`}
    onPress={onOpen} style={({ pressed }) => ({
      minHeight: 44, borderRadius: radius.card, padding: space.md, gap: space.xs,
      backgroundColor: theme.global.surface, borderWidth: 1, borderColor: theme.global.border,
      opacity: pressed ? 0.75 : 1,
    })}>
    <Text style={{ ...type.title, color: theme.global.textPrimary }}>{record.title}</Text>
    <Text style={{ ...type.body, color: theme.global.textPrimary }}>{label}</Text>
    <Text style={{ ...type.caption, color: theme.global.textSecondary }}>{details}</Text>
  </Pressable>;
}

function Statistics({ stats, all }: { stats: Stats; all: boolean }) {
  const { theme } = useAppTheme();
  const totals = Object.keys(metrics).map(kind => {
    const rows = stats.filter(row => row.kind === kind);
    return { kind: kind as keyof typeof metrics, total: rows.reduce((sum, row) => sum + row.total, 0),
      undated: rows.reduce((sum, row) => sum + row.undated, 0) };
  });
  const distribution = (Object.keys(categories) as ConsumptionCategory[]).flatMap(category => {
    const rows = stats.filter(row => row.category === category);
    if (!rows.length) return [];
    return [{ category, works: rows.find(row => row.kind === "completion")?.total ?? 0,
      marks: rows.filter(row => row.kind !== "completion").reduce((sum, row) => sum + row.total, 0) }];
  });
  const maxWorks = Math.max(1, ...distribution.map(row => row.works));
  const maxMarks = Math.max(1, ...distribution.map(row => row.marks));
  const bar = (value: number, max: number, color: string) => <View
    style={{ flex: 1, height: 5, borderRadius: radius.round, overflow: "hidden", backgroundColor: theme.global.surfaceSecondary }}>
    <View style={{ height: 5, width: `${100 * value / max}%`, backgroundColor: color }} />
  </View>;
  return <View style={{ gap: space.lg }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      {totals.map(metric => <View key={metric.kind} style={{
        flexGrow: 1, flexBasis: 145, minWidth: 0, backgroundColor: theme.global.surface,
        borderColor: theme.global.border, borderWidth: 1, borderRadius: radius.card, padding: space.md, gap: space.xs,
      }}>
        <Text style={{ ...type.control, color: theme.global.textSecondary }}>{metrics[metric.kind]}</Text>
        <Text style={{ ...type.screen, color: metric.kind === "completion" ? theme.global.accent : theme.global.textPrimary }}>{metric.total}</Text>
        {all && <Text style={{ ...type.caption, color: theme.global.textSecondary }}>Sin fecha: {metric.undated}</Text>}
      </View>)}
    </View>
    {distribution.length > 0 && <View style={{ gap: space.md, padding: space.lg, backgroundColor: theme.global.surface,
      borderRadius: radius.card, borderWidth: 1, borderColor: theme.global.border }}>
      <OrganizationText heading>Distribución por categoría</OrganizationText>
      {distribution.map(row => <View key={row.category} style={{ gap: space.xs }}>
        <OrganizationText>{categories[row.category]}</OrganizationText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          {bar(row.works, maxWorks, theme.global.accent)}
          <Text style={{ ...type.caption, color: theme.global.textSecondary }}>{row.works} {row.works === 1 ? "finalización" : "finalizaciones"}</Text>
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          {bar(row.marks, maxMarks, theme.global.textMuted)}
          <Text style={{ ...type.caption, color: theme.global.textSecondary }}>{row.marks} {row.marks === 1 ? "marca" : "marcas"}</Text>
        </View>
      </View>)}
    </View>}
  </View>;
}

function WorkPicker({ service, hideSensitive, onSelect, onClose, triggerRef }: {
  service: Service; hideSensitive: boolean; onSelect: (work?: Work) => void; onClose: () => void;
  triggerRef: React.RefObject<View | null>;
}) {
  const [search, setSearch] = useState("");
  const [result, setResult] = useState<{ key: string; works?: Work[] }>();
  const key = JSON.stringify([hideSensitive, search]);
  useEffect(() => {
    let active = true;
    const task = setTimeout(() => {
      void service.works(search, hideSensitive).then(works => {
        if (active) setResult({ key, works });
      }, () => { if (active) setResult({ key }); });
    }, 150);
    return () => { active = false; clearTimeout(task); };
  }, [service, search, hideSensitive, key]);
  return <ActionPanel centered title="Filtrar por obra" visible onClose={onClose} triggerRef={triggerRef}>
    <OrganizationInput label="Buscar obra guardada" value={search} onChangeText={setSearch} />
    <OrganizationButton label="Todas las obras" onPress={() => onSelect()} />
    {result?.key !== key ? <OrganizationText muted>Buscando…</OrganizationText> : !result.works ?
      <OrganizationError error="No se pudieron leer las obras guardadas." /> :
      result.works.length ? result.works.map(work => <OrganizationButton key={work.id} stretch label={work.title} onPress={() => onSelect(work)} />) :
        <OrganizationText muted>Sin coincidencias.</OrganizationText>}
  </ActionPanel>;
}

export function ConsumptionHistoryScreen() {
  const router = useRouter();
  const focused = useIsFocused();
  const { theme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const preferences = useMediaLanguages();
  const hideSensitive = preferences.preference.value.hideSensitive;
  const [service, setService] = useState<Service>();
  const [revision, setRevision] = useState(0);
  const [retry, setRetry] = useState(0);
  const [openError, setOpenError] = useState(false);
  const [tab, setTab] = useState<"history" | "stats">("history");
  const [undated, setUndated] = useState(false);
  const [range, setRange] = useState<ConsumptionPeriod["kind"]>("month");
  const [month, setMonth] = useState(() => shiftCalendarMonth(localCivilDay(new Date()), 0));
  const [filters, setFilters] = useState<ConsumptionFilters>({});
  const [work, setWork] = useState<{ value: Work; hideSensitive: boolean }>();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [workOpen, setWorkOpen] = useState(false);
  const [page, setPage] = useState<Page & { key: string }>();
  const [stats, setStats] = useState<{ key: string; value: Stats }>();
  const [errorKey, setErrorKey] = useState<string>();
  const workTrigger = useRef<View>(null);
  const pendingPage = useRef<symbol | null>(null);
  const list = useRef<FlatList<Row>>(null);
  const returnAnchor = useRef<ReturnAnchor | null>(null);
  const scrollRetries = useRef(0);
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const year = Number(month.slice(0, 4));
  const period: ConsumptionPeriod = useMemo(() => range === "all" ? { kind: "all" } : range === "year" ?
    { kind: "year", year } : { kind: "month", year, month: Number(month.slice(5, 7)) }, [range, month, year]);
  const visibleWork = work?.hideSensitive === hideSensitive ? work.value : undefined;
  const queryFilters = useMemo(() => ({ ...filters, itemId: visibleWork?.id, hideSensitive }), [filters, visibleWork, hideSensitive]);
  const query = useMemo(() => ({
    scope: undated ? { kind: "undated" as const } : { kind: "dated" as const, period },
    filters: queryFilters, limit: 30,
  }), [undated, period, queryFilters]);
  const scopeKey = JSON.stringify([tab, query]);
  const key = JSON.stringify([scopeKey, revision, retry]);
  const activeKey = useRef(key);
  activeKey.current = key;
  const loadedKey = useRef<string | undefined>(undefined);
  const current = page?.key === key ? page : undefined;

  useEffect(() => {
    if (service) return;
    let active = true;
    setOpenError(false);
    void getConsumptionHistoryService().then(value => { if (active) setService(value); },
      () => { if (active) setOpenError(true); });
    return () => { active = false; };
  }, [retry, service]);
  useEffect(() => service?.subscribe(() => setRevision(value => value + 1)), [service]);
  useEffect(() => {
    if (!service || !preferences.ready || !focused || loadedKey.current === key) return;
    let active = true;
    pendingPage.current = null;
    const anchor = returnAnchor.current;
    const history = () => anchor?.scopeKey === scopeKey ? service.restorePage(query, anchor) : service.page(query);
    const read = tab === "history" ? history().then(value => {
      if (active && activeKey.current === key) {
        loadedKey.current = key;
        setPage({ ...value, key });
      }
    }) : service.stats(period, queryFilters).then(value => {
      if (active && activeKey.current === key) {
        loadedKey.current = key;
        setStats({ key, value });
      }
    });
    void read.catch(() => { if (active && activeKey.current === key) setErrorKey(key); });
    return () => { active = false; pendingPage.current = null; };
  }, [service, preferences.ready, focused, tab, key, scopeKey, query, period, queryFilters]);
  useEffect(() => {
    if (returnAnchor.current?.scopeKey !== scopeKey) returnAnchor.current = null;
    list.current?.scrollToOffset({ offset: 0, animated: false });
  }, [scopeKey]);
  useEffect(() => { if (hideSensitive) setWork(undefined); }, [hideSensitive]);

  async function more() {
    if (!service || !current?.next || pendingPage.current) return;
    const request = Symbol();
    pendingPage.current = request;
    try {
      const next = await service.page(query, current.next);
      if (pendingPage.current === request && activeKey.current === key) {
        setPage({ ...current, records: [...current.records, ...next.records], next: next.next });
        setErrorKey(undefined);
      }
    } catch {
      if (pendingPage.current === request && activeKey.current === key) setErrorKey(key);
    } finally {
      if (pendingPage.current === request) pendingPage.current = null;
    }
  }

  const rows = useMemo(() => {
    const result: Row[] = [];
    let last: string | null | undefined;
    for (const record of current?.records ?? []) {
      if (record.day && record.day !== last) result.push({ key: `day-${record.day}`, day: record.day });
      result.push({ key: recordKey(record), record });
      last = record.day;
    }
    return result;
  }, [current]);
  useEffect(() => {
    const anchor = returnAnchor.current;
    if (!focused || !current || anchor?.scopeKey !== scopeKey) return;
    returnAnchor.current = null;
    if (!rows.length) return;
    const restoredKey = anchor.loadedKey === current.key ? anchor.keys[0] : current.anchorKey;
    const target = Math.max(0, rows.findIndex(row => row.key === restoredKey));
    scrollRetries.current = 4;
    function restorePosition(attempts: number) {
      if (Platform.OS === "web") {
        const scroller = list.current?.getScrollableNode() as HTMLElement | null;
        const entries = Array.from(scroller?.querySelectorAll<HTMLElement>("[data-testid]") ?? []);
        const entry = entries.find(element => element.dataset.testid === rows[target].key);
        if (entry) {
          entry.scrollIntoView({ block: "nearest" });
          return;
        }
        if (attempts > 0) {
          const height = entries[0]?.getBoundingClientRect().height;
          if (height) list.current?.scrollToOffset({ offset: target * (height + space.sm), animated: false });
          scrollTimer.current = setTimeout(() => restorePosition(attempts - 1), 80);
          return;
        }
      }
      list.current?.scrollToIndex({ index: target, viewPosition: 0.25, animated: false });
    }
    const frame = requestAnimationFrame(() => restorePosition(4));
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(scrollTimer.current);
    };
  }, [focused, current, scopeKey, rows]);

  function openRecord(record: Record) {
    const id = recordKey(record);
    if (current) {
      const index = current.records.findIndex(row => recordKey(row) === id);
      const keys = [id];
      // Prefer the following row on a tie if the original record leaves the query.
      for (let distance = 1; distance <= 5; distance++) {
        const following = current.records[index + distance];
        const preceding = current.records[index - distance];
        if (following) keys.push(recordKey(following));
        if (preceding) keys.push(recordKey(preceding));
      }
      returnAnchor.current = { scopeKey, loadedKey: current.key, keys, ordinal: current.offset + index };
    }
    router.push({ pathname: "/title/[id]", params: { id: record.itemId, history: "1" } });
  }
  const statsValue = stats?.key === key ? stats.value : undefined;
  const failed = openError || !!preferences.error || errorKey === key;
  const source = filters.source;
  const sourceKey = typeof source === "object" ? source.provider : source;
  const step = range === "year" ? 12 : 1;
  const showPeriod = tab === "stats" || !undated;
  const monthLabel = calendarMonth(month).label;
  const periodLabel = range === "year" ? String(year) : monthLabel.charAt(0).toUpperCase() + monthLabel.slice(1);

  return <>
    <FlatList ref={list} data={tab === "history" ? rows : []} keyExtractor={row => row.key}
      onScrollToIndexFailed={({ index, averageItemLength }) => {
        list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
        if (scrollRetries.current-- > 0) {
          clearTimeout(scrollTimer.current);
          scrollTimer.current = setTimeout(() => list.current?.scrollToIndex({ index, viewPosition: 0.25, animated: false }), 80);
        }
      }}
      initialNumToRender={12} windowSize={7} style={{ flex: 1, backgroundColor: theme.global.background }}
      contentContainerStyle={{ width: "100%", maxWidth: 900, alignSelf: "center", padding: space.lg,
        paddingBottom: space.lg + insets.bottom, gap: space.sm }}
      ListHeaderComponent={<View style={{ gap: space.md, paddingBottom: space.sm }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <CalendarButton label="Historial" selected={tab === "history"} onPress={() => setTab("history")} />
          <CalendarButton label="Estadísticas" selected={tab === "stats"} onPress={() => setTab("stats")} />
          <OrganizationButton label={filtersOpen ? "Ocultar filtros" : "Filtros"} icon="options-outline"
            onPress={() => setFiltersOpen(!filtersOpen)} />
        </View>
        {filtersOpen && <View style={{ gap: space.sm, padding: space.md, borderRadius: radius.card, backgroundColor: theme.global.surface }}>
          <OrganizationText heading>Categoría</OrganizationText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            <CalendarButton label="Todas las categorías" selected={!filters.category} onPress={() => setFilters(value => ({ ...value, category: undefined }))} />
            {(Object.keys(categories) as ConsumptionCategory[]).map(category => <CalendarButton key={category} label={categories[category]}
              selected={filters.category === category} onPress={() => setFilters(value => ({ ...value, category }))} />)}
          </View>
          <OrganizationText heading>Fuente</OrganizationText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            <CalendarButton label="Todas las fuentes" selected={!sourceKey} onPress={() => setFilters(value => ({ ...value, source: undefined }))} />
            {sourceKeys.map(name => <CalendarButton key={name} label={sources[name]} selected={sourceKey === name}
              onPress={() => setFilters(value => ({ ...value, source: name === "manual" || name === "completion" ? name : { provider: name } }))} />)}
          </View>
          <OrganizationButton buttonRef={workTrigger} label={visibleWork ? hideSensitive ? "Una obra seleccionada" : visibleWork.title : "Todas las obras"} accessibilityLabel="Filtrar por obra"
            icon="search-outline" disabled={!service || !preferences.ready} onPress={() => setWorkOpen(true)} />
        </View>}
        {!filtersOpen && (filters.category || sourceKey || visibleWork) && <OrganizationText muted>
          {[filters.category && categories[filters.category], sourceKey && sources[sourceKey], visibleWork && (hideSensitive ? "Una obra seleccionada" : visibleWork.title)].filter(Boolean).join(" · ")}
        </OrganizationText>}
        {tab === "history" && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
          <CalendarButton label="Con fecha" selected={!undated} onPress={() => setUndated(false)} />
          <CalendarButton label="Sin fecha" selected={undated} onPress={() => setUndated(true)} />
        </View>}
        {showPeriod && <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            {([["month", "Mes"], ["year", "Año"], ["all", "Totalidad"]] as const).map(([value, label]) =>
              <CalendarButton key={value} label={label} selected={range === value} onPress={() => setRange(value)} />)}
          </View>
          {range !== "all" && <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.sm }}>
            <CalendarButton label="‹" accessibilityLabel={range === "year" ? "Año anterior" : "Mes anterior"}
              onPress={() => setMonth(value => shiftCalendarMonth(value, -step))} />
            <Text accessibilityRole="header" style={{ ...type.heading, color: theme.global.textPrimary, textAlign: "center", flex: 1 }}>{periodLabel}</Text>
            <CalendarButton label="›" accessibilityLabel={range === "year" ? "Año siguiente" : "Mes siguiente"}
              onPress={() => setMonth(value => shiftCalendarMonth(value, step))} />
          </View>}
        </View>}
        {tab === "history" && !!current?.offset && <OrganizationButton label="Ir al inicio del historial" icon="arrow-up-outline"
          onPress={() => {
            returnAnchor.current = null;
            list.current?.scrollToOffset({ offset: 0, animated: false });
            setRetry(value => value + 1);
          }} />}
        {tab === "stats" && statsValue && <Statistics stats={statsValue} all={range === "all"} />}
      </View>}
      renderItem={({ item }) => "day" in item ?
        <Text accessibilityRole="header" style={{ ...type.title, color: theme.global.textSecondary, paddingTop: space.sm }}>{calendarDayLabel(item.day)}</Text> :
        <HistoryEntry record={item.record} onOpen={() => openRecord(item.record)} />}
      ListFooterComponent={<View style={{ gap: space.sm }}>
        {failed ? <>
          <OrganizationError error={preferences.error ?? "No se pudo leer el consumo guardado."} />
          <OrganizationButton label="Reintentar" onPress={() => { if (preferences.error) preferences.retry(); setRetry(value => value + 1); }} />
        </> : !(tab === "history" ? current : statsValue) ?
          <Text accessibilityLiveRegion="polite" style={{ ...type.body, color: theme.global.textSecondary }}>Leyendo consumo local…</Text> :
          (tab === "history" ? !rows.length : !statsValue?.length) ? <OrganizationText muted>Sin registros en esta consulta.</OrganizationText> : null}
        {tab === "history" && current?.next && !failed && <OrganizationButton label="Cargar más" onPress={() => void more()} />}
      </View>} />
    {workOpen && service && preferences.ready && <WorkPicker service={service} hideSensitive={hideSensitive} triggerRef={workTrigger}
      onClose={() => setWorkOpen(false)} onSelect={value => { setWork(value && { value, hideSensitive }); setWorkOpen(false); }} />}
  </>;
}
