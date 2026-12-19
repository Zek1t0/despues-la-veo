import { useEffect, useMemo, useRef, useState } from "react";
import { Platform, View } from "react-native";
import { supportsEditorialChapters } from "../../core/editorialChapter";
import { progressEligibility } from "../../core/personalProgress";
import type { SavedTitleWithProviderReferences } from "../../core/savedTitle";
import { mangaDexAvailability } from "../../providers/mangadex/availability";
import { mangaDexDevelopmentClient, type createMangaDexClient } from "../../providers/mangadex/client";
import { mangaDexOperationMessage } from "../../providers/mangadex/presentation";
import { confirmMangaDexWorkLink } from "../../storage/mangaDexInventory";
import type { ProgressDatabase } from "../../storage/personalProgressRepo";
import { OrganizationButton as Button, OrganizationInput as Input, OrganizationText as Label } from "../organization/OrganizationUI";
import { space } from "../../theme/presentation";

type LinkClient = ReturnType<typeof createMangaDexClient>;
export function MangaDexLink({ item, database, fixtureClient, onLinked }: {
  item: SavedTitleWithProviderReferences; database?: ProgressDatabase; fixtureClient?: LinkClient;
  onLinked?: () => void | Promise<void>;
}) {
  const saved = item.providerReferences.filter(ref => ref.provider === "mangaupdates" && ref.resourceNamespace === "series");
  const [open, setOpen] = useState(false), [id, setId] = useState("");
  const [candidate, setCandidate] = useState<Awaited<ReturnType<LinkClient["prepareLink"]>> | null>(null);
  const [busy, setBusy] = useState(false), [status, setStatus] = useState<string | null>(null);
  const operation = useRef<AbortController | null>(null);
  useEffect(() => () => operation.current?.abort(), []);
  const routeFixture = useMemo(() => {
    if (!__DEV__ || Platform.OS !== "web" || process.env.EXPO_PUBLIC_MANGADEX_LINK_TEST !== "1" ||
        item.id !== "TEST-S4-LINK" || item.title !== "TEST S4 vínculo") return null;
    const { createMangaDexFixtureClient } = require("../../dev/mediaReview/mangaDexGranularFixture") as
      typeof import("../../dev/mediaReview/mangaDexGranularFixture");
    return createMangaDexFixtureClient();
  }, [item.id, item.title]);
  const fixture = (__DEV__ && !!database && fixtureClient) || routeFixture;
  if ((!fixture && !mangaDexAvailability(Platform.OS).developmentEnabled) || saved.length !== 1 ||
      !supportsEditorialChapters(item) || progressEligibility(item) === "none" ||
      item.providerReferences.some(ref => ref.provider === "mangadex" && ref.resourceNamespace === "manga")) return null;

  async function verify() {
    if (operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setCandidate(null); setStatus(null); setBusy(true);
    try {
      const checked = await (fixture || mangaDexDevelopmentClient(Platform.OS)).prepareLink(id.trim(),
        { ownerId: item.id, reference: saved[0] }, controller.signal);
      if (!controller.signal.aborted) setCandidate(checked);
    } catch (error) {
      if (!controller.signal.aborted) setStatus(mangaDexOperationMessage(error));
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  async function confirm() {
    if (!candidate || operation.current) return;
    const controller = new AbortController();
    operation.current = controller;
    setBusy(true);
    try {
      await confirmMangaDexWorkLink(item.id, candidate, true, database);
      await onLinked?.();
      if (!controller.signal.aborted) { setOpen(false); setCandidate(null); }
    } catch (error) {
      if (!controller.signal.aborted) setStatus(mangaDexOperationMessage(error));
    } finally {
      operation.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  if (!open) return <Button label="Vincular guía MangaDex" onPress={() => setOpen(true)}/>;
  return <View style={{gap:space.sm}}>
    <Input label="Identificador de obra MangaDex" value={id} editable={!busy} autoCapitalize="none"
      onChangeText={value=>{setId(value);setCandidate(null);setStatus(null);}}/>
    {candidate&&<Label>{candidate.title??id.trim()} · Referencia de MangaUpdates verificada</Label>}
    {status&&<Label>{status}</Label>}
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:space.sm}}>
      <Button label="Verificar vínculo" disabled={busy||!id.trim()} onPress={()=>void verify()}/>
      {candidate&&<Button label="Confirmar vínculo MangaDex" disabled={busy} onPress={()=>void confirm()}/>}
      <Button label="Cancelar vínculo" disabled={busy} onPress={()=>{setOpen(false);setCandidate(null);setStatus(null);}}/>
    </View>
  </View>;
}
