import React, { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, Text, View, Pressable } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { space, radius, type } from "../../theme/presentation";
import { localCivilDay } from "../../core/granularCoverage";
import { calendarDayLabel, calendarDayMarkers, calendarMonth, shiftCalendarMonth } from "../../core/releaseCalendarPresentation";
import { DEFAULT_RELEASE_CALENDAR_FILTERS, type ReleaseCalendarFilters, type ReleaseEventKind } from "../../core/releaseCalendar";
import { readReleaseCalendarProjection } from "../../storage/releaseCalendarRepo";
import { useCalendarArtwork } from "./useCalendarArtwork";
import { useReleaseCalendar } from "./useReleaseCalendar";
import { CalendarButton, CalendarCoverage, ReleaseRow, RELEASE_KIND_LABELS, useReleaseColors } from "./ReleaseCalendarUI";
import { useCalendarVisualPreferences } from "./useCalendarVisualPreferences";
import type { TitleStatus } from "../../core/savedTitle";

const statuses: readonly [TitleStatus,string][] = [["planned","Pendientes"],["watching","En curso"],["done","Finalizadas"],["dropped","Abandonadas"]];
const sources=[["tmdb","TMDB"],["kitsu","Kitsu"],["mangadex","MangaDex"]] as const;
const kinds=Object.entries(RELEASE_KIND_LABELS) as [ReleaseEventKind,string][];
const weekdays=["Lun","Mar","Mié","Jue","Vie","Sáb","Dom"];
function toggle<T>(selected:readonly T[], value:T) { return selected.includes(value)?selected.filter(item=>item!==value):[...selected,value]; }

