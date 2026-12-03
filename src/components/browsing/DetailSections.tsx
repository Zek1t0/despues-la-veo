import { useRef, useState } from "react";
import { Platform, Pressable, Text, View } from "react-native";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { controlTarget, space, type } from "../../theme/presentation";

export type DetailSection = "summary" | "personal" | "information";
const sections = [["summary", "Resumen"], ["personal", "Mi registro"], ["information", "Información"]] as const;

export function DetailSections({ value, onChange, personal = false }: {
  value: DetailSection; onChange(value: DetailSection): void; personal?: boolean;
}) {
  const { theme } = useAppTheme();
  const refs = useRef<(View | null)[]>([]);
  const [focused, setFocused] = useState<DetailSection | null>(null);
  const [width, setWidth] = useState(0);
  const [labelWidths, setLabelWidths] = useState<Partial<Record<DetailSection, number>>>({});
  const options = sections.filter(([key]) => key !== "personal" || personal);
  const vertical = width > 0 && options.some(([key]) =>
    Math.ceil(labelWidths[key] ?? 0) + 2 * space.xs > Math.floor(width / options.length));
  function keyboard(index: number, event: { key: string; preventDefault(): void }) {
    const next = event.key === "Home" ? 0 : event.key === "End" ? options.length - 1 :
      event.key === (vertical ? "ArrowDown" : "ArrowRight") ? (index + 1) % options.length :
      event.key === (vertical ? "ArrowUp" : "ArrowLeft") ? (index + options.length - 1) % options.length : null;
    if (next == null) return;
    event.preventDefault();
    onChange(options[next][0]);
    refs.current[next]?.focus();
  }
  return <View accessibilityRole="tablist" testID="detail-section-tabs" accessibilityLabel="Secciones de ficha"
    aria-orientation={vertical ? "vertical" : "horizontal"}
    onLayout={event => setWidth(event.nativeEvent.layout.width)}
    style={{ flexDirection: vertical ? "column" : "row" }}>
    {/* Measure the bold labels independently of the active tab and current orientation. */}
    <View aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" pointerEvents="none"
      style={{ position: "absolute", width: "100%", height: 0, overflow: "hidden", opacity: 0 }}>
      {options.map(([key, label]) => <Text key={key} style={[type.control, { alignSelf: "flex-start", fontWeight: "700" }]}
        onLayout={event => {
          const measured = event.nativeEvent.layout.width;
          setLabelWidths(previous => previous[key] === measured ? previous : { ...previous, [key]: measured });
        }}>{label}</Text>)}
    </View>
    {options.map(([key, label], index) => {
      const selected = value === key;
      const keys = Platform.OS === "web" ? { onKeyDown: (event: Parameters<typeof keyboard>[1]) => keyboard(index, event) } : {};
      return <Pressable {...keys} key={key} ref={node => { refs.current[index] = node; }}
        accessibilityRole="tab" accessibilityLabel={label} aria-selected={selected} accessibilityState={{ selected }} tabIndex={selected ? 0 : -1}
        onFocus={() => setFocused(key)} onBlur={() => setFocused(null)} onPress={() => onChange(key)}
        style={{ flex: vertical ? undefined : 1, minWidth: 0, minHeight: controlTarget, alignItems: "center", justifyContent: "center",
          paddingVertical: space.sm, paddingHorizontal: space.xs, borderBottomWidth: selected ? 3 : 1,
          borderBottomColor: selected ? theme.global.accent : theme.global.border,
          backgroundColor: focused === key ? theme.global.selectedSurface : undefined }}>
        <Text style={[type.control, { textAlign: "center", maxWidth: "100%", flexShrink: 1, fontWeight: selected ? "700" : "500",
          color: focused === key ? theme.global.selectedForeground : selected ? theme.global.accent : theme.global.textPrimary }]}>{label}</Text>
      </Pressable>;
    })}
  </View>;
}
