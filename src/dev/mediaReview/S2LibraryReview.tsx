import React, { useEffect, useMemo, useState } from "react";
import { Text, View } from "react-native";
import LibraryScreen, { type LibraryScreenServices } from "../../../app/(tabs)/biblioteca";
import type { SavedTitleWithProviderReferences } from "../../core/savedTitle";
import { OrganizationButton, OrganizationOption } from "../../components/organization/OrganizationUI";
import { ActionPanel } from "../../components/ActionPanel";
import type { ReviewArtwork } from "../../components/browsing/DetailPoster";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { APPEARANCE_PALETTE_CATALOG } from "../../theme/palettes";
import { space } from "../../theme/presentation";
import type { ReviewSession } from "./session";
import { WebThemeSynchronizer } from "../../theme/WebThemeSynchronizer";
import { publishLibraryInvalidation } from "../../storage/libraryInvalidation";

const titles = ["Horizonte de papel", "La estación lunar", "Jardín de invierno", "Mar de vidrio", "Río del norte", "Órbita final"];
const ReviewFocus = React.createContext(true);
function useReviewFocus(effect: () => void | (() => void)) {
  const focused = React.useContext(ReviewFocus);
  useEffect(() => focused ? effect() : undefined, [effect, focused]);
}
const covers: Readonly<Partial<Record<number, ReviewArtwork>>> = {
  0: require("./artwork/horizonte.png"),
  1: require("./artwork/estacion.png"),
  2: require("./artwork/jardin.png"),
  3: require("./artwork/mar.png"),
};

