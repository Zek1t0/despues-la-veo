import { useEffect, useState } from "react";
import { civilDateLabel, editorialClock, visibleGuideCoverage } from "../../core/granularCoverage";
import { useGranularDay } from "./useGranularDay";
import { useRouter } from "expo-router";
import type { SavedTitleWithProviderReferences } from "../../core/savedTitle";
import { progressEligibility, parseProgressPosition } from "../../core/personalProgress";
import { progressPositionLabel } from "../../core/personalProgressPresentation";
import type { GranularRow } from "../../storage/granularRepo";
import type { ProgressDatabase } from "../../storage/personalProgressRepo";
import { readGranularScreen } from "../../storage/granularPresentationRepo";
import { readGranularGuide } from "../../storage/granularInventory";
import { observeLibraryProjection } from "../../storage/libraryInvalidation";
import { OrganizationButton, OrganizationError, OrganizationText } from "../organization/OrganizationUI";
import { GranularEditorialSummary } from "./GranularEditorialSummary";
import { ObservedPersonalProgress } from "../progress/ObservedPersonalProgress";
import { parseEditorialEpisode } from "../../core/editorialEpisode";
import { parseEditorialChapter, supportsEditorialChapters } from "../../core/editorialChapter";
import { readMangaDexSummary } from "../../storage/mangaDexLocalProjection";
import { readKitsuInventory } from "../../storage/kitsuInventory";
import { readGranularSource, readLocalUnitPage, type GranularSourcePreference } from "../../storage/granularLocalNavigation";

export function kitsuGuideReferences(item: SavedTitleWithProviderReferences) {
  return item.medium === "audiovisual" && item.contentFamily === "anime" && progressEligibility(item) !== "none"
    ? item.providerReferences.filter(ref => ref.provider === "kitsu" && ref.resourceNamespace === "anime" && /^[1-9][0-9]*$/.test(ref.externalId))
    : [];
}

export function granularHeading(item: SavedTitleWithProviderReferences) {
  return item.medium==="audiovisual" ? "Episodios" : "Capítulos";
}
export function mangaDexGuideReferences(item: SavedTitleWithProviderReferences) {
  return supportsEditorialChapters(item) && progressEligibility(item)!=="none" ? item.providerReferences.filter(ref =>
    ref.provider === "mangadex" && ref.resourceNamespace === "manga" &&
    /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(ref.externalId)) : [];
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
  if (raw?.kind === "chapter") {
    const {number}=parseEditorialChapter(raw);
    return number===null?"Capítulo sin número":`Cap. ${number.replace(".",",")}`;
  }
  const coordinate=parseProgressPosition(raw);
  return coordinate ? progressPositionLabel(coordinate,true) : "";
}

