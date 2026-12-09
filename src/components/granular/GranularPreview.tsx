import { useEffect, useState } from "react";
import { View } from "react-native";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { space } from "../../theme/presentation";
import { civilDateLabel } from "../../core/granularCoverage";
import { useGranularDay } from "./useGranularDay";
import { useRouter } from "expo-router";
import type { SavedTitleWithProviderReferences } from "../../core/savedTitle";
import { progressEligibility, parseProgressPosition } from "../../core/personalProgress";
import { progressPositionLabel } from "../../core/personalProgressPresentation";
import type { GranularRow } from "../../storage/granularRepo";
import type { ProgressDatabase } from "../../storage/personalProgressRepo";
import { readGranularScreen } from "../../storage/granularPresentationRepo";
import { observeLibraryProjection } from "../../storage/libraryInvalidation";
import { OrganizationButton, OrganizationError, OrganizationText } from "../organization/OrganizationUI";
import { GranularEditorialSummary } from "./GranularEditorialSummary";
import { ObservedPersonalProgress } from "../progress/ObservedPersonalProgress";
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

export function GranularPreview({ item, isolated = false, database, onOpen, active = true }: {
  item: SavedTitleWithProviderReferences; isolated?:boolean; active?:boolean; database?:ProgressDatabase;
  onOpen?:(source:string,season:number)=>void;
}) {
  const router=useRouter();
  const {theme}=useAppTheme();
  const eligible=granularTitleEligible(item);
  const [read,setRead]=useState<Awaited<ReturnType<typeof readGranularScreen>>|null>(null);
  const [guides,setGuides]=useState<{id:string; inventory:Awaited<ReturnType<typeof readKitsuInventory>>}[]>([]);
  const kitsuKey=kitsuGuideReferences(item).map(ref=>ref.externalId).join(",");
  const boundary=guides.reduce<number|undefined>((earliest,{inventory})=>{
    const next=inventory.nextEvidenceChange;
    return next==null?earliest:Math.min(earliest??next,next);
  },undefined);
  const {day,boundaryPassed}=useGranularDay(undefined,undefined,boundary);
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if (!eligible || isolated) return;
    return observeLibraryProjection(async()=>({
      data:await readGranularScreen(item.id,null,database),
      guides:await Promise.all(kitsuKey.split(",").filter(Boolean).map(async id=>{
        const inventory=await readKitsuInventory({ownerId:item.id,animeId:id},database);
        return {id,inventory};
      })),
    }), ({data,guides})=>{setRead(data);setGuides(guides);setFailed(false);},ids=>ids.includes(item.id),()=>{setRead(null);setFailed(true);},true);
  },[eligible,isolated,item.id,database,retry,kitsuKey,day,boundaryPassed]);
  if (!eligible || isolated) return null;
  const heading=granularHeading(item);
  const link=<OrganizationButton label={`Ver ${heading.toLowerCase()}`} icon="chevron-forward" variant="link"
    onPress={()=>onOpen?onOpen("manual",0):router.push({pathname:"/title/[id]/units",params:{id:item.id}})} />;
  if (!read) return <>
    {failed ? <OrganizationError error="No se pudo leer el inventario." retry={()=>setRetry(value=>value+1)}/> :
      <OrganizationText muted>Cargando inventario…</OrganizationText>}
    {link}
  </>;
  const reading=item.medium!=="audiovisual";
  const available=guides.filter(({inventory})=>inventory.evidence||inventory.durable>0);
  const openGuide=(id:string)=>onOpen?onOpen(`kitsu:${id}`,0):router.push({pathname:"/title/[id]/units",params:{id:item.id,source:`kitsu:${id}`}});
  const cursor=<ObservedPersonalProgress itemId={item.id} classification={item} database={database} active={active}/>;
  const otherGuides=guides.filter(guide=>!available.includes(guide)).map(({id})=>
    <OrganizationButton key={id} label="Ver Guía Kitsu" variant="link" onPress={()=>openGuide(id)}/>);
  if (!available.length) return <GranularEditorialSummary variant="compact" source={heading} count={read.manual.marked}
    known={read.manual.total} reading={reading} status="Tu lista">
    {link}
    {otherGuides}
    {cursor}
  </GranularEditorialSummary>;

  return <View style={{gap:space.sm}}>
    <OrganizationText heading>{heading}</OrganizationText>
    {available.map(({id,inventory},index)=>{
      const fresh=!!inventory.evidence&&!inventory.stale&&!boundaryPassed;
      const upcoming=fresh&&inventory.past+inventory.currentDay+inventory.future>0?inventory.future:undefined;
      const status=inventory.stale?"Información vencida":{
        unknown:"Cobertura desconocida",partial:"Cobertura parcial",terminal:"Recorrido completo",empty:"Consulta sin episodios",
      }[inventory.coverage];
      return <GranularEditorialSummary key={id} variant="compact" source={available.length===1?"Guía Kitsu":`Guía Kitsu ${index+1}`}
        count={inventory.marked} known={inventory.durable} upcoming={upcoming} reading={reading} status={status}
        next={fresh&&inventory.next&&<OrganizationText muted>Próxima emisión prevista · {civilDateLabel(inventory.next)}</OrganizationText>}>
        <OrganizationButton label={`Ver ${heading.toLowerCase()}`} icon="chevron-forward" variant="primary" stretch onPress={()=>openGuide(id)}/>
        {index===available.length-1&&<>
          <View style={{borderTopWidth:1,borderColor:theme.global.border,paddingTop:space.xs}}>
            <OrganizationButton label={`Tu lista · ${read.manual.marked} de ${read.manual.total} ${reading?"leídos":"vistos"}`}
              icon="chevron-forward" variant="link" stretch
              onPress={()=>onOpen?onOpen("manual",0):router.push({pathname:"/title/[id]/units",params:{id:item.id}})}/>
          </View>
          {otherGuides}
          {cursor}
        </>}
      </GranularEditorialSummary>;
    })}
  </View>;
}