export function S2LibraryReview({ session, onBack }: { session: ReviewSession; onBack: () => void }) {
  const { theme, setScheme, setPalette } = useAppTheme();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [variant, setVariant] = useState<"full" | "empty" | "planned">("full");
  const [destination, setDestination] = useState("");
  const [resumeRoute, setResumeRoute] = useState(false);
  const failNextSnapshot = React.useRef(false);
  const [palettes, setPalettes] = useState(false);
  const [art, setArt] = useState(true);
  const [failedSources, setFailedSources] = useState(0);
  const fixtureMode = React.useRef({ variant, art, failedSources });
  const trigger = React.useRef<View>(null);
  const { source, identity } = session;
  const items = useMemo(() => titles.map((title, index): SavedTitleWithProviderReferences => ({
    id: `s2-${identity}-${index}`, title, year: 2020 + index, status: index === 5 ? "planned" : "watching",
    medium: index === 2 ? "comic" : "audiovisual",
    contentFamily: index === 0 ? "anime" : index === 2 ? "manga" : null,
    primaryFormat: index === 1 ? "movie" : index === 2 ? null : "tv",
    personalRating: null, tags: [index % 2 === 0 ? "aventura" : "drama"],
    createdAt: 1, updatedAt: 100 + index, providerReferences: [],
  })), [identity]);
  useEffect(() => {
    let active = true;
    async function seed() {
      for (const item of items) await source.upsertSavedTitle(item);
      await session.seedResumeMarks(items[2].id);
      const item = items[0];
      const snapshot = await source.getLibraryScreenSnapshot();
      await source.setPersonalProgress({ itemId: item.id, expected: snapshot.progressById?.[item.id] ?? null,
        expectedClassification: item, position: { mode: "season-episode", season: 2, episode: 8 } });
    }
    void seed().then(() => { if (active) setReady(true); }, error => { if (active) setError(String(error)); });
    return () => { active = false; };
  }, [items, source, session]);
  useEffect(() => {
    fixtureMode.current = { variant, art, failedSources };
    publishLibraryInvalidation(items.map(item => item.id));
  }, [variant, art, failedSources, items]);
  const reviewArtwork = useMemo(() => Object.fromEntries(items.flatMap((item, index) => {
    const cover = covers[index];
    return cover === undefined ? [] : [[item.id, cover] as const];
  })), [items]);
  const bindings: LibraryScreenServices = useMemo(() => ({
    ...source,
    get reviewArtwork() {
      return fixtureMode.current.art ? reviewArtwork : undefined;
    },
    async getLibraryScreenSnapshot() {
      if (failNextSnapshot.current) {
        failNextSnapshot.current = false;
        throw new Error("Snapshot completo TEST");
      }
      const snapshot = await source.getLibraryScreenSnapshot();
      const { variant, failedSources } = fixtureMode.current;
      const ids = new Set(items.map(item => item.id));
      return { ...snapshot,
        ...(failedSources & 1 ? { progressById: null } : {}),
        ...(failedSources & 2 ? { granularCounts: undefined, granularUpdatedAt: undefined } : {}),
        ...(failedSources ? { progressReadError: new Error("Fallo TEST de progreso") } : {}),
        items: snapshot.items.filter(item => ids.has(item.id) && variant !== "empty"
        && (variant !== "planned" || item.status === "planned")) };
    },
    useFocusEffect: useReviewFocus,
    useRouter: () => ({
      push(route) {
        if (typeof route === "object" && "params" in route && typeof route.params?.id === "string") {
          setDestination(items.find(item => item.id === route.params?.id)?.title ?? "Ficha");
        } else if (route === "/(tabs)/retomar") {
          setResumeRoute(true);
        } else if (typeof route === "string") {
          setDestination(route);
        }
      },
    }),
  }), [items, reviewArtwork, source]);
  return <View style={{ flex: 1, backgroundColor: theme.global.background }}>
    <WebThemeSynchronizer theme={theme} />
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs, padding: space.xs }}>
      <OrganizationButton label="Volver a revisión" icon="arrow-back" iconOnly variant="quiet" onPress={onBack} />
      <OrganizationButton label="Tema claro TEST" icon="sunny-outline" iconOnly variant="quiet" onPress={() => void setScheme("light")} />
      <OrganizationButton label="Tema oscuro TEST" icon="moon-outline" iconOnly variant="quiet" onPress={() => void setScheme("dark")} />
      <OrganizationButton label="Paleta TEST" icon="color-palette-outline" iconOnly variant="quiet" buttonRef={trigger} onPress={() => setPalettes(true)} />
      <OrganizationButton label="Corpus TEST" variant="quiet" onPress={() => setVariant("full")} />
      <OrganizationButton label="Vacía TEST" variant="quiet" onPress={() => setVariant("empty")} />
      <OrganizationButton label="Sin curso TEST" variant="quiet" onPress={() => setVariant("planned")} />
      <OrganizationButton label={art ? "Ocultar arte TEST" : "Mostrar arte TEST"} variant="quiet" onPress={() => setArt(!art)} />
      <OrganizationButton label={["Fallar cursor TEST", "Fallar marcas TEST", "Fallar ambas TEST", "Recuperar progreso TEST"][failedSources]}
        variant="quiet" onPress={() => setFailedSources(value => (value + 1) % 4)} />
      <OrganizationButton label="Fallar snapshot TEST" variant="quiet" onPress={() => {
        failNextSnapshot.current = true;
        publishLibraryInvalidation(items.map(item => item.id));
      }} />
    </View>
    {destination ? <View style={{ padding: space.lg, gap: space.sm }}>
      <Text style={{ color: theme.global.textPrimary }}>Destino TEST · {destination}</Text>
      <OrganizationButton label="Volver de destino TEST" onPress={() => setDestination("")} />
    </View> : null}
    <View style={{ flex: 1, display: destination || resumeRoute ? "none" : "flex" }}>
      <ReviewFocus.Provider value={!destination && !resumeRoute}>
        {ready ? <LibraryScreen bindings={bindings} />
          : <Text style={{ color: theme.global.textPrimary }}>{error ? `Falló el corpus S2 TEST. ${error}` : "Preparando corpus S2 TEST…"}</Text>}
      </ReviewFocus.Provider>
    </View>
    {resumeRoute && <View style={{ flex: 1, display: destination ? "none" : "flex" }}>
      <ReviewFocus.Provider value={!destination}>
        <LibraryScreen bindings={bindings} resumeOnly onReturn={() => setResumeRoute(false)} />
      </ReviewFocus.Provider>
    </View>}
    <ActionPanel title="Paletas TEST" visible={palettes} triggerRef={trigger} onClose={() => setPalettes(false)}>
      {APPEARANCE_PALETTE_CATALOG.map(palette => <OrganizationOption label={palette.displayName} key={palette.id}
        selected={theme.paletteId === palette.id} onPress={() => { void setPalette(palette.id); setPalettes(false); }} />)}
    </ActionPanel>
  </View>;
}
