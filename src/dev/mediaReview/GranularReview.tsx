import { backfillMetadataBaselinesWithDb } from "../../storage/mediaMetadataSchema";
import { Profiler, useEffect, useState, type ProfilerOnRenderCallback } from "react";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Platform, ScrollView, View } from "react-native";

import * as SQLite from "expo-sqlite";
import { enableAndVerifyForeignKeys, ensureLibrarySchema } from "../../storage/databaseSchema";
import { getSavedTitleWithReferencesByIdWithDb } from "../../storage/savedTitleStorage";
import { GranularScreen } from "../../components/granular/GranularScreen";
import { GranularPreview } from "../../components/granular/GranularPreview";
import { setPersonalProgress } from "../../storage/personalProgressRepo";
import { saveGranularGroup, state } from "../../storage/granularRepo";
import { OrganizationButton, OrganizationText } from "../../components/organization/OrganizationUI";
import { mediaReviewEnabled } from "./mode";
import { installGranularTrace, withGranularSqlTrace } from "./granularTrace";
import { granularTimer, traceGranularEvent } from "../../core/granularPerformance";
import type { SavedTitleWithProviderReferences } from "../../core/savedTitle";

import { prepareKitsuGranularFixture, kitsuScenarios, kitsuTestAnime, kitsuTestSource, kitsuFixtureSize, type KitsuScenario } from "./kitsuGranularFixture";
import { createMangaDexFixtureClient, mangaDexTestId, mangaDexTestSeries, prepareMangaDexGranularFixture } from "./mangaDexGranularFixture";
import { MangaDexLink } from "../../components/granular/MangaDexLink";

const traceRender:ProfilerOnRenderCallback=(_id,phase,actualDuration,_baseDuration,startTime,commitTime)=>{
  const sample={phase,actualDuration,startTime,commitTime};
  if(Platform.OS==="web"){
    const target=globalThis as typeof globalThis & {granularRenderSamples?:typeof sample[]};
    (target.granularRenderSamples??=[]).push(sample);
  }else granularTimer("react.commit")?.(sample);
};

