import { useState, type ComponentProps, type ReactNode } from "react";
import { ActivityIndicator, Text, View, useWindowDimensions } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, space, type } from "../../theme/presentation";
import { OrganizationButton, OrganizationCard, OrganizationText } from "../organization/OrganizationUI";

export function GranularEditorialSummary({ variant, source, count, known, upcoming, coverage, showKnownProgress = true, outside = 0,
  reading, knownLabel = "Conocidos", status, next, details, operation, children }: {
  variant: "full" | "compact";
  source: string;
  count?: number;
  known?: number;
  upcoming?: number;
  coverage?: { count: number; denominator: number; percent: number };
  outside?: number;
  showKnownProgress?: boolean;
  reading: boolean;
  knownLabel?: string;
  status?: string;
  next?: ReactNode;
  details?: ReactNode;
  operation?: { title: string; icon: ComponentProps<typeof Ionicons>["name"]; description?: string; active?: boolean; actions?: ReactNode };
  children?: ReactNode;
}) {
  const { theme } = useAppTheme();
  const { fontScale } = useWindowDimensions();
  const [expanded, setExpanded] = useState(false);
  const full = variant === "full";
  const unit = reading ? "capítulos" : "episodios";
  const format = (value: number) => value.toLocaleString("es-AR");
  const ratio = coverage?.percent ?? (showKnownProgress && count != null && known != null && known > 0 ? Math.min(100, 100 * count / known) : null);
  const indicators = [
    { label: reading ? "Leídos" : "Vistos", value: count },
    { label: knownLabel, value: known },
    ...(upcoming == null ? [] : [{ label: "Próximos", value: upcoming }]),
  ];
  return <OrganizationCard style={{ borderRadius: radius.card, gap: space.sm }}>
    <OrganizationText heading>{source}</OrganizationText>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
      {indicators.map(({ label, value }, index) => <View key={label} accessibilityLabel={`${label}: ${value == null ? "Sin datos" : format(value)}`}
        accessible testID={`granular-summary-${label.toLowerCase()}`}
        style={{ minWidth: 60 * fontScale, maxWidth: "100%", paddingHorizontal: space.sm,
          borderLeftWidth: index ? 1 : 0, borderColor: theme.global.border }}>
        <Text style={[full ? type.screen : type.title, { color: theme.global.textPrimary, fontVariant: ["tabular-nums"] }]}>
          {value == null ? "—" : format(value)}
        </Text>
        <Text style={[type.caption, { color: theme.global.textSecondary }]}>{label}</Text>
      </View>)}
    </View>
    {ratio != null && <View accessibilityRole="progressbar"
      accessibilityLabel={coverage ? "Cobertura acreditada de episodios estrenados" : "Avance sobre unidades conocidas"}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(ratio) }}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio)}
      style={{ height: space.xs, borderRadius: radius.round, backgroundColor: theme.global.borderStrong, overflow: "hidden" }}>
      <View style={{ width: `${ratio}%`, height: "100%", backgroundColor: theme.global.accent }} />
    </View>}
    {(ratio != null || (full && details != null)) && <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: space.xs }}>
      {coverage ? <OrganizationText muted>{format(coverage.count)} de {format(coverage.denominator)} episodios estrenados · {coverage.percent}%</OrganizationText> :
        ratio != null && count != null && known != null &&
          <OrganizationText muted>{format(count)} de {format(known)} {unit} conocidos</OrganizationText>}
      {full && details != null && <OrganizationButton variant="link" label={expanded ? "Ocultar detalles" : "Ver detalles"}
        expanded={expanded} icon={expanded ? "chevron-up" : "chevron-down"} onPress={() => setExpanded(value => !value)} />}
    </View>}
    {!!status && <OrganizationText muted>{status}</OrganizationText>}
    {next}
    {outside > 0 && <OrganizationText muted>{format(outside)} {outside === 1 ? "marca fuera" : "marcas fuera"} del conteo mostrado</OrganizationText>}
    {full && expanded && <View style={{ gap: space.xs, paddingVertical: space.xs }}>{details}</View>}
    {operation && <View accessibilityLiveRegion="polite" accessibilityState={{ busy: operation.active }}
      style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", backgroundColor: theme.global.background,
        borderRadius: radius.card, padding: space.sm, gap: space.sm }} testID="granular-summary-operation">
      {operation.active ? <ActivityIndicator size="small" color={theme.global.accent}/> :
        <Ionicons name={operation.icon} size={20} color={theme.global.accent} accessible={false}/>}
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 110 * fontScale }}>
        <OrganizationText heading>{operation.title}</OrganizationText>
        {operation.description && <OrganizationText muted>{operation.description}</OrganizationText>}
      </View>
      {operation.actions && <View style={{ maxWidth: "100%", flexShrink: 1 }}>{operation.actions}</View>}
    </View>}
    {children}
  </OrganizationCard>;
}
