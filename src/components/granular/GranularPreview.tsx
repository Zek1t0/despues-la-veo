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

export function granularHeading(item: SavedTitleWithProviderReferences) {
  return item.medium==="audiovisual" ? "Episodios" : "Capítulos";
}
export function granularTitleEligible(item: SavedTitleWithProviderReferences) {
  return item.medium==="literature" || progressEligibility(item)!=="none";
}
export function unitLabel(row: GranularRow) {
  const coordinate=parseProgressPosition(JSON.parse(row.coordinate));
  return coordinate ? progressPositionLabel(coordinate,true) : "";
}

export function GranularPreview({ item, isolated = false, database, onOpen }: {
  item: SavedTitleWithProviderReferences; isolated?:boolean; database?:ProgressDatabase;
  onOpen?:(source:string,season:number)=>void;
}) {
  const router=useRouter();
  const eligible=granularTitleEligible(item);
  const [read,setRead]=useState<Awaited<ReturnType<typeof readGranularScreen>>|null>(null);
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if (!eligible || isolated) return;
    return observeLibraryProjection(()=>readGranularScreen(item.id,null,database),
      data=>{setRead(data);setFailed(false);},ids=>ids.includes(item.id),()=>{setRead(null);setFailed(true);},true);
  },[eligible,isolated,item.id,database,retry]);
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
  </GranularCoveragePanel>;
}
