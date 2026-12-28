import { incorporateProviderRecommendation } from "../../../src/storage/recommendationIncorporation";
import { OrganizationButton } from "../../../src/components/organization/OrganizationUI";
import { space } from "../../../src/theme/presentation";
import { useMediaLanguages } from "../../../src/components/browsing/useMediaLanguages";
import { resolveMediaTitle } from "../../../src/core/mediaTitlePresentation";
import { EditorialDetails } from "../../../src/components/browsing/EditorialDetails";
import { editorialRows } from "../../../src/core/editorialPresentation";
import { PublicRating } from "../../../src/components/browsing/PublicRating";
import { resolvePublicRating } from "../../../src/core/mediaPresentation";
import { DetailSections, type DetailSection } from "../../../src/components/browsing/DetailSections";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { EmptyDetailSummary } from "../../../src/components/browsing/EmptyDetailSummary";
import { TitleDetailHeader } from "../../../src/components/browsing/TitleDetailHeader";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
  Linking,
  Platform,
} from "react-native";
import { Stack, useLocalSearchParams, useRouter } from "expo-router";

import {
  getMovieCredits,
  getMovieDetails,
  getTvCredits,
  getTvDetails,
  getWatchProviders,
  posterUrl,
  profileUrl,
  providerLogoUrl,
} from "../../../src/providers/tmdb/tmdbApi";

import type {
  TmdbCreditsResponse,
  TmdbDetails,
  TmdbMovieDetails,
  TmdbTvDetails,
  TmdbWatchProvidersCountry,
} from "../../../src/providers/tmdb/tmdbTypes";

import {
  createTmdbMaterializationInput,
  mapTmdbMovieDetails,
  mapTmdbTvDetails,
  tmdbInitialTags,
} from "../../../src/providers/tmdb/tmdbMappers";
import { getByProviderReference, saveProviderTitle } from "../../../src/storage/savedTitlesRepo";
import { createTmdbProviderReference } from "../../../src/core/tmdbSavedTitle";
import { useAppTheme } from "../../../src/theme/AppThemeProvider";
import { androidPublicRelease } from "../../../src/core/androidPublicRelease";
import { useTmdbCredential } from "../../../src/providers/tmdb/credential/TmdbCredentialProvider";
import {
  presentTmdbRemoteError,
  TMDB_SETTINGS_ROUTE,
  TMDB_TOKEN_URL,
  type TmdbRemoteErrorPresentation,
} from "../../../src/providers/tmdb/credential/tmdbCredentialUi";
import {
  isTmdbDetailLoadingVisible,
  sameTmdbRemoteRequest,
  type TmdbRemoteRequestIdentity,
} from "../../../src/providers/tmdb/credential/tmdbRemoteRequestIdentity";

