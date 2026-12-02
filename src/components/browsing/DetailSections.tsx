import React from "react";
import { View } from "react-native";
import { OrganizationButton } from "../organization/OrganizationUI";
import { space } from "../../theme/presentation";

export type DetailSection = "summary" | "personal" | "information";

export function DetailSections({ value, onChange, personal = false }: {
  value: DetailSection; onChange(value: DetailSection): void; personal?: boolean;
}) {
  const options = [["summary", "Resumen"], ["personal", "Mi registro"], ["information", "Información"]] as const;
  return <View accessibilityLabel="Secciones de ficha" style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
    {options.filter(([key]) => key !== "personal" || personal).map(([key, label]) =>
      <OrganizationButton key={key} label={label} selected={value === key} onPress={() => onChange(key)} />)}
  </View>;
}
