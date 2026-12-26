import React, { useRef, useState } from "react";
import { TextInput, View } from "react-native";
import { ActionPanel } from "../ActionPanel";
import { OrganizationButton, OrganizationError, OrganizationText } from "../organization/OrganizationUI";
import { localCivilDay } from "../../core/granularCoverage";
import { parseCompletionDate, type CompletionEdit, type CompletionSnapshot } from "../../core/completionDate";
import type { TitleStatus } from "../../core/savedTitle";
import { useAppTheme } from "../../theme/AppThemeProvider";
import { radius, space, type } from "../../theme/presentation";

export function CompletionDatePanel({ expected, status, onSave, onClose, triggerRef }: {
  expected: CompletionSnapshot;
  status: TitleStatus;
  onSave: (edit: CompletionEdit) => Promise<void>;
  onClose: () => void;
  triggerRef: React.RefObject<View | null>;
}) {
  const { theme } = useAppTheme();
  const [draft, setDraft] = useState(expected.completedOn ?? "");
  const [manual, setManual] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const leaving = status !== "done";
  const editing = expected.status === "done";

  async function save(completedOn?: string | null) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      if (completedOn !== undefined) parseCompletionDate(completedOn, new Date());
      await onSave({ expected, status, completedOn });
      onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "No se pudo guardar la finalización.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return <ActionPanel centered title={leaving ? "Cambiar estado" : "Fecha de finalización"} visible busy={busy}
    onClose={onClose} triggerRef={triggerRef} canClose={() => !lock.current}>
    {leaving ? <>
      <OrganizationText>Al cambiar el estado se quitará la fecha de finalización.</OrganizationText>
      <OrganizationButton label="Confirmar cambio" variant="danger" disabled={busy} onPress={() => void save()} />
    </> : <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        <OrganizationButton label="Hoy" disabled={busy} onPress={() => void save(localCivilDay(new Date()))} />
        {!manual && <OrganizationButton label="Fecha manual" disabled={busy} onPress={() => setManual(true)} />}
      </View>
      {manual && <>
        <TextInput accessibilityLabel="Fecha manual (AAAA-MM-DD)" placeholder="AAAA-MM-DD" value={draft}
          autoCapitalize="none" onChangeText={setDraft} maxLength={10} editable={!busy}
          placeholderTextColor={theme.global.textMuted}
          style={{ ...type.body, minHeight: 44, color: theme.global.textPrimary, paddingHorizontal: space.md,
            borderRadius: radius.control, borderWidth: 1, borderColor: theme.global.border }} />
        <OrganizationButton label="Guardar fecha" variant="primary" disabled={busy || !draft.trim()} onPress={() => void save(draft.trim())} />
      </>}
      {!editing && <OrganizationButton label="Omitir fecha" variant="quiet" disabled={busy} onPress={() => void save()} />}
      {editing && expected.completedOn && <OrganizationButton label="Quitar fecha" variant="danger" disabled={busy} onPress={() => void save(null)} />}
    </>}
    {error && <OrganizationError error={error} />}
    <OrganizationButton label="Cancelar" variant="quiet" disabled={busy} onPress={onClose} />
  </ActionPanel>;
}
