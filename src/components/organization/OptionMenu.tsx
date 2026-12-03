import { useRef, useState, type ComponentProps, type RefObject } from "react";
import { AccessibilityInfo, findNodeHandle, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, space } from "../../theme/presentation";
import { OrganizationButton, OrganizationOption } from "./OrganizationUI";

type Option = Pick<ComponentProps<typeof OrganizationOption>, "label" | "icon" | "selected" | "destructive" | "disabled" | "onPress"> & { id?: string };

export function OptionMenu({ title, options, anchorRef, ...button }: Omit<ComponentProps<typeof OrganizationButton>, "onPress" | "buttonRef" | "expanded"> & {
  title: string; options: Option[]; anchorRef?: RefObject<View | null>;
}) {
  const { theme } = useAppTheme();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const localTrigger = useRef<View>(null);
  const trigger = anchorRef ?? localTrigger;
  const active = useRef(0);
  const rows = useRef<(View | null)[]>([]);
  const [anchor, setAnchor] = useState<{ x: number; bottom: number } | null>(null);
  const [menuHeight, setMenuHeight] = useState(0);
  const menuWidth = Math.min(280, Math.max(0, width - insets.left - insets.right - 2 * space.sm));
  const maxHeight = Math.max(48, height - insets.top - insets.bottom - 2 * space.sm);
  const left = Math.max(insets.left + space.sm, Math.min(anchor?.x ?? 0, width - insets.right - space.sm - menuWidth));
  const top = Math.max(insets.top + space.sm, Math.min((anchor?.bottom ?? 0) + space.xs,
    height - insets.bottom - space.sm - Math.min(menuHeight, maxHeight)));
  function focus(node: View | null) {
    node?.focus();
    if (node && Platform.OS !== "web") {
      const handle = findNodeHandle(node);
      if (handle != null) AccessibilityInfo.setAccessibilityFocus(handle);
    }
  }
  function close() {
    setAnchor(null);
    requestAnimationFrame(() => focus(trigger.current));
  }
  const webKeys = Platform.OS === "web" ? { onKeyDown: (event: { key: string; preventDefault(): void; stopPropagation(): void }) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); return; }
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
    const enabled = options.map((option, i) => option.disabled ? -1 : i).filter(i => i >= 0);
    const slot = enabled.indexOf(active.current);
    const next = event.key === "Home" ? enabled[0] : event.key === "End" ? enabled.at(-1)
      : enabled[(slot + (event.key === "ArrowUp" ? -1 : 1) + enabled.length) % enabled.length];
    if (next == null) return;
    event.preventDefault(); rows.current[next]?.focus();
  } } : {};
  return <>
    <OrganizationButton {...button} buttonRef={trigger} expanded={!!anchor} menuTrigger
      onPress={() => trigger.current?.measureInWindow((x, y, _width, h) => setAnchor({ x, bottom: y + h }))} />
    <Modal transparent visible={!!anchor} onRequestClose={close} onDismiss={() => focus(trigger.current)}
      animationType="none" onShow={() => {
        const target = options.findIndex(option => option.selected && !option.disabled);
        active.current = target >= 0 ? target : options.findIndex(option => !option.disabled);
        focus(rows.current[active.current] ?? null);
      }}>
      <Pressable accessible={false} focusable={false} onPress={close} style={StyleSheet.absoluteFillObject} />
      <View {...webKeys} accessibilityRole="menu" accessibilityLabel={title} accessibilityViewIsModal onAccessibilityEscape={close}
        onLayout={event => setMenuHeight(event.nativeEvent.layout.height)}
        style={{ position: "absolute", top, left, width: menuWidth, maxHeight, backgroundColor: theme.global.surface,
          borderRadius: radius.card, borderWidth: 1, borderColor: theme.global.borderStrong }}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: space.xs }}>
          {options.map(({ id, onPress, ...option }, i) => <OrganizationOption {...option} key={id ?? option.label} menuItem
            buttonRef={node => { rows.current[i] = node; }}
            onFocus={() => { active.current = i; }} onPress={() => { close(); onPress(); }} />)}
        </ScrollView>
      </View>
    </Modal>
  </>;
}
