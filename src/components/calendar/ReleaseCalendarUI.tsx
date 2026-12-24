import React from "react";
import { Pressable, Text, View } from "react-native";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, space, type } from "../../theme/presentation";
import { MediaPoster } from "../browsing/MediaPoster";
import type { ReleaseCalendarProjection, ReleaseCalendarRow, ReleaseEventKind } from "../../core/releaseCalendar";
import type { CalendarArtwork } from "../../storage/calendarArtworkRepo";
import { calendarDayLabel, releaseRowCoverage } from "../../core/releaseCalendarPresentation";

export const RELEASE_KIND_LABELS: Record<ReleaseEventKind,string> = {
  "work-release": "Estreno", "episode-air": "Episodio", "translation-publication": "Publicación de traducción",
};
const validity = { current:"Vigente", retained:"Fecha retenida", expired:"Evidencia vencida", indeterminate:"Vigencia indeterminada" };
export function useReleaseColors() {
  const { theme } = useAppTheme();
  return theme.isDark ? { "work-release":"#7dd3fc", "episode-air":"#86efac", "translation-publication":"#f9a8d4" }
    : { "work-release":"#0369a1", "episode-air":"#166534", "translation-publication":"#a21caf" };
}
export function CalendarButton({ label, onPress, selected, accessibilityLabel }: { label:string; onPress:()=>void; selected?:boolean; accessibilityLabel?:string }) {
  const { theme } = useAppTheme();
  return <Pressable accessibilityRole={selected === undefined ? "button" : "checkbox"} accessibilityLabel={accessibilityLabel ?? label} aria-label={accessibilityLabel ?? label} aria-checked={selected} accessibilityState={selected === undefined ? {} : {checked:selected}}
    onPress={onPress} style={({pressed})=>({minHeight:44,justifyContent:"center",paddingHorizontal:space.md,paddingVertical:space.sm,
      borderRadius:radius.control,borderWidth:1,borderColor:selected?theme.global.selectedBorder:theme.global.border,
      backgroundColor:selected?theme.global.selectedSurface:theme.global.surface,opacity:pressed?0.75:1})}>
    <Text style={{...type.control,color:selected?theme.global.selectedForeground:theme.global.textPrimary}}>{label}</Text>
  </Pressable>;
}
export function CalendarCoverage({ projection }: {projection:ReleaseCalendarProjection}) {
  const { theme } = useAppTheme();
  const incomplete=projection.coverage.some(entry=>entry.coverage!=="accredited");
  return <Text style={{...type.caption,color:theme.global.textSecondary}}>{incomplete?"Cobertura local parcial o desconocida. Pueden faltar fechas.":"Fechas editoriales conocidas localmente."}</Text>;
}
export function ReleaseRow({row, covers, showDay, onOpen, art, coverage}: {row:ReleaseCalendarRow; covers:boolean; showDay?:boolean; onOpen:(id:string)=>void; art?:CalendarArtwork; coverage:ReleaseCalendarProjection["coverage"]}) {
  const {theme}=useAppTheme();
  const colors=useReleaseColors();
  const event=row.event;
  const source={tmdb:"TMDB",kitsu:"Kitsu",mangadex:"MangaDex"}[event.workReference.provider]??event.workReference.provider;
  const time=event.precision==="day"?"Hora desconocida":row.members.map(member=>new Date(member.instant!).toLocaleTimeString("es-AR",{hour:"2-digit",minute:"2-digit"})).filter((value,index,all)=>all.indexOf(value)===index).join(", ");
  const languages=event.kind==="translation-publication"?[...new Set(row.members.map(member=>member.language??"Sin identificar"))].join(", "):null;
  const evidence=releaseRowCoverage(event,coverage);
  const coverageLabel=evidence?.coverage==="partial"?"Cobertura parcial":evidence?.coverage==="accredited"?"Cobertura acreditada":"Cobertura desconocida";
  return <Pressable accessibilityRole="button" accessibilityLabel={`Abrir ${event.label}. ${RELEASE_KIND_LABELS[event.kind]}, ${source}, ${validity[event.evidence.validity]}`} onPress={()=>onOpen(event.savedTitleId)}
    style={({pressed})=>({flexDirection:"row",alignItems:"center",gap:space.md,paddingVertical:space.md,borderBottomWidth:1,borderBottomColor:theme.global.border,opacity:pressed?0.75:1})}>
    {covers&&<MediaPoster identity={event.savedTitleId} imageProvider={art?.imageProvider??null} metadata={art?.metadata} posterUrl={art?.posterUrl} cacheOnly style={{width:48,height:72,borderRadius:space.sm}}/>}
    <View style={{flex:1,gap:space.xs}}>
      {showDay&&<Text style={{...type.caption,color:theme.global.textSecondary}}>{calendarDayLabel(event.localDay)}</Text>}
      <Text style={{...type.title,color:theme.global.textPrimary}}>{event.label}</Text>
      <Text style={{...type.caption,color:colors[event.kind]}}>{RELEASE_KIND_LABELS[event.kind]} · {source}{languages?" · "+languages:""}</Text>
      <Text style={{...type.caption,color:theme.global.textSecondary}}>{time} · {validity[event.evidence.validity]} · {coverageLabel}{row.members.some(member=>member.unavailable)?" · Publicación no disponible":""}</Text>
    </View>
    <Text accessibilityElementsHidden style={{color:theme.global.textMuted,fontSize:20}}>›</Text>
  </Pressable>;
}
