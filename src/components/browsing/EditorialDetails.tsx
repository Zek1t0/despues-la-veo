import React from "react";
import { Text, View, useWindowDimensions } from "react-native";
import type { EditorialRow } from "../../core/editorialPresentation";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { space, type } from "../../theme/presentation";
import { OrganizationCard, OrganizationText } from "../organization/OrganizationUI";

const categories = [
  { title: "Datos generales", matches: (label: string) => /^(Estreno|Finalización|Estado editorial|Episodios|Duración|Géneros|Categorías|Formato)/.test(label) },
  { title: "Títulos e idiomas", matches: (label: string) => /^(Título|Idioma)/.test(label) },
];

/** Plain provider-neutral text, grouped by actual attribution within each section. */
export function EditorialDetails({ rows, summary }: { rows: readonly EditorialRow[]; summary?: string | null }) {
  const { theme } = useAppTheme();
  const { width, fontScale = 1 } = useWindowDimensions();
  const compact = width / fontScale < 430;
  const sections = new Map([...categories.map(({ title }) => [title, new Map<string, EditorialRow[]>()] as const),
    ["Metadata y procedencia", new Map<string, EditorialRow[]>()]]);
  for (const row of rows) {
    let field = row;
    if (row.label === "Sinopsis" && summary?.trim()) {
      const [text, language] = row.value.split(/\n(?=Idioma: [^\n]+$)/);
      if (text.trim() === summary.trim()) {
        field = { ...row, label: "Sinopsis en Resumen", value: language ?? "Disponible en Resumen" };
      }
    }
    const section = categories.find(({ matches }) => matches(field.label))?.title ?? "Metadata y procedencia";
    const sources = sections.get(section)!;
    const fields = sources.get(field.source) ?? [];
    fields.push(field);
    sources.set(field.source, fields);
  }
  if (!rows.length) return null;
  return <View style={{ gap: space.md }}>
    <OrganizationText heading>Ficha editorial</OrganizationText>
    {[...sections].filter(([, sources]) => sources.size).map(([title, sources]) =>
      <OrganizationCard key={title}>
        <OrganizationText heading>{title}</OrganizationText>
        {[...sources].map(([source, fields]) =>
          <View key={source} style={{ gap: space.sm }}>
            <OrganizationText muted>Fuente: {source}</OrganizationText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
              {fields.map((row, index) =>
                <View key={`${row.label}:${index}`} style={{ flexGrow: 1, flexBasis: compact || row.value.length > 90 || row.value.includes("\n") ? "100%" : "44%", minWidth: 0, gap: space.xs }}>
                  <Text style={[type.control, { color: theme.global.textPrimary }]}>{row.label}</Text>
                  <Text selectable style={{ color: theme.global.textSecondary }}>{row.value}</Text>
                </View>)}
            </View>
          </View>)}
      </OrganizationCard>)}
  </View>;
}
