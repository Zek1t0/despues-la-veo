import { useEffect, useState } from "react";
import { useRouter } from "expo-router";
import type { SavedTitleWithProviderReferences } from "../../core/savedTitle";
import { progressEligibility, parseProgressPosition } from "../../core/personalProgress";
import { progressPositionLabel } from "../../core/personalProgressPresentation";
import type { GranularRow } from "../../storage/granularRepo";
import type { ProgressDatabase } from "../../storage/personalProgressRepo";
import { readGranularScreen } from "../../storage/granularPresentationRepo";
import { observeLibraryProjection } from "../../storage/libraryInvalidation";
import { OrganizationButton, OrganizationError, OrganizationText } from "../organization/OrganizationUI";
import { GranularCoveragePanel } from "./GranularCoveragePanel";
import { parseEditorialEpisode } from "../../core/editorialEpisode";
import { readKitsuInventory } from "../../storage/kitsuInventory";

export function kitsuGuideReferences(item: SavedTitleWithProviderReferences) {
  return item.medium === "audiovisual" && item.contentFamily === "anime" && progressEligibility(item) !== "none"
    ? item.providerReferences.filter(ref => ref.provider === "kitsu" && ref.resourceNamespace === "anime" && /^[1-9][0-9]*$/.test(ref.externalId))
    : [];
}

export function granularHeading(item: SavedTitleWithProviderReferences) {
  return item.medium==="audiovisual" ? "Episodios" : "Capítulos";
}
export function granularTitleEligible(item: SavedTitleWithProviderReferences) {
  return item.medium==="literature" || progressEligibility(item)!=="none";
}
export function unitLabel(row: Pick<GranularRow, "coordinate">) {
  const raw = JSON.parse(row.coordinate);
  if (raw?.kind === "episode") {
    const number = parseEditorialEpisode(raw).number;
    return number === null ? "Episodio sin número" : `Ep. ${number.toLocaleString("es-AR", { useGrouping: false, maximumSignificantDigits: 17 })}`;
  }
  const coordinate=parseProgressPosition(raw);
  return coordinate ? progressPositionLabel(coordinate,true) : "";
}

export function GranularPreview({ item, isolated = false, database, onOpen }: {
  item: SavedTitleWithProviderReferences; isolated?:boolean; database?:ProgressDatabase;
  onOpen?:(source:string,season:number)=>void;
}) {
  const router=useRouter();
  const eligible=granularTitleEligible(item);
  const [read,setRead]=useState<Awaited<ReturnType<typeof readGranularScreen>>|null>(null);
  const [guides,setGuides]=useState<{id:string; durable:number; marked:number}[]>([]);
  const kitsuKey=kitsuGuideReferences(item).map(ref=>ref.externalId).join(",");
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if (!eligible || isolated) return;
    return observeLibraryProjection(async()=>({
      data:await readGranularScreen(item.id,null,database),
      guides:await Promise.all(kitsuKey.split(",").filter(Boolean).map(async id=>{
        const {durable,marked}=await readKitsuInventory({ownerId:item.id,animeId:id},database);
        return {id,durable,marked};
      })),
    }), ({data,guides})=>{setRead(data);setGuides(guides);setFailed(false);},ids=>ids.includes(item.id),()=>{setRead(null);setFailed(true);},true);
  },[eligible,isolated,item.id,database,retry,kitsuKey]);
  if (!eligible || isolated) return null;
  const heading=granularHeading(item);
  const link=<OrganizationButton label={`Ver ${heading.toLowerCase()}`} icon="chevron-forward" variant="link"
    onPress={()=>onOpen?onOpen("manual",0):router.push({pathname:"/title/[id]/units",params:{id:item.id}})} />;
  if (!read) return <>
    {failed ? <OrganizationError error="No se pudo leer el inventario." retry={()=>setRetry(value=>value+1)}/> :
      <OrganizationText muted>Cargando inventario…</OrganizationText>}
    {link}
  </>;
  const hasOtherMarks=read.marked>read.manual.marked;
  return <GranularCoveragePanel scope={heading} marked={hasOtherMarks?read.marked:read.manual.marked}
    denominator={hasOtherMarks?null:read.manual.total} reading={item.medium!=="audiovisual"}
    caption={hasOtherMarks?"Marcas de todos los alcances":read.manual.total?"Mi lista":"Sin unidades en mi lista"}>
    {link}
    {guides.map(({id,durable,marked},index)=><OrganizationButton key={id}
      label={`Guía Kitsu${guides.length>1?` ${index+1}`:""} · ${durable} conocidos · ${marked} vistos`} variant="link"
      onPress={()=>onOpen?onOpen(`kitsu:${id}`,0):router.push({pathname:"/title/[id]/units",params:{id:item.id,source:`kitsu:${id}`}})}/>)}
  </GranularCoveragePanel>;
}