export function ReleaseCalendarScreen() {
  const router=useRouter(), insets=useSafeAreaInsets(), {theme}=useAppTheme(), colors=useReleaseColors();
  const [selected,setSelected]=useState(()=>localCivilDay(new Date()));
  const [month,setMonth]=useState(()=>shiftCalendarMonth(selected,0));
  const [filters,setFilters]=useState<ReleaseCalendarFilters>(DEFAULT_RELEASE_CALENDAR_FILTERS);
  const [filtersOpen,setFiltersOpen]=useState(false),[visualOpen,setVisualOpen]=useState(false);
  const visual=useCalendarVisualPreferences();
  const key=JSON.stringify([month,filters]);
  const read=useCallback(async(now:number)=>{
    const interval=calendarMonth(month).interval;
    const projection=await readReleaseCalendarProjection({interval,filters,now});
    if(projection.rows.length)return {...projection,filteredEmpty:false};
    const unfiltered=await readReleaseCalendarProjection({interval,filters:{statuses:statuses.map(([value])=>value)},now});
    return {...projection,filteredEmpty:unfiltered.rows.length>0};
  },[month,filters]);
  const result=useReleaseCalendar(key,read);
  const {projection}=result;
  const grid=useMemo(()=>calendarMonth(month),[month]);
  const rows=projection?.rows??[];
  const markers=calendarDayMarkers(rows);
  const agenda=rows.filter(row=>row.event.localDay===selected);
  const artwork=useCalendarArtwork(agenda,visual.value.covers!=="none",projection);
  const [knownLanguages,setKnownLanguages]=useState<readonly (string|null)[]>([]);
  useEffect(()=>{
    if(!projection)return;
    const values=new Set<string|null>(filters.languages??[]);
    for(const row of rows) if(row.event.kind==="translation-publication") for(const member of row.members)values.add(member.language??null);
    setKnownLanguages(previous=>[...new Set([...previous,...values])].sort((a,b)=>(a??"").localeCompare(b??"")));
  },[projection,filters.languages]);
  function navigate(amount:number) { const next=shiftCalendarMonth(month,amount);setMonth(next);setSelected(next); }
  function selectDay(day:string) { setSelected(day);if(day.slice(0,7)!==month.slice(0,7))setMonth(shiftCalendarMonth(day,0)); }
  function open(id:string) {router.push({pathname:"/title/[id]",params:{id,calendar:"1"}});}
  const textColor=theme.global.textPrimary;
  const heading=(label:string)=><Text accessibilityRole="header" style={{...type.heading,color:textColor}}>{label}</Text>;
  const caption=(label:string)=><Text style={{...type.caption,color:theme.global.textSecondary}}>{label}</Text>;
  const controls=<View style={{gap:space.sm}}>
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:space.sm}}>
      <CalendarButton label={filtersOpen?"Ocultar filtros":"Filtros"} onPress={()=>setFiltersOpen(!filtersOpen)}/>
      <CalendarButton label={visualOpen?"Ocultar preferencias":"Preferencias visuales"} onPress={()=>setVisualOpen(!visualOpen)}/>
    </View>
    {filtersOpen&&<View style={{gap:space.sm}}>
      {caption("Estado de biblioteca")}
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:space.xs}}>{statuses.map(([value,label])=><CalendarButton key={value} label={label} selected={filters.statuses.includes(value)} onPress={()=>setFilters(old=>({...old,statuses:toggle(old.statuses,value)}))}/>)}</View>
      {caption("Fuente")}
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:space.xs}}>{sources.map(([value,label])=><CalendarButton key={value} label={label} selected={!filters.sources||filters.sources.includes(value)} onPress={()=>setFilters(old=>({...old,sources:toggle(old.sources??sources.map(([id])=>id),value)}))}/>)}</View>
      {caption("Tipo de evento")}
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:space.xs}}>{kinds.map(([value,label])=><CalendarButton key={value} label={label} selected={!filters.kinds||filters.kinds.includes(value)} onPress={()=>setFilters(old=>({...old,kinds:toggle(old.kinds??kinds.map(([id])=>id),value)}))}/>)}</View>
      {caption("Idioma de publicaciones")}
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:space.xs}}>
        <CalendarButton label="Todos los idiomas" selected={!filters.languages} onPress={()=>setFilters(old=>({...old,languages:undefined}))}/>
        {knownLanguages.map(value=><CalendarButton key={value??"unknown"} label={value??"Sin identificar"} selected={!!filters.languages?.includes(value)} onPress={()=>setFilters(old=>({...old,languages:toggle(old.languages??[],value)}))}/>)}
      </View>
      <View style={{alignSelf:"flex-start"}}><CalendarButton label="Restablecer filtros" onPress={()=>setFilters(DEFAULT_RELEASE_CALENDAR_FILTERS)}/></View>
    </View>}
    {visualOpen&&<View style={{gap:space.sm}}>
      {caption("Cuadrícula mensual")}
      <View style={{alignSelf:"flex-start"}}><CalendarButton label="Mostrar cantidades" selected={visual.value.counts} onPress={()=>visual.update({counts:!visual.value.counts})}/></View>
      {caption("Portadas")}
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:space.xs}}>{([["both","Agenda y Actividad"],["agenda","Solo agenda"],["none","Ninguna"]] as const).map(([value,label])=><CalendarButton key={value} label={label} selected={visual.value.covers===value} onPress={()=>visual.update({covers:value})}/>)}</View>
      {visual.error&&caption("No se pudieron guardar las preferencias locales.")}
    </View>}
  </View>;
  return <ScrollView style={{flex:1,backgroundColor:theme.global.background}} contentContainerStyle={{width:"100%",maxWidth:900,alignSelf:"center",padding:space.lg,paddingBottom:space.lg+insets.bottom,gap:space.lg}}>
    {controls}
    <View style={{gap:space.sm}}>
      <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:space.xs,flexWrap:"wrap"}}>
        <CalendarButton label="‹" accessibilityLabel="Mes anterior" onPress={()=>navigate(-1)}/>
        <Text accessibilityRole="header" style={{...type.heading,color:textColor,flex:1,textAlign:"center",textTransform:"capitalize"}}>{grid.label}</Text>
        <CalendarButton label="›" accessibilityLabel="Mes siguiente" onPress={()=>navigate(1)}/>
        <CalendarButton label="Hoy" onPress={()=>{setSelected(result.today);setMonth(shiftCalendarMonth(result.today,0));}}/>
      </View>
      <View style={{flexDirection:"row"}}>{weekdays.map(day=><Text key={day} style={{flex:1,textAlign:"center",...type.caption,color:theme.global.textSecondary}}>{day}</Text>)}</View>
      {Array.from({length:grid.days.length/7},(_,week)=><View key={week} style={{flexDirection:"row",gap:2}}>{grid.days.slice(week*7,week*7+7).map(day=>{
        const marker=markers.get(day), active=day===selected, current=day===result.today;
        return <Pressable key={day} accessibilityRole="button" accessibilityLabel={`${calendarDayLabel(day)}${current?", hoy":""}, ${marker?.count??0} eventos${marker?", "+[...marker.kinds].map(kind=>RELEASE_KIND_LABELS[kind]).join(", "):""}`} accessibilityState={{selected:active}} onPress={()=>selectDay(day)}
          style={{flex:1,minHeight:44,alignItems:"center",justifyContent:"center",borderRadius:radius.control,borderWidth:1,borderColor:active?theme.global.selectedBorder:current?theme.global.accent:"transparent",backgroundColor:active?theme.global.selectedSurface:theme.global.surface,gap:2}}>
          <Text style={{color:active?theme.global.selectedForeground:day.slice(0,7)===month.slice(0,7)?textColor:theme.global.textMuted,fontWeight:current||active?"800":"500"}}>{Number(day.slice(8))}</Text>
          <View style={{flexDirection:"row",gap:3,height:8,alignItems:"center"}}>{kinds.filter(([kind])=>marker?.kinds.has(kind)).map(([kind])=><View key={kind} style={{width:6,height:6,borderRadius:3,backgroundColor:colors[kind]}}/>)}</View>
          {visual.value.counts&&<Text style={{fontSize:10,color:active?theme.global.selectedForeground:theme.global.textSecondary}}>{marker?.count??" "}</Text>}
        </Pressable>;
      })}</View>)}
      <View style={{flexDirection:"row",flexWrap:"wrap",gap:space.md}}>{kinds.map(([kind,label])=><View key={kind} style={{flexDirection:"row",alignItems:"center",gap:space.xs}}><View style={{width:8,height:8,borderRadius:4,backgroundColor:colors[kind]}}/>{caption(label)}</View>)}</View>
    </View>
    <View style={{gap:space.sm}}>
      {heading(calendarDayLabel(selected))}
      {result.error?<><Text accessibilityRole="alert" style={{color:theme.semantic.dangerText}}>No se pudo leer el calendario local.</Text><CalendarButton label="Reintentar" onPress={result.retry}/></>:!projection?caption("Leyendo calendario local…"):<>
        <CalendarCoverage projection={projection}/>
        {!agenda.length&&caption(rows.length?"Sin eventos conocidos para este día.":projection.filteredEmpty?"Sin eventos con los filtros actuales.":"Sin eventos conocidos en este intervalo.")}
        {agenda.map(row=><ReleaseRow key={row.key} row={row} covers={visual.value.covers!=="none"} onOpen={open} art={artwork?.get(row.event.savedTitleId)} coverage={projection.coverage}/>)}
      </>}
    </View>
  </ScrollView>;
}
