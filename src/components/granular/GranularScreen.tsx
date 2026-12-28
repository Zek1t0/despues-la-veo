import { granularTimer, traceGranular, traceGranularEvent } from "../../core/granularPerformance";
import { Ionicons } from "@expo/vector-icons";
import { OptionMenu } from "../organization/OptionMenu";
import { ObservedPersonalProgress } from "../progress/ObservedPersonalProgress";
import { consumptionIntent, requestGeneration, type ConsumptionDateMode } from "../../core/granularInteraction";
import { GranularEditorialSummary } from "./GranularEditorialSummary";
import { useGranularDay } from "./useGranularDay";
import type { ProgressDatabase } from "../../storage/personalProgressRepo";
import { createRef, useCallback, useEffect, useMemo, useRef, useState, type Context } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ActivityIndicator, FlatList, Image, Platform, Pressable, ScrollView, Text, View, VirtualizedList, useWindowDimensions, type ImageSourcePropType, type ViewToken } from "react-native";
import type { SavedTitleWithProviderReferences } from "../../core/savedTitle";
import { canonicalChapter, parseProgressPosition, progressEligibility, type ProgressPosition } from "../../core/personalProgress";
import { civilDateLabel, editorialClock, localCivilDay, partitionGranularSelection, unitAvailability, visibleGuideCoverage } from "../../core/granularCoverage";
import { newGranularUuid } from "../../core/granularTracking";
import { downloadGranularGuide, downloadGranularGuideIndex, readGranularGuide, type GuideScope } from "../../storage/granularInventory";
import { confirmManualRange, previewManualRange, type ManualRange } from "../../storage/granularManualInventory";
import { deleteManualGranularGroup, listGranularUnits, retireGranularUnit, saveGranularGroup, saveGranularUnit, setGranularDecisions,
  setGranularEnabled, state, type GranularRow, type PageCursor, type UnitFilter } from "../../storage/granularRepo";
import { readGranularScreen, readScopeWithDb } from "../../storage/granularPresentationRepo";
import { subscribeLibraryInvalidation } from "../../storage/libraryInvalidation";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { ActionPanel, ConfirmAction } from "../ActionPanel";
import { radius, space, type } from "../../theme/presentation";
import { OrganizationButton as Button, OrganizationCard as Card, OrganizationError, OrganizationInput as Input, OrganizationText as Label } from "../organization/OrganizationUI";
import { granularHeading, granularTitleEligible, kitsuGuideReferences, mangaDexGuideReferences, unitLabel } from "./GranularPreview";
import { parseEditorialChapter } from "../../core/editorialChapter";
import { readMangaDexSummary } from "../../storage/mangaDexLocalProjection";
import { mangaDexAvailability } from "../../providers/mangadex/availability";
import { mangaDexOperationMessage } from "../../providers/mangadex/presentation";
import { downloadMangaDexInventory } from "../../storage/mangaDexDownload";
import { posterUrl } from "../../providers/tmdb/tmdbImages";
import { kitsuAvailability } from "../../providers/kitsu/availability";
import { admittedImageUrl, providerImagePolicy, KITSU_DEVELOPMENT_IMAGE_HOSTS } from "../../core/mediaImagePresentation";
import { androidPublicRelease } from "../../core/androidPublicRelease";
import { downloadKitsuInventory, KitsuInventoryRestartRequired, readKitsuInventory, readKitsuWindow, readKitsuWindowWithDb,
  type DownloadResult } from "../../storage/kitsuInventory";
import { assertLocalUnitSelectionWithDb, createGranularIntervalConfirmation, hasPendingGranularInterval, prepareGranularInterval, prepareGranularReset, readGranularSource, readHistoricalUnitDates, readHistoricalUnitDatesWithDb, readLocalUnitPage, resolveGranularRangeSelection, saveGranularNavigation, saveGranularSource,
  type LocalUnitScope } from "../../storage/granularLocalNavigation";

const wrap = {flexDirection:"row",flexWrap:"wrap",gap:space.sm,alignItems:"center"} as const;
const pageSize=40;
type Screen = Awaited<ReturnType<typeof readGranularScreen>>;
type Guide = Awaited<ReturnType<typeof readGranularGuide>>;
type KitsuInventory = Awaited<ReturnType<typeof readKitsuInventory>>;
type ChapterSummary = Awaited<ReturnType<typeof readMangaDexSummary>>;
type ScopeProjection = {
  key: string; database?: ProgressDatabase; sampledAt: number; clockKey: string;
  screen: Screen; guide: Guide | null; inventory: KitsuInventory | null; chapters: ChapterSummary | null;
  history: number; reset: { total: number; revision: number } | null;
};
function projectionClock(value: Pick<ScopeProjection,"screen"|"inventory">, now:number) {
  const checked = value.inventory?.evidence?.checkedAt;
  const clock=editorialClock(new Date(now),checked??value.screen.guide?.indexCheckedAt,checked??value.screen.guide?.checkedAt);
  const boundary=value.inventory?.nextEvidenceChange;
  return JSON.stringify([clock.day,clock.current,boundary!=null&&now>=boundary]);
}
type Interval = Awaited<ReturnType<typeof prepareGranularInterval>>;
type IntervalConfirmation = ReturnType<typeof createGranularIntervalConfirmation>;
type Confirmation={rows:GranularRow[]; marked:boolean; revision:number; scope:GuideScope|null; guideRevision:number|null;
  today:string; preset:boolean; bulk:boolean; local:LocalUnitScope; done:number; failed:boolean; dates?:Map<string,string|null>};
type Editor={kind:"unit"|"range"|"group";revision:number; id?:string; mode:ProgressPosition["mode"]; group:string|null;
  first:string;last:string;season:string;label:string; groupKind:"manual"|"season"|"volume"};
const filters=[["active","Todas"],["marked","Marcadas"],["pending","Sin marcar"],["retired","Retiradas"],["announced","Anunciadas"]] as const;
const errorText=(error:unknown)=>error instanceof Error?error.message:"No se pudo completar la operación.";
const asInteger=(raw:string)=>/^\d+$/.test(raw.trim())?Number(raw):NaN;
const decisionEligible=(row:GranularRow)=>!row.retired&&(row.chapterIdentity===undefined||row.chapterIdentity==="known");

// The bounded inventory owns its scroll metrics instead of inheriting the outer list's.
const InventoryListContext=(VirtualizedList as unknown as {contextType:Context<unknown>}).contextType;

