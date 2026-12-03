import { Text, View } from "react-native";
import type { ReactNode } from "react";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, space, type } from "../../theme/presentation";
import { OrganizationText } from "../organization/OrganizationUI";

export function GranularCoveragePanel({ marked, caption, percent, scope, denominator, reading, outside = 0, children }: {
  marked?: number; caption: string; percent?: number | null; scope: string; denominator?: number | null;
  reading: boolean; outside?: number; children?: ReactNode;
}) {
  const {theme}=useAppTheme();
  const total = denominator && denominator > 0 ? denominator : null;
  const ratio = total == null || marked == null ? null : percent ?? Math.round(100 * marked / total);
  const countLabel = reading ? "leídos" : "vistos";
  return <View style={{gap:space.sm,borderRadius:radius.card,backgroundColor:theme.global.surface,padding:space.md}}>
    <View style={{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",alignItems:"baseline",gap:space.sm}}>
      <OrganizationText heading>{scope}</OrganizationText>
      {marked!=null&&<Text style={[type.control,{color:theme.global.textPrimary,fontVariant:["tabular-nums"]}]}>
        {total==null?marked:`${marked} de ${total}`} {countLabel}
      </Text>}
    </View>
    {ratio!=null&&<View accessibilityRole="progressbar" accessibilityLabel={`Cobertura · ${scope}`}
      accessibilityValue={{min:0,max:100,now:ratio}} style={{height:space.xs,borderRadius:radius.round,
        backgroundColor:theme.global.borderStrong,overflow:"hidden"}}>
      <View style={{width:`${ratio}%`,height:"100%",backgroundColor:theme.global.accent}} />
    </View>}
    {!!caption&&<OrganizationText muted>{caption}</OrganizationText>}
    {outside>0&&<OrganizationText muted>{outside} {outside===1?"marca fuera":"marcas fuera"} del conteo mostrado</OrganizationText>}
    {children}
  </View>;
}
