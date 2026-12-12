import { Stack, useLocalSearchParams, useRouter } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { activeMetadataDocument } from "../../../src/core/mediaMetadataState";
import { savedContentVisible } from "../../../src/core/sensitiveContent";
import { useMediaLanguages } from "../../../src/components/browsing/useMediaLanguages";
import { SensitiveContentNotice } from "../../../src/components/browsing/SensitiveContentNotice";
import { useEffect, useState } from "react";
import { useAppTheme } from "../../../src/theme/AppThemeProvider";
import { View } from "react-native";
import type { SavedTitleWithProviderReferences } from "../../../src/core/savedTitle";
import { initDb } from "../../../src/storage/db";
import { getSavedTitleWithReferencesByIdWithDb } from "../../../src/storage/savedTitleStorage";
import { observeLibraryProjection } from "../../../src/storage/libraryInvalidation";
import { GranularScreen } from "../../../src/components/granular/GranularScreen";
import { granularHeading } from "../../../src/components/granular/GranularPreview";
import { OrganizationText } from "../../../src/components/organization/OrganizationUI";
import { space } from "../../../src/theme/presentation";

export default function UnitRoute() {
  const { id,source,season,group }=useLocalSearchParams<{id:string;source?:string;season?:string;group?:string}>();
  const {theme}=useAppTheme();
  const router=useRouter();
  const focused=useIsFocused();
  const {preference,ready,error,retry}=useMediaLanguages();
  const [revealed,setRevealed]=useState<string|null>(null);
  const [item,setItem]=useState<SavedTitleWithProviderReferences|null>();
  useEffect(()=>{
    setItem(undefined);
    if (typeof id!=="string") return;
    return observeLibraryProjection(async()=>getSavedTitleWithReferencesByIdWithDb(await initDb(),id),setItem,
      ids=>ids.includes(id),()=>setItem(null),true);
  },[id]);
  const access=JSON.stringify([id,item?.id,item?.createdAt,preference.updatedAt,item?.metadataState?.selection,
    item?.metadataState ? activeMetadataDocument(item.metadataState)?.changedAt : null]);
  useEffect(()=>{if(!focused)setRevealed(null);},[focused]);
  if (item?.id===id && item && (!ready || error || (!savedContentVisible(item,preference.value.hideSensitive) && revealed!==access))) return <>
    <Stack.Screen options={{title:"Seguimiento"}} />
    <SensitiveContentNotice pending={!ready} error={error} onRetry={retry} onReveal={()=>setRevealed(access)}
      onBack={()=>router.canGoBack()?router.back():router.replace("/biblioteca")} />
  </>;
  if (item?.id===id && item) return <><Stack.Screen options={{title:granularHeading(item),headerShown:false}} /><GranularScreen key={id} item={item} active={focused} onBack={()=>router.canGoBack()?router.back():router.replace({pathname:"/title/[id]",params:{id}})} initialSource={source} initialSeason={Number(season)} initialGroup={group==="ungrouped"?null:group}/></>;
  return <View style={{flex:1,padding:space.lg,backgroundColor:theme.global.background}}>
    <Stack.Screen options={{title:"Seguimiento"}} />
    <OrganizationText>{item===null?"Título no disponible.":"Cargando título…"}</OrganizationText>
  </View>;
}