export function GranularScreen({item,database,fixtureGuide,fixtureKitsu,fixtureMangaDex,initialSource,initialSeason,initialGroup,fixtureArtwork,onBack,active=true}:{onBack?:()=>void;fixtureArtwork?:ImageSourcePropType;active?:boolean;initialSource?:string;initialSeason?:number;initialGroup?:string|null;item:SavedTitleWithProviderReferences; database?:ProgressDatabase; fixtureGuide?:Parameters<typeof downloadGranularGuide>[2]; fixtureKitsu?:Parameters<typeof downloadKitsuInventory>[4]; fixtureMangaDex?:NonNullable<Parameters<typeof downloadMangaDexInventory>[4]>["fixtureClient"]}) {
  const {theme}=useAppTheme();
  const {width,height,fontScale}=useWindowDimensions();
  const { top, bottom, left, right } = useSafeAreaInsets();
  const [containerWidth,setContainerWidth]=useState<number|null>(null);
  const list = useRef<FlatList<GranularRow>>(null);
  const visibleAnchor=useRef<string|null>(null);
  const pendingLayoutAnchor=useRef<{id:string; relative:number; focus:boolean; revision:number; attempts:number; estimated:boolean}|null>(null);
  const inventoryViewport=useRef<View>(null);
  const inventoryRows=useRef(new Map<string,View>());
  const inventoryChecks=useRef(new Map<string,View>());
  const inventoryOffset=useRef(0);
  const anchorIntent=useRef(0);
  const anchorTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(anchorTimer.current)clearTimeout(anchorTimer.current);},[]);
  const [usableHeight,setUsableHeight]=useState(height);
  const onViewableItemsChanged=useRef(({viewableItems}:{viewableItems:ViewToken[]})=>{
    if(!pendingLayoutAnchor.current&&viewableItems[0])visibleAnchor.current=viewableItems[0].key;
  }).current;
  const viewabilityConfig=useRef({itemVisiblePercentThreshold:20}).current;
  const managementTrigger = useRef<View>(null);
  const [groupRemoval, setGroupRemoval] = useState<{id:string;label:string;revision:number}|null>(null);
  const kitsu = kitsuGuideReferences(item);
  const mangaDex = mangaDexGuideReferences(item);
  const validMangaDex = (value?:string) => mangaDex.some(ref=>`mangadex:${ref.externalId}`===value);
  const [chosenSource,setSource]=useState(()=>kitsu.some(ref=>`kitsu:${ref.externalId}`===initialSource) || validMangaDex(initialSource) ||
    item.providerReferences.some(ref=>ref.provider==="tmdb"&&ref.resourceNamespace==="tv"&&ref.externalId===initialSource)||initialSource==="history"?initialSource!:"manual");
  const source=chosenSource.startsWith("mangadex:")&&!validMangaDex(chosenSource)?"manual":chosenSource;
  const [sourceReady,setSourceReady]=useState(initialSource!==undefined||item.medium!=="comic");
  const [season,setSeason]=useState(()=>Number.isInteger(initialSeason)&&initialSeason!>=0&&initialSeason!<=9999?initialSeason!:0);
  const [group,setGroup]=useState<string|null|undefined>(initialGroup);
  useEffect(()=>{
    if(sourceReady)return;
    let current=true;
    void readGranularSource(item.id,database).then(saved=>{
      if(!current||!saved)return;
      if(saved.source==="manual"){setGroup(saved.group);return;}
      if(saved.source.startsWith("mangadex:"))setSource(saved.source);
    }).catch(cause=>{if(current)setError(errorText(cause));}).finally(()=>{if(current)setSourceReady(true);});
    return ()=>{current=false;};
  },[sourceReady,item.id,database]);
  useEffect(()=>{
    if(!active||!sourceReady)return;
    void saveGranularSource(item.id,{source,season,group:source==="manual"?group:undefined},database)
      .catch(cause=>setError(errorText(cause)));
  },[active,item.id,source,season,group,database,sourceReady]);
  const [filter,setFilter]=useState<UnitFilter["status"]|"announced">("active"), [grid,setGrid]=useState(item.medium === "audiovisual" && item.primaryFormat === "tv");
  const [storedScreen,setScreen]=useState<Screen|null>(null), [guide,setGuide]=useState<Guide>(null);
  const [groups,setGroups]=useState<Screen["groups"]>([]);
  const [storedRows,setRows]=useState<GranularRow[]>([]);
  const [query,setQuery]=useState("");
  const [pageDraft,setPageDraft]=useState("");
  const [editingPage,setEditingPage]=useState(false);
  const [pageInfo,setPageInfo]=useState({page:1,pages:0,total:0});
  const [pageError,setPageError]=useState<string|null>(null);
  const requestedPage=useRef<number|"restore">( "restore");
  const pagePending=useRef(false);
  const displayedPage=useRef<number|null>(null);
  const [inventory,setInventory]=useState<KitsuInventory|null>(null);
  const [chapterSummary,setChapterSummary]=useState<ChapterSummary|null>(null);
  const [chapterDownloadResult,setChapterDownloadResult]=useState<string|null>(null);
  const [metadata,setMetadata]=useState<Awaited<ReturnType<typeof readKitsuWindow>>>(new Map());
  const [resetCount,setResetCount]=useState(0);
  const [historyCount,setHistoryCount]=useState(0);
  const [downloadOutcome,setDownloadOutcome]=useState<{
    stop:DownloadResult["stop"]|"error"|"restart"; records:number|null; updating:boolean; intent:"refresh"|"continue";
  }|null>(null);
  const [interval,setInterval]=useState<{plan:Interval;confirmation:IntervalConfirmation;endpoint:string;error:string|null}|null>(null);
  const [error,setError]=useState<string|null>(null), [busy,setBusy]=useState(false), [loading,setLoading]=useState(true);
  useEffect(()=>{
    if(loading||busy)return;
    const painted=granularTimer("screen.committedFrames");
    if(!painted)return;
    let second:number|undefined;
    const first=requestAnimationFrame(()=>{second=requestAnimationFrame(()=>painted());});
    return ()=>{cancelAnimationFrame(first);if(second!==undefined)cancelAnimationFrame(second);};
  },[loading,busy]);
  const [selected,setSelected]=useState<Record<string,GranularRow>>({});
  const [choice,setChoice]=useState<Confirmation|null>(null);
  const [dateMode,setDateMode]=useState<ConsumptionDateMode>("none"), [date,setDate]=useState("");
  const [focused,setFocused]=useState<string|null>(null);
  const [cardDetail,setCardDetail]=useState<{id:string;heading:string;title:string|null;overview?:string;image?:string}|null>(null);
  const [readMessage,setReadMessage]=useState("Restaurando posición…");
  const [downloadMessage,setDownloadMessage]=useState<string|null>(null);
  const [downloadProgress,setDownloadProgress]=useState<{records:number;total:number|null}|null>(null);
  const [revealed,setRevealed]=useState<string|null>(null);
  const [failedArtwork,setFailedArtwork]=useState<string|null>(null);
  const [editor,assignEditor]=useState<Editor|null>(null);
  const [range,setRange]=useState<Awaited<ReturnType<typeof previewManualRange>>|null>(null);
  const massWrite=useRef(false);
  const lock=useRef(false), loadGeneration=useRef(0);
  const editorRequests=useRef(requestGeneration()).current;
  function setEditor(value:Editor|null) {
    editorRequests.invalidate();
    setRange(null);
    assignEditor(value);
  }
  const selectedRevision=useRef<number|undefined>(undefined);
  const controller=useRef<AbortController|null>(null);
  const kitsuDownload=useRef(false);
  const eligible=granularTitleEligible(item);
  const explicit=item.medium==="literature" || progressEligibility(item)==="explicit";

  const tv=item.providerReferences.filter(ref=>ref.provider==="tmdb" && ref.resourceNamespace==="tv");
  const activeSeries=tv.some(ref=>ref.externalId===source)?source:null;
  const scope=useMemo<GuideScope|null>(()=>activeSeries?{ownerId:item.id,seriesId:activeSeries,language:"es-AR",season}:null,[item.id,activeSeries,season]);
  const animeId=kitsu.find(ref=>`kitsu:${ref.externalId}`===source)?.externalId;
  const kitsuScope=useMemo(()=>animeId?{ownerId:item.id,animeId}:null,[item.id,animeId]);
  const mangaId=mangaDex.find(ref=>`mangadex:${ref.externalId}`===source)?.externalId;
  const mangaScope=useMemo(()=>mangaId?{ownerId:item.id,mangaId,source:"mangadex" as const}:null,[item.id,mangaId]);
  const currentKitsuScope=useRef(kitsuScope);
  currentKitsuScope.current=kitsuScope;
  const history=source==="history";
  const manual=!scope&&!kitsuScope&&!mangaScope&&!history;
  const remoteAllowed=!!fixtureKitsu?.load||kitsuAvailability(Platform.OS).enabled;
  const mangaDexAllowed=(__DEV__&&!!database&&!!fixtureMangaDex)||mangaDexAvailability(Platform.OS).developmentEnabled;
  const localScope=useCallback((value:Screen|null):LocalUnitScope=>mangaScope??(kitsuScope?{...kitsuScope,source:"kitsu"}:
    scope?{...scope,source:"tmdb",group:value?.guide?.group??null}:
    history?{ownerId:item.id,source:"history"}:{ownerId:item.id,source:"manual",group}),[item.id,scope,kitsuScope,mangaScope,history,group]);

  const checkedAt=inventory?.evidence?.checkedAt;
  const clock=useGranularDay(checkedAt??storedScreen?.guide?.indexCheckedAt,checkedAt??storedScreen?.guide?.checkedAt,inventory?.nextEvidenceChange);
  const today=clock.day;
  const [snapshotKey,setSnapshotKey]=useState("");
  const scopeKey=JSON.stringify([item.id,source,season,group===undefined?"all":group,scope?.seriesId,kitsuScope?.animeId]);
  const projectionKey=JSON.stringify([scopeKey,filter,today,query]);
  const structureCache=useRef<ScopeProjection|null>(null);
  const loadedWindow=useRef<string|null>(null);
  const currentProjection=snapshotKey===projectionKey;
  const screen=currentProjection?storedScreen:null, rows=currentProjection?storedRows:[];
  const coverage=screen?.guide?visibleGuideCoverage(screen.guide,season,clock):null;
  const enabled=eligible && (!explicit || !!screen?.enabled);
  const memberById=useMemo(()=>new Map(screen?.guide?.members.map(member=>[member.unitId,member])??[]),[screen]);
  const filtersFor = useCallback((view:Screen|null):UnitFilter=>({
    source:scope?"tmdb":"manual",seriesId:scope?.seriesId,season:scope?.season,group:scope?view?.guide?.group??null:group,
    status:filter==="announced"?"active":filter,
    unitIds:scope&&!view?.guide?.group?[]:filter==="announced" ? (view?.guide?.members??[])
      .filter(member=>unitAvailability(member.airDate,member.retired,today)==="Anunciado").map(member=>member.unitId) : undefined,
  }),[scope,group,filter,today]);
  const listFilter=useMemo(()=>filtersFor(screen),[filtersFor,screen]);

  const reload=useCallback(async(reuse=false)=>{
    if(!active||!sourceReady)return;
    const endReload=granularTimer("screen.reload");
    const generation=++loadGeneration.current;
    setLoading(true);
    try{
      const readStructure=async():Promise<ScopeProjection>=>{
        const sampledAt=Date.now();
        const [screen,guide,inventory,historical,chapters]=await Promise.all([
          traceGranular("screen.structure",()=>readGranularScreen(item.id,scope,database,sampledAt,group)),
          scope?readGranularGuide(scope,database):null,
          kitsuScope?traceGranular("screen.inventory",()=>readKitsuInventory(kitsuScope,database,sampledAt)):null,
          traceGranular("screen.history",()=>readLocalUnitPage({ownerId:item.id,source:"history"}, {}, 1, 1, database)),
          mangaScope?readMangaDexSummary(mangaScope,database):null,
        ]);
        const target=localScope(screen);
        const reset=target.source==="tmdb"&&screen.guide?.group?
          await readLocalUnitPage(target,{status:"marked"},1,1,database):null;
        return {key:scopeKey,database,sampledAt,clockKey:projectionClock({screen,inventory},sampledAt),
          screen,guide,inventory,chapters,history:historical.total,reset};
      };
      const cached=structureCache.current;
      const now=Date.now();
      const reusable=reuse&&cached?.key===scopeKey&&cached.database===database&&
        now>=cached.sampledAt&&cached.clockKey===projectionClock(cached,now);
      const requested=requestedPage.current;
      const readWindow=async(value:Screen)=>{
        const filterValue=filtersFor(value);
        return traceGranular("screen.window",()=>readLocalUnitPage(localScope(value),{
          query,status:filterValue.status,unitIds:scope?filterValue.unitIds:undefined,
          announcedAfter:kitsuScope&&filter==="announced"?today:undefined,
        },pageSize,requested,database));
      };
      let structure=reusable?cached:await readStructure();
      if(generation!==loadGeneration.current)return;
      let page=await readWindow(structure.screen);
      if(generation!==loadGeneration.current)return;
      if(reusable&&structure.screen.revision!==page.revision){
        structure=await readStructure();
        if(generation!==loadGeneration.current)return;
        page=await readWindow(structure.screen);
      }
      if(generation!==loadGeneration.current)return;
      const {screen:value,inventory:kitsuInventory,reset}=structure;
      const target=localScope(value);
      const window=kitsuScope?await traceGranular("screen.metadata",()=>readKitsuWindow(kitsuScope,page.rows.map(row=>row.id),database)):new Map();
      if(generation!==loadGeneration.current) return;
      if (value.revision!==page.revision || reset&&page.revision!==reset.revision) throw Error("El inventario cambió durante la lectura. Reintenta.");
      structureCache.current=structure;
      loadedWindow.current=projectionKey;
      setGuide(structure.guide);setGroups(value.groups);
      setError(null);
      setSnapshotKey(projectionKey);setScreen(value);
      setRows(page.rows);setPageInfo(page);
      if(pagePending.current||displayedPage.current!==page.page)setPageDraft(String(page.page));
      displayedPage.current=page.page;
      setInventory(kitsuInventory);setMetadata(window);setHistoryCount(structure.history);
      setChapterSummary(structure.chapters);
      setResetCount(structure.chapters?.actionableMarked??kitsuInventory?.marked??reset?.total??(target.source==="manual"?value.manual.marked:0));
      if (selectedRevision.current!==undefined && selectedRevision.current!==page.revision) {
        setSelected({}); selectedRevision.current=undefined;
      }
      if(pagePending.current){
        pagePending.current=false;
        if(page.rows.length){
          await traceGranular("screen.saveAnchor",()=>saveGranularNavigation(target,page.rows[0].id,page.page,database));
          if(generation===loadGeneration.current)requestedPage.current="restore";
        }
      }
    }catch(cause){if(generation===loadGeneration.current)setError(errorText(cause));}
    finally{endReload?.();if(generation===loadGeneration.current){setLoading(false);setReadMessage(item.medium==="audiovisual"?"Cargando episodios…":"Cargando capítulos…");}}
  },[active,sourceReady,item.id,item.medium,scope,scopeKey,group,database,filtersFor,projectionKey,localScope,kitsuScope,mangaScope,query,filter,today]);
  const latestReload=useRef(reload);
  latestReload.current=reload;
  useEffect(()=>{
    void reload(true);
    return ()=>{loadGeneration.current++;};
  },[reload]);
  useEffect(()=>{
    const cached=structureCache.current;
    if(active&&cached&&loadedWindow.current===projectionKey&&cached.clockKey!==projectionClock(cached,Date.now()))void latestReload.current();
  },[active,clock.current,clock.boundaryPassed,projectionKey]);
  useEffect(()=>subscribeLibraryInvalidation(change=>{
    if(!change.ids.includes(item.id))return;
    granularTimer("screen.invalidation")?.();
    structureCache.current=null;
    if(!massWrite.current&&!kitsuDownload.current)void latestReload.current();
  }),[item.id]);
  useEffect(()=>()=>controller.current?.abort(),[]);
  useEffect(()=>{if(!active){controller.current?.abort();requestedPage.current="restore";pagePending.current=false;setReadMessage("Restaurando posición…");}},[active]);

  function run(action:()=>Promise<void>) {
    if(lock.current)return;
    lock.current=true;setBusy(true);setError(null);
    void action().catch(cause=>setError(errorText(cause))).finally(()=>{lock.current=false;setBusy(false);});
  }
  function jump(value:number) {
    traceGranularEvent("jump");
    if(!Number.isSafeInteger(value)||value<1||value>Math.max(1,pageInfo.pages)){
      setPageError("Ingresá una página válida.");return;
    }
    setPageError(null);setEditingPage(false);setCardDetail(null);setRevealed(null);setFocused(null);
    setReadMessage("Cargando página…");requestedPage.current=value;pagePending.current=true;
    pendingLayoutAnchor.current=null;visibleAnchor.current=null;
    list.current?.scrollToOffset({offset:0,animated:false});void reload(true);
  }
  function clearProjection() {
    pendingLayoutAnchor.current=null;visibleAnchor.current=null;
    list.current?.scrollToOffset({offset:0,animated:false});
    loadGeneration.current++;
    setCardDetail(null);setRevealed(null);setFocused(null);setRows([]);setScreen(null);setGuide(null);setInventory(null);setMetadata(new Map());setError(null);setLoading(true);
    setPageError(null);setEditingPage(false);pagePending.current=false;displayedPage.current=null;
  }
  function switchGroup(value:string|null|undefined) {
    if(lock.current || choice || interval || value===group)return;
    clearProjection();setReadMessage("Restaurando posición…");requestedPage.current="restore";setEditor(null);setChoice(null);setInterval(null);setSelected({});setGroup(value);
  }
  function switchFilter(value:typeof filter) {
    if(lock.current || value===filter)return;
    clearProjection();setReadMessage("Aplicando filtro…");requestedPage.current="restore";setChoice(null);setInterval(null);setFilter(value);
  }
  function switchScope(value:string, number=0){
    if(lock.current || choice || interval || (value===source && number===season && group===undefined))return;
    clearProjection();
    controller.current?.abort();
    setReadMessage("Restaurando posición…");requestedPage.current="restore";setPageDraft("");setQuery("");setDownloadOutcome(null);setChapterDownloadResult(null);setInterval(null);
    setSourceReady(true);setSource(value);setSeason(number);if((value==="manual"||value==="history"||value.startsWith("mangadex:")) && filter==="announced")setFilter("active");setGroup(undefined);setSelected({});setChoice(null);setEditor(null);setRange(null);setRows([]);
  }
  function downloadAnime(intent:"refresh"|"continue"){
    if(!kitsuScope||!remoteAllowed||choice||interval)return;
    run(async()=>{
      const operation=new AbortController();controller.current=operation;
      kitsuDownload.current=true;
      let records:number|null=null;
      const updating=intent==="refresh"&&!!inventory?.evidence;
      setDownloadOutcome(null);
      setDownloadProgress(null);
      setDownloadMessage(intent==="continue"?"Continuando descarga…":inventory?.evidence?"Actualizando guía…":"Descargando guía…");
      try{
        const outcome=await downloadKitsuInventory(kitsuScope,Platform.OS,intent,operation.signal,{...fixtureKitsu,db:database,continuous:true,
          onProgress:progress=>{
            records=progress.records;
            if(currentKitsuScope.current===kitsuScope)setDownloadProgress(progress);
          }});
        if(currentKitsuScope.current===kitsuScope)setDownloadOutcome({stop:outcome.stop,records:outcome.committed?.records??null,updating,intent});
      }catch(cause){
        if(!operation.signal.aborted&&currentKitsuScope.current===kitsuScope){
          setDownloadOutcome({stop:cause instanceof KitsuInventoryRestartRequired?"restart":"error",records,updating,intent});
        }
      }finally{
        controller.current=null;kitsuDownload.current=false;setDownloadMessage(null);setDownloadProgress(null);
        await latestReload.current();
      }
    });
  }
  function downloadChapters(intent:"refresh"|"continue"){
    if(!mangaScope||!mangaDexAllowed||choice||interval)return;
    run(async()=>{
      const operation=new AbortController();
      controller.current=operation;
      kitsuDownload.current=true;
      setChapterDownloadResult(null);
      setDownloadMessage(intent==="continue"?"Continuando descarga…":"Consultando agrupaciones…");
      try{
        const outcome=await downloadMangaDexInventory(mangaScope,Platform.OS,intent,operation.signal,{db:database,fixtureClient:fixtureMangaDex,
          onProgress:groups=>setDownloadMessage(`${groups} agrupaciones confirmadas · Consultando publicaciones…`)});
        setChapterDownloadResult(outcome.canContinue?"Descarga parcial":"Consulta terminada");
      }catch(cause){
        setChapterDownloadResult(operation.signal.aborted?"Consulta cancelada":mangaDexOperationMessage(cause));
      }finally{
        controller.current=null;kitsuDownload.current=false;setDownloadMessage(null);
        await latestReload.current();
      }
    });
  }
  function download(indexOnly:boolean){
    if(!scope||choice||interval)return;
    run(async()=>{
      const active=new AbortController();controller.current=active;
      setDownloadMessage(indexOnly?"Consultando temporadas…":"Actualizando temporada…");
      try{await (indexOnly?downloadGranularGuideIndex(scope,active.signal,{...fixtureGuide,db:database}):downloadGranularGuide(scope,active.signal,{...fixtureGuide,db:database}));}
      finally{controller.current=null;setDownloadMessage(null);await reload();}
    });
  }
  function availability(row:GranularRow) {
    return unitAvailability(kitsuScope?metadata.get(row.id)?.date??null:memberById.get(row.id)?.airDate??null,!!row.retired,today);
  }
  function openChoice(values:GranularRow[],marked:boolean,preset=false,revision=screen?.revision,bulk=false){
    if(!screen || loading || !values.length || revision===undefined || (mangaScope&&values.some(row=>!decisionEligible(row))))return;
    rememberConfirmationOrigin();
    setEditor(null);setRange(null);setDateMode("none");setDate("");
    const pending={rows:values,marked,revision,scope,guideRevision:screen?.guide?.revision??null,today,preset,bulk,
      local:localScope(screen),done:0,failed:false, dates:new Map(screen.guide?.members.map(row=>[row.unitId,row.airDate]))};
    if(!kitsuScope&&!history){setChoice(pending);return;}
    const generation=loadGeneration.current;
    run(async()=>{
      const dates=new Map<string,string|null>();
      for(const batch of partitionGranularSelection(values)){
        const ids=batch.map(row=>row.id);
        if(kitsuScope){
          const window=await readKitsuWindow(kitsuScope,ids,database);
          for(const [id,member] of window)dates.set(id,member.date);
        }else{
          for(const [id,day] of await readHistoricalUnitDates(item.id,ids,database))dates.set(id,day);
        }
      }
      if(generation===loadGeneration.current)setChoice({...pending,dates});
    });
  }
  function preset(){
    if(!scope || !screen?.guide)return;
    run(async()=>{
      const generation=loadGeneration.current;
      const ids=new Set(screen.guide!.eligible);
      let cursor:PageCursor|null=null;
      const matches:GranularRow[]=[];
      let revision=screen.revision;
      do {
        const page=await listGranularUnits(item.id,500,cursor,database,{...listFilter,status:"active",unitIds:[...ids]});
        revision=page.revision;cursor=page.next;matches.push(...page.rows.filter(row=>ids.has(row.id)));
      } while(cursor);
      if(generation===loadGeneration.current) openChoice(matches,true,true,revision);
    });
  }
  function choiceTargets(value: Confirmation){
    return value.rows.filter(row=>(row.marked===1)!==value.marked ||
      (row.consumed_on??null)!==consumptionIntent(value.marked,dateMode,row,value.today,date));
  }
  function submitChoice(){
    traceGranularEvent("confirm");
    if(!choice)return;
    const current=choice;
    const schedule = current.dates ?? new Map(screen?.guide?.members.map(row=>[row.unitId,row.airDate]));
    const authorized = schedule;
    const targets=choiceTargets(current);
    if(!targets.length)return;
    const batches=partitionGranularSelection(targets);
    let revision=current.revision, done=0;
    run(async()=>{
      massWrite.current=true;
      try{
        for(const batch of batches){
          const now=Date.now(), day=localCivilDay(new Date(now));
          if(day!==current.today)throw Error("Cambió el día. Revisá la operación.");
          const intents=batch.map(row=>({unitId:row.id,expectedRevision:row.revision??null,
            marked:current.marked,consumedOn:consumptionIntent(current.marked,dateMode,row,day,date)}));
          await setGranularDecisions(item.id,revision,intents,database,now,async db=>{
            const actual=await state(db,item.id);
            if(actual.revision!==revision || localCivilDay(new Date())!==current.today) throw Error("El inventario o el día cambió. Revisa la selección de nuevo.");
            await assertLocalUnitSelectionWithDb(db,current.local,batch.map(row=>row.id));
            if(current.scope){
              const fresh=await readScopeWithDb(db,current.scope,Date.now());
              if(fresh.revision!==current.guideRevision) throw Error("La guía cambió. Revisa la selección de nuevo.");
              const aired=new Set(fresh.eligible), schedule=new Map(fresh.members.map(unit=>[unit.unitId,unit.airDate]));
              for(const row of batch){
                if(current.preset && !aired.has(row.id))throw Error("Cambió el conjunto de episodios estrenados.");
                if(current.marked && unitAvailability(schedule.get(row.id)??null,false,current.today)==="Anunciado" && authorized.get(row.id)!==schedule.get(row.id))throw Error("Confirma cada unidad anunciada.");
              }
            }
            if(history&&current.marked){
              const dates=await readHistoricalUnitDatesWithDb(db,item.id,batch.map(row=>row.id));
              for(const row of batch){
                if(unitAvailability(dates.get(row.id)??null,false,current.today)==="Anunciado" && authorized.get(row.id)!==dates.get(row.id)) {
                  throw Error("Confirma cada unidad anunciada.");
                }
              }
            }
            if(kitsuScope&&current.marked){
              const window=await readKitsuWindowWithDb(db,kitsuScope,batch.map(row=>row.id),now);
              for(const row of batch){
                if(unitAvailability(window.get(row.id)?.date??null,false,current.today)==="Anunciado" && authorized.get(row.id)!==window.get(row.id)?.date) {
                  throw Error("Confirma cada unidad anunciada.");
                }
              }
            }
          });
          revision++;
          done+=batch.length;
        }
        setChoice(null);
        if(current.bulk)setSelected({});
        setResult(done===1?"1 unidad confirmada.":`${done} unidades confirmadas.`);
      }catch(cause){
        setChoice({...current,done,failed:true});
        setResult(`${done} confirmadas · ${targets.length-done} pendientes. ${errorText(cause)}`);
      }finally{massWrite.current=false;await reload();}
    });
  }
  const [result,setResult]=useState("");
  function startEditor(kind:Editor["kind"],row?:GranularRow){
    if(!screen)return;
    const coordinate=row?parseProgressPosition(JSON.parse(row.coordinate)):null;
    setChoice(null);setRange(null);
    setEditor({kind,revision:screen.revision,id:row?.id,mode:coordinate?.mode??(item.medium==="audiovisual"?"episode":"chapter"),
      group:row?.group_id??group??null,first:coordinate?.mode==="chapter"?coordinate.chapter:coordinate && "episode" in coordinate?String(coordinate.episode):"",
      last:"",season:coordinate?.mode==="season-episode"?String(coordinate.season):"0",
      label:coordinate?.mode==="special"?coordinate.label:row?.label??"",groupKind:"manual"});
  }
  function saveEditor(){
    if(!editor)return;
    const value=editor;
    const ticket=editorRequests.begin();
    run(async()=>{
      if(value.kind==="group")await saveGranularGroup({ownerId:item.id,id:newGranularUuid(),kind:value.groupKind,label:value.label.trim()},value.revision,database);
      else if(value.kind==="range"){
        if(value.mode==="special")throw Error("Los especiales se agregan individualmente.");
        const base={ownerId:item.id,groupId:value.group,first:asInteger(value.first),last:asInteger(value.last)};
        const intent:ManualRange=value.mode==="season-episode"?{...base,mode:value.mode,season:asInteger(value.season)}:{...base,mode:value.mode};
        try {
          const preview=await previewManualRange(intent,database);
          if(editorRequests.current(ticket))setRange(preview);
        } catch(cause) {
          if(editorRequests.current(ticket))throw cause;
        }
        return;
      } else{
        const n=asInteger(value.first);
        const coordinate:ProgressPosition=value.mode==="chapter"?{mode:"chapter",chapter:canonicalChapter(value.first)}:
          value.mode==="special"?{mode:"special",label:value.label.trim()}:value.mode==="episode"?{mode:"episode",episode:n}:
          {mode:"season-episode",season:asInteger(value.season),episode:n};
        await saveGranularUnit({ownerId:item.id,id:value.id??newGranularUuid(),groupId:value.group,coordinate,label:value.mode==="special"?null:value.label.trim()||null},value.revision,database);
      }
      if(editorRequests.current(ticket))setEditor(null);
    });
  }
  const choiceDates=choice?.dates??new Map(screen?.guide?.members.map(row=>[row.unitId,row.airDate]));
  const changedUnits=choice?choiceTargets(choice):[];
  const future=choice?.marked?changedUnits.filter(row=>(choiceDates.get(row.id)??"")>choice.today):[];
  const scopeLabel=mangaScope?"Guía MangaDex":kitsuScope?"Guía Kitsu":history?"Unidades históricas":scope?
    (season===0?"TMDB · Especiales":`TMDB · Temporada ${season}`):"Tu lista";
  function toggleSelection(row:GranularRow) {
    traceGranularEvent("select");
    setSelected(previous=>{
      if (!Object.keys(previous).length)selectedRevision.current=screen?.revision;
      const updated={...previous};if(updated[row.id])delete updated[row.id];else updated[row.id]=row;
      return updated;
    });
  }
  const viewportWidth=width-left-right;
  const usefulWidth=Math.min(containerWidth??viewportWidth,viewportWidth,1040)-space.md*2;
  const columns=grid?Math.max(1,Math.min(usefulWidth>=600?3:2,Math.floor(usefulWidth/(166*Math.max(fontScale,1))))):1;
  const auxiliary=usefulWidth>=620*Math.max(fontScale,1);
  const wide=usefulWidth>=850*Math.max(fontScale,1);

  const reading=item.medium!=="audiovisual";
  const groupLabel=group===undefined?"Todos los grupos":groups.find(entry=>entry.id===group)?.label??"Sin grupo";
  const groupName=(entry:Screen["groups"][number])=>groups.some(other=>other.id!==entry.id&&other.label===entry.label)
    ? entry.label+" · "+entry.id.slice(0,8) : entry.label;
  const chapters=currentProjection?chapterSummary:null;
  const marked=mangaScope?chapters?.marked:kitsuScope?inventory?.marked:history?undefined:scope?coverage?.counted:screen?.manual.marked;
  const canManageManual=manual&&enabled&&!!screen;
  const activeFilters=filters.filter(([key])=>key!=="announced"||!!scope||!!kitsuScope)
    .map(([key,label])=>[key,reading&&key==="marked"?"Leídos":reading&&key==="pending"?"Sin leer":label] as const);
  const affectedGroup=interval?.plan.scope.source==="manual"?interval.plan.scope.group:group;
  const affectedGroupLabel=affectedGroup===group?groupLabel:groups.find(entry=>entry.id===affectedGroup)?.label??"Sin grupo";
  const intervalStatus=interval?.confirmation.status();
  const intervalFuture=interval?.plan.ids.filter(unit=>unit.airDate&&unit.airDate>today)??[];
  const selection=Object.values(selected);
  const compatible=!history&&selection.length>=1&&selection.length<=2&&selection.every(row=>decisionEligible(row)&&
    (!mangaScope||row.chapterOrder===1)&&
    (!kitsuScope||JSON.parse(row.coordinate).number!==null))&&(!manual||selection.length===1||selection[0].group_id===selection[1].group_id);
  const markedEndpoint=compatible&&selection.length===1&&selection[0].marked===1?selection[0].id:null;
  const markedEndpointScope=useMemo(()=>screen?localScope(screen):null,[localScope,screen]);
  const [pendingEndpoint,setPendingEndpoint]=useState<{id:string;revision:number}|null>(null);
  useEffect(()=>{
    if(!markedEndpoint||!markedEndpointScope||!screen)return;
    let active=true;
    const revision=screen.revision;
    void hasPendingGranularInterval(markedEndpointScope,[markedEndpoint],database).then(pending=>{
      if(active)setPendingEndpoint(pending?{id:markedEndpoint,revision}:null);
    }).catch(()=>{if(active)setPendingEndpoint(null);});
    return ()=>{active=false;};
  },[markedEndpoint,markedEndpointScope,screen,database]);
  const canMarkInterval=compatible&&selection.length===1&&(!markedEndpoint||
    pendingEndpoint?.id===markedEndpoint&&pendingEndpoint?.revision===screen?.revision);
  function selectRange(){
    if(!compatible||selection.length!==2||!screen||selectedRevision.current===undefined)return;
    const revision=selectedRevision.current;
    run(async()=>{
      const resolved=await resolveGranularRangeSelection(localScope(screen),selection.map(row=>row.id),revision,database);
      if(selectedRevision.current===revision)setSelected(Object.fromEntries(resolved.map(row=>[row.id,row])));
    });
  }
  function prepareInterval(){
    if(!canMarkInterval||!screen)return;
    rememberConfirmationOrigin();
    run(async()=>{
      const plan=await prepareGranularInterval(localScope(screen),selection.map(row=>row.id),rows.map(row=>row.id),database);
      if(plan.revision!==selectedRevision.current)throw Error("Cambió el inventario. Volvé a seleccionar el límite.");
      if(!plan.ids.length){setResult("Todas las unidades de este intervalo ya están marcadas.");return;}
      setResult("");
      setInterval({plan,confirmation:createGranularIntervalConfirmation(plan,database),
        endpoint:unitLabel(selection[0]),error:null});
    });
  }
  function submitInterval(){
    if(!interval||!intervalStatus)return;
    const current=interval;
    run(async()=>{
      massWrite.current=true;
      try{
        const status=await current.confirmation.execute(intervalFuture.map(unit=>unit.unitId));
        setInterval(null);setSelected({});
        setResult(`${status.confirmedUnits} ${current.plan.reset?"unidades desmarcadas":"marcas nuevas confirmadas"}.`);
      }catch(cause){setInterval({...current,error:errorText(cause)});}
      finally{massWrite.current=false;await reload();}
    });
  }
  function prepareReset(){
    if(!screen||history)return;
    rememberConfirmationOrigin();
    run(async()=>{
      const plan=await prepareGranularReset(localScope(screen),rows.map(row=>row.id),database);
      if(plan.revision!==screen.revision)throw Error("Cambió el inventario. Volvé a intentar.");
      if(plan.ids.length)setInterval({plan,confirmation:createGranularIntervalConfirmation(plan,database),endpoint:"",error:null});
    });
  }
  const management=[
    ...(!history&&enabled&&resetCount>0?[{label:"Desmarcar todos",destructive:true,disabled:busy||loading||!!choice||!!interval,onPress:prepareReset}]:[]),
    ...(scope?[
      ...(!androidPublicRelease ? [
        {label:"Consultar temporadas",disabled:busy||!eligible,onPress:()=>download(true)},
        {label:"Actualizar temporada",disabled:busy||!eligible,onPress:()=>download(false)},
      ] : []),
      ...(enabled&&!!screen?.guide?.eligible.length?[{label:"Marcar estrenados conocidos",disabled:busy,onPress:preset}]:[]),
    ]:canManageManual?[
      {label:"Agregar unidad",disabled:busy||loading,onPress:()=>startEditor("unit")},
      {label:"Crear rango",disabled:busy||loading,onPress:()=>startEditor("range")},
      {label:"Crear grupo",disabled:busy||loading,onPress:()=>startEditor("group")},
      ...screen.groups.map(entry=>({id:entry.id,label:`Eliminar grupo: ${groupName(entry)}`,destructive:true,disabled:busy||loading,
        onPress:()=>setGroupRemoval({id:entry.id,label:groupName(entry),revision:screen.revision})})),
    ]:[]),
  ];
  const sourceOptions=[
    {label:"Tu lista",selected:manual,onPress:()=>switchScope("manual")},
    ...mangaDex.map((ref,index)=>({label:mangaDex.length===1?"Guía MangaDex":`Guía MangaDex ${index+1}`,selected:mangaId===ref.externalId,
      onPress:()=>switchScope(`mangadex:${ref.externalId}`)})),
    ...kitsu.map((ref,index)=>({label:kitsu.length===1?"Guía Kitsu":`Guía Kitsu ${index+1}`,selected:animeId===ref.externalId,
      onPress:()=>switchScope(`kitsu:${ref.externalId}`)})),
    ...(historyCount>0||history?[{label:"Unidades históricas",selected:history,onPress:()=>switchScope("history")}]:[]),
    ...tv.map((ref,index)=>({label:tv.length===1?"Guía TMDB":`Guía TMDB ${index+1}`,selected:source===ref.externalId,
      onPress:()=>switchScope(ref.externalId)})),
  ];
  const selectablePage=enabled?rows.filter(decisionEligible):[];
  const pageSelected=selectablePage.length>0&&selectablePage.every(row=>selected[row.id]);
  function togglePageSelection() {
    if (loading||busy||!screen||choice||interval||!selectablePage.length) return;
    if (!selection.length) selectedRevision.current=screen.revision;
    setSelected(previous=>{
      const updated={...previous};
      for (const row of selectablePage) {
        if (pageSelected) delete updated[row.id];
        else updated[row.id]=row;
      }
      return updated;
    });
  }
  const nextEmission=kitsuScope&&inventory?.next?<Label>Próxima fecha prevista según Kitsu: {civilDateLabel(inventory.next)}</Label>:null;
  const tmdbGuide=screen?.guide;
  const accreditedCoverage=coverage?.denominator!=null&&coverage.percent!=null
    ? {count:coverage.counted,denominator:coverage.denominator,percent:coverage.percent}:undefined;
  const outcomeTitle=downloadOutcome&&({
    terminal:"Descarga finalizada", partial:"Descarga parcial",
    limit:downloadOutcome.records===null?"Se alcanzó el límite de la sesión":"Descarga parcial",
    cancelled:downloadOutcome.updating?"Actualización cancelada":"Descarga cancelada",
    error:"No se pudo completar la consulta",
    restart:"La guía requiere reiniciar la descarga",
  })[downloadOutcome.stop];
  const operationTitle=downloadMessage??(kitsuScope?
    !remoteAllowed?"Consulta en línea deshabilitada":outcomeTitle??(
    inventory?.stale?"Información vencida":inventory?.coverage==="partial"?"Descarga parcial":
    inventory?.coverage==="terminal"?"Guía descargada":inventory?.coverage==="empty"?"Consulta sin episodios":
    inventory?.durable?"Guía guardada":"Guía aún no descargada"):
    tmdbGuide?.checkedAt==null?(tmdbGuide?.members.length?"Guía guardada":"Guía aún no descargada"):
    !clock.current||tmdbGuide.structuralMode==="stale"?"Información vencida":
    tmdbGuide.structuralMode==="partial"?"Descarga parcial":"Guía descargada");
  const operationIcon=downloadOutcome?.stop==="error"||downloadOutcome?.stop==="restart"?"alert-circle-outline":kitsuScope&&!remoteAllowed?"lock-closed-outline":
    operationTitle==="Guía descargada"||operationTitle==="Descarga finalizada"?"checkmark-circle-outline":
    operationTitle==="Información vencida"||operationTitle==="Descarga parcial"?"time-outline":"cloud-download-outline";
  const header=<View style={{gap:space.md}}>
    {onBack&&<View style={{alignSelf:"flex-start"}}><Button label="Volver a la obra" icon="arrow-back" variant="quiet" onPress={onBack}/></View>}
    <View style={{...wrap,justifyContent:"space-between"}}>
      <View style={{flexGrow:1,flexShrink:1}}>
        <Label heading prominent>{granularHeading(item)}</Label>
        <Label muted>{item.title}</Label>
      </View>
      {sourceOptions.length>1&&<OptionMenu title="Fuente de seguimiento" accessibilityLabel="Fuente de seguimiento" label={sourceOptions.find(option=>option.selected)?.label??scopeLabel}
        icon="chevron-down" disabled={busy||!!choice||!!interval} options={sourceOptions}/>}
      {!!management.length&&<OptionMenu anchorRef={managementTrigger} title="Gestionar inventario" label="Gestionar inventario"
        disabled={busy||!!choice||!!interval} icon="ellipsis-horizontal" iconOnly options={management}/>}
    </View>
    <View style={wrap}>
      {scope&&!!guide?.index.length&&<OptionMenu title="Temporadas" label={season===0?"Especiales":`Temporada ${season}`}
        accessibilityLabel="Elegir temporada" icon="chevron-down" disabled={busy}
        options={guide.index.map(entry=>({label:entry.number===0?"Especiales":`T${entry.number}`,selected:entry.number===season,
          onPress:()=>switchScope(source,entry.number)}))}/>}
      {manual&&!!groups.length&&<OptionMenu title="Grupos" label={groupLabel} icon="chevron-down" disabled={busy}
        options={[{label:"Todos los grupos",selected:group===undefined,onPress:()=>switchGroup(undefined)},
          {label:"Sin grupo",selected:group===null,onPress:()=>switchGroup(null)},
          ...groups.map(entry=>({id:entry.id,label:groupName(entry),selected:group===entry.id,onPress:()=>switchGroup(entry.id)}))]}/>}
    </View>
    {eligible && explicit && !screen?.enabled && <Button label="Habilitar seguimiento granular" disabled={busy||!screen}
      onPress={()=>run(async()=>{await setGranularEnabled(item.id,screen!.revision,true,database);})}/>}
    {!eligible && <Label muted>El formato actual no admite nuevas decisiones. Se conservan las anteriores.</Label>}
    {!!guide?.seasonConflicts.length&&<Label muted>Referencias de temporada incompatibles. Se muestran los alcances identificados.</Label>}
    <View style={{flexDirection:auxiliary?"row":"column-reverse",gap:space.md,alignItems:"stretch"}}>
      <View style={{flex:1,minWidth:0}}>
        <GranularEditorialSummary key={source} variant="full" source={scopeLabel} reading={reading} count={scope?tmdbGuide?.marked:marked}
          knownLabel={mangaScope?"Agrupaciones conocidas":undefined}
          known={mangaScope?chapters?.known:kitsuScope?inventory?.durable:scope?tmdbGuide?.members.filter(member=>!member.retired).length:history?undefined:screen?.manual.total}
          upcoming={kitsuScope&&inventory?.evidence&&!inventory.stale&&inventory.past+inventory.currentDay+inventory.future>0
            ?inventory.future:undefined}
          showKnownProgress={!scope&&!mangaScope}
          coverage={accreditedCoverage}
          outside={screen&&marked!=null?Math.max(0,screen.marked-marked):0}
          status={mangaScope?"Cobertura sin acreditar":kitsuScope?{unknown:"Cobertura desconocida",partial:"Cobertura parcial",terminal:"Recorrido completo",
            empty:"Consulta sin episodios"}[inventory?.coverage??"unknown"]:scope?
            (screen?.guide?.checkedAt!=null||!!screen?.guide?.members.length?coverage?.caption??"Guía parcial":
              loading?"Cargando guía…":"Guía aún no descargada"):
            manual?groupLabel:undefined}
          next={!auxiliary?nextEmission:undefined}
          details={mangaScope&&chapters?<Label muted>{chapters.publications} publicaciones identificadas</Label>:kitsuScope?<>
            {inventory?.evidence&&<>
                <Label muted>Kitsu · Consulta {new Date(inventory.evidence.checkedAt).toLocaleDateString("es-AR")}{inventory.stale?" · Información vencida":""}</Label>
                <Label muted>{inventory.evidence.observedCount} obtenidos · {inventory.evidence.relationshipCount??"Desconocido"} en la relación · {inventory.evidence.declaredTotal??"Desconocido"} declarados</Label>
                <Label muted>{inventory.past} con fecha pasada · {inventory.currentDay} de hoy sin hora · {inventory.future} previstos · {inventory.unknown} sin fecha vigente</Label>
                {!!(inventory.conserved||inventory.retainedDates.past||inventory.retainedDates.currentDay||inventory.retainedDates.future)&&
                  <Label muted>{inventory.conserved} conservados fuera del recorrido · Fechas pendientes de revalidar: {inventory.retainedDates.past+inventory.retainedDates.currentDay+inventory.retainedDates.future}</Label>}
                {!!inventory.conflicts.length&&<Label muted>{inventory.conflicts.length} referencias pendientes de reconciliación.</Label>}
            </>}
          </>:scope?<>
            {screen?.guide?.checkedAt!=null&&<Label muted>TMDB · Consulta {new Date(screen.guide.checkedAt).toLocaleDateString("es-AR")}</Label>}
            {!!screen?.guide?.members.some(member=>unitAvailability(member.airDate,member.retired,today)==="Anunciado") &&
              <Label muted>Próximos: {screen.guide.members.filter(member=>unitAvailability(member.airDate,member.retired,today)==="Anunciado").slice(0,3).map(member=>`E${member.number} · ${civilDateLabel(member.airDate!)}`).join(", ")}</Label>}
          </>:undefined}
          operation={mangaScope?{title:mangaDexAllowed?(downloadMessage??chapterDownloadResult??"Guía MangaDex"):"Consulta en línea deshabilitada",
            icon:mangaDexAllowed?"cloud-download-outline":"lock-closed-outline",active:!!downloadMessage,
            description:chapters?.observed!=null?`${chapters.observed} agrupaciones en la última observación`:
              chapters?.known?"Inventario disponible en este dispositivo.":"Todavía no hay capítulos guardados.",
            actions:mangaDexAllowed?(downloadMessage?<Button label="Cancelar descarga" onPress={()=>controller.current?.abort()}/>:
              <View style={wrap}>
                {chapters?.feedOffset!=null&&<Button label="Continuar descarga" disabled={busy||loading} onPress={()=>downloadChapters("continue")}/>}
                <Button label={chapters?.observed!=null?"Actualizar guía":"Descargar guía"} disabled={busy||loading} onPress={()=>downloadChapters("refresh")}/>
              </View>):undefined}:kitsuScope||scope?{
            title:operationTitle,icon:operationIcon,active:!!downloadMessage,
            description:downloadMessage&&downloadProgress?
              downloadProgress.total!==null&&downloadProgress.records<=downloadProgress.total?
                `${downloadProgress.records} de ${downloadProgress.total} registros obtenidos`:
                `${downloadProgress.records} registros obtenidos`:
              kitsuScope&&!remoteAllowed?"Las unidades guardadas siguen disponibles.":
              kitsuScope&&downloadOutcome?.stop==="limit"&&downloadOutcome.records!=null?
                `Se alcanzó el límite de la sesión. ${downloadOutcome.records} registros observados en el recorrido.`:
              kitsuScope&&downloadOutcome?.records!=null?
                `${downloadOutcome.records} registros observados en el recorrido.`:
              kitsuScope&&downloadOutcome?.stop==="cancelled"?
                "La sesión terminó sin confirmar cambios en la guía guardada.":
              operationTitle==="Información vencida"?"Podés consultar la guía guardada o actualizarla.":
              operationTitle==="Descarga parcial"?"Ya podés consultar las unidades guardadas.":undefined,
            actions:downloadMessage?<Button label="Cancelar descarga" onPress={()=>controller.current?.abort()}/>:
              kitsuScope?remoteAllowed?<View style={wrap}>
                {inventory?.continuation&&<Button label="Continuar descarga" disabled={busy} onPress={()=>downloadAnime("continue")}/>}
                <Button label={downloadOutcome?.stop==="restart"?"Reiniciar descarga":inventory?.evidence?"Actualizar guía":"Descargar guía"}
                  disabled={busy} onPress={()=>downloadAnime("refresh")}/>
                {downloadOutcome?.stop==="error"&&
                  <Button label="Reintentar" disabled={busy} onPress={()=>downloadAnime(
                    downloadOutcome.records!==null&&inventory?.continuation?"continue":downloadOutcome.intent)}/>}
              </View>:undefined:!androidPublicRelease?<View style={wrap}>
                <Button label="Consultar temporadas" disabled={busy||!eligible} onPress={()=>download(true)}/>
                <Button label="Actualizar temporada" disabled={busy||!eligible} onPress={()=>download(false)}/>
              </View>:undefined,
          }:undefined}
        />
      </View>
      <View style={{width:auxiliary?226:"100%",gap:space.sm}}>
        {auxiliary&&nextEmission&&<Card>{nextEmission}</Card>}
        <Card style={{padding:space.md}}>
        <ObservedPersonalProgress itemId={item.id} classification={item} database={database} active={active}/>
        </Card>
      </View>
    </View>
    <Label heading>Tu seguimiento</Label>
    <View style={{...wrap,justifyContent:"space-between"}}>
      <View style={{flex:1,minWidth:fontScale>=1.5?"100%":110}}>
        <Input hideLabel label={mangaScope?"Buscar capítulos":"Buscar unidades"} placeholder={mangaScope?"Número, título o volumen":"Número o título"} value={query} editable={!busy&&!choice&&!interval} onChangeText={value=>{
          if(lock.current||value===query)return;
          traceGranularEvent("search");clearProjection();setReadMessage(value.trim()?(reading?"Buscando capítulos…":"Buscando episodios…"):"Restaurando posición…");requestedPage.current=value.trim()?1:"restore";setQuery(value);
        }}/>
      </View>
      <View style={{...wrap,flexShrink:1}}>
        <OptionMenu title="Filtros" label={activeFilters.find(([key])=>key===filter)?.[1]??"Todas"} accessibilityLabel="Filtros" icon="chevron-down"
          disabled={busy||!!choice||!!interval} options={activeFilters.map(([key,label])=>({label,selected:filter===key,onPress:()=>switchFilter(key)}))}/>
        <View style={{flexDirection:"row",borderRadius:radius.control,backgroundColor:theme.global.surface}}>
          <Button icon="list-outline" label="Lista" iconOnly variant="quiet" selected={!grid} onPress={()=>changeView(false)}/>
          <Button icon="grid-outline" label={mangaScope?"Mosaico":"Cuadrícula"} iconOnly variant="quiet" selected={grid} onPress={()=>changeView(true)}/>
        </View>
      </View>
    </View>
    <View style={{...wrap,justifyContent:"space-between"}}>
      <Label muted>{pageInfo.total.toLocaleString("es-AR")} unidades locales</Label>
      {!!selectablePage.length&&<Button variant="link" label={pageSelected?"Deseleccionar página":"Seleccionar página"}
        disabled={loading||busy||!!choice||!!interval} onPress={togglePageSelection}/>}
    </View>
    {loading&&!downloadMessage&&<View style={wrap} accessibilityLiveRegion="polite" accessibilityState={{busy:true}}>
      <ActivityIndicator size="small" color={theme.global.accent}/><Label muted>{readMessage}</Label>
    </View>}
    {!!result&&<Text accessibilityLiveRegion="polite" style={{color:theme.global.textPrimary}}>{result}</Text>}
    <OrganizationError error={error} retry={()=>void reload()}/>
    {editor&&<Card>
      <Label heading>{editor.kind==="range"?"Crear rango":editor.kind==="group"?"Crear grupo":editor.id?"Editar unidad":"Agregar unidad"}</Label>
      {editor.kind==="group"?<View style={wrap}>{(["manual","season","volume"] as const).map((kind,i)=><Button key={kind}
        label={["Grupo","Temporada","Volumen"][i]} selected={editor.groupKind===kind} onPress={()=>setEditor({...editor,groupKind:kind})}/>)}</View>:
      <><View style={wrap}>{(item.medium==="audiovisual"?["episode","season-episode","special"] as const:["chapter","special"] as const)
        .filter(mode=>editor.kind!=="range"||mode!=="special").map(mode=><Button key={mode} selected={editor.mode===mode}
          label={{episode:"Episodio","season-episode":"Temporada y episodio",chapter:"Capítulo",special:"Especial"}[mode]}
          onPress={()=>{setRange(null);setEditor({...editor,mode});}}/>)}</View>
        <View style={wrap}><Button label="Sin grupo" selected={editor.group===null} onPress={()=>{setEditor({...editor,group:null});setRange(null);}}/>
          {screen?.groups.map(entry=><Button key={entry.id} label={entry.label} selected={editor.group===entry.id}
            onPress={()=>{setEditor({...editor,group:entry.id});setRange(null);}}/>)}</View>
        {editor.mode==="season-episode"&&<Input label="Temporada" inputMode="numeric" value={editor.season} onChangeText={seasonValue=>{setEditor({...editor,season:seasonValue});setRange(null);}}/>}
        {editor.mode!=="special"&&<Input label={editor.kind==="range"?"Desde":"Número"} inputMode={editor.mode==="chapter"?"decimal":"numeric"} value={editor.first}
          onChangeText={first=>{setEditor({...editor,first});setRange(null);}}/>}
        {editor.kind==="range"&&<Input label="Hasta" inputMode="numeric" value={editor.last} onChangeText={last=>{setEditor({...editor,last});setRange(null);}}/>}
      </>}
      {editor.kind!=="range"&&<Input label={editor.mode==="special"||editor.kind==="group"?"Nombre":"Nombre opcional"} value={editor.label} onChangeText={label=>setEditor({...editor,label})}/>}
      {range&&<><Label>{range.entries.length} solicitadas · {range.newCount} nuevas</Label><Label muted>
        {range.entries.filter(entry=>entry.matches.some(match=>!match.retired)).length} coordenadas con coincidencias activas · {range.entries.filter(entry=>entry.matches.some(match=>match.retired)).length} con retiradas
      </Label><Button label="Confirmar y omitir coincidencias" disabled={busy} variant="primary" onPress={()=>run(async()=>{const ticket=editorRequests.begin();await confirmManualRange(range,true,database);if(editorRequests.current(ticket))setEditor(null);})}/></>}
      <View style={wrap}><Button label={editor.kind==="range"?(range?"Revisar de nuevo":"Vista previa"):"Guardar"} disabled={busy} variant="primary" onPress={saveEditor}/>
        <Button label="Cancelar edición" onPress={()=>{setEditor(null);setRange(null);}}/></View>
    </Card>}
  </View>;

  const pager=pageInfo.pages>1?<View style={{alignItems:"center",paddingVertical:space.xs}}>
      {pageInfo.pages>1&&<View style={{...wrap,justifyContent:"center",gap:space.xs,maxWidth:"100%"}}>
        <Button icon="chevron-back" iconOnly={!wide} label="Anterior" disabled={loading||busy||!!choice||!!interval||pageInfo.page<=1} onPress={()=>jump(pageInfo.page-1)}/>
        {editingPage?<><View style={{width:64,flexShrink:1}}>
          <Input hideLabel label="Página local" inputMode="numeric" returnKeyType="go" autoFocus selectTextOnFocus
            value={pageDraft} editable={!busy} onChangeText={setPageDraft} onSubmitEditing={()=>jump(asInteger(pageDraft))}/>
        </View><Button icon="checkmark" iconOnly label="Ir" onPress={()=>jump(asInteger(pageDraft))}/>
          <Button icon="close" iconOnly label="Cancelar edición de página" onPress={()=>{setEditingPage(false);setPageError(null);}}/></>:
          <Button variant="quiet" icon="pencil-outline" label={`Página ${pageInfo.page} de ${pageInfo.pages}`} disabled={loading||busy||!!choice||!!interval}
            onPress={()=>{setPageDraft(String(pageInfo.page));setEditingPage(true);}}/>}
        <Button icon="chevron-forward" iconOnly={!wide} label="Siguiente" disabled={loading||busy||!!choice||!!interval||pageInfo.page>=pageInfo.pages} onPress={()=>jump(pageInfo.page+1)}/>
      </View>}
      {pageError&&<Text accessibilityLiveRegion="polite" style={{color:theme.global.textPrimary}}>{pageError}</Text>}
    </View>:null;

  function measureAnchor(id:string,done:(relative:number)=>void){
    const row=inventoryRows.current.get(id);
    if(!row)return;
    if(Platform.OS==="web"){
      const node=list.current?.getScrollableNode() as HTMLElement|undefined;
      const bounds=(row as unknown as HTMLElement).getBoundingClientRect();
      if(node&&bounds.height>0)done(bounds.top-node.getBoundingClientRect().top);
      return;
    }
    inventoryViewport.current?.measureInWindow((_x,viewportY)=>{
      row.measureInWindow((_left,rowY,_width,rowHeight)=>{
        if(rowHeight>0&&Number.isFinite(rowY-viewportY))done(rowY-viewportY);
      });
    });
  }
  function changeView(value:boolean){
    traceGranularEvent(value?"grid":"list");
    const ready=granularTimer("layout.measureAnchor");
    if(value===grid)return;
    let id=focused??visibleAnchor.current;
    const webViewport=Platform.OS==="web"?list.current?.getScrollableNode() as HTMLElement|undefined:undefined;
    if(!focused&&webViewport){
      const viewport=webViewport.getBoundingClientRect();
      id=rows.find(row=>{
        const node=inventoryRows.current.get(row.id) as unknown as HTMLElement|undefined;
        const bounds=node?.getBoundingClientRect();
        return bounds&&bounds.height>0&&Math.min(bounds.bottom,viewport.bottom)-Math.max(bounds.top,viewport.top)>=bounds.height*0.2;
      })?.id??id;
    }
    const revision=screen?.revision;
    if(!id||revision===undefined){setGrid(value);return;}
    const anchorId=id;
    const generation=loadGeneration.current;
    const intent=++anchorIntent.current;
    let applied=false;
    const apply=(relative:number)=>{
      if(applied||generation!==loadGeneration.current||intent!==anchorIntent.current)return;
      applied=true;
      ready?.();
      if(anchorTimer.current){clearTimeout(anchorTimer.current);anchorTimer.current=null;}
      pendingLayoutAnchor.current={id:anchorId,relative,focus:focused===anchorId,revision,attempts:0,estimated:false};
      setGrid(value);
    };
    measureAnchor(anchorId,apply);
    setTimeout(()=>apply(0),80);
  }
  function cancelLayoutAnchor(){
    anchorIntent.current++;
    pendingLayoutAnchor.current=null;
  }
  function restoreLayoutAnchor(){
    const anchor=pendingLayoutAnchor.current;
    if(!anchor||anchorTimer.current)return;
    const index=rows.findIndex(row=>row.id===anchor.id);
    if(screen?.revision!==anchor.revision||index<0){pendingLayoutAnchor.current=null;return;}
    if(anchor.attempts++>=16){pendingLayoutAnchor.current=null;return;}
    const retry=()=>{
      if(anchorTimer.current)return;
      anchorTimer.current=setTimeout(()=>{
        anchorTimer.current=null;
        if(pendingLayoutAnchor.current===anchor)restoreLayoutAnchor();
      },50);
    };
    if(!inventoryRows.current.has(anchor.id)){
      if(!anchor.estimated){
        anchor.estimated=true;
        list.current?.scrollToIndex({index:Math.floor(index/columns),animated:false});
      }
      retry();
      return;
    }
    measureAnchor(anchor.id,relative=>{
      if(pendingLayoutAnchor.current!==anchor||anchor.revision!==screen?.revision)return;
      const delta=relative-anchor.relative;
      const webNode=Platform.OS==="web"?list.current?.getScrollableNode() as HTMLElement|undefined:undefined;
      const offset=webNode?.scrollTop??inventoryOffset.current;
      if(Math.abs(delta)<=3||offset+delta<0){
        pendingLayoutAnchor.current=null;
        visibleAnchor.current=anchor.id;
        if(anchor.focus)inventoryChecks.current.get(anchor.id)?.focus();
        granularTimer("layout.anchorRestored")?.();
        return;
      }
      list.current?.scrollToOffset({offset:Math.max(0,offset+delta),animated:false});
    });
    retry();
  }
  useEffect(()=>{
    if(pendingLayoutAnchor.current&&pendingLayoutAnchor.current.revision!==screen?.revision)pendingLayoutAnchor.current=null;
  },[screen?.revision]);
  const trackingWidth=Math.max(0,Math.min(viewportWidth,containerWidth??viewportWidth,1040)-space.md*2);
  const selectionCount = Object.keys(selected).length;
  const rowMenus=useMemo(()=>new Map(storedRows.map(row=>[row.id,createRef<View>()])),[storedRows]);
  const confirmButton=useRef<View>(null);
  const dismissButton=useRef<View>(null);
  const screenRoot=useRef<View>(null);
  const returnFocus=useRef<HTMLElement|null>(null);
  function rememberConfirmationOrigin(){
    if(Platform.OS==="web"&&document.activeElement instanceof HTMLElement&&document.activeElement!==document.body)
      returnFocus.current=document.activeElement;
  }
  const confirming=!!(choice||interval);
  function dismissConfirmation(){
    if(busy&&!interval?.error&&!choice?.failed)return;
    setChoice(null);
    setInterval(null);
  }
  useEffect(()=>{
    if(!confirming||Platform.OS!=="web")return;
    const frame=requestAnimationFrame(()=>{
      const action=confirmButton.current as unknown as HTMLElement|null;
      if(action&&!action.hasAttribute("disabled"))confirmButton.current?.focus();
      else dismissButton.current?.focus();
    });
    return ()=>cancelAnimationFrame(frame);
  },[confirming]);
  useEffect(()=>{
    if(confirming||busy||loading||Platform.OS!=="web"||!returnFocus.current)return;
    const frame=requestAnimationFrame(()=>{
      const origin=returnFocus.current;
      returnFocus.current=null;
      const activeElement=document.activeElement;
      if(activeElement&&activeElement!==document.body&&activeElement!==origin)return;
      const label=origin?.getAttribute("aria-label");
      const root=screenRoot.current as unknown as HTMLElement|null;
      const replacement=label&&root?Array.from(root.querySelectorAll<HTMLElement>("[aria-label]"))
        .find(node=>node.getAttribute("aria-label")===label&&!node.hasAttribute("disabled")):undefined;
      const target=origin?.isConnected&&!origin.hasAttribute("disabled")?origin:
        replacement??(list.current?.getScrollableNode() as HTMLElement|undefined);
      target?.focus({preventScroll:true});
    });
    return ()=>cancelAnimationFrame(frame);
  },[confirming,busy,loading]);
  return <View ref={screenRoot} onLayout={({nativeEvent:{layout}})=>{
      setContainerWidth(layout.width-left-right);
      setUsableHeight(layout.height-(onBack?top:0)-bottom);
    }}
    style={{ flex: 1, backgroundColor: theme.global.background, paddingBottom: bottom,paddingTop:onBack?top:0,paddingLeft:left,paddingRight:right }}>
  <FlatList<never> testID="granular-general-scroll" accessibilityLabel="Página de seguimiento"
    focusable={Platform.OS==="web"} nestedScrollEnabled style={{flex:1,minHeight:0}} data={[]} renderItem={()=>null}
    keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:space.md}}
    ListHeaderComponent={<>
      <View style={{padding:space.md,width:"100%",maxWidth:1040,alignSelf:"center"}}>{header}</View>
      <InventoryListContext.Provider value={null}>
<View ref={inventoryViewport} collapsable={false} style={{width:trackingWidth,alignSelf:"center",maxHeight:Math.max(120,Math.min(520,usableHeight*0.48))}}><FlatList ref={list} key={`${grid}:${columns}`} testID="granular-inventory-scroll" accessibilityLabel="Inventario de seguimiento"
    focusable={Platform.OS==="web"} nestedScrollEnabled
    style={{flexGrow:0,flexShrink:1,backgroundColor:theme.global.background}}
    onViewableItemsChanged={onViewableItemsChanged} viewabilityConfig={viewabilityConfig}
    onLayout={restoreLayoutAnchor}
    onContentSizeChange={restoreLayoutAnchor}
    onScroll={event=>{inventoryOffset.current=event.nativeEvent.contentOffset.y;}}
    scrollEventThrottle={16}
    onScrollBeginDrag={cancelLayoutAnchor}
    {...(Platform.OS==="web"?{onWheel:cancelLayoutAnchor,onPointerDown:cancelLayoutAnchor}:{})}
    onScrollToIndexFailed={({index,averageItemLength})=>{
      if(pendingLayoutAnchor.current)list.current?.scrollToOffset({offset:index*averageItemLength,animated:false});
    }}
    contentContainerStyle={{paddingVertical:space.md,gap:space.md}}
    data={rows} numColumns={columns} keyExtractor={row=>row.id} initialNumToRender={8} maxToRenderPerBatch={8} windowSize={5}
    keyboardShouldPersistTaps="handled"
    ListEmptyComponent={loading?null:<Label muted>{query.trim()?"Sin coincidencias en el inventario local.":"No hay unidades en este alcance."}</Label>}
    renderItem={({item:row})=>{
      const member=memberById.get(row.id), kitsuMember=metadata.get(row.id), heading=unitLabel(row);
      const chapter=mangaScope?parseEditorialChapter(JSON.parse(row.coordinate)):null;
      const chapterStatus=chapter?[row.retired?"Retiro local":null,row.chapterIdentity==="conflict"?"Identidad en conflicto":
        row.chapterIdentity==="unverified"?"Identidad por verificar":null,
        !row.chapterOrder?"Orden ambiguo":null,row.chapterUnavailable?"Publicaciones no disponibles":null].filter(Boolean).join(" · "):"";
      const title=kitsuMember?.episode.title??member?.title??row.label;
      const number=heading.match(/^[^\d]*(\d+(?:[.,]\d+)?)$/)?.[1];
      const normalizedTitle=title?.trim().toLocaleLowerCase().replace(/^(episodio|episode|ep\.|capítulo|chapter|cap\.)\s+/,"").replace(",",".");
      const label=title&&normalizedTitle!==number?.replace(",",".")&&title.trim().toLocaleLowerCase()!==heading.toLocaleLowerCase()?title:null;
      const available=availability(row);
      const editorialDate=kitsuMember?.date??member?.airDate;
      const dateStatus=kitsuMember?.retained?(inventory?.stale?"Fecha vencida":"Fecha conservada"):
        available==="Anunciado"?"Previsto":available==="Estrenado"?"Emisión":available;
      const open=revealed===row.id;
      const marked=row.marked===1, picked=!!selected[row.id];
      const disabled=busy||loading||!enabled||!decisionEligible(row)||!!choice||!!interval;
      const canManage=manual&&enabled;
      const detailOverview=(kitsuMember?.episode.synopsis??member?.overview)?.trim();
      const imagePolicy=fixtureArtwork?KITSU_DEVELOPMENT_IMAGE_HOSTS:providerImagePolicy("kitsu",{platform:Platform.OS,development:remoteAllowed&&!fixtureKitsu});
      const detailImage=chapter?null:kitsuScope?admittedImageUrl(kitsuMember?.episode.thumbnail,imagePolicy):posterUrl(member?.image,"w342");
      const runtime=kitsuMember?.episode.durationMinutes??member?.runtime;
      const canReveal=!!(detailOverview||detailImage);
      const revealDetails=()=>{
        setFailedArtwork(null);
        if(grid||!canReveal) setCardDetail({id:row.id,heading,title:label,overview:detailOverview,image:detailImage??undefined});
        else setRevealed(open?null:row.id);
      };
      const options=[
        ...(decisionEligible(row)&&enabled?[{label:marked?"Desmarcar":"Marcar",disabled,onPress:()=>openChoice([row],!marked)},
          ...(marked?[{label:"Editar fecha",disabled,onPress:()=>openChoice([row],true)}]:[])]:[]),
        ...(canManage?[{label:"Editar",disabled:busy||loading,onPress:()=>startEditor("unit",row)},
          {label:row.retired?"Reactivar":"Retirar",disabled:busy||loading,onPress:()=>run(async()=>{
            if(screen)await retireGranularUnit(item.id,row.id,!row.retired,screen.revision,database);
          })}]:[]),
        ...(grid&&label?[{label:"Ver título completo",onPress:()=>setCardDetail({id:row.id,heading,title:label})}]:[]),
        ...(canReveal?[{label:open?"Ocultar detalles":"Mostrar sinopsis e imagen",onPress:revealDetails}]:[]),
      ];
      const foreground=picked?theme.global.selectedForeground:theme.global.textPrimary;
      const secondary=picked?theme.global.selectedForeground:theme.global.textSecondary;

      const status=<Button icon={marked?"checkmark-circle":"ellipse-outline"} iconOnly variant="quiet"
        label={`${marked?"Desmarcar":"Marcar"} ${heading}`} disabled={disabled} onPress={()=>openChoice([row],!marked)}/>;
      const actions=<View style={{...wrap,gap:0,flexShrink:0}}>
        {(canReveal||!!label)&&<Button icon="information-circle-outline" iconOnly variant="quiet"
          label={`${open?"Ocultar detalles de":"Información de"} ${heading}`} onPress={revealDetails}/>}
        <Pressable ref={node=>{if(node)inventoryChecks.current.set(row.id,node);else inventoryChecks.current.delete(row.id);}}
          accessibilityRole="checkbox" accessibilityLabel={`${picked?"Deseleccionar":"Seleccionar"} ${heading}`}
          accessibilityHint={label??undefined} accessibilityState={{checked:picked,disabled}} disabled={disabled} focusable={!disabled}
          onFocus={()=>setFocused(row.id)} onBlur={()=>setFocused(null)} onPress={()=>toggleSelection(row)}
          style={({pressed})=>({height:44,width:44,alignItems:"center",justifyContent:"center",borderRadius:radius.control,
            borderWidth:1,borderColor:focused===row.id?theme.global.accent:theme.global.border,opacity:disabled||pressed?0.6:1})}>
          <Ionicons name={picked?"remove":"add"} size={18} color={foreground} accessible={false}/>
        </Pressable>
        {!!options.length&&<OptionMenu anchorRef={rowMenus.get(row.id)} title={`Opciones de ${heading}`} label="Opciones" icon="ellipsis-horizontal"
          variant="quiet" iconOnly accessibilityLabel={`Opciones de ${heading}`} options={options}/>}
      </View>;
      const horizontal=!grid&&fontScale<1.5;
      return <View ref={node=>{if(node)inventoryRows.current.set(row.id,node);else inventoryRows.current.delete(row.id);}}
        collapsable={false} testID="granular-unit-row" style={{flex:1/columns,minWidth:0,padding:space.xs}}>
        <View style={{height:grid?((chapter?164:kitsuScope||scope?128:100)*Math.max(fontScale,1)+(usefulWidth/columns<220?90:50)):undefined,
          flexDirection:horizontal?"row":"column",alignItems:horizontal?"center":"stretch",padding:space.sm,
          borderRadius:radius.card,borderWidth:1,
          borderColor:focused===row.id?theme.global.accent:picked?theme.global.selectedBorder:theme.global.surface,
          backgroundColor:picked?theme.global.selectedSurface:theme.global.surface}}>
          {horizontal&&status}
          <View style={{flex:1,minWidth:0,gap:space.xs,paddingHorizontal:space.xs}}>
            {!grid&&open&&detailImage&&failedArtwork!==row.id&&<Image accessibilityLabel={`Imagen de ${heading}`} source={fixtureArtwork??{uri:detailImage}}
              onError={()=>setFailedArtwork(row.id)} resizeMode="cover"
              style={{alignSelf:"flex-start",width:"100%",maxWidth:200,aspectRatio:16/9,borderRadius:radius.card}}/>}
              <Text numberOfLines={grid?2:undefined} style={[grid?type.control:type.title,{color:theme.global.accent,fontVariant:["tabular-nums"]}]}>{heading}</Text>
              {chapter&&grid&&<Ionicons name="book-outline" size={18} color={secondary} accessible={false}/>}
              {chapter?.volume&&<Text numberOfLines={grid?1:undefined} style={[type.caption,{color:secondary}]}>Volumen {chapter.volume}</Text>}
              {label&&<Text accessibilityLabel={label} numberOfLines={grid?2:undefined} style={[type.control,{color:foreground}]}>{label}</Text>}
              <Text numberOfLines={grid?1:undefined} style={[type.caption,{color:secondary}]}>
                {runtime!=null?`${runtime} min · `:""}{marked?(reading?"✓ Leído":"✓ Visto"):(reading?"○ Sin leer":"○ Sin ver")}
                {picked?" · Seleccionado":""}
              </Text>
              {!!chapterStatus&&<Text numberOfLines={grid?2:undefined} style={[type.caption,{color:secondary}]}>{chapterStatus}</Text>}
              {!chapter&&(editorialDate||kitsuScope||scope||row.retired===1)&&<Text numberOfLines={grid?1:undefined} style={[type.caption,{color:secondary}]}>
                {dateStatus}{editorialDate?` · ${civilDateLabel(editorialDate)}`:""}
              </Text>}
              {!grid&&kitsuMember?.episode.relativeNumber!=null&&kitsuMember.episode.relativeNumber!==kitsuMember.episode.number&&
                <Text numberOfLines={grid?1:undefined} style={[type.caption,{color:secondary}]}>N.º relativo: {kitsuMember.episode.relativeNumber.toLocaleString("es-AR",{useGrouping:false})}</Text>}
              {!grid&&row.consumed_on&&<Text style={[type.caption,{color:secondary}]}>{reading?"Lectura":"Consumo"}: {civilDateLabel(row.consumed_on)}</Text>}
              {!grid&&open&&detailOverview&&<Text style={[type.caption,{color:foreground}]}>{detailOverview}</Text>}
          </View>
          {horizontal?actions:<View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center"}}>
            {status}{actions}
          </View>}
        </View>
      </View>;
    }}/></View>
      </InventoryListContext.Provider>
      {pager}
    </>}/>
    <ActionPanel centered triggerRef={rowMenus.get(cardDetail?.id??"")??managementTrigger} title={cardDetail?.heading??(reading?"Capítulo":"Episodio")} visible={!!cardDetail} onClose={()=>setCardDetail(null)}>
      {cardDetail?.title&&<Label>{cardDetail.title}</Label>}
      {cardDetail?.image&&<Image accessibilityLabel={`Imagen de ${cardDetail.heading}`} source={fixtureArtwork??{uri:cardDetail.image}}
        resizeMode="cover" style={{width:"100%",aspectRatio:16/9,borderRadius:radius.card}}/>}
      {cardDetail?.overview&&<Label>{cardDetail.overview}</Label>}
    </ActionPanel>
    <ConfirmAction centered title="Eliminar grupo" triggerRef={managementTrigger} visible={!!groupRemoval} onClose={()=>setGroupRemoval(null)}
      message={`¿Eliminar «${groupRemoval?.label??""}»? Las unidades pasan a Sin grupo y conservan su progreso.`}
      confirmLabel="Eliminar grupo" onConfirm={async()=>{
        if(!groupRemoval)return;
        await deleteManualGranularGroup(item.id,groupRemoval.id,groupRemoval.revision,database);
        if(group===groupRemoval.id)switchGroup(null);
        setResult("Grupo eliminado. Las unidades se conservan en Sin grupo.");
      }}/>
    {(choice||interval)&&<View testID="granular-confirmation-bar"
      {...(Platform.OS==="web"?{onKeyDown:(event:{key:string;preventDefault():void;stopPropagation():void})=>{
        if(event.key!=="Escape")return;
        event.preventDefault();
        event.stopPropagation();
        dismissConfirmation();
      }}:{})}
      onAccessibilityEscape={dismissConfirmation}
      style={{maxHeight:Math.max(100,usableHeight*0.55),flexShrink:0,width:trackingWidth,maxWidth:1016,alignSelf:"center",padding:space.sm,margin:space.sm,borderWidth:1,borderRadius:radius.card,
      borderColor:theme.global.border,backgroundColor:theme.global.surface}}>
      <View style={{width:"100%",maxWidth:1040,alignSelf:"center",flexShrink:1,minHeight:0,gap:space.sm,
        flexDirection:wide?"row":"column",alignItems:wide?"flex-end":"stretch"}}>
      <ScrollView style={{flexShrink:1,minHeight:0}} testID="granular-confirmation-details" keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:space.xs}}>
        <Label heading>{interval?.plan.reset?"Desmarcar todos":interval?"Marcar hasta aquí":choice?.marked?"Confirmar marcado":"Confirmar desmarcado"}</Label>
        <Label>{scopeLabel}{manual?` · ${affectedGroupLabel}`:""}{interval?.endpoint?` · Hasta ${interval.endpoint}`:""}</Label>
        {interval&&intervalStatus&&<>
          <Label>{interval.plan.ids.length} {interval.plan.reset?"marcas a quitar":"marcas nuevas"}</Label>
          {interval.plan.reset&&<Label muted>También se quitarán sus fechas de {reading?"lectura":"consumo"}.</Label>}
          {interval.plan.partial&&!interval.plan.reset&&<Label muted>Se marcarán solo las unidades de la guía guardada.</Label>}
          {intervalFuture.length>0&&<Label muted>Al confirmar, también autorizás marcar {intervalFuture.length} {intervalFuture.length===1?"episodio anunciado":"episodios anunciados"}.</Label>}
          {busy&&!interval.error&&<Label muted>Aplicando cambios…</Label>}
          {interval.error&&<Text accessibilityLiveRegion="polite" style={{color:theme.global.textPrimary}}>
            {`${intervalStatus.confirmedUnits} confirmadas · ${intervalStatus.pendingUnits} pendientes. ${interval.error} El lote actual quedó pendiente.`}
          </Text>}
        </>}
        {choice&&<>
          <Label>{changedUnits.length} unidades afectadas{busy?` · Aplicando cambios…`:""}</Label>
          {choice.preset&&<Label muted>Solo estrenados ordinarios conocidos.</Label>}
          {!choice.marked&&<Label muted>También se quitarán sus fechas de {reading?"lectura":"consumo"}.</Label>}
          {choice.marked&&<>
            <View style={wrap}>{(["none","today","date","clear"] as const).map((mode,i)=><Button key={mode} disabled={busy}
              label={["Conservar fechas","Hoy","Fecha elegida","Quitar fechas"][i]} selected={dateMode===mode} onPress={()=>setDateMode(mode)}/>)}</View>
            {dateMode==="date"&&<Input label={reading?"Fecha de lectura (AAAA-MM-DD)":"Fecha de consumo (AAAA-MM-DD)"} placeholder="AAAA-MM-DD" value={date} editable={!busy} onChangeText={setDate}/>}
            {future.length>0&&<Label muted>Al confirmar, también autorizás marcar {future.length===1?
              `${unitLabel(future[0])}, anunciado para el ${civilDateLabel(choiceDates.get(future[0].id)!)}`:
              `${future.length} episodios anunciados`}.</Label>}
          </>}
          {choice.failed&&<Label>{result}</Label>}
        </>}
      </ScrollView>
      <View style={{...wrap,flexShrink:0}}>
        <Button label="Confirmar" buttonRef={confirmButton} variant="primary" disabled={busy||!!interval?.error||!!choice?.failed||
          (interval ? !interval.plan.ids.length : !changedUnits.length)} onPress={interval?submitInterval:submitChoice}/>
        <Button buttonRef={dismissButton} key={interval?.error||choice?.failed?"dismiss-result":"cancel-confirmation"}
          label={interval?.error||choice?.failed?"Cerrar confirmación":"Cancelar"}
          disabled={busy&&!interval?.error&&!choice?.failed} onPress={dismissConfirmation}/>
      </View>
      </View>
    </View>}
    {selectionCount>0 && !choice && !interval && <View style={{padding:space.sm,margin:space.sm,borderWidth:1,borderRadius:radius.card,width:trackingWidth,maxWidth:1016,alignSelf:"center",borderColor:theme.global.border,backgroundColor:theme.global.surface}}>
      <View style={wrap}>
        <Text accessibilityLiveRegion="polite" style={{color:theme.global.textPrimary}}>{selectionCount} {selectionCount===1?"seleccionada":"seleccionadas"}</Text>
        <Button label={Object.values(selected).some(row=>row.marked!==1)?"Marcar selección":"Editar fechas de la selección"} disabled={busy||!enabled||!screen||loading}
          onPress={()=>openChoice(selection.some(row=>row.marked!==1)?selection.filter(row=>row.marked!==1):selection,true,false,selectedRevision.current,true)}/>
        {Object.values(selected).some(row=>row.marked===1)&&<Button label="Desmarcar selección" disabled={busy||!enabled||!screen||loading}
          onPress={()=>openChoice(Object.values(selected),false,false,selectedRevision.current,true)}/>}
        {compatible&&selection.length===2&&enabled&&<Button label="Seleccionar rango" disabled={busy||!screen||loading} onPress={selectRange}/>}
        {selection.some(row=>row.marked===1)&&selection.some(row=>row.marked!==1)&&<Button label="Editar fechas de la selección"
          disabled={busy||!enabled||!screen||loading} onPress={()=>openChoice(selection.filter(row=>row.marked===1),true,false,selectedRevision.current,true)}/>}
        {canMarkInterval&&enabled&&<Button label="Marcar hasta aquí" disabled={busy||!screen||loading} onPress={prepareInterval}/>}
        <Button label="Limpiar selección" disabled={busy} variant="quiet" onPress={()=>setSelected({})}/>
      </View>
    </View>}
  </View>;
}