export default function GranularReview({ onExit, requestedSize, mangaDexDownloadTest = false }: {
  onExit?: () => void; requestedSize?: number; mangaDexDownloadTest?:boolean;
}) {
  const {top}=useSafeAreaInsets();
  const query=new URLSearchParams(Platform.OS!=="web"||typeof window==="undefined"?"":window.location.search);
  const size=[12,100,500,1000,5000].find(n=>n===(requestedSize??Number(query.get("size"))))??12;
  const linkTest=mangaDexDownloadTest||query.get("kind")==="mangadex-download";
  const mangaDex=linkTest||query.get("kind")==="mangadex";
  const [fixtureMangaDex]=useState(()=>createMangaDexFixtureClient(query.get("pow")==="1"));
  const manga=mangaDex||query.get("kind")==="manga";
  const rangeCheck=query.get("rangecheck")==="1";
  const retryCheck=query.get("retrycheck")==="1";
  const profile=query.get("profile")==="1"||process.env.EXPO_PUBLIC_GRANULAR_PROFILE==="1";
  const [kitsu,setKitsu]=useState<KitsuScenario|undefined>(()=>kitsuScenarios.find(scenario=>scenario===query.get("kitsu")));
  const corpusSize=kitsu&&!(profile&&kitsu==="long")?kitsuFixtureSize(kitsu):size;
  const [show,setShow]=useState<{source:string;season:number;group?:string|null}|null>(null);
  const openScope=(source:string,season:number,group?:string|null)=>{
    traceGranularEvent("restore");
    setShow({source,season,group});
  };
  const {setScheme,effectiveScheme,theme}=useAppTheme();
  const [fixture,setFixture]=useState<{db:SQLite.SQLiteDatabase;item:SavedTitleWithProviderReferences;kitsu?:Awaited<ReturnType<typeof prepareKitsuGranularFixture>>}|null>(null);
  const [failure,setFailure]=useState<string|null>(null);
  useEffect(()=>profile?installGranularTrace(Platform.OS==="web"):undefined,[profile]);
  useEffect(()=>{
    if(!mediaReviewEnabled())return;
    setFixture(null);setFailure(null);
    let active=true;
    let database:SQLite.SQLiteDatabase|undefined;
    void (async()=>{
      // The corpus is rebuilt for each review. A temporary connection avoids consuming Web OPFS slots.
      database=await SQLite.openDatabaseAsync(":memory:", { useNewConnection: true });
      await enableAndVerifyForeignKeys(database);await ensureLibrarySchema(database);
      const db=database;
      await db.withTransactionAsync(async()=>{
        await db.runAsync("DELETE FROM saved_titles WHERE id='TEST-S3'");
        await db.runAsync(`INSERT INTO saved_titles(id,medium,content_family,primary_format,title,status,tags_json,created_at,updated_at)
          VALUES('TEST-S3',?,?,?,?, 'watching','[]',1,1)`,kitsu?"audiovisual":manga?"comic":"audiovisual",kitsu?"anime":manga?"manga":null,kitsu?"tv":manga?"webtoon":"tv",kitsu?"TEST · Guía editorial Kitsu":manga?"TEST · Capítulos de papel":"TEST · Temporadas de papel");
        if(kitsu)await db.runAsync("INSERT INTO media_provider_references VALUES('kitsu','anime',?,'TEST-S3')",kitsuTestAnime);
        if(linkTest)await db.runAsync("INSERT INTO media_provider_references VALUES('mangaupdates','series',?,'TEST-S3')",mangaDexTestSeries);
        else if(mangaDex)await db.runAsync("INSERT INTO media_provider_references VALUES('mangadex','manga',?,'TEST-S3')",mangaDexTestId);
        if(!manga)await db.runAsync("INSERT INTO media_provider_references VALUES('tmdb','tv','1234','TEST-S3')");
        await db.runAsync(`WITH RECURSIVE seq(n) AS (VALUES (1) UNION ALL SELECT n+1 FROM seq WHERE n<?)
          INSERT INTO granular_units
          SELECT printf('00000000-0000-4000-8000-%012d',n),'TEST-S3',NULL,
            CASE WHEN ? THEN printf('{"mode":"chapter","chapter":"%d%s"}',n,CASE WHEN n=2 THEN '.5' ELSE '' END)
              ELSE printf('{"mode":"episode","episode":%d}',CASE WHEN n=1 THEN 1 ELSE n+3 END) END,
            NULL,CASE WHEN ? THEN 2 ELSE 0 END,0,CASE WHEN ? OR n=1 THEN n ELSE n+3 END,
            CASE WHEN ? AND n=2 THEN '500000' ELSE '000000' END,0 FROM seq`,size,Number(manga),Number(manga),Number(manga),Number(manga));
        if(query.get("race")==="1")await db.runAsync("INSERT INTO granular_groups VALUES ('00000000-0000-4000-8000-000000009999','TEST-S3','manual','Grupo TEST')");
        if(rangeCheck){
          const groupId="00000000-0000-4000-8000-000000009998";
          await db.runAsync("INSERT INTO granular_groups VALUES (?,'TEST-S3','manual','Grupo de rango TEST')",groupId);
          await db.runAsync("UPDATE granular_units SET group_id=? WHERE owner_id='TEST-S3' AND sort_whole=5",groupId);
        }
        const count=await db.getFirstAsync<{total:number}>("SELECT COUNT(*) AS total FROM granular_units WHERE owner_id=?", "TEST-S3");
        if(count?.total!==size)throw Error(`Se solicitaron ${size} unidades y se inicializaron ${count?.total??0}.`);
        await backfillMetadataBaselinesWithDb(db);
      });
      if(mangaDex&&!linkTest)await prepareMangaDexGranularFixture(db,"TEST-S3");
      const editorial=kitsu?await prepareKitsuGranularFixture(db,kitsu,query.get("stress")==="1",
        profile&&kitsu==="long"?size:undefined,retryCheck):undefined;
      const item=await getSavedTitleWithReferencesByIdWithDb(db,"TEST-S3");
      if(item) await setPersonalProgress({itemId:item.id,expected:null,expectedClassification:item,position:manga?{mode:"chapter",chapter:"12.5"}:{mode:"season-episode",season:3,episode:10}},db);
      if(item&&active){
        const source=query.get("race")==="1"?new Proxy(db,{get(target,key){
          if(key==="getAllAsync")return async(sql:string,...params:unknown[])=>{
            if(sql.includes("coordinate IN"))await new Promise(resolve=>setTimeout(resolve,900));
            if(sql.includes("u.group_id IS ?") && params.includes("00000000-0000-4000-8000-000000009999")) {
              await new Promise(resolve=>setTimeout(resolve,650));throw Error("Fallo de lectura TEST del grupo.");
            }
            return (target.getAllAsync as (...args:unknown[])=>Promise<unknown>).call(target,sql,...params);
          };
          const value=Reflect.get(target,key);
          return typeof value==="function"?value.bind(target):value;
        }}):profile?withGranularSqlTrace(db):db;
        setFixture({db:source,item,kitsu:editorial});
      }
    })().catch(error=>{if(active)setFailure(error instanceof Error?error.message:"Error TEST");});
    return ()=>{active=false;if(database)void database.closeAsync();};
  },[size,manga,mangaDex,linkTest,kitsu,rangeCheck,profile,retryCheck]);
  if(!fixture)return <OrganizationText>{failure?`Falló SQLite TEST. ${failure}`:"Cargando SQLite TEST…"}</OrganizationText>;
  const {db,item}=fixture;
  const fixtureGuide={validatedContract:query.get("contract")!=="partial",fetch:async (path:string)=>{
    if(path==="/tv/1234")return {id:1234,seasons:[{id:10,season_number:0,episode_count:1},{id:11,season_number:1,episode_count:12}]};
    const season=path.endsWith("/0")?0:1;
    return {id:10+season,season_number:season,episodes:Array.from({length:season?12:1},(_,i)=>({
      id:100+season*20+i,name:`TEST Unidad ${i+1}`,season_number:season,episode_number:i+1,
      air_date:i===11?"2099-01-01":"2020-01-01",overview:i===1?null:"TEST Sinopsis oculta",runtime:21,still_path:i===0?"/synthetic-still.jpg":null
    }))};
  }};
  const screen=show&&<GranularScreen database={db} item={item} initialSource={show.source} initialSeason={show.season} initialGroup={show.group} fixtureGuide={fixtureGuide} fixtureKitsu={fixture.kitsu}
      fixtureMangaDex={linkTest?fixtureMangaDex:undefined}
      onBack={mangaDex?()=>setShow(null):undefined}
      fixtureArtwork={query.get("art")==="closed"?undefined:require("./artwork/estacion.png")}/>;
  if(show)return <View style={{flex:1,paddingTop:top}}>
    {(onExit||kitsu||profile) && <OrganizationButton label="Volver a ficha TEST" onPress={()=>setShow(null)}/>}
    <OrganizationText muted>Corpus TEST · {corpusSize.toLocaleString("es-AR")} unidades</OrganizationText>
    {rangeCheck&&<OrganizationButton label="Cambiar revisión TEST" onPress={()=>void (async()=>{
      const {revision}=await state(db,item.id);
      await saveGranularGroup({ownerId:item.id,id:"00000000-0000-4000-8000-000000009997",kind:"manual",label:"Revisión externa TEST"},revision,db);
    })()}/>}
    {profile?<Profiler id="GranularReview" onRender={traceRender}>{screen}</Profiler>:screen}
  </View>;
  return <ScrollView style={{flex:1,backgroundColor:theme.global.background}}><View style={{maxWidth:700,width:"100%",alignSelf:"center",padding:16,gap:16}}>
    {onExit && <OrganizationButton label="Salir de seguimiento TEST" onPress={onExit}/>}
    <OrganizationText heading prominent>{item.title}</OrganizationText>
    <OrganizationText muted>Corpus TEST · {corpusSize.toLocaleString("es-AR")} unidades</OrganizationText>
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}><OrganizationButton label="Tema claro TEST" onPress={()=>void setScheme("light")}/><OrganizationButton label="Tema oscuro TEST" onPress={()=>void setScheme("dark")}/></View>
    <OrganizationText muted>Tema TEST: {effectiveScheme==="light"?"claro":"oscuro"}</OrganizationText>
    <GranularPreview database={db} item={item} onOpen={openScope}/>
    {linkTest&&<>
      <OrganizationText muted>Identificador de MangaDex para TEST · {mangaDexTestId}</OrganizationText>
      <MangaDexLink item={item} database={db} fixtureClient={fixtureMangaDex} onLinked={async()=>{
        const linked=await getSavedTitleWithReferencesByIdWithDb(db,item.id);
        if(linked)setFixture({...fixture,item:linked});
      }}/>
    </>}
    {kitsu&&<OrganizationButton label="Abrir guía Kitsu TEST" onPress={()=>openScope(kitsuTestSource,0)}/>}
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
      {kitsuScenarios.map((scenario,index)=><OrganizationButton key={scenario} selected={kitsu===scenario}
        label={["Kitsu · 12","Kitsu · Parcial","Kitsu · Conservada","Kitsu · Vencida","Kitsu · Conflicto","Kitsu · 5.000","Kitsu · 1.020 con fallo"][index]}
        onPress={()=>setKitsu(scenario)}/>)}
    </View>
    <OrganizationButton label="Abrir lista TEST" onPress={()=>openScope("manual",0)}/>
  </View></ScrollView>;
}
