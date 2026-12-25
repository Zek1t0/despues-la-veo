import React, { useCallback } from "react";
import { Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { space, type } from "../../theme/presentation";
import { readUpcomingReleases } from "../../storage/releaseCalendarRepo";
import { useCalendarArtwork } from "./useCalendarArtwork";
import { useReleaseCalendar } from "./useReleaseCalendar";
import { CalendarButton, CalendarCoverage, ReleaseRow } from "./ReleaseCalendarUI";
import { useCalendarVisualPreferences } from "./useCalendarVisualPreferences";

export function ReleaseCalendarSummary() {
  const router=useRouter(),{theme}=useAppTheme();
  const read=useCallback((now:number)=>readUpcomingReleases(now),[]);
  const result=useReleaseCalendar("upcoming",read), visual=useCalendarVisualPreferences();
  const projection=result.projection;
  const artwork=useCalendarArtwork(projection?.rows??[],visual.value.covers==="both",projection);
  return <View style={{gap:space.sm}}>
    <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",flexWrap:"wrap",gap:space.sm}}>
      <Text accessibilityRole="header" style={{...type.heading,color:theme.global.textPrimary}}>Próximos lanzamientos</Text>
      <CalendarButton label="Ver calendario" onPress={()=>router.push("/calendario")}/>
    </View>
    {result.error?<><Text accessibilityRole="alert" style={{color:theme.semantic.dangerText}}>No se pudieron leer los próximos lanzamientos.</Text><CalendarButton label="Reintentar lanzamientos" onPress={result.retry}/></>:!projection?<Text style={{color:theme.global.textSecondary}}>Leyendo lanzamientos locales…</Text>:<>
      <CalendarCoverage projection={projection}/>
      {!projection.rows.length&&<Text style={{color:theme.global.textSecondary}}>Sin próximos lanzamientos conocidos en los próximos 30 días.</Text>}
      {projection.rows.map(row=><ReleaseRow key={row.key} row={row} covers={visual.value.covers==="both"} showDay art={artwork?.get(row.event.savedTitleId)} coverage={projection.coverage} onOpen={id=>router.push({pathname:"/title/[id]",params:{id,calendar:"1"}})}/>)}
    </>}
  </View>;
}