function uuid() {
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function yearFromDate(date?: string) {
  if (!date) return null;
  const y = String(date).slice(0, 4);
  return /^\d{4}$/.test(y) ? y : null;
}

function minutesToH(min?: number | null) {
  if (!min || min <= 0) return null;
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}m`;
  return `${h}h ${m}m`;
}

function Card({ children }: { children: React.ReactNode }) {
  const { theme } = useAppTheme();
  return (
    <View
      style={{
        backgroundColor: theme.global.surface,
        borderWidth: 1,
        borderColor: theme.global.border,
        borderRadius: 16,
        padding: 14,
        gap: 10,
      }}
    >
      {children}
    </View>
  );
}

function uniqByName(arr: { provider_name: string }[]) {
  const seen = new Set<string>();
  const out: any[] = [];
  for (const p of arr) {
    const k = String(p.provider_name || "").toLowerCase();
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(p);
  }
  return out;
}

export default function TmdbDetailScreen() {
  if (androidPublicRelease) return <Text>La consulta a TMDB no está disponible en esta edición.</Text>;
  return <TmdbDetailWithCredential />;
}

function TmdbDetailWithCredential() {
  const params = useLocalSearchParams<{ type: "movie" | "tv"; id: string; recommendationId?: string }>();
  const credential = useTmdbCredential();
  return <TmdbDetail {...params} {...credential} />;
}

const reviewCredential = { status: "configured", tokenAvailable: false, generation: 0 } as const;

export function TmdbDetail({ type, id, recommendationId, snapshot = reviewCredential, retryInitialization = async () => reviewCredential, fixture }: {
  type: "movie" | "tv"; id: string; recommendationId?: string;
  snapshot?: ReturnType<typeof useTmdbCredential>["snapshot"];
  retryInitialization?: ReturnType<typeof useTmdbCredential>["retryInitialization"];
  fixture?: { data: TmdbDetails; savedId: string | null };
}) {
  const { theme } = useAppTheme();
  const { bottom, left, right } = useSafeAreaInsets();
  const [section, setSection] = useState<DetailSection>("summary");
  const { languages } = useMediaLanguages(!fixture);
  const router = useRouter();
  const recommendationContext=useRef({status:snapshot.status,generation:snapshot.generation,type,id,recommendationId});
  recommendationContext.current={status:snapshot.status,generation:snapshot.generation,type,id,recommendationId};

  const [data, setData] = useState<TmdbDetails | null>(null);
  const [credits, setCredits] = useState<TmdbCreditsResponse | null>(null);
  const [watch, setWatch] = useState<TmdbWatchProvidersCountry | null>(null);

  const [recommendationError,setRecommendationError]=useState<string|null>(null);
  const recommendationSaveLock=useRef(false);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [overviewExpanded, setOverviewExpanded] = useState(false);
  const [loadError, setLoadError] = useState<TmdbRemoteErrorPresentation | null>(null);
  const [loadErrorContext, setLoadErrorContext] = useState<{ resource: string; generation: number; retry: number } | null>(null);
  const [loadRetry, setLoadRetry] = useState(0);
  const [loadedRemoteIdentity, setLoadedRemoteIdentity] = useState<{ resource: string; generation: number } | null>(null);
  const loadSequence = useRef(0);
  const currentLoadIdentity = useRef<TmdbRemoteRequestIdentity>({ sequence: 0, resource: "", generation: 0 });
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      loadSequence.current += 1;
    };
  }, []);

  useEffect(() => {
    const sequence = ++loadSequence.current;
    const identity = { sequence, resource: `${type ?? ""}/${id ?? ""}`, generation: snapshot.generation };
    currentLoadIdentity.current = identity;
    const isCurrent = () => mounted.current && sameTmdbRemoteRequest(identity, currentLoadIdentity.current);
    setLoadError(null);
    setLoadErrorContext(null);

    async function run() {
      if (!type || !id) return;
      if (fixture) {
        setData(fixture.data); setCredits(null); setWatch(null);
        setSavedId(fixture.savedId); setLoadedRemoteIdentity(identity);
        return;
      }
      setData(null);
      setCredits(null);
      setWatch(null);
      setLoadedRemoteIdentity(null);

      const externalId = String(id);
      try {
        const existing = await getByProviderReference(
          createTmdbProviderReference(type, externalId)
        );
        if (isCurrent()) setSavedId(existing?.id ?? null);
      } catch {
        if (isCurrent()) setSavedId(null);
      }

      if (!isCurrent()) return;
      if (snapshot.status !== "configured") {
        return;
      }

      try {
        const numId = Number(id);

        const [d, c, w] = await Promise.all([
          type === "movie" ? getMovieDetails(numId) : getTvDetails(numId),
          type === "movie" ? getMovieCredits(numId) : getTvCredits(numId),
          getWatchProviders(type, numId),
        ]);

        const country = w?.results?.AR ?? w?.results?.US ?? null;

        if (isCurrent()) {
          setData(d);
          setCredits(c);
          setWatch(country);
          setLoadedRemoteIdentity({ resource: identity.resource, generation: identity.generation });
        }
      } catch (e) {
        const presented = presentTmdbRemoteError(e);
        if (isCurrent()) {
          setData(null);
          setCredits(null);
          setWatch(null);
          setLoadedRemoteIdentity(null);
          if (presented.message !== null) {
            setLoadError(presented);
            setLoadErrorContext({ resource: identity.resource, generation: identity.generation, retry: loadRetry });
          }
        }
      }
    }

    void run();
  }, [type, id, fixture, loadRetry, snapshot.generation, snapshot.status]);

  const openTokenPage = useCallback(async () => {
    try {
      await Linking.openURL(TMDB_TOKEN_URL);
    } catch {
      Alert.alert("No pudimos abrir TMDB", "Abrí la configuración de TMDB e intentá nuevamente.");
    }
  }, []);

  const retryCredentialAccess = useCallback(async () => {
    try {
      await retryInitialization();
    } catch {
      // El provider publica storage-error; el detalle permite otro intento sin requests TMDB.
    }
  }, [retryInitialization]);

  const editorial = useMemo(() => !data ? undefined : type === "movie" ? mapTmdbMovieDetails(data as TmdbMovieDetails) : mapTmdbTvDetails(data as TmdbTvDetails), [data,type]);
  const title = useMemo(() => {
    if (!data) return "";
    return resolveMediaTitle(editorial?.metadata, editorial?.snapshot.title ?? "", languages).title;
  }, [data, type, editorial, languages]);

  const headerTitle = useMemo(() => {
    const t = title || (type === "movie" ? "Película" : "Serie");
    return t.length > 28 ? t.slice(0, 28) + "…" : t;
  }, [title, type]);

  const year = useMemo(() => {
    if (!data) return null;
    const date = type === "movie" ? (data as TmdbMovieDetails).release_date : (data as TmdbTvDetails).first_air_date;
    return yearFromDate(date);
  }, [data, type]);


  const runtimeText = useMemo(() => {
    if (!data) return null;
    if (type === "movie") return minutesToH((data as TmdbMovieDetails).runtime ?? null);
    const tvData = data as TmdbTvDetails;
    const rt = Array.isArray(tvData.episode_run_time) ? tvData.episode_run_time[0] : null;
    return minutesToH(rt ?? null);
  }, [data, type]);

  const genres: { id: number; name: string }[] = useMemo(() => {
    if (!data?.genres || !Array.isArray(data.genres)) return [];
    return data.genres;
  }, [data]);

  const complementaryEditorialRows = useMemo(() => editorialRows(editorial?.metadata).flatMap(row => {
    if (row.label === "Título canónico" && row.value === title) return [];
    if (row.label === "Sinopsis" && data?.overview?.trim()) return [];
    if (row.label === "Duración total informada" && type === "movie" && runtimeText) return [];
    if (row.label === "Géneros narrativos" && genres.length) {
      const additional = genres.slice(4);
      return additional.length ? [{ ...row, label: "Géneros narrativos adicionales", value: additional.map(genre => genre.name).join(", ") }] : [];
    }
    return [row];
  }), [editorial, title, data, runtimeText, genres, type]);

  const poster = useMemo(() => posterUrl(data?.poster_path), [data]);

  const director = useMemo(() => {
    if (type !== "movie") return null;
    const crew = credits?.crew ?? [];
    return crew.find((p) => p.job === "Director")?.name ?? null;
  }, [credits, type]);

  const topCast = useMemo(() => (credits?.cast ?? []).slice(0, 10), [credits]);

  const streaming = watch?.flatrate ?? [];
  const rent = watch?.rent ?? [];
  const buy = watch?.buy ?? [];
  const watchLink = watch?.link ?? null;

  const topStreaming = uniqByName(streaming).slice(0, 6);
  const topRent = uniqByName(rent).slice(0, 6);
  const topBuy = uniqByName(buy).slice(0, 6);

  async function openWatchLink() {
    if (!watchLink) return;
    try {
      await Linking.openURL(watchLink);
    } catch {}
  }

  async function saveToLibrary() {
    if (!hasCurrentData || !data || !type || !id) return;

    if(recommendationId && recommendationSaveLock.current)return;
    if(recommendationId){recommendationSaveLock.current=true;setRecommendationError(null);}
    const wasSaved = savedId !== null;
    const saveContext=recommendationContext.current;

    try {
      setSaving(true);

      const details = type === "movie"
        ? mapTmdbMovieDetails(data as TmdbMovieDetails)
        : mapTmdbTvDetails(data as TmdbTvDetails);
      const input = createTmdbMaterializationInput(details, tmdbInitialTags(data));
      const newSavedId = recommendationId ? await incorporateProviderRecommendation(recommendationId,input,uuid,()=>mounted.current && recommendationContext.current.generation===saveContext.generation && recommendationContext.current.type===type && recommendationContext.current.id===id && recommendationContext.current.recommendationId===recommendationId && recommendationContext.current.status==="configured") : await saveProviderTitle(input, uuid);
      if(recommendationId && (!mounted.current || recommendationContext.current.type!==type || recommendationContext.current.id!==id || recommendationContext.current.recommendationId!==recommendationId))return;
      setSavedId(newSavedId);

      if (Platform.OS === "web") alert("Guardado ✅");
      else Alert.alert("Listo", "Guardado en tu biblioteca ✅");

      if (recommendationId) router.replace({pathname:"/organize/recommendations/[id]",params:{id:recommendationId}});
      else if (!wasSaved) router.push(`/title/${newSavedId}`);
    } catch(error) {
      if(!recommendationId)throw error;
      setRecommendationError(error instanceof Error?error.message:"No se pudo incorporar. Podés reintentar sin duplicar títulos.");
    } finally {
      recommendationSaveLock.current=false;
      setSaving(false);
    }
  }

  function openSavedTitle() {
    if (savedId) router.push(`/title/${savedId}`);
  }

  const unavailableState = snapshot.status === "not-configured"
    ? {
        title: "TMDB no está configurado",
        message: "Configurá tu token para cargar este detalle. La Biblioteca local sigue disponible.",
      }
    : snapshot.status === "storage-error"
      ? {
          title: "No pudimos acceder a la configuración de TMDB",
          message: "La Biblioteca local sigue disponible. Reintentá el acceso a la configuración.",
        }
      : null;

  const currentResource = `${type ?? ""}/${id ?? ""}`;
  const visibleLoadError = snapshot.status === "configured"
    && loadErrorContext?.resource === currentResource
    && loadErrorContext.generation === snapshot.generation
    && loadErrorContext.retry === loadRetry
      ? loadError
      : null;
  const hasCurrentData = snapshot.status === "configured"
    && data !== null
    && loadedRemoteIdentity?.resource === currentResource
    && loadedRemoteIdentity.generation === snapshot.generation;
  const visibleLoading = isTmdbDetailLoadingVisible({
    validRoute: Boolean(type && id),
    status: snapshot.status,
    hasCurrentData,
    hasCurrentError: visibleLoadError !== null,
  });

  const actionButton = (label: string, onPress: () => void) => (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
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
      })}
    >
      <Text style={{ color: theme.global.textPrimary, fontWeight: "900" }}>{label}</Text>
    </Pressable>
  );

  return (
    <>
      {recommendationId && <OrganizationButton label="Volver a la recomendación" onPress={()=>router.replace({pathname:"/organize/recommendations/[id]",params:{id:recommendationId}})}/>}
      {recommendationError&&<Text accessibilityLiveRegion="assertive" style={{color:theme.semantic.dangerText}}>{recommendationError}</Text>}
      {!fixture && <Stack.Screen
        options={{
          title: headerTitle,
        }}
      />}

      <ScrollView style={{ backgroundColor: theme.global.background }} contentContainerStyle={{ alignSelf: "center", width: "100%", maxWidth: 800, padding: space.lg, paddingLeft: space.lg + left, paddingRight: space.lg + right, gap: space.md, paddingBottom: space.xl + bottom }}>
        {visibleLoading ? (
          <View style={{ gap: 10, alignItems: "center", paddingTop: 30 }}>
            <ActivityIndicator color={theme.global.accent} />
            <Text style={{ color: theme.global.textSecondary, fontWeight: "700" }}>
              {snapshot.status === "initializing" ? "Comprobando la configuración de TMDB…" : "Cargando…"}
            </Text>
          </View>
        ) : !hasCurrentData ? (
          <View style={{ gap: 10 }}>
            <Text style={{ color: theme.global.textPrimary, fontWeight: "900", fontSize: 18 }}>
              {unavailableState?.title ?? visibleLoadError?.title ?? "No se pudo cargar"}
            </Text>
            <Text style={{ color: theme.semantic.dangerText }}>
              {unavailableState?.message ?? visibleLoadError?.message ?? "Intentá nuevamente."}
            </Text>
            {snapshot.status === "not-configured" && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {actionButton("Configurar TMDB", () => router.push(TMDB_SETTINGS_ROUTE))}
                {actionButton("Obtener token", () => void openTokenPage())}
              </View>
            )}
            {snapshot.status === "storage-error" && (
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                {actionButton("Reintentar acceso", () => void retryCredentialAccess())}
                {actionButton("Configurar TMDB", () => router.push(TMDB_SETTINGS_ROUTE))}
              </View>
            )}
            {snapshot.status === "configured" && visibleLoadError?.action === "change" &&
              actionButton("Cambiar token", () => router.push(TMDB_SETTINGS_ROUTE))}
            {snapshot.status === "configured" && visibleLoadError?.action === "retry" &&
              actionButton("Reintentar", () => setLoadRetry((value) => value + 1))}
          </View>
        ) : (
          <>
            <TitleDetailHeader identity={`${type}:${id}`} imageProvider="tmdb" posterUrl={poster} backdropUrl={posterUrl(data.backdrop_path)}
                genres={genres.slice(0, 4).map(genre => genre.name)}
                title={title} subtitle={[type === "tv" ? "Serie" : "Película", year, runtimeText,
                  type === "tv" && (data as TmdbTvDetails).number_of_seasons ? `${(data as TmdbTvDetails).number_of_seasons} temp` : null].filter(Boolean).join(" · ")} />
            <DetailSections value={section} onChange={setSection} />
            <View aria-hidden={section !== "summary"} accessibilityElementsHidden={section !== "summary"} importantForAccessibility={section === "summary" ? "auto" : "no-hide-descendants"}
          style={{ gap: space.md, display: section === "summary" ? "flex" : "none" }}>
            {data.overview?.trim() || director || resolvePublicRating("tmdb", undefined, data.vote_average) ? <Card>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
                    <PublicRating value={resolvePublicRating("tmdb", undefined, data.vote_average)} />
                  </View>

                  {!!director && (
                    <Text style={{ color: theme.global.textMuted, fontWeight: "800" }}>
                      Director: <Text style={{ color: theme.global.textPrimary }}>{director}</Text>
                    </Text>
                  )}

                  {typeof data.overview === "string" && data.overview.trim().length > 0 ? (
                    <View style={{ gap: 6 }}>
                      <Text style={{ color: theme.global.textSecondary, lineHeight: 20 }}>
                        {overviewExpanded
                          ? data.overview
                          : String(data.overview).slice(0, 220) +
                            (data.overview.length > 220 ? "…" : "")}
                      </Text>

                      {String(data.overview).length > 220 && (
                        <Pressable onPress={() => setOverviewExpanded((v) => !v)}>
                          <Text style={{ color: theme.global.accent, fontWeight: "900" }}>
                            {overviewExpanded ? "Ver menos" : "Ver más"}
                          </Text>
                        </Pressable>
                      )}
                    </View>
                  ) : null}
            </Card> : <EmptyDetailSummary />}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: saving }}
              onPress={fixture ? undefined : saveToLibrary}
              disabled={saving}
              style={{
                paddingVertical: 14,
                borderRadius: 16,
                backgroundColor: saving ? theme.semantic.disabledSurface : theme.global.accent,
                alignItems: "center",
              }}
            >
              <Text style={{ color: saving ? theme.semantic.disabledText : theme.global.onAccent, fontWeight: "900" }}>
                {saving ? "Guardando…" : recommendationId ? savedId ? "Vincular recomendación" : "Guardar e incorporar recomendación" : savedId ? "Actualizar en Biblioteca" : "Guardar en Biblioteca"}
              </Text>
            </Pressable>

            {savedId && (
              <Pressable
                onPress={fixture ? undefined : openSavedTitle}
                disabled={saving}
                accessibilityRole="button"
                accessibilityLabel="Ir al título guardado en Biblioteca"
                style={{
                  paddingVertical: 14,
                  borderRadius: 16,
                  backgroundColor: theme.global.surfaceSecondary,
                  borderWidth: 1,
                  borderColor: theme.global.borderStrong,
                  alignItems: "center",
                  opacity: saving ? 0.6 : 1,
                }}
              >
                <Text style={{ color: theme.global.textPrimary, fontWeight: "900" }}>
                  Ir a Biblioteca
                </Text>
              </Pressable>
            )}

            <View aria-hidden={section !== "information"} accessibilityElementsHidden={section !== "information"} importantForAccessibility={section === "information" ? "auto" : "no-hide-descendants"}
          style={{ gap: space.md, display: section === "information" ? "flex" : "none" }}>
            <EditorialDetails rows={complementaryEditorialRows} summary={data.overview} />

            <Card>
              <Text style={{ color: theme.global.textPrimary, fontWeight: "900", fontSize: 16 }}>
                Reparto principal
              </Text>

              {topCast.length === 0 ? (
                <Text style={{ color: theme.global.textSecondary }}>Sin datos de reparto.</Text>
              ) : (
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                  {topCast.map((p) => {
                    const avatar = profileUrl(p.profile_path, "w185");
                    return (
                      <View
                        key={p.id}
                        style={{
                          width: 120,
                          borderRadius: 14,
                          backgroundColor: theme.global.surfaceSecondary,
                          borderWidth: 1,
                          borderColor: theme.global.borderStrong,
                          padding: 10,
                          gap: 8,
                        }}
                      >
                        {avatar ? (
                          <Image
                            source={{ uri: avatar }}
                            style={{ width: "100%", height: 120, borderRadius: 12 }}
                            resizeMode="cover"
                          />
                        ) : (
                          <View
                            style={{
                              width: "100%",
                              height: 120,
                              borderRadius: 12,
                              backgroundColor: theme.global.surface,
                              borderWidth: 1,
                              borderColor: theme.global.border,
                              alignItems: "center",
                              justifyContent: "center",
                            }}
                          >
                            <Text style={{ color: theme.global.textSecondary, fontSize: 12 }}>Sin foto</Text>
                          </View>
                        )}

                        <Text style={{ color: theme.global.textPrimary, fontWeight: "900" }} numberOfLines={1}>
                          {p.name}
                        </Text>
                        <Text style={{ color: theme.global.textSecondary }} numberOfLines={2}>
                          {p.character ? p.character : ""}
                        </Text>
                      </View>
                    );
                  })}
                </ScrollView>
              )}
            </Card>

            <Card>
              <Text style={{ color: theme.global.textPrimary, fontWeight: "900", fontSize: 16 }}>
                Dónde ver
              </Text>

              {topStreaming.length === 0 && topRent.length === 0 && topBuy.length === 0 ? (
                <Text style={{ color: theme.global.textSecondary }}>
                  No hay datos de plataformas para tu región.
                </Text>
              ) : (
                <View style={{ gap: 12 }}>
                  {topStreaming.length > 0 && (
                    <View style={{ gap: 8 }}>
                      <Text style={{ color: theme.global.textMuted, fontWeight: "800" }}>Streaming</Text>
                      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                        {topStreaming.map((p: any) => {
                          const logo = providerLogoUrl(p.logo_path, "w92");
                          return (
                            <View
                              key={p.provider_id}
                              style={{
                                width: 86,
                                padding: 10,
                                borderRadius: 14,
                                backgroundColor: theme.global.surfaceSecondary,
                                borderWidth: 1,
                                borderColor: theme.global.borderStrong,
                                alignItems: "center",
                                gap: 8,
                              }}
                            >
                              {logo ? (
                                <Image source={{ uri: logo }} style={{ width: 44, height: 44, borderRadius: 10 }} />
                              ) : (
                                <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: theme.global.surface }} />
                              )}
                              <Text style={{ color: theme.global.textPrimary, fontWeight: "800" }} numberOfLines={2}>
                                {p.provider_name}
                              </Text>
                            </View>
                          );
                        })}
                      </ScrollView>
                    </View>
                  )}

                  {topRent.length > 0 && (
                    <Text style={{ color: theme.global.textSecondary }}>
                      Alquiler: {topRent.map((x: any) => x.provider_name).join(", ")}
                    </Text>
                  )}

                  {topBuy.length > 0 && (
                    <Text style={{ color: theme.global.textSecondary }}>
                      Compra: {topBuy.map((x: any) => x.provider_name).join(", ")}
                    </Text>
                  )}
                </View>
              )}

              {watchLink && (
                <Pressable
                  onPress={openWatchLink}
                  style={{
                    marginTop: 8,
                    paddingVertical: 12,
                    borderRadius: 14,
                    backgroundColor: theme.global.accent,
                    alignItems: "center",
                  }}
                >
                  <Text style={{ color: theme.global.onAccent, fontWeight: "900" }}>
                    Ver enlaces de plataformas
                  </Text>
                </Pressable>
              )}
            </Card>

            </View>
            <Text style={{ color: theme.global.textMuted }}>
              Tip: al guardarlo, después editás status/tags/notas en tu Biblioteca.
            </Text>
          </>
        )}
      </ScrollView>
    </>
  );
}
