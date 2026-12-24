import React, { useState } from "react";
import { Pressable, Text, View, Platform } from "react-native";
import { useRouter } from "expo-router";
import { useAppTheme } from "../../src/theme/AppThemeProvider";
import { initDb } from "../../src/storage/db";
import { rowToSavedTitle } from "../../src/storage/savedTitleRows";
import { ensureMetadataStateWithDb, updateMediaMetadata } from "../../src/storage/mediaMetadataRepo";
import { localCivilDay } from "../../src/core/granularCoverage";
import { publishLibraryInvalidation } from "../../src/storage/libraryInvalidation";

const uuid=(n:number)=>"00000000-0000-0000-0000-"+String(n).padStart(12,"0");
async function seed() {
  const db=await initDb(),now=Date.now(),today=localCivilDay(new Date(now));
  const rows=[
    {id:"calendar-test-film",title:"Horizonte de cristal",provider:"tmdb",namespace:"movie",externalId:"901",medium:"audiovisual",family:null,format:"movie"},
    {id:"calendar-test-series",title:"Estación lunar",provider:"tmdb",namespace:"tv",externalId:"902",medium:"audiovisual",family:null,format:"tv"},
    {id:"calendar-test-manga",title:"Jardín nocturno",provider:"mangadex",namespace:"manga",externalId:uuid(10),medium:"comic",family:"manga",format:null},
  ];
  await db.withTransactionAsync(async()=>{
    for(const row of rows) {
      await db.runAsync("INSERT OR IGNORE INTO saved_titles(id,title,medium,content_family,primary_format,status,tags_json,genres_json,created_at,updated_at) VALUES(?,?,?,?,?,'planned','[]','[]',?,?)",row.id,row.title,row.medium,row.family,row.format,now,now);
      await db.runAsync("INSERT OR IGNORE INTO media_provider_references VALUES(?,?,?,?)",row.provider,row.namespace,row.externalId,row.id);
      const saved=await db.getFirstAsync<Record<string,unknown>>("SELECT * FROM saved_titles WHERE id=?",row.id);
      if(saved)await ensureMetadataStateWithDb(db,rowToSavedTitle(saved));
    }
    for(let index=0;index<45;index++) await db.runAsync("INSERT OR IGNORE INTO library_activity_events VALUES(?,?,?,'notes','personal','[\"notes\"]',?)","calendar-activity-"+index,"calendar-test-film",now-index*86400000,"calendar-activity-"+index);
    const group=uuid(1),episode=uuid(2),chapter=uuid(3);
    await db.runAsync("INSERT OR IGNORE INTO granular_groups VALUES(?,'calendar-test-series','season','Temporada 1')",group);
    await db.runAsync("INSERT OR IGNORE INTO granular_group_references VALUES('calendar-test-series',?,'tmdb','tv','902','season','9021')",group);
    await db.runAsync("INSERT OR IGNORE INTO granular_units VALUES(?,'calendar-test-series',?,?,'Episodio',1,1,1,'000000',0)",episode,group,JSON.stringify({mode:"season-episode",season:1,episode:1}));
    await db.runAsync("INSERT OR IGNORE INTO granular_unit_references VALUES('calendar-test-series',?,'tmdb','tv','902','episode','9022')",episode);
    await db.runAsync("INSERT OR REPLACE INTO granular_guide_indices VALUES('calendar-test-series','902','es',?,?)",now,JSON.stringify([{id:"9021",number:1,count:1}]));
    await db.runAsync("INSERT OR REPLACE INTO granular_guide_snapshots VALUES('calendar-test-series','902','es',1,1,?,'accredited',?,'[]')",now,JSON.stringify({guide:{id:"9021",number:1},members:[{id:"9022",number:1,unitId:episode,airDate:today}]}));
    await db.runAsync("INSERT OR IGNORE INTO granular_units VALUES(?,'calendar-test-manga',NULL,?,'Capítulo',2,0,4,'000000',0)",chapter,JSON.stringify({kind:"chapter",number:"4",volume:null}));
    const pubs=[uuid(11),uuid(12)];
    for(const pub of pubs) await db.runAsync("INSERT OR IGNORE INTO granular_unit_references VALUES('calendar-test-manga',?,'mangadex','manga',?,'chapter',?)",chapter,uuid(10),pub);
    await db.runAsync("INSERT OR REPLACE INTO granular_guide_snapshots VALUES('calendar-test-manga',?,'',0,1,?,'partial',?,'[]')","mangadex:manga:"+uuid(10),now,JSON.stringify({kind:"mangadex-chapters",known:[chapter],unavailable:[],feed:{memberUnits:pubs.map(pub=>[pub,chapter]),seen:pubs,publications:pubs.map((externalId,index)=>({reference:{provider:"mangadex",parentNamespace:"manga",parentId:uuid(10),namespace:"chapter",externalId},publicationDate:new Date(now).toISOString(),translatedLanguage:index?"en":"es"}))}}));
  });
  await updateMediaMetadata(rows[0].id,{version:1,provenance:{reference:{provider:"tmdb",resourceNamespace:"movie",externalId:"901"},normalizerVersion:1,fetchedAt:now,checkedAt:now,sourceUpdatedAt:null},fields:{startDate:today,canonicalTitle:rows[0].title}},now);
  publishLibraryInvalidation(rows.map(row=>row.id));
}
export default function CalendarReview() {
  const router=useRouter(),{theme,setScheme}=useAppTheme(),[error,setError]=useState("");
  if(!__DEV__||Platform.OS!=="web"||process.env.EXPO_PUBLIC_CALENDAR_TEST!=="1")return <Text>No disponible</Text>;
  return <View style={{padding:24,gap:16,backgroundColor:theme.global.background,flex:1}}>
    <Pressable onPress={()=>void seed().then(()=>router.replace("/(tabs)/actividad")).catch(error=>setError(String(error)))}><Text style={{color:theme.global.textPrimary}}>Preparar calendario TEST</Text></Pressable>
    <Pressable onPress={()=>void setScheme("dark").then(()=>router.replace("/(tabs)/actividad"))}><Text style={{color:theme.global.textPrimary}}>Tema oscuro TEST</Text></Pressable>
    <Pressable onPress={()=>void setScheme("light").then(()=>router.replace("/(tabs)/actividad"))}><Text style={{color:theme.global.textPrimary}}>Tema claro TEST</Text></Pressable>
    <Text style={{color:theme.global.textPrimary}}>{error}</Text>
  </View>;
}