async function readPreview(item:SavedTitleWithProviderReferences,database?:ProgressDatabase){
  const saved=await readGranularSource(item.id,database);
  const mangaDex = saved && mangaDexGuideReferences(item).find(ref=>`mangadex:${ref.externalId}`===saved.source);
  if (mangaDex) {
    const summary=await readMangaDexSummary({ownerId:item.id,mangaId:mangaDex.externalId},database);
    return {scope:saved,label:"Guía MangaDex",count:summary.marked,known:summary.known,
      showKnownProgress:false,status:`${summary.publications} publicaciones identificadas · Cobertura sin acreditar`};
  }
  if(saved?.source.startsWith("kitsu:")&&kitsuGuideReferences(item).some(ref=>`kitsu:${ref.externalId}`===saved.source)){
    const inventory=await readKitsuInventory({ownerId:item.id,animeId:saved.source.slice(6)},database);
    const upcoming=inventory.evidence&&!inventory.stale&&inventory.past+inventory.currentDay+inventory.future>0?inventory.future:undefined;
    return {scope:saved,label:"Guía Kitsu",count:inventory.marked,known:inventory.durable,upcoming,next:inventory.next,
      boundary:inventory.nextEvidenceChange,status:inventory.stale?"Información vencida":{
        unknown:"Cobertura desconocida",partial:"Cobertura parcial",terminal:"Recorrido completo",empty:"Consulta sin episodios",
      }[inventory.coverage]};
  }
  if(saved&&item.providerReferences.some(ref=>ref.provider==="tmdb"&&ref.resourceNamespace==="tv"&&ref.externalId===saved.source)){
    const guideScope={ownerId:item.id,seriesId:saved.source,season:saved.season,language:"es-AR"};
    const cached=await readGranularGuide(guideScope,database);
    const index=cached?.index??[];
    const season=index.length&&!index.some(entry=>entry.number===saved.season)?index[0].number:saved.season;
    const data=await readGranularScreen(item.id,{...guideScope,season},database);
    const guide=data.guide;
    const clock=editorialClock(new Date(),guide?.indexCheckedAt,guide?.checkedAt);
    const coverage=guide?visibleGuideCoverage(guide,season,clock):null;
    return {scope:{source:saved.source,season},label:season?`TMDB · Temporada ${season}`:"TMDB · Especiales",
      count:guide?.members.filter(row=>row.marked&&!row.retired).length,known:guide?.members.filter(row=>!row.retired).length,
      status:coverage?.caption,showKnownProgress:false,
      coverage:coverage?.denominator!=null&&coverage.percent!=null?{count:coverage.counted,denominator:coverage.denominator,percent:coverage.percent}:undefined};
  }
  if(saved?.source==="history"){
    const scope={ownerId:item.id,source:"history"} as const;
    const known=(await readLocalUnitPage(scope,{status:"active"},1,1,database)).total;
    if(known>0)return {scope:saved,label:"Unidades históricas",known,count:(await readLocalUnitPage(scope,{status:"marked"},1,1,database)).total};
  }
  let group=saved?.source==="manual"?saved.group:undefined;
  let data=await readGranularScreen(item.id,null,database,Date.now(),group);
  const label=data.groups.find(row=>row.id===group)?.label;
  if(typeof group==="string"&&!label){group=undefined;data=await readGranularScreen(item.id,null,database);}
  return {scope:{source:"manual",season:0,group},label:label?`Tu lista · ${label}`:group===null?"Tu lista · Sin grupo":"Tu lista",
    count:data.manual.marked,known:data.manual.total};
}

export function GranularPreview({ item, isolated = false, database, onOpen, active = true }: {
  item: SavedTitleWithProviderReferences; isolated?:boolean; active?:boolean; database?:ProgressDatabase;
  onOpen?:(source:string,season:number,group?:string|null)=>void;
}) {
  const router=useRouter();
  const eligible=granularTitleEligible(item);
  const [projection,setProjection]=useState<{ownerId:string;summary:Awaited<ReturnType<typeof readPreview>>}|null>(null);
  const summary=projection?.ownerId===item.id?projection.summary:null;
  const {day,boundaryPassed}=useGranularDay(undefined,undefined,summary?.boundary);
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if(!eligible||isolated||!active)return;
    return observeLibraryProjection(()=>readPreview(item,database),value=>{setProjection({ownerId:item.id,summary:value});setFailed(false);},
      ids=>ids.includes(item.id),()=>{setProjection(null);setFailed(true);},true);
  },[eligible,isolated,active,item,database,retry,day,boundaryPassed]);
  if(!eligible||isolated)return null;
  const heading=granularHeading(item);
  const open=({source,season,group}:GranularSourcePreference)=>onOpen?onOpen(source,season,group):
    router.push({pathname:"/title/[id]/units",params:{id:item.id,source,season:String(season),...(group!==undefined?{group:group??"ungrouped"}:{})}});
  const link=<OrganizationButton label={`Ver ${heading.toLowerCase()}`} icon="chevron-forward" variant="primary" stretch
    onPress={()=>open(summary?.scope??{source:"manual",season:0})}/>;
  if(!summary)return <>
    {failed?<OrganizationError error="No se pudo leer el inventario." retry={()=>setRetry(value=>value+1)}/>:
      <OrganizationText muted>Cargando inventario…</OrganizationText>}
    {link}
  </>;
  return <GranularEditorialSummary variant="compact" source={summary.label} reading={item.medium!=="audiovisual"}
    knownLabel={summary.scope.source.startsWith("mangadex:")?"Agrupaciones conocidas":undefined}
    count={summary.count} known={summary.known} upcoming={boundaryPassed?undefined:summary.upcoming}
    coverage={summary.coverage} showKnownProgress={summary.showKnownProgress}
    status={summary.status} next={!boundaryPassed&&summary.next?<OrganizationText muted>Próxima emisión prevista · {civilDateLabel(summary.next)}</OrganizationText>:undefined}>
    {link}
    <ObservedPersonalProgress itemId={item.id} classification={item} database={database} active={active} quickAdvance={false}/>
  </GranularEditorialSummary>;
}
